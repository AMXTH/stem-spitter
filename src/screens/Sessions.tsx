import { useCallback, useEffect, useRef, useState } from 'react';
import { go } from '../router';
import { isSplitting, onSplitChange, startSplit } from '../sep/splitQueue';
import { deleteSession, listSessions, storageEstimate, type Session } from '../store/sessions';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, HoldButton, Lcd, Led, SkinPicker } from '../ui/hw/kit';

export interface SessionsDeps {
  list: () => Promise<Session[]>;
  remove: (id: string) => Promise<void>;
  estimate: () => Promise<{ usedMB: number; quotaMB: number }>;
  split: (id: string) => Promise<void>;
  isSplitting: (id: string) => boolean;
}
const DEFAULTS: SessionsDeps = { list: listSessions, remove: deleteSession, estimate: storageEstimate, split: (id) => startSplit(id), isSplitting };

const mmss = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const sizeMB = (s: Session) => Math.round((s.sizeBytes ?? s.durationSec * s.sampleRate * 4) / 1e6);

/** What a row offers, from its stored status. A 'recording' row here means the app was closed mid-take. */
function rowState(s: Session, running: boolean): { label: string; led: 'green' | 'amber' | 'red' | 'off'; resume: boolean; open: () => void } {
  const review = () => go({ name: 'review', id: s.id });
  switch (s.status) {
    case 'ready': return { label: 'READY', led: 'green', resume: false, open: review };
    case 'splitting': return running ? { label: `SPLITTING ${Math.round((s.splitProgress ?? 0) * 100)}%`, led: 'amber', resume: false, open: review } : { label: 'SPLIT PAUSED', led: 'amber', resume: true, open: review };
    case 'interrupted': case 'recording': return { label: 'CUT SHORT', led: 'red', resume: true, open: review };
    case 'error': return { label: 'SPLIT FAILED', led: 'red', resume: true, open: review };
    case 'calibrated': return { label: 'NOT RECORDED', led: 'off', resume: false, open: () => go({ name: 'record', id: s.id }) };
    default: return { label: 'NOT CALIBRATED', led: 'off', resume: false, open: () => go({ name: 'calibrate', id: s.id }) };
  }
}

export function Sessions({ deps = DEFAULTS }: { deps?: SessionsDeps }) {
  const [rows, setRows] = useState<Session[] | null>(null);
  const [store, setStore] = useState<{ usedMB: number; quotaMB: number } | null>(null);
  const refresh = useCallback(async () => {
    const [l, e] = await Promise.all([deps.list(), deps.estimate().catch(() => null)]);
    setRows(l); setStore(e);
  }, [deps]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => onSplitChange(() => { void refresh(); }), [refresh]);
  useEffect(() => {
    if (!rows?.some((r) => r.status === 'splitting' && deps.isSplitting(r.id))) return;
    const t = setInterval(() => { void refresh(); }, 1000);
    return () => clearInterval(t);
  }, [rows, deps, refresh]);

  const remove = async (id: string) => { setRows((r) => r?.filter((x) => x.id !== id) ?? null); await deps.remove(id); void refresh(); };
  const resume = (id: string) => { setRows((r) => r?.map((x) => (x.id === id ? { ...x, status: 'splitting' as const, splitProgress: 0 } : x)) ?? null); void deps.split(id).finally(() => { void refresh(); }); };
  const pct = store && store.quotaMB > 0 ? Math.min(100, (store.usedMB / store.quotaMB) * 100) : 0;

  return (
    <div className="screen">
      <SkinPicker />
      <Device>
        <div className="hdr"><span className="title">STEM SPITTER</span><span className="row small">{rows ? `${rows.length} SAVED` : ''} <Led on color="green" /></span></div>
        <Lcd className="gauge">
          <span className="lbl">STORAGE</span>
          <div className="bar" role="meter" aria-label="Storage used" aria-valuenow={store?.usedMB ?? 0} aria-valuemin={0} aria-valuemax={store?.quotaMB ?? 0}>
            <i style={{ width: `${pct}%`, background: pct > 85 ? 'linear-gradient(90deg,#e5493a,#f46a57)' : undefined }} />
          </div>
          <span className="small">{store ? `${Math.round(store.usedMB)} / ${Math.round(store.quotaMB)} MB` : '—'}</span>
        </Lcd>
        <Pad label="New session" tone="amber" className="bigpad" onPress={() => go({ name: 'setup' })}><span className="row" style={{ gap: 8 }}><Icon name="plus" /> NEW SESSION</span></Pad>
        {rows?.length === 0 && <div className="small" style={{ textAlign: 'center', padding: '18px 0' }}>No sessions yet. Tap New session to set up your lineup.</div>}
        {rows && rows.length > 0 && <Deck rows={rows} isSplitting={deps.isSplitting} onResume={resume} onRemove={(id) => void remove(id)} />}
        <div className="small" style={{ textAlign: 'center' }}>Swipe through your sessions. Tap a card to open it, hold the bin to delete. Sessions stay on this phone.</div>
      </Device>
    </div>
  );
}

