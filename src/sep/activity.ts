/** Attack/release smoothing so the windows don't flicker. */
export function smooth(prev: number[], next: number[], attack = 0.5, release = 0.08): number[] {
  return next.map((n, i) => { const p = prev[i] ?? 0; return p + (n - p) * (n > p ? attack : release); });
}
