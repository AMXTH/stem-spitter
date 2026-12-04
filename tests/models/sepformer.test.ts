import { describe, it, expect } from 'vitest';
import { runner, readWav, MODELS, have } from './helpers';
import { makeEmbedder } from '../../src/sep/methods/embed';
import { profileFrom } from '../../src/sep/methods/turns';
import { splitTwoVoices } from '../../src/sep/methods/sepformer';
import { resample } from '../../src/sep/dsp/resample';

function corr(a: Float32Array, b: Float32Array) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return Math.abs(ab) / Math.sqrt(aa * bb || 1);
}

describe.skipIf(!have('conv_tasnet_libri2mix_int8.onnx') || !have('wespeaker_en_voxceleb_CAM++.onnx'))('splitTwoVoices (SepFormer 8 kHz)', () => {
  it('pulls two overlapping speakers apart and labels them by profile', async () => {
    const emb = makeEmbedder(await runner('wespeaker_en_voxceleb_CAM++.onnx'));
    const sep = await runner('conv_tasnet_libri2mix_int8.onnx');
    const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
    const s = (a: number, b: number) => x.slice(Math.round(a * sr), Math.round(b * sr));
    const profX = await profileFrom(s(7.5, 9.5), sr, emb), profY = await profileFrom(s(5, 7), sr, emb);
    const X = s(0, 2.2), Y = s(3, 5.2);
    const mix = X.map((v, i) => v + Y[i]);
    const [outX, outY] = await splitTwoVoices(mix, sr, [profX, profY], sep, emb);
    expect(outX.length).toBe(mix.length);
    const d = (z: Float32Array) => resample(z, sr, 8000);
    expect(corr(d(outX), d(X))).toBeGreaterThan(corr(d(outX), d(Y)) + 0.3);
    expect(corr(d(outY), d(Y))).toBeGreaterThan(corr(d(outY), d(X)) + 0.3);
  });
});
