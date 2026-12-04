import { getSession, readMix, saveSession, saveStem } from '../store/sessions';
import { applyGate, gateThresholdDb } from './gate';
import type { Splitter } from './splitter';

export async function runSplit(sessionId: string, splitter: Splitter): Promise<void> {
  const s = await getSession(sessionId);
  if (!s) throw new Error('No such session');
  s.status = 'splitting'; s.splitProgress = 0;
  await saveSession(s);
  const mix = await readMix(sessionId);
  let saved = 0, saving = Promise.resolve();
  const onProgress = (p: number) => {
    if (p - saved < 0.05 - 1e-9 && p < 1) return;
    saved = p;
    const w = saveSession({ ...s, status: 'splitting', splitProgress: p });
    saving = saving.then(() => w);
  };
  try {
    const sources = s.sources.filter((x) => x.profile).map((x) => ({ id: x.id, kind: x.kind, profile: x.profile! }));
    const stems = await splitter.split(mix, s.sampleRate, sources, (p) => { onProgress(p); });
    await saving;
    const thr = gateThresholdDb(s.noiseFloorDb ?? -90, s.gateOffset);
    for (const src of s.sources) {
      const raw = stems[src.id] ?? new Float32Array(mix.length);
      const fit = new Float32Array(mix.length);
      fit.set(raw.subarray(0, mix.length));
      await saveStem(sessionId, src.id, applyGate(fit, thr, s.sampleRate));
    }
    const done = (await getSession(sessionId))!;
    done.status = 'ready'; done.splitProgress = 1;
    await saveSession(done);
  } catch (e) {
    await saving.catch(() => {});
    const bad = await getSession(sessionId);
    if (bad) { bad.status = 'error'; await saveSession(bad); }
    console.error('split failed', e);
  }
}
