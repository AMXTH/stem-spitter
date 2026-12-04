export function rms(x: Float32Array): number {
  if (!x.length) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

export function dbfs(x: Float32Array): number {
  const r = rms(x);
  return r === 0 ? -Infinity : 20 * Math.log10(r);
}
