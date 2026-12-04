import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useSkin } from '../../store/skin';
import { SKINS, skinParts, skinVars } from '../skins';
import { Icon } from './basic';

export function Led({ on, color = 'amber', pulse }: { on?: boolean; color?: 'amber' | 'red' | 'green' | 'white'; pulse?: boolean }) {
  return <span className={`led ${on ? `on c-${color}` : ''} ${pulse && on ? 'pulse' : ''}`} aria-hidden="true" />;
}

export function Lcd({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return <div className={`scr lcd ${className}`} style={style}>{children}</div>;
}

/** Device body that follows the current skin (brushed metal on cream). */
export function Device({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const { skinId, flipped } = useSkin();
  return <div className={`hw-body device ${skinParts(skinId, flipped).brushed ? 'brushed' : ''} ${className}`} style={style}>{children}</div>;
}

/** Applies the current skin's CSS variables to the page. */
export function useSkinVars() {
  const { skinId, flipped } = useSkin();
  useEffect(() => {
    const v = skinVars(skinId, flipped), r = document.documentElement;
    for (const [k, x] of Object.entries(v)) r.style.setProperty(k, x);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', skinParts(skinId, flipped).bg);
  }, [skinId, flipped]);
}

export type MeterMode = 'meter' | 'wave';

/** One backlit source window: VU needle or scrolling waveform, lit in the source colour when active. */
export function MeterWindow({ color, name, mode, level, history, dim, state }: { color: string; name: string; mode: MeterMode; level: number; history?: number[]; dim?: boolean; state?: 'learned' | 'listening' | 'off' | 'failed' }) {
  const off = state === 'off';
  const ang = -45 + Math.max(0, Math.min(1, level)) * 90;
  const h = history ?? [];
  return (
    <div className={`win ${dim ? 'dim' : off || state === 'failed' ? '' : 'glow'} ${off ? 'off' : ''} ${state === 'failed' ? 'failed' : ''}`} style={{ '--c': color } as CSSProperties}>
      <div className="face" />
      {!off && mode === 'meter' && (
        <svg viewBox="0 0 152 110" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          {Array.from({ length: 11 }, (_, k) => { const a = ((-45 + k * 9) * Math.PI) / 180, R = 82, r2 = R - (k % 5 ? 6 : 10); return <line key={k} x1={76 + R * Math.sin(a)} y1={112 - R * Math.cos(a)} x2={76 + r2 * Math.sin(a)} y2={112 - r2 * Math.cos(a)} stroke={k > 7 ? '#b3261e' : '#16110a'} strokeWidth="1.3" />; })}
          <path d={`M${76 + 82 * Math.sin(-0.785)} ${112 - 82 * Math.cos(-0.785)} A82 82 0 0 1 ${76 + 82 * Math.sin(0.785)} ${112 - 82 * Math.cos(0.785)}`} fill="none" stroke="#16110a" />
          <text x="76" y="62" textAnchor="middle" fontFamily="Archivo" fontWeight="700" fontSize="10" fill="#16110a">VU</text>
          <line className="needle" x1="76" y1="112" x2={76 + 84 * Math.sin((ang * Math.PI) / 180)} y2={112 - 84 * Math.cos((ang * Math.PI) / 180)} stroke="#16110a" strokeWidth="1.6" />
        </svg>
      )}
      {!off && mode === 'wave' && (
        <svg viewBox="0 0 152 110" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2="152" y1="49" y2="49" stroke="rgba(20,14,4,.35)" />
          <path d={h.map((v, i) => { const x = 4 + (i * 144) / Math.max(1, h.length - 1), y = Math.max(0.8, v * 44); return `M${x.toFixed(1)} ${(49 - y).toFixed(1)}V${(49 + y).toFixed(1)}`; }).join('')} stroke="#16110a" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
      <span className="nm">{name}</span>
      <span className="wled"><Led on={state === 'learned' || (!dim && !off && state !== 'failed')} color={state === 'learned' ? 'green' : state === 'failed' ? 'red' : 'amber'} pulse={state === 'listening'} /></span>
    </div>
  );
}

/** Knurled silver knob with detents: drag up/down or around, or use arrow keys. */
export function Knob({ label, value, min, max, onChange, size = 92, center }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; size?: number; center?: number }) {
  const drag = useRef<{ y: number; v: number } | null>(null);
  const span = max - min, ang = -135 + ((value - min) / span) * 270;
  const set = (v: number) => { const c = Math.max(min, Math.min(max, Math.round(v))); if (c !== value) { onChange(c); try { navigator.vibrate?.(c === center ? 18 : 6); } catch { /* no haptics */ } } };
  return (
    <div
      className="knob" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      style={{ width: size, height: size }}
      onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { y: e.clientY, v: value }; }}
      onPointerMove={(e) => { if (drag.current) set(drag.current.v + (drag.current.y - e.clientY) / 14); }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(value + 1); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(value - 1); }
      }}
    >
      <svg className="scale" viewBox="0 0 136 136" aria-hidden="true">
        {Array.from({ length: span + 1 }, (_, k) => { const a = ((-135 + (k / span) * 270) * Math.PI) / 180, isC = min + k === center; return <line key={k} x1={68 + 60 * Math.sin(a)} y1={68 - 60 * Math.cos(a)} x2={68 + (isC ? 52 : 55) * Math.sin(a)} y2={68 - (isC ? 52 : 55) * Math.cos(a)} stroke={isC ? '#9fe0b0' : 'currentColor'} strokeOpacity={isC ? 1 : 0.55} strokeWidth={isC ? 2.4 : 1.4} />; })}
      </svg>
      <i style={{ transform: `rotate(${ang}deg)` }} />
    </div>
  );
}

