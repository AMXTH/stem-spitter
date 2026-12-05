import { resample } from '../dsp/resample';
import { cosine, type Embedder } from './embed';

const WIN = 1.5, HOP = 0.25;
export type TurnOpts = { win?: number; hop?: number; smooth?: boolean; temp?: number };

/** A source's fingerprint: mean of 1.5 s window embeddings over the take, re-normalised. */
export async function profileFrom(take: Float32Array, sr: number, embed: Embedder): Promise<Float32Array> {
  const x = resample(take, sr, 16000), w = WIN * 16000, h = HOP * 2 * 16000;
  let acc: Float32Array | null = null;
  for (let t = 0; t + w <= Math.max(x.length, w); t += h) {
    const e = await embed(x.subarray(t, Math.min(x.length, t + w)));
    acc = acc ? acc.map((v, i) => v + e[i]) : e.slice();
    if (t + w >= x.length) break;
  }
  const n = Math.hypot(...acc!) || 1;
  return acc!.map((v) => v / n);
}

/** Soft weights per source from similarities (temperature-scaled softmax). */
export function weightsFrom(sims: number[], temp = 12): number[] {
  const m = Math.max(...sims), ex = sims.map((s) => Math.exp((s - m) * temp)), z = ex.reduce((a, b) => a + b, 0);
  return ex.map((e) => e / z);
}

/**
 * Turn-taking split: every 0.25 s, embed the surrounding 1.5 s and give that moment to the
 * source(s) it sounds like. Overlaps get shared, not separated. Output: one stem per profile, full rate.
 */
export async function splitByTurns(mix: Float32Array, sr: number, profiles: Float32Array[], embed: Embedder, onProgress?: (p: number) => void, opts: TurnOpts = {}): Promise<Float32Array[]> {
  const WIN_ = opts.win ?? WIN, HOP_ = opts.hop ?? HOP;
  const x = resample(mix, sr, 16000), w = Math.round(WIN_ * 16000), h = Math.round(HOP_ * 16000);
  const centers: number[] = [], weights: number[][] = [];
  const steps = Math.max(1, Math.ceil(x.length / h));
  for (let k = 0; k < steps; k++) {
    const c = k * h, a = Math.max(0, Math.min(c - w / 2, x.length - w)), seg = x.subarray(Math.max(0, a), Math.max(0, a) + w);
    let e = 0;
    for (let i = 0; i < seg.length; i++) e += seg[i] * seg[i];
    if (seg.length < Math.min(8000, w) || e / seg.length < 1e-7) weights.push(profiles.map(() => 1 / profiles.length));
    else {
      const emb = await embed(seg);
      weights.push(weightsFrom(profiles.map((p) => cosine(emb, p)), opts.temp));
    }
    centers.push(c / 16000);
    onProgress?.((k + 1) / steps);
  }
  // light smoothing over neighbouring hops
  const sm = weights.map((_, k) => profiles.map((__, j) => {
    let s = 0, n = 0;
    for (let d = opts.smooth === false ? 0 : -1; d <= (opts.smooth === false ? 0 : 1); d++) { const q = weights[k + d]; if (q) { s += q[j] * (d ? 0.5 : 1); n += d ? 0.5 : 1; } }
    return s / n;
  }));
  return profiles.map((_, j) => {
    const y = new Float32Array(mix.length);
    for (let i = 0; i < mix.length; i++) {
      const t = i / sr / HOP_, k = Math.min(sm.length - 1, Math.floor(t)), f = Math.min(1, t - k);
      const g = sm[k][j] * (1 - f) + (sm[Math.min(sm.length - 1, k + 1)][j]) * f;
      y[i] = mix[i] * g;
    }
    return y;
  });
}
