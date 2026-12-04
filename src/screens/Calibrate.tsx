import { useEffect, useRef, useState } from 'react';
import { go } from '../router';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, Lcd, Led, MeterWindow, SkinPicker } from '../ui/hw/kit';
import { useCalibration } from './useCalibration';
import { warmModels } from '../sep/workerClient';
import { useSession } from './useSession';
import { TAKE_SEC, ROOM_SEC, CUE_SEC } from './useCalibration';

const HIST = 40;

export function Calibrate({ id }: { id?: string }) {
  const [session] = useSession(id);
  if (session === undefined) return <div className="screen"><Device><div className="title">CALIBRATE</div><Lcd>LOADING…</Lcd></Device></div>;
  if (session === null) return (
    <div className="screen"><Device>
      <div className="title">CALIBRATE</div>
      <Lcd>NO SUCH SESSION</Lcd>
      <Pad label="New session" tone="light" onPress={() => go({ name: 'setup' })}>NEW SESSION</Pad>
    </Device></div>
  );
  return <CalibrateLive session={session} />;
}

function CalibrateLive({ session }: { session: NonNullable<ReturnType<typeof useSession>[0]> }) {
  const cal = useCalibration(session);
  const s = cal.state;
  const [hist, setHist] = useState<number[]>(() => Array(HIST).fill(0));
  const [started, setStarted] = useState(false);
  const last = useRef<number | null>(null);
  const [models, setModels] = useState(0);
  // Fetch the models while the room and first cue run; they are cached after the first time.
  useEffect(() => { let live = true; warmModels((p) => { if (live) setModels(p); }).then(() => live && setModels(1), () => {}); return () => { live = false; }; }, []);
  useEffect(() => { if (s) setHist((h) => [...h.slice(1), Math.min(1, s.level * 4)]); }, [s?.level]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = session.sources.length;
  const cur = typeof s?.step === 'number' ? s.step : null;
  if (cur !== null) last.current = cur;
  const phase = s?.phase ?? 'idle';
  const listening = phase === 'take' || phase === 'cue';
  const total = phase === 'cue' ? CUE_SEC : s?.step === 'room' ? ROOM_SEC : TAKE_SEC;
  const frac = listening ? 1 - (s!.secondsLeft / total) : s?.step === 'done' ? 1 : 0;
  const ringColor = cur !== null ? session.sources[cur].color : '#9fe0b0';

  let line: React.ReactNode = 'TAP START · ROOM GOES QUIET FIRST';
  if (s?.error === 'mic-blocked') line = 'MIC BLOCKED';
  else if (s?.error === 'models') line = 'NO CONNECTION — VOICE MODELS DID NOT LOAD';
  else if (s?.error) line = 'MIC ERROR';
  else if (s?.step === 'room' && listening) line = phase === 'cue' ? 'ROOM — GET QUIET' : 'ROOM — STAY QUIET';
  else if (cur !== null && s?.failed === cur) line = <span><b style={{ color: session.sources[cur].color }}>{session.sources[cur].name}</b> — TOO QUIET, REDO</span>;
  else if (cur !== null && phase === 'learning') line = <span>LEARNING <b style={{ color: session.sources[cur].color }}>{session.sources[cur].name}</b>…{models < 1 ? ` MODELS ${Math.round(models * 100)}%` : ''}</span>;
  else if (cur !== null) line = <span>{cur + 1} / {n} · <b style={{ color: session.sources[cur].color }}>{session.sources[cur].name}</b> — {phase === 'cue' ? 'GET READY' : session.sources[cur].kind === 'voice' ? 'SPEAK ALONE' : 'PLAY ALONE'}</span>;
  else if (s?.step === 'done') line = 'LINEUP LEARNED';

  const redoTarget = s?.failed ?? last.current;
  const canRedo = redoTarget !== null && (phase === 'idle') && started;
  const lock = async () => { await cal.saved(); go({ name: 'record', id: session.id }); };

  return (
    <div className="screen">
      <SkinPicker />
      <Device>
        <div className="hdr"><span className="title">CALIBRATE</span><span className="row small">LINEUP <Led on={cal.ready} color={cal.ready ? 'green' : 'amber'} /></span></div>
        <Lcd><span>{line}</span><span className="big" style={{ fontSize: 26 }}>0:{String(listening ? s!.secondsLeft : 0).padStart(2, '0')}</span></Lcd>
        <div className="wins">
          {session.sources.map((src, i) => {
            const st = s?.failed === i ? 'failed' : s?.learned[i] ? 'learned' : cur === i && phase === 'take' ? 'listening' : 'off';
            return (
              <button key={src.id} type="button" className="winbtn" aria-label={`Redo ${src.name}`} disabled={!(phase === 'idle' && started)} onClick={() => cal.redo(i)}>
                <MeterWindow name={`${src.name} · ${src.kind === 'voice' ? 'VOICE' : 'INSTR'}`} color={src.color} mode="wave" level={0}
                  history={st === 'listening' ? hist : st === 'learned' ? hist.map(() => 0.05) : undefined}
                  dim={st === 'learned' || st === 'failed'} state={st} />
              </button>
            );
          })}
        </div>
        <div className="plate leds" style={{ gridTemplateColumns: `repeat(${n},1fr)` }}>
          {session.sources.map((src, i) => {
            const st = s?.failed === i ? 'FAILED' : s?.learned[i] ? 'LEARNED' : cur === i && listening ? 'LISTENING' : 'NEXT';
            return <div key={src.id}><Led on={st !== 'NEXT'} color={st === 'LEARNED' ? 'green' : st === 'FAILED' ? 'red' : 'amber'} pulse={st === 'LISTENING'} /><div className="lbl">{st}</div></div>;
          })}
        </div>
        {s?.error === 'mic-blocked' && <div className="row warn" role="alert"><Led on color="red" /><span>Mic blocked: allow it in Chrome site settings, then tap Start.</span></div>}
        <div className="row spread" style={{ marginTop: 4 }}>
          <Pad label="Redo" disabled={!canRedo} onPress={() => { if (redoTarget !== null) void cal.redo(redoTarget); }}><Icon name="redo" /></Pad>
          {!started || (s?.error && s.error !== 'models') ? (
            <Pad label="Start calibration" tone="amber" className="ringpad" onPress={() => { setStarted(true); void cal.start(); }}>START</Pad>
          ) : (
            <div className="ring" aria-hidden="true">
              <svg viewBox="0 0 60 60" width="60" height="60">
                <circle cx="30" cy="30" r="25" fill="none" stroke="#0b0c0d" strokeWidth="6" />
                <circle cx="30" cy="30" r="25" fill="none" stroke={ringColor} strokeWidth="6" strokeDasharray="157" strokeDashoffset={157 * (1 - frac)} transform="rotate(-90 30 30)" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 4px ${ringColor})`, transition: 'stroke-dashoffset .1s linear' }} />
                <text x="30" y="35" textAnchor="middle" fontFamily="Archivo" fontWeight="700" fontSize="14" fill="currentColor">{listening ? s!.secondsLeft : s?.step === 'done' ? '✓' : '…'}</text>
              </svg>
            </div>
          )}
          <Pad label="Lock and record" tone="light" disabled={!cal.ready} onPress={lock}>LOCK &amp; REC</Pad>
        </div>
        <div className="small" style={{ textAlign: 'center' }}>Each source plays alone for ~7 s. Tap a window to redo it. The lineup locks when every light is green.</div>
      </Device>
    </div>
  );
}
