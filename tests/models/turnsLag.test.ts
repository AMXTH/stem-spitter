import { it } from 'vitest';
import { runner, readWav, MODELS, have, spill } from './helpers';
import { makeEmbedder } from '../../src/sep/methods/embed';
import { splitByTurns, profileFrom, type TurnOpts } from '../../src/sep/methods/turns';

it.skipIf(!have('wespeaker_en_voxceleb_CAM++.onnx'))('measure hand-over lag for turn settings', async () => {
  const emb = makeEmbedder(await runner('wespeaker_en_voxceleb_CAM++.onnx'));
  const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
  const s = (a: number, b: number) => x.slice(Math.round(a * sr), Math.round(b * sr));
  const profX = await profileFrom(s(7.5, 9.5), sr, emb), profY = await profileFrom(s(5, 7), sr, emb);
  // X Y X Y with 2 s turns, no pauses: 4 hand-overs
  const parts = [s(0, 2), s(3, 5), s(0.2, 2.2), s(5, 7)], mix = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0; const cuts: number[] = []; for (const p of parts) { mix.set(p, o); o += p.length; cuts.push(o / sr); }
  const isX = (t: number) => (t < cuts[0]) || (t >= cuts[1] && t < cuts[2]);
  const cfgs: [string, TurnOpts][] = [['now 1.5/0.25 smooth', {}], ['1.0/0.1', { win: 1.0, hop: 0.1 }], ['1.0/0.1 nosmooth', { win: 1.0, hop: 0.1, smooth: false }], ['0.75/0.1 nosmooth', { win: 0.75, hop: 0.1, smooth: false }], ['1.0/0.05 nosmooth t20', { win: 1.0, hop: 0.05, smooth: false, temp: 20 }]];
  for (const [name, c] of cfgs) {
    const [a, b] = await splitByTurns(mix, sr, [profX, profY], emb, undefined, c);
    console.log(`${name.padEnd(24)} X spill ${spill(a, mix, sr, isX).toFixed(2)} s   Y spill ${spill(b, mix, sr, (t) => !isX(t)).toFixed(2)} s   (4 cuts)`);
  }
}, 600_000);
