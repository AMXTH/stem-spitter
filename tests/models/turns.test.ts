import { describe, it, expect } from 'vitest';
import { runner, readWav, MODELS, have } from './helpers';
import { makeEmbedder } from '../../src/sep/methods/embed';
import { splitByTurns, profileFrom } from '../../src/sep/methods/turns';

const energy = (x: Float32Array, a: number, b: number) => { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return e; };

describe.skipIf(!have('wespeaker_en_voxceleb_CAM++.onnx'))('splitByTurns (CAM++)', () => {
  it('routes each speaker turn to that speaker’s stem', async () => {
    const emb = makeEmbedder(await runner('wespeaker_en_voxceleb_CAM++.onnx'));
    const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
    const s = (a: number, b: number) => x.subarray(Math.round(a * sr), Math.round(b * sr));
    // speaker X talks 0–2.2 s and 7.5–9.5 s; speaker Y 3–7 s (from an embedding scan of the file)
    const profX = await profileFrom(s(7.5, 9.5), sr, emb);
    const profY = await profileFrom(s(5, 7), sr, emb);
    const turnX = s(0, 2.2), turnY = s(3, 5);
    const mix = new Float32Array(turnX.length + turnY.length);
    mix.set(turnX, 0); mix.set(turnY, turnX.length);
    const [stemX, stemY] = await splitByTurns(mix, sr, [profX, profY], emb);
    const cut = turnX.length;
    expect(stemX.length).toBe(mix.length);
    expect(energy(stemX, 0, cut) / energy(stemX, 0, mix.length)).toBeGreaterThan(0.8);
    expect(energy(stemY, cut, mix.length) / energy(stemY, 0, mix.length)).toBeGreaterThan(0.8);
  });
});
