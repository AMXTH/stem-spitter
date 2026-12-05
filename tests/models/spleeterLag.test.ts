import { it } from 'vitest';
import { runner, readWav, MODELS, have, spill } from './helpers';
import { splitVoiceInstrument } from '../../src/sep/methods/spleeter';

/** Karplus-Strong plucked strings: a stand-in guitar. */
function guitar(sec: number, sr: number): Float32Array {
  const y = new Float32Array(Math.round(sec * sr)), notes = [196, 247, 294, 392, 330, 247];
  for (let n = 0; n * 0.33 * sr < y.length; n++) {
    const p = Math.round(sr / notes[n % notes.length]), buf = Float32Array.from({ length: p }, () => Math.random() * 2 - 1);
    for (let i = Math.round(n * 0.33 * sr), k = 0; i < y.length && k < sr * 1.2; i++, k++) { const j = k % p, nx = (j + 1) % p; buf[j] = 0.996 * 0.5 * (buf[j] + buf[nx]); y[i] += 0.25 * buf[j]; }
  }
  return y;
}

it.skipIf(!have('vocals.int8.onnx'))('measure voice→instrument hand-over', async () => {
  const [rv, ra] = [await runner('vocals.int8.onnx'), await runner('accompaniment.int8.onnx')];
  const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
  const sp = (a: number, b: number) => x.slice(Math.round(a * sr), Math.round(b * sr));
  const parts = [sp(0, 2), guitar(2, sr), sp(3, 5), guitar(2, sr)];
  const mix = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; const cuts: number[] = [];
  for (const p of parts) { mix.set(p, o); o += p.length; cuts.push(o / sr); }
  const isVoice = (t: number) => t < cuts[0] || (t >= cuts[1] && t < cuts[2]);
  const { vocals, accompaniment } = await splitVoiceInstrument(mix, sr, rv, ra);
  console.log(`spleeter: voice track holds guitar ${spill(vocals, mix, sr, isVoice).toFixed(2)} s, guitar track holds voice ${spill(accompaniment, mix, sr, (t) => !isVoice(t)).toFixed(2)} s (of 4 s each)`);
  // per-turn detail: energy share of each stem, 0.25 s steps
  const f = Math.round(sr * 0.25), rows: string[] = [];
  for (let i = 0; i + f <= mix.length; i += f) { let a = 0, b = 0, m = 0; for (let k = i; k < i + f; k++) { a += vocals[k] ** 2; b += accompaniment[k] ** 2; m += mix[k] ** 2; } rows.push(`${(i / sr).toFixed(2)}${isVoice(i / sr) ? 'V' : 'G'} v${(a / m).toFixed(2)} g${(b / m).toFixed(2)}`); }
  console.log(rows.join(' | '));
}, 600_000);

it.skipIf(!have('wespeaker_en_voxceleb_CAM++.onnx'))('measure voice→instrument when both are set as VOICE (turns path)', async () => {
  const { makeEmbedder } = await import('../../src/sep/methods/embed');
  const { splitByTurns, profileFrom } = await import('../../src/sep/methods/turns');
  const emb = makeEmbedder(await runner('wespeaker_en_voxceleb_CAM++.onnx'));
  const { x, sr } = readWav(`${MODELS}/2-two-speakers-en.wav`);
  const sp = (a: number, b: number) => x.slice(Math.round(a * sr), Math.round(b * sr));
  const pv = await profileFrom(sp(7.5, 9.5), sr, emb), pg = await profileFrom(guitar(5, sr), sr, emb);
  const parts = [sp(0, 2), guitar(2, sr), sp(0.2, 2.2), guitar(2, sr)];
  const mix = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; const cuts: number[] = [];
  for (const p of parts) { mix.set(p, o); o += p.length; cuts.push(o / sr); }
  const isV = (t: number) => t < cuts[0] || (t >= cuts[1] && t < cuts[2]);
  for (const [n, c] of [['1.5/0.25', {}], ['0.75/0.1', { win: 0.75, hop: 0.1, smooth: false }]] as const) {
    const [a, b] = await splitByTurns(mix, sr, [pv, pg], emb, undefined, c);
    console.log(`turns ${n}: voice track holds guitar ${spill(a, mix, sr, isV).toFixed(2)} s, guitar track holds voice ${spill(b, mix, sr, (t) => !isV(t)).toFixed(2)} s`);
  }
}, 600_000);
