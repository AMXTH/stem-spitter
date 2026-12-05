import { it } from 'vitest';
import { runner, readWav, MODELS, have } from './helpers';
import { makeEmbedder } from '../../src/sep/methods/embed';
import { profileFrom } from '../../src/sep/methods/turns';
import { matchFrame } from '../../src/sep/fingerprint';
import { resample } from '../../src/sep/dsp/resample';
import { createRecorder, TUNE, type RecTune } from '../../src/screens/useRecorder';
import type { Session } from '../../src/store/sessions';

function guitar(sec: number, sr: number): Float32Array {
  const y = new Float32Array(Math.round(sec * sr)), notes = [196, 247, 294, 392, 330, 247];
  for (let n = 0; n * 0.33 * sr < y.length; n++) {
    const p = Math.round(sr / notes[n % notes.length]), buf = Float32Array.from({ length: p }, () => Math.random() * 2 - 1);
    for (let i = Math.round(n * 0.33 * sr), k = 0; i < y.length && k < sr * 1.2; i++, k++) { const j = k % p, nx = (j + 1) % p; buf[j] = 0.996 * 0.5 * (buf[j] + buf[nx]); y[i] += 0.25 * buf[j]; }
  }
  return y;
}

it.skipIf(!have('wespeaker_en_voxceleb_CAM++.onnx'))('measure live window lag', async () => {
  const emb = makeEmbedder(await runner('wespeaker_en_voxceleb_CAM++.onnx'));
  const w16 = readWav(`${MODELS}/2-two-speakers-en.wav`);
  const x = resample(w16.x, w16.sr, 48000), sr = 48000;
  const sp = (a: number, b: number) => x.slice(Math.round(a * sr), Math.round(b * sr));
  const pv = await profileFrom(sp(7.5, 9.5), sr, emb), pg = await profileFrom(guitar(5, sr), sr, emb);
  const VV = process.env.VV === '1';
  const pv2 = VV ? await profileFrom(sp(5, 7), sr, emb) : null;
  const parts = VV ? [sp(0, 2.2), sp(3, 5), sp(0, 2.2), sp(5, 7)] : [sp(0, 2.5), guitar(2.5, sr), sp(3, 5.5), guitar(2.5, sr)];
  const mix = new Float32Array(parts.reduce((a, p) => a + p.length, 0)); let o = 0; const cuts: number[] = [];
  for (const p of parts) { mix.set(p, o); o += p.length; cuts.push(o / sr); }
  const owner = (t: number) => (t < cuts[0] || (t >= cuts[1] && t < cuts[2]) ? 0 : 1);
  const sess: Session = { id: 'x', name: 'x', createdAt: 0, durationSec: 0, sampleRate: sr, gateOffset: 0, noiseFloorDb: -70, activity: new Uint8Array(0), status: 'calibrated',
    sources: [pv, pv2 ?? pg].map((profile, i) => ({ id: `s${i}`, name: `${i}`, kind: 'voice' as const, color: '#fff', profile, micPreset: 'off' as const, mute: false, solo: false })) };
  const cfgs: [string, RecTune][] = [['now', TUNE], ['0.25s/1.0s/rel.2', { matchEvery: 5, winFrames: 20, release: 0.2 }], ['0.2s/0.75s/rel.25', { matchEvery: 4, winFrames: 15, release: 0.25 }], ['0.15s/0.6s/rel.3', { matchEvery: 3, winFrames: 12, release: 0.3 }], ['0.1s/0.5s/rel.35', { matchEvery: 2, winFrames: 10, release: 0.35 }], ['0.1s/0.4s/rel.35', { matchEvery: 2, winFrames: 8, release: 0.35 }]];
  for (const [name, tune] of cfgs) {
    let onFrame!: (f: Float32Array) => void, pending: Promise<unknown> = Promise.resolve();
    const rec = createRecorder(sess, {
      capture: async (op) => { onFrame = op.onFrame; return { state: 'running', stop: async () => ({ durationSec: 0 }) }; },
      match: (win, profiles, floor) => (pending = matchFrame(win, profiles, floor, emb)) as Promise<number[]>,
      save: async () => {}, split: () => {},
    }, () => {}, tune);
    await rec.toggle();
    let wrong = 0, frames = 0;
    for (let i = 0; i + 2400 <= mix.length; i += 2400) {
      onFrame(mix.subarray(i, i + 2400)); await pending; frames++;
      const a = rec.state.activity, own = owner(i / sr);
      if (a[1 - own] > a[own]) wrong++; // the other window is brighter than the one actually playing
    }
    console.log(`${name.padEnd(20)} wrong window lit for ${(wrong * 0.05).toFixed(2)} s over 3 hand-overs`);
  }
}, 600_000);
