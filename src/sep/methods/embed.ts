import { fbank } from '../dsp/fbank';
import type { Runner } from '../runner';

export type Embedder = (x16k: Float32Array) => Promise<Float32Array>;

/** CAM++ speaker embedding, L2-normalised. Input: 16 kHz mono, at least 0.5 s. */
export function makeEmbedder(run: Runner): Embedder {
  return async (x16k) => {
    const f = fbank(x16k);
    const out = await run({ feats: { data: f.data, dims: [1, f.frames, 80] } });
    const e = out.embs.data;
    let n = 0;
    for (let i = 0; i < e.length; i++) n += e[i] * e[i];
    n = Math.sqrt(n) || 1;
    return Float32Array.from(e, (v) => v / n);
  };
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