/** Wallet-style cards that swipe left and right; cards off-centre lean back and shrink. */
function Deck({ rows, isSplitting: running, onResume, onRemove }: { rows: Session[]; isSplitting: (id: string) => boolean; onResume: (id: string) => void; onRemove: (id: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const layout = useCallback(() => {
    const el = track.current; if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best = 0, bestD = Infinity;
    Array.from(el.children).forEach((c, i) => {
      const card = c as HTMLElement, d = (card.offsetLeft + card.offsetWidth / 2 - mid) / card.offsetWidth;
      const a = Math.min(1.2, Math.abs(d));
      card.style.transform = `perspective(900px) translateZ(${-60 * a}px) rotateY(${-14 * Math.max(-1, Math.min(1, d))}deg) scale(${1 - 0.06 * a})`;
      card.style.opacity = String(1 - 0.35 * Math.min(1, a));
      if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = i; }
    });
    setAt(best);
  }, []);
  useEffect(() => { layout(); }, [rows, layout]);
  useEffect(() => { addEventListener('resize', layout); return () => removeEventListener('resize', layout); }, [layout]);
  const jump = (i: number) => { const el = track.current, c = el?.children[i] as HTMLElement | undefined; if (el && c) el.scrollTo({ left: c.offsetLeft - (el.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' }); };
  return (
    <div className="deckwrap">
      <div className="deck" ref={track} onScroll={layout} role="list" aria-label="Sessions">
        {rows.map((s) => {
          const st = rowState(s, running(s.id));
          const [c1, c2] = [s.sources[0]?.color ?? '#8f8c86', s.sources[1]?.color ?? s.sources[0]?.color ?? '#5d5a55'];
          return (
            <div key={s.id} className="card" role="listitem" data-testid={`row-${s.id}`} style={{ '--c1': c1, '--c2': c2 } as React.CSSProperties}>
              <button type="button" className="sopen" aria-label={`Open ${s.name}`} onClick={st.open}>
                <span className="row spread"><span className="chip" /><span className="lbl st">{st.led !== 'off' && <Led on color={st.led} pulse={st.label.startsWith('SPLITTING')} />} {st.label}</span></span>
                <span className="nm">{s.name}</span>
                <span className="meta">{date(s.createdAt)} · {mmss(s.durationSec)} · {sizeMB(s)} MB</span>
                <span className="row" style={{ gap: 6 }}>{s.sources.map((src) => <span key={src.id} className="dot" style={{ background: src.color }} title={src.name} />)}</span>
              </button>
              <div className="cardfoot">
                {st.resume ? <Pad label={`Resume split ${s.name}`} tone="amber" className="mini" onPress={() => onResume(s.id)}>SPLIT</Pad> : <span />}
                <HoldButton label={`Hold to delete ${s.name}`} ms={1000} tone="black" size={40} onConfirm={() => onRemove(s.id)}><Icon name="trash" size={18} /></HoldButton>
              </div>
            </div>
          );
        })}
      </div>
      {rows.length > 1 && (
        <div className="pager" aria-label={`Card ${at + 1} of ${rows.length}`}>
          {rows.map((s, i) => <button key={s.id} type="button" className={`pg ${i === at ? 'on' : ''}`} aria-label={`Show ${s.name}`} onClick={() => jump(i)} />)}
        </div>
      )}
    </div>
  );
}
