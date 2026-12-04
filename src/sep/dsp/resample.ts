/** Windowed-sinc resampler (16 zero crossings, Blackman window). */
export function resample(x: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return x.slice();
  const ratio = to / from, n = Math.round(x.length * ratio), y = new Float32Array(n);
  const cutoff = Math.min(1, ratio), zc = 16, half = Math.ceil(zc / cutoff);
  for (let i = 0; i < n; i++) {
    const c = i / ratio, c0 = Math.floor(c);
    let acc = 0, wsum = 0;
    for (let k = c0 - half + 1; k <= c0 + half; k++) {
      const d = (c - k) * cutoff;
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * d) / (Math.PI * d);
      const wpos = (c - k) / (half + 1);
      const win = Math.abs(wpos) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * wpos) + 0.08 * Math.cos(2 * Math.PI * wpos);
      const h = sinc * win;
      wsum += h;
      if (k >= 0 && k < x.length) acc += x[k] * h;
    }
    y[i] = wsum ? acc / wsum : 0;
  }
  return y;
}
