export type SkinId = 'cream' | 'redgreen' | 'blueorange' | 'violetyellow';
export type Skin = { id: SkinId; name: string; a: string; b: string; aBrushed?: boolean };

export const SKINS: Skin[] = [
  { id: 'cream', name: 'Cream / Black', a: '#E7E2D7', b: '#2A2D30', aBrushed: true },
  { id: 'redgreen', name: 'Red / Green', a: '#CF3A3C', b: '#2F9A5C' },
  { id: 'blueorange', name: 'Blue / Orange', a: '#2F63C9', b: '#EC7A2C' },
  { id: 'violetyellow', name: 'Violet / Yellow', a: '#6A4BC4', b: '#F2C230' },
];
/** Cream's background is a light warm grey, its flip side charcoal. */
const BG: Partial<Record<SkinId, { a: string; b: string }>> = { cream: { a: '#D3CDC0', b: '#1C1D1F' } };

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export function luminance(h: string): number {
  const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(x: string, y: string): number {
  const a = luminance(x), b = luminance(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
const LIGHT = '#FBF7F0', DARK = '#1E1A14';
const inkFor = (bg: string) => (contrast(LIGHT, bg) >= contrast(DARK, bg) ? LIGHT : DARK);

export function skinParts(id: SkinId, flipped: boolean) {
  const s = SKINS.find((k) => k.id === id) ?? SKINS[0];
  const body = flipped ? s.b : s.a;
  const bg = BG[id] ? (flipped ? BG[id]!.b : BG[id]!.a) : flipped ? s.a : s.b;
  return { body, bg, brushed: !!s.aBrushed && !flipped };
}

export function skinVars(id: SkinId, flipped: boolean): Record<string, string> {
  const { body, bg } = skinParts(id, flipped);
  const bink = inkFor(body), lightBody = bink === DARK, tink = inkFor(bg);
  return {
    '--b': body,
    '--tbl': `color-mix(in srgb, ${bg} 86%, #000)`,
    '--bink': bink,
    '--bmute': lightBody ? 'rgba(30,26,20,.62)' : 'rgba(251,247,240,.68)',
    '--tink': tink,
    '--tmute': tink === DARK ? 'rgba(0,0,0,.55)' : 'rgba(255,255,255,.7)',
    '--edge': lightBody ? '.6' : '.3',
    '--bloom': lightBody ? '.28' : '.16',
  };
}
