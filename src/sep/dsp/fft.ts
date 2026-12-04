/** In-place iterative radix-2 FFT. Length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

export type Spec = { re: Float32Array[]; im: Float32Array[]; bins: number };

export const hann = (n: number) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));

/** Centered STFT (zero-padded by nfft/2 at both ends), periodic Hann window. */
export function stft(x: Float32Array, nfft: number, hop: number): Spec {
  const w = hann(nfft), pad = nfft / 2, bins = nfft / 2 + 1;
  const frames = Math.floor((x.length + 2 * pad - nfft) / hop) + 1;
  const re: Float32Array[] = [], im: Float32Array[] = [];
  const fr = new Float64Array(nfft), fi = new Float64Array(nfft);
  for (let t = 0; t < frames; t++) {
    const start = t * hop - pad;
    for (let i = 0; i < nfft; i++) { const k = start + i; fr[i] = k >= 0 && k < x.length ? x[k] * w[i] : 0; fi[i] = 0; }
    fft(fr, fi);
    re.push(Float32Array.from(fr.subarray(0, bins))); im.push(Float32Array.from(fi.subarray(0, bins)));
  }
  return { re, im, bins };
}

export function istft(S: Spec, nfft: number, hop: number, length: number): Float32Array {
  const w = hann(nfft), pad = nfft / 2, total = (S.re.length - 1) * hop + nfft;
  const out = new Float64Array(total), norm = new Float64Array(total);
  const fr = new Float64Array(nfft), fi = new Float64Array(nfft);
  for (let t = 0; t < S.re.length; t++) {
    for (let k = 0; k < S.bins; k++) { fr[k] = S.re[t][k]; fi[k] = S.im[t][k]; }
    for (let k = S.bins; k < nfft; k++) { fr[k] = S.re[t][nfft - k]; fi[k] = -S.im[t][nfft - k]; }
    fft(fr, fi, true);
    const o = t * hop;
    for (let i = 0; i < nfft; i++) { out[o + i] += fr[i] * w[i]; norm[o + i] += w[i] * w[i]; }
  }
  const y = new Float32Array(length);
  for (let i = 0; i < length; i++) { const k = i + pad; y[i] = k < total && norm[k] > 1e-8 ? out[k] / norm[k] : 0; }
  return y;
}
