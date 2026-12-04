import { useEffect, useState } from 'react';
import { SOURCE_COLORS } from '../audio/types';
import { Icon, Pad } from '../ui/hw/basic';
import { Device, HoldButton, Knob, LatchKey, Lcd, Led, MeterWindow, SkinPicker, SlideSwitch, type MeterMode } from '../ui/hw/kit';

const NAMES = ['JAY', 'MIA', 'DRUMS', 'GUITAR'];

/** Every hardware part on one page, live, for checking skins and lighting. */
export function Gallery() {
  const [mode, setMode] = useState<MeterMode>('wave');
  const [gate, setGate] = useState(1);
  const [rec, setRec] = useState(false);
  const [t, setT] = useState(0);
  const [held, setHeld] = useState(0);
  useEffect(() => { const id = setInterval(() => setT((x) => x + 1), 80); return () => clearInterval(id); }, []);
  const lvl = (i: number, k = t) => Math.abs(Math.sin(k * 0.13 * (i + 1) + i) * Math.sin(k * 0.05 + i * 2)) * (i === 0 ? 0.15 : 1);
  return (
    <div className="device-page" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SkinPicker />
      <Device>
        <div className="hdr"><span className="title">GALLERY</span><span className="row small">REC <Led on={rec} color="red" /></span></div>
        <Lcd><span className="big">03:42</span><span className="small" style={{ textAlign: 'right' }}>4 / 4 LOCKED<br />48 kHz · 52 MB</span></Lcd>
        <div className="wins">
          {NAMES.map((n, i) => (
            <MeterWindow key={n} name={n} color={SOURCE_COLORS[i]} mode={mode} level={lvl(i)} dim={lvl(i) < 0.2}
              history={Array.from({ length: 40 }, (_, k) => lvl(i, t - 40 + k))} />
          ))}
        </div>
        <div className="row spread" style={{ padding: '0 4px' }}>
          <SlideSwitch left="METER" right="WAVE" label="Meter or wave" value={mode === 'meter' ? 'left' : 'right'} onChange={(v) => setMode(v === 'left' ? 'meter' : 'wave')} />
          <span className="small">gate {gate === 0 ? 'AUTO' : `AUTO ${gate > 0 ? '+' : ''}${gate}`}</span>
        </div>
        <div className="row spread" style={{ alignItems: 'flex-end', marginTop: 6 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, paddingLeft: 12, paddingTop: 18 }}>
            <Knob label="Gate" value={gate} min={-5} max={5} center={0} onChange={setGate} />
            <div className="row"><span className="lbl">− GATE +</span><Led on color="green" /></div>
          </div>
          <LatchKey down={rec} onToggle={() => setRec((r) => !r)} />
        </div>
        <div className="row spread">
          <Pad label="Redo" onPress={() => setT(0)}><Icon name="redo" /></Pad>
          <HoldButton label="Hold to delete" onConfirm={() => setHeld((h) => h + 1)}><Icon name="trash" /></HoldButton>
          <span className="small">held {held}×</span>
        </div>
        <div className="wins">
          <MeterWindow name="LEARNED" color={SOURCE_COLORS[0]} mode="meter" level={0.4} state="learned" />
          <MeterWindow name="OFF" color={SOURCE_COLORS[3]} mode="meter" level={0} state="off" />
        </div>
      </Device>
    </div>
  );
}
