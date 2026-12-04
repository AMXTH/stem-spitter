import { describe, it, expect } from 'vitest';
import { runner, readWav, MODELS, have } from './helpers';
import { splitVoiceInstrument } from '../../src/sep/methods/spleeter';

function corr(a: Float32Array, b: Float32Array) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return Math.abs(ab) / Math.sqrt(aa * bb || 1);
}

/** A plucked-string-ish instrument: decaying harmonic notes. */
function instrument(sr: number, n: number) {
  const y = new Float32Array(n), notes = [110, 146.8, 164.8, 196];
  for (let k = 0; k * sr * 0.5 < n; k++) {
    const f = notes[k % 4], a = Math.floor(k * sr * 0.5);
    for (let i = 0; a + i < n && i < sr; i++) {
      let s = 0;
      for (let h = 1; h <= 8; h++) s += Math.sin((2 * Math.PI * f * h * i) / sr) / h;
      y[a + i] += 0.25 * s * Math.exp(-i / (0.35 * sr));
    }
  }
  return y;
}

describe.skipIf(!have('vocals.int8.onnx') || !have('accompaniment.int8.onnx'))('splitVoiceInstrument (Spleeter 2-stem)', () => {
  it('sends the voice to vocals and the instrument to accompaniment', async () => {
    const voc = await runner('vocals.int8.onnx'), acc = await runner('accompaniment.int8.onnx');
    const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
    const V = x.slice(0, 4 * sr), I = instrument(sr, V.length);
    const mix = V.map((v, i) => v + I[i]);
    const { vocals, accompaniment } = await splitVoiceInstrument(mix, sr, voc, acc);
    expect(vocals.length).toBe(mix.length);
    expect(corr(vocals, V)).toBeGreaterThan(corr(vocals, I));
    expect(corr(accompaniment, I)).toBeGreaterThan(corr(accompaniment, V));
  });
});
