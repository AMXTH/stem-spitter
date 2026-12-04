import { resample } from '../dsp/resample';
import type { Runner } from '../runner';
import { cosine, type Embedder } from './embed';

const SR = 8000, CHUNK = 6 * SR, OVER = 1 * SR;

function dot(a: Float32Array, b: Float32Array) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

/** Two-speaker separation (SepFormer, 8 kHz): chunked, stitched by overlap correlation, labelled by profile. */
export async function splitTwoVoices(mix: Float32Array, sr: number, profiles: [Float32Array, Float32Array] | Float32Array[], run: Runner, embed: Embedder, onProgress?: (p: number) => void): Promise<Float32Array[]> {
  const x = resample(mix, sr, SR), out = [new Float32Array(x.length), new Float32Array(x.length)];
  const step = CHUNK - OVER, n = Math.max(1, Math.ceil((x.length - OVER) / step));
  for (let c = 0; c < n; c++) {
    const a = c * step, b = Math.min(x.length, a + CHUNK), seg = x.slice(a, b);
    const r = await run({ mixture: { data: seg, dims: [1, seg.length] } });
    const y = r.separated.data, L = seg.length;
    let s0 = y.subarray(0, L), s1 = y.subarray(L, 2 * L);
    if (c > 0) {
      const ov = Math.min(OVER, L);
      const keep = dot(s0.subarray(0, ov), out[0].subarray(a, a + ov)) + dot(s1.subarray(0, ov), out[1].subarray(a, a + ov));
      const swap = dot(s1.subarray(0, ov), out[0].subarray(a, a + ov)) + dot(s0.subarray(0, ov), out[1].subarray(a, a + ov));
      if (swap > keep) [s0, s1] = [s1, s0];
    }
    const ov = c > 0 ? Math.min(OVER, L) : 0;
    for (let i = 0; i < L; i++) {
      const f = i < ov ? i / ov : 1;
      out[0][a + i] = out[0][a + i] * (1 - f) + s0[i] * f;
      out[1][a + i] = out[1][a + i] * (1 - f) + s1[i] * f;
    }
    onProgress?.((c + 1) / n);
  }
  const [e0, e1] = await Promise.all(out.map((o) => embed(resample(o, SR, 16000))));
  const keep = cosine(e0, profiles[0]) + cosine(e1, profiles[1]), swap = cosine(e1, profiles[0]) + cosine(e0, profiles[1]);
  const ordered = swap > keep ? [out[1], out[0]] : out;
  return ordered.map((o) => {
    const up = resample(o, SR, sr), y = new Float32Array(mix.length);
    y.set(up.subarray(0, mix.length));
    return y;
  });
}
