import { useRef, type ReactNode, type CSSProperties } from 'react';

export type IconName = 'pencil' | 'nail' | 'star' | 'x' | 'gear' | 'bug' | 'bulb' | 'question' | 'flag' | 'check' | 'send' | 'copy' | 'trash' | 'list' | 'eye' | 'plus' | 'redo' | 'play' | 'pause' | 'rew' | 'download' | 'chev';

const P: Record<IconName, string> = {
  pencil: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  nail: 'M12 3v4M8 7h8l-2 3v4l-2 7-2-7v-4z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  x: 'M6 6l12 12M18 6L6 18',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1',
  bug: 'M8 8h8v8a4 4 0 0 1-8 0zM12 8V5M4 12h4M16 12h4M5 7l3 2M19 7l-3 2M5 18l3-2M19 18l-3-2',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3 11v2h6v-2a6 6 0 0 0-3-11z',
  question: 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .9-1 1.6V15M12 19v.5',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  check: 'M5 12l5 5 9-10',
  send: 'M4 12l16-8-6 16-3-7z',
  copy: 'M8 8h11v11H8zM5 16V5h11',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  plus: 'M12 5v14M5 12h14',
  redo: 'M4 12a8 8 0 1 0 3-6.2M4 4v4h4',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  rew: 'M11 6l-7 6 7 6zM20 6l-7 6 7 6z',
  download: 'M12 3v12M7 10l5 5 5-5M5 20h14',
  chev: 'M7 10l5 5 5-5',
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

export function Body({ className = '', style, children, finish }: { className?: string; style?: CSSProperties; children: ReactNode; finish?: 'graphite' | 'skin' }) {
  return <div className={`hw-body ${finish === 'graphite' ? 'hw-graphite' : ''} ${className}`} style={style}>{children}</div>;
}

export type PadTone = 'red' | 'black' | 'grey' | 'amber' | 'light';

/** A rubber pad that acts on pointerdown and swallows the ghost click that follows. */
export function Pad({ label, tone = 'black', onPress, children, className = '', style, disabled }: { label: string; tone?: PadTone; onPress: () => void; children?: ReactNode; className?: string; style?: CSSProperties; disabled?: boolean }) {
  const fired = useRef(false);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      className={`hw-pad t-${tone} ${className}`}
      style={style}
      onPointerDown={(e) => { if (e.button !== 0 || disabled) return; fired.current = true; onPress(); }}
      onClick={(e) => { if (fired.current) { fired.current = false; e.preventDefault(); return; } onPress(); }}
    >
      {children}
    </button>
  );
}
