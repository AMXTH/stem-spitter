/** Mono PCM WAV. Samples are clamped to [-1, 1]. */
export function encodeWav(samples: Float32Array, sr: number, bits: 16 | 24 = 24): Uint8Array {
  const bps = bits / 8, dataLen = samples.length * bps, b = new Uint8Array(44 + dataLen), v = new DataView(b.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < 4; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + dataLen, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * bps, true); v.setUint16(32, bps, true); v.setUint16(34, bits, true);
  w(36, 'data'); v.setUint32(40, dataLen, true);
  const max = bits === 24 ? 0x7fffff : 0x7fff;
  for (let i = 0; i < samples.length; i++) {
    const c = Math.max(-1, Math.min(1, samples[i]));
    const q = c >= 1 ? max : c <= -1 ? -max - 1 : Math.round(c * max);
    const o = 44 + i * bps;
    if (bits === 24) { b[o] = q & 0xff; b[o + 1] = (q >> 8) & 0xff; b[o + 2] = (q >> 16) & 0xff; }
    else v.setInt16(o, q, true);
  }
  return b;
}
