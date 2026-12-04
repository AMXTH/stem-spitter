import { useCallback, useEffect, useState } from 'react';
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
        <div className="list">
          {rows?.length === 0 && <div className="small" style={{ textAlign: 'center', padding: '18px 0' }}>No sessions yet. Tap New session to set up your lineup.</div>}
          {rows?.map((s) => {
            const st = rowState(s, deps.isSplitting(s.id));
            return (
              <div key={s.id} className="srow" data-testid={`row-${s.id}`}>
                <button type="button" className="sopen" aria-label={`Open ${s.name}`} onClick={st.open}>
                  <span className="nm">{s.name}</span>
                  <span className="small">{date(s.createdAt)} · {mmss(s.durationSec)} · {sizeMB(s)} MB</span>
                  <span className="row" style={{ gap: 6 }}>
                    {s.sources.map((src) => <span key={src.id} className="dot" style={{ background: src.color }} title={src.name} />)}
                    <span className="lbl st">{st.led !== 'off' && <Led on color={st.led} pulse={st.label.startsWith('SPLITTING')} />} {st.label}</span>
                  </span>
                </button>
                <div className="row" style={{ gap: 8 }}>
                  {st.resume && <Pad label={`Resume split ${s.name}`} tone="amber" className="mini" onPress={() => resume(s.id)}>SPLIT</Pad>}
                  <HoldButton label={`Hold to delete ${s.name}`} ms={1000} tone="black" size={40} onConfirm={() => void remove(s.id)}><Icon name="trash" size={18} /></HoldButton>
                </div>
              </div>
            );
          })}
        </div>
        <div className="small" style={{ textAlign: 'center' }}>Hold the bin to delete a session. Sessions stay on this phone.</div>
      </Device>
    </div>
  );
}
