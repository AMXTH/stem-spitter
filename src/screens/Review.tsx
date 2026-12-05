import { useEffect, useMemo, useRef, useState } from 'react';
import type { Preset } from '../audio/types';
import { createPlayer, peaks, type Player } from '../audio/player';
import { PRESET_LABELS, PRESET_NAMES, PRESET_ORDER, renderPreset } from '../export/presets';
import { buildZip, exportName, shareZip } from '../export/zip';
import { go } from '../router';
import { isSplitting, onSplitChange, startSplit } from '../sep/splitQueue';
import { deleteSession, getSession, readMix, readStem, saveSession, type Session } from '../store/sessions';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, HoldButton, Lcd, Led, SkinPicker } from '../ui/hw/kit';
import { useSession } from './useSession';

const BARS = 72;
const mmss = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function Review({ id }: { id?: string }) {
  const [loaded] = useSession(id);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [, bump] = useState(0);
  useEffect(() => { setSession(loaded); }, [loaded]);
  useEffect(() => onSplitChange(() => bump((x) => x + 1)), []);
  // While a split runs, follow its progress.
  useEffect(() => {
    if (!session || session.status !== 'splitting') return;
    const t = setInterval(() => { void getSession(session.id).then((s) => s && setSession(s)); }, 700);
    return () => clearInterval(t);
  }, [session?.id, session?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (session === undefined) return <Shell title="REVIEW"><Lcd>LOADING…</Lcd></Shell>;
  if (session === null) return <Shell title="REVIEW"><Lcd>NO SUCH SESSION</Lcd><Pad label="Sessions" tone="light" onPress={() => go({ name: 'sessions' })}>SESSIONS</Pad></Shell>;
  if (session.status === 'ready') return <ReviewReady session={session} onChange={setSession} />;

  const running = isSplitting(session.id);
  const pct = Math.round((session.splitProgress ?? 0) * 100);
  const split = () => { void startSplit(session.id).then(() => getSession(session.id)).then((s) => s && setSession(s)); setSession({ ...session, status: 'splitting', splitProgress: 0 }); };
  const recorded = session.durationSec > 0 || session.status === 'interrupted' || session.status === 'error' || session.status === 'recording';
  return (
    <Shell title={`REVIEW · ${session.name.toUpperCase()}`} led={session.status === 'error' ? 'red' : 'amber'}>
      <Lcd>
        <span>{session.status === 'splitting' ? (running ? 'SPLITTING…' : 'SPLIT PAUSED') : session.status === 'error' ? 'SPLIT FAILED' : session.status === 'interrupted' || session.status === 'recording' ? 'RECORDING CUT SHORT' : 'NOTHING RECORDED'}</span>
        {session.status === 'splitting' && <span className="big" style={{ fontSize: 26 }}>{pct}%</span>}
      </Lcd>
      {session.status === 'splitting' && <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>}
      <div className="small">
        {session.status === 'splitting' && running && 'Working out who played what. Keep this screen open; the first time also downloads the voice models.'}
        {session.status === 'splitting' && !running && 'The app closed while splitting. The recording is safe.'}
        {session.status === 'error' && 'Something went wrong while splitting. The recording is safe; try again.'}
        {(session.status === 'interrupted' || session.status === 'recording') && 'The recording stopped early, but everything up to that point is saved.'}
      </div>
      <div className="row spread">
        {!running && recorded && <Pad label={session.status === 'splitting' ? 'Resume split' : 'Split now'} tone="amber" onPress={split}>{session.status === 'splitting' ? 'RESUME SPLIT' : 'SPLIT NOW'}</Pad>}
        {!recorded && <Pad label="Record" tone="light" onPress={() => go({ name: 'record', id: session.id })}>RECORD</Pad>}
      </div>
      {!running && <Footer session={session} canRecord={recorded} />}
    </Shell>
  );
}

/** Back to sessions, record again (the old take is replaced only when REC is pressed), hold to delete. */
function Footer({ session, canRecord }: { session: Session; canRecord: boolean }) {
  return (
    <div className="row spread">
      <Pad label="Sessions" onPress={() => go({ name: 'sessions' })}><Icon name="list" /></Pad>
      {canRecord && <Pad label="Record again" onPress={() => go({ name: 'record', id: session.id })}><span className="row" style={{ gap: 6 }}><span className="recdot" />REC AGAIN</span></Pad>}
      <div className="row" style={{ gap: 6 }}>
        <span className="lbl" style={{ textAlign: 'right', lineHeight: 1.3 }}>HOLD TO<br />DELETE</span>
        <HoldButton label="Hold to delete this session" ms={1000} tone="black" size={44} onConfirm={() => { void deleteSession(session.id).then(() => go({ name: 'sessions' })); }}><Icon name="trash" size={18} /></HoldButton>
      </div>
    </div>
  );
}

function Shell({ title, led, children }: { title: string; led?: 'amber' | 'red' | 'green'; children: React.ReactNode }) {
  return <div className="screen"><SkinPicker /><Device>
    <div className="hdr"><span className="title">{title}</span>{led && <span className="row small">{led === 'green' ? 'READY' : led === 'red' ? 'ERROR' : 'BUSY'} <Led on color={led} pulse={led === 'amber'} /></span>}</div>
    {children}
  </Device></div>;
}

function ReviewReady({ session, onChange }: { session: Session; onChange: (s: Session) => void }) {
  const [audio, setAudio] = useState<{ mix: Float32Array; stems: Record<string, Float32Array> } | null>(null);
  const [sel, setSel] = useState(0);
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const player = useRef<Player | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      const mix = await readMix(session.id), stems: Record<string, Float32Array> = {};
      for (const s of session.sources) stems[s.id] = (await readStem(session.id, s.id)) ?? new Float32Array(mix.length);
      if (live) setAudio({ mix, stems });
    })();
    return () => { live = false; };
  }, [session.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!audio) return;
    const p = createPlayer(session.sources.map((s) => ({ id: s.id, pcm: audio.stems[s.id] })), session.sampleRate);
    session.sources.forEach((s) => p.setPreset(s.id, s.micPreset));
    p.onEnd(() => setPlaying(false));
    player.current = p;
    return () => { p.dispose(); player.current = null; };
  }, [audio]); // eslint-disable-line react-hooks/exhaustive-deps

  // mute / solo
  useEffect(() => {
    const p = player.current; if (!p) return;
    const anySolo = session.sources.some((s) => s.solo);
    for (const s of session.sources) p.setGain(s.id, anySolo ? (s.solo ? 1 : 0) : s.mute ? 0 : 1);
  }, [session.sources, audio]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => { setPos(player.current?.position() ?? 0); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const bars = useMemo(() => {
    if (!audio) return null;
    const ref = Math.max(1e-6, ...Object.values(audio.stems).map((x) => peaks(x, 1, 1)[0]));
    return Object.fromEntries(session.sources.map((s) => [s.id, peaks(audio.stems[s.id], BARS, ref)]));
  }, [audio]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (i: number, patch: Partial<Session['sources'][number]>) => {
    const next = { ...session, sources: session.sources.map((s, k) => (k === i ? { ...s, ...patch } : s)) };
    onChange(next); void saveSession(next);
  };
  const setPreset = (p: Preset) => { update(sel, { micPreset: p }); player.current?.setPreset(session.sources[sel].id, p); };
  const dur = player.current?.duration ?? session.durationSec;
  const doExport = async () => {
    if (!audio) return;
    player.current?.pause(); setPlaying(false);
    try {
      setBusy('APPLYING MIC PRESETS…');
      const stems: Record<string, Float32Array> = {};
      for (const s of session.sources) stems[s.id] = await renderPreset(audio.stems[s.id], session.sampleRate, s.micPreset);
      setBusy('BUILDING ZIP…');
      const zip = await buildZip(session, audio.mix, stems);
      const r = await shareZip(zip, exportName(session));
      setBusy(r === 'shared' ? 'SHARED ✓' : r === 'downloaded' ? 'SAVED TO DOWNLOADS ✓' : null);
      setTimeout(() => setBusy(null), 2500);
    } catch (e) { setBusy(`EXPORT FAILED: ${(e as Error).message}`.toUpperCase()); }
  };
  const cur = session.sources[sel];

  return (
    <Shell title={`REVIEW · ${session.name.toUpperCase()}`} led="green">
      <Lcd>
        {busy ? <span>{busy}</span> : <span><span className="big">{mmss(pos)}</span> <span className="big dimtxt">/ {mmss(dur)}</span></span>}
        <span className="row small">SPLIT <Led on color="green" /></span>
      </Lcd>
      <div className="tracks">
        {session.sources.map((s, i) => (
          <div key={s.id} className={`trk ${i === sel ? 'on' : ''}`} style={{ '--c': s.color } as React.CSSProperties} onClick={() => setSel(i)}>
            <span className="sw8" />
            <div className="mid">
              <div className="row spread"><span className="nm">{s.name}</span><button type="button" className={`micchip ${i === sel ? 'on' : ''}`} aria-label={`${s.name} mic: ${PRESET_NAMES[s.micPreset]}. Tap to change`} onClick={(e) => { e.stopPropagation(); setSel(i); }}>MIC · {PRESET_NAMES[s.micPreset].toUpperCase()}</button></div>
              <svg className="wave" viewBox={`0 0 ${BARS * 4} 30`} preserveAspectRatio="none" aria-label={`Seek ${s.name}`}
                onClick={(e) => { const r = (e.currentTarget as SVGElement).getBoundingClientRect(); const t = ((e.clientX - r.left) / r.width) * dur; player.current?.seek(t); setPos(t); }}>
                {bars?.[s.id]?.map((v, k) => <line key={k} x1={k * 4 + 2} x2={k * 4 + 2} y1={15 - Math.max(0.6, v * 14)} y2={15 + Math.max(0.6, v * 14)} stroke={s.color} strokeWidth="2" opacity={s.mute || (session.sources.some((x) => x.solo) && !s.solo) ? 0.3 : 1} />)}
                <line x1={(pos / Math.max(dur, 1e-6)) * BARS * 4} x2={(pos / Math.max(dur, 1e-6)) * BARS * 4} y1="0" y2="30" stroke="#fff" strokeWidth="1.5" />
              </svg>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Pad label={`Solo ${s.name}`} className={s.solo ? 'sel' : ''} onPress={() => update(i, { solo: !s.solo })}>S</Pad>
              <Pad label={`Mute ${s.name}`} className={s.mute ? 'sel' : ''} onPress={() => update(i, { mute: !s.mute })}>M</Pad>
            </div>
          </div>
        ))}
      </div>
      {cur && (
        <div className="plate">
          <div className="row spread"><span className="lbl row" style={{ gap: 6 }}><span className="dot" style={{ background: cur.color }} />MIC FOR {cur.name.toUpperCase()}</span><span className="lbl">each track has its own</span></div>
          <div className="seg" role="radiogroup" aria-label={`Mic preset for ${cur.name}`} style={{ marginTop: 8 }}>
            {PRESET_ORDER.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={cur.micPreset === p} className={`segb ${cur.micPreset === p ? 'on' : ''}`} style={{ '--c': cur.color } as React.CSSProperties} onClick={() => setPreset(p)}>{PRESET_LABELS[p]}</button>
            ))}
          </div>
        </div>
      )}
      <div className="row spread" style={{ marginTop: 2 }}>
        <div className="row">
          <Pad label="Rewind" onPress={() => { player.current?.seek(0); setPos(0); }}><Icon name="rew" /></Pad>
          <Pad label={playing ? 'Pause' : 'Play'} tone="light" disabled={!audio} onPress={() => { const p = player.current; if (!p) return; if (playing) { p.pause(); setPlaying(false); } else { p.play(); setPlaying(true); } }}><Icon name={playing ? 'pause' : 'play'} /></Pad>
        </div>
        <div className="row">
          <HoldButton label="Hold to export zip" ms={900} onConfirm={() => void doExport()}><Icon name="download" /></HoldButton>
          <span className="lbl" style={{ lineHeight: 1.3 }}>HOLD TO<br />EXPORT ZIP</span>
        </div>
      </div>
      <Footer session={session} canRecord />
      <div className="small" style={{ textAlign: 'center' }}>24-bit WAVs, one per source plus the mix. Each track's mic preset is applied on export.</div>
    </Shell>
  );
}
