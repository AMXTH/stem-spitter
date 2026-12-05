import { go } from '../router';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, Knob, LatchKey, Lcd, Led, MeterWindow, SkinPicker, SlideSwitch } from '../ui/hw/kit';
import type { Session } from '../store/sessions';
import { gateDbLabel, gateLabel, useRecorder } from './useRecorder';
import { useSession } from './useSession';

const mmss = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function Record({ id }: { id?: string }) {
  const [session] = useSession(id);
  if (session === undefined) return <div className="screen"><Device><div className="title">RECORD</div><Lcd>LOADING…</Lcd></Device></div>;
  const learned = !!session && session.sources.length > 0 && session.sources.every((s) => s.profile);
  if (!session || !learned) return (
    <div className="screen"><Device>
      <div className="title">RECORD</div>
      <Lcd>{session ? 'CALIBRATE FIRST' : 'NO SUCH SESSION'}</Lcd>
      <Pad label={session ? 'Calibrate' : 'New session'} tone="light" onPress={() => go(session ? { name: 'calibrate', id: session.id } : { name: 'setup' })}>{session ? 'CALIBRATE' : 'NEW SESSION'}</Pad>
    </Device></div>
  );
  return <RecordLive session={session} />;
}

function RecordLive({ session }: { session: Session }) {
  const r = useRecorder(session);
  const n = session.sources.length;
  const toggle = async () => { const was = r.running; await r.toggle(); if (was) go({ name: 'review', id: session.id }); };
  return (
    <div className="screen">
      <SkinPicker />
      <Device>
        <div className="hdr"><span className="title">{session.name.toUpperCase()}</span><span className="row small">REC <Led on={r.running} color="red" pulse={r.running} /></span></div>
        <Lcd><span><span className="big">{mmss(r.elapsedSec)}</span>{!r.running && <span className="small" style={{ display: 'block', color: '#9fe0b0' }}>{session.durationSec > 0 ? 'READY · REC REPLACES THE LAST TAKE' : 'READY · SET UP, THEN TAP REC'}</span>}</span><span className="small" style={{ textAlign: 'right' }}>{n} / {n} LOCKED<br />48 kHz · {r.sizeMB < 10 ? r.sizeMB.toFixed(1) : Math.round(r.sizeMB)} MB</span></Lcd>
        <div className="wins">
          {session.sources.map((src, i) => {
            const a = r.activity[i] ?? 0;
            return <MeterWindow key={src.id} name={src.name} color={src.color} mode={r.viewMode} level={r.running ? (r.hist[i]?.at(-1) ?? 0) : 0} history={r.hist[i]} dim={a < 0.15} />;
          })}
        </div>
        <div className="row spread" style={{ padding: '0 4px' }}>
          <SlideSwitch left="METER" right="WAVE" label="Meter or wave" value={r.viewMode === 'meter' ? 'left' : 'right'} onChange={(v) => r.setViewMode(v === 'left' ? 'meter' : 'wave')} />
          <span className="small">{gateDbLabel(session.noiseFloorDb, r.gateOffset)}</span>
        </div>
        {r.storageFull && <div className="row warn" role="alert"><Led on color="red" /><span>Phone storage is full. Recording stopped; everything up to now is saved.</span></div>}
        {r.error && <div className="row warn" role="alert"><Led on color="red" /><span>{r.error}</span></div>}
        <div className="row spread" style={{ alignItems: 'flex-end', marginTop: 6 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, paddingLeft: 12, paddingTop: 18 }}>
            <Knob label="Gate" value={r.gateOffset} min={-5} max={5} center={0} onChange={(v) => void r.setGateOffset(v)} />
            <div className="row"><span className="lbl">− GATE +</span><Led on color="green" /><span className="lbl" style={{ color: '#9fe0b0' }}>{gateLabel(r.gateOffset)}</span></div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <LatchKey down={r.running} onToggle={toggle} />
            <span className="lbl">{r.running ? 'TAP TO STOP' : 'TAP TO REC'}</span>
          </div>
        </div>
        <div className="row spread">
          <Pad label="Sessions" disabled={r.running} onPress={() => go({ name: 'sessions' })}><Icon name="list" /></Pad>
          <span className="small">Clean tracks are ready a few seconds after you stop.</span>
        </div>
      </Device>
    </div>
  );
}