/** Press and hold until the ring fills; release early to cancel. */
export function HoldButton({ label, ms = 1200, onConfirm, children, tone = 'red', size = 56 }: { label: string; ms?: number; onConfirm: () => void; children?: ReactNode; tone?: 'red' | 'black'; size?: number }) {
  const [p, setP] = useState(0);
  const t = useRef<{ start: number; id: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const stop = () => { if (t.current) { cancelAnimationFrame(t.current.id); clearTimeout(t.current.timer); t.current = null; } setP(0); };
  const start = () => {
    stop();
    const s = performance.now();
    const tick = () => { if (!t.current) return; setP(Math.min(1, (performance.now() - s) / ms)); t.current.id = requestAnimationFrame(tick); };
    t.current = { start: s, id: requestAnimationFrame(tick), timer: setTimeout(() => { stop(); onConfirm(); }, ms) };
  };
  useEffect(() => stop, []);
  const C = 2 * Math.PI * 30;
  return (
    <div className="hold" style={{ width: size + 12, height: size + 12 }}>
      <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="none" stroke="#0b0c0d" strokeWidth="4" /><circle cx="32" cy="32" r="30" fill="none" stroke="#9fe0b0" strokeWidth="4" strokeDasharray={C} strokeDashoffset={C * (1 - p)} transform="rotate(-90 32 32)" /></svg>
      <button type="button" aria-label={label} className={`hw-pad t-${tone}`} style={{ width: size, height: size, borderRadius: '50%', padding: 0 }}
        onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) start(); }} onKeyUp={stop}>
        {children}
      </button>
    </div>
  );
}

/** Tall latching key: stays down while running. */
export function LatchKey({ down, onToggle, label = 'REC', led = true }: { down: boolean; onToggle: () => void; label?: string; led?: boolean }) {
  return (
    <div className="bay">
      <button type="button" className={`key ${down ? 'down' : ''}`} aria-pressed={down} aria-label={down ? 'Stop recording' : 'Start recording'} onClick={onToggle}>
        {led && <Led on={down} color="red" />}<span>{label}</span>
      </button>
    </div>
  );
}

export function SlideSwitch<L extends string, R extends string>({ left, right, value, onChange, label }: { left: L; right: R; value: 'left' | 'right'; onChange: (v: 'left' | 'right') => void; label?: string }) {
  return (
    <div className="sw">
      <span className={value === 'left' ? 'on' : ''}>{left}</span>
      <button type="button" role="switch" aria-checked={value === 'right'} aria-label={label ?? `${left} or ${right}`} className="track" onClick={() => onChange(value === 'left' ? 'right' : 'left')}>
        <b style={value === 'right' ? { right: 4 } : { left: 4 }} />
      </button>
      <span className={value === 'right' ? 'on' : ''}>{right}</span>
    </div>
  );
}

/** Collapsed: the current skin's split dot + FLIP. Tap the dot to pick another skin. */
export function SkinPicker() {
  const { skinId, flipped, setSkin, flip } = useSkin();
  const [open, setOpen] = useState(false);
  const cur = SKINS.find((s) => s.id === skinId)!;
  const shown = open ? SKINS : [cur];
  const { body } = skinParts(skinId, flipped);
  return (
    <div className={`skinbar ${open ? 'open' : ''}`} role="radiogroup" aria-label="Skin">
      <div className="sws">
        {shown.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === skinId} aria-label={`Skin: ${s.name}`}
            className={`swt ${s.id === skinId ? 'on' : ''}`} style={{ '--x': s.a, '--y': s.b } as CSSProperties}
            onClick={() => { if (!open) setOpen(true); else { setSkin(s.id); setOpen(false); } }}>
            {!open && s.id === skinId && <span className="chev"><Icon name="chev" size={12} /></span>}
          </button>
        ))}
      </div>
      <div className="flip">
        <span>FLIP</span>
        <button type="button" role="switch" aria-checked={flipped} aria-label="Flip colours" className="track" onClick={flip}>
          <b style={{ ...(flipped ? { right: 4 } : { left: 4 }), background: `linear-gradient(170deg, color-mix(in srgb, ${skinParts(skinId, !flipped).body} 80%, #fff), ${skinParts(skinId, !flipped).body})` }} />
        </button>
      </div>
      <span hidden>{body}</span>
    </div>
  );
}
