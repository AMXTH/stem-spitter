import { fft } from './fft';

export type Feats = { data: Float32Array; frames: number; dims: number };

const mel = (f: number) => 1127 * Math.log(1 + f / 700);
let bankCache: { lo: number; w: Float64Array }[] | null = null;

function melBank(nBins = 80, nfft = 512, sr = 16000, low = 20, high = 8000) {
  if (bankCache) return bankCache;
  const mlo = mel(low), mhi = mel(high), step = (mhi - mlo) / (nBins + 1), half = nfft / 2;
  bankCache = Array.from({ length: nBins }, (_, b) => {
    const l = mlo + b * step, c = l + step, r = c + step;
    const w = new Float64Array(half);
    for (let k = 0; k < half; k++) {
      const m = mel((k * sr) / nfft);
      w[k] = m > l && m < r ? (m <= c ? (m - l) / (c - l) : (r - m) / (r - c)) : 0;
    }
    return { lo: 0, w };
  });
  return bankCache;
}

/** Kaldi-style 80-dim log-mel filterbank at 16 kHz (25 ms / 10 ms, Povey window, preemph 0.97). */
export function fbank(x16k: Float32Array, opts: { cmn?: boolean } = {}): Feats {
  const N = 400, hop = 160, nfft = 512, dims = 80;
  const frames = x16k.length < N ? 0 : Math.floor((x16k.length - N) / hop) + 1;
  const data = new Float32Array(frames * dims), bank = melBank();
  const win = Float64Array.from({ length: N }, (_, i) => Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)), 0.85));
  const re = new Float64Array(nfft), im = new Float64Array(nfft), fr = new Float64Array(N);
  for (let t = 0; t < frames; t++) {
    let mean = 0;
    for (let i = 0; i < N; i++) { fr[i] = x16k[t * hop + i] * 32768; mean += fr[i]; }
    mean /= N;
    for (let i = 0; i < N; i++) fr[i] -= mean;
    for (let i = N - 1; i > 0; i--) fr[i] -= 0.97 * fr[i - 1];
    fr[0] -= 0.97 * fr[0];
    re.fill(0); im.fill(0);
    for (let i = 0; i < N; i++) re[i] = fr[i] * win[i];
    fft(re, im);
    for (let b = 0; b < dims; b++) {
      const w = bank[b].w; let e = 0;
      for (let k = 0; k < nfft / 2; k++) if (w[k]) e += w[k] * (re[k] * re[k] + im[k] * im[k]);
      data[t * dims + b] = Math.log(Math.max(e, 1.1920929e-7));
    }
  }
  if (opts.cmn !== false && frames) {
    for (let b = 0; b < dims; b++) {
      let m = 0;
      for (let t = 0; t < frames; t++) m += data[t * dims + b];
      m /= frames;
      for (let t = 0; t < frames; t++) data[t * dims + b] -= m;
    }
  }
  return { data, frames, dims };
}
