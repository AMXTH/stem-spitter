import { resample } from '../dsp/resample';
import { stft, istft } from '../dsp/fft';
import type { Runner } from '../runner';

const SR = 44100, NFFT = 4096, HOP = 1024, F = 1024, T = 512;

/** Spleeter 2-stem: estimates vocal and accompaniment magnitudes, applies soft (Wiener-style) masks to the mix STFT. */
export async function splitVoiceInstrument(mix: Float32Array, sr: number, runVocals: Runner, runAccomp: Runner, onProgress?: (p: number) => void): Promise<{ vocals: Float32Array; accompaniment: Float32Array }> {
  const x = resample(mix, sr, SR), S = stft(x, NFFT, HOP), frames = S.re.length;
  const splits = Math.max(1, Math.ceil(frames / T)), size = splits * T * F;
  const mag = new Float32Array(2 * size);
  for (let t = 0; t < frames; t++) for (let f = 0; f < F; f++) {
    const m = Math.hypot(S.re[t][f], S.im[t][f]);
    mag[t * F + f] = m; mag[size + t * F + f] = m;
  }
  const dims = [2, splits, T, F];
  const v = (await runVocals({ x: { data: mag, dims } })).y.data; onProgress?.(0.45);
  const a = (await runAccomp({ x: { data: mag, dims } })).y.data; onProgress?.(0.9);
  const mk = (re: Float32Array[], im: Float32Array[], vocal: boolean) => {
    const R: Float32Array[] = [], I: Float32Array[] = [];
    for (let t = 0; t < frames; t++) {
      const r = new Float32Array(S.bins), i2 = new Float32Array(S.bins);
      let tail = 0;
      for (let f = 0; f < S.bins; f++) {
        let m: number;
        if (f < F) {
          const vv = v[t * F + f] ** 2 + v[size + t * F + f] ** 2, aa = a[t * F + f] ** 2 + a[size + t * F + f] ** 2;
          m = (vocal ? vv : aa) / (vv + aa + 1e-10);
          if (f >= F - 64) tail += m / 64;
        } else m = tail; // above ~11 kHz the model is blind: carry the top-band mask up
        r[f] = re[t][f] * m; i2[f] = im[t][f] * m;
      }
      R.push(r); I.push(i2);
    }
    return { re: R, im: I, bins: S.bins };
  };
  const back = (spec: ReturnType<typeof mk>) => {
    const y = resample(istft(spec, NFFT, HOP, x.length), SR, sr), out = new Float32Array(mix.length);
    out.set(y.subarray(0, mix.length));
    return out;
  };
  const res = { vocals: back(mk(S.re, S.im, true)), accompaniment: back(mk(S.re, S.im, false)) };
  onProgress?.(1);
  return res;
}
