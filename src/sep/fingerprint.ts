import { profileFrom, weightsFrom } from './methods/turns';
import { cosine, type Embedder } from './methods/embed';
import { dbfs } from '../audio/levels';

export const QUIET_DB = -45;

/** Loudness of the take's active part: mean energy of its loudest 30% of 50 ms frames. */
export function activeDb(x: Float32Array, sr: number): number {
  const n = Math.round(sr * 0.05), es: number[] = [];
  for (let i = 0; i + n <= x.length; i += n) { let e = 0; for (let k = i; k < i + n; k++) e += x[k] * x[k]; es.push(e / n); }
  if (!es.length) return -Infinity;
  es.sort((a, b) => b - a);
  const top = es.slice(0, Math.max(1, Math.round(es.length * 0.3)));
  const m = top.reduce((a, b) => a + b, 0) / top.length;
  return m > 0 ? 10 * Math.log10(m) : -Infinity;
}

export async function learnProfile(take: Float32Array, sr: number, embed: Embedder): Promise<{ ok: true; profile: Float32Array } | { ok: false; reason: 'too-quiet' }> {
  if (activeDb(take, sr) < QUIET_DB) return { ok: false, reason: 'too-quiet' };
  return { ok: true, profile: await profileFrom(take, sr, embed) };
}

/** Activity 0..1 per source for one 16 kHz analysis window; zero when the window is under the gate floor. */
export async function matchFrame(win16k: Float32Array, profiles: Float32Array[], floorDb: number, embed: Embedder): Promise<number[]> {
  const level = dbfs(win16k);
  if (level < floorDb + 6) return profiles.map(() => 0);
  const e = await embed(win16k);
  const loud = Math.min(1, (level - floorDb - 6) / 24);
  return weightsFrom(profiles.map((p) => cosine(e, p))).map((w) => w * (0.4 + 0.6 * loud));
}
