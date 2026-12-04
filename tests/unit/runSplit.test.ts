import { describe, it, expect } from 'vitest';
import { runSplit } from '../../src/sep/runSplit';
import type { Splitter } from '../../src/sep/splitter';
import { createSession, saveSession, appendChunk, getSession, readMix, readStem } from '../../src/store/sessions';

async function readySession() {
  const s = await createSession();
  s.sources = [
    { id: 'a', name: 'JAY', kind: 'voice', color: '#F2B632', profile: Float32Array.of(1, 0), micPreset: 'off', mute: false, solo: false },
    { id: 'b', name: 'MIA', kind: 'voice', color: '#4FC9BD', profile: Float32Array.of(0, 1), micPreset: 'off', mute: false, solo: false },
  ];
  s.noiseFloorDb = -70; s.status = 'recording';
  await saveSession(s);
  await appendChunk(s.id, 0, new Float32Array(48000).fill(0.2));
  return s;
}

describe('runSplit', () => {
  it('saves one stem per source, each as long as the mix, and ends ready', async () => {
    const s = await readySession();
    const fake: Splitter = { split: async (mix, _sr, sources, onP) => { onP(0.5); onP(1); return { a: mix.slice(0, 100), b: mix.slice() }; } };
    await runSplit(s.id, fake);
    expect((await getSession(s.id))?.status).toBe('ready');
    expect((await readStem(s.id, 'a'))!.length).toBe(48000);
    expect((await readStem(s.id, 'b'))!.length).toBe(48000);
  });
  it('marks error and leaves the mix untouched when the splitter throws', async () => {
    const s = await readySession();
    await runSplit(s.id, { split: async () => { throw new Error('boom'); } });
    expect((await getSession(s.id))?.status).toBe('error');
    expect((await readMix(s.id)).length).toBe(48000);
  });
  it('saves progress at least every 5%', async () => {
    const s = await readySession(), seen: number[] = [];
    const fake: Splitter = { split: async (mix, _sr, _src, onP) => {
      for (let p = 1; p <= 100; p++) { onP(p / 100); if (p % 10 === 0) seen.push((await getSession(s.id))!.splitProgress ?? 0); }
      return { a: mix, b: mix };
    } };
    await runSplit(s.id, fake);
    seen.forEach((v, i) => expect(v).toBeGreaterThanOrEqual((i + 1) * 0.1 - 0.05));
  });
  it('restarts cleanly on a session left in splitting (resume)', async () => {
    const s = await readySession();
    s.status = 'splitting'; s.splitProgress = 0.4; await saveSession(s);
    await runSplit(s.id, { split: async (mix) => ({ a: mix, b: mix }) });
    expect((await getSession(s.id))?.status).toBe('ready');
  });
});
