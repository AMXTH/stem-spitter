import { describe, it, expect } from 'vitest';
import { createSession, listSessions, appendChunk, readMix, saveStem, readStem, deleteSession, getSession, saveSession, clearTake } from '../../src/store/sessions';

describe('session storage', () => {
  it('names sessions Session 01, 02… and lists newest first', async () => {
    const a = await createSession();
    await new Promise((r) => setTimeout(r, 5));
    const b = await createSession();
    expect(a.name).toBe('Session 01');
    expect(b.name).toBe('Session 02');
    expect((await listSessions()).map((s) => s.id)).toEqual([b.id, a.id]);
  });
  it('keeps a custom name and saves changes', async () => {
    const s = await createSession('Band Practice 04');
    s.gateOffset = 2;
    await saveSession(s);
    expect((await getSession(s.id))?.gateOffset).toBe(2);
    expect((await getSession(s.id))?.name).toBe('Band Practice 04');
  });
  it('reads chunks back as one mix, in order', async () => {
    const s = await createSession();
    await appendChunk(s.id, 1, Float32Array.of(3, 4));
    await appendChunk(s.id, 0, Float32Array.of(1, 2));
    await appendChunk(s.id, 2, Float32Array.of(5));
    expect(Array.from(await readMix(s.id))).toEqual([1, 2, 3, 4, 5]);
  });
  it('delete removes the session, its chunks and its stems', async () => {
    const s = await createSession();
    await appendChunk(s.id, 0, Float32Array.of(1));
    await saveStem(s.id, 'src1', Float32Array.of(9));
    expect(Array.from((await readStem(s.id, 'src1'))!)).toEqual([9]);
    await deleteSession(s.id);
    expect(await getSession(s.id)).toBeUndefined();
    expect((await readMix(s.id)).length).toBe(0);
    expect(await readStem(s.id, 'src1')).toBeUndefined();
  });

  it('clearTake drops the audio and stems but keeps the session and its lineup (note #1)', async () => {
    const s = await createSession();
    await saveSession({ ...s, status: 'ready', durationSec: 5, activity: Uint8Array.of(1, 2, 3, 4), sources: [{ id: 'src1', name: 'JAY', kind: 'voice', color: '#fff', micPreset: 'ribbon', mute: true, solo: false }] });
    await appendChunk(s.id, 0, Float32Array.of(1)); await appendChunk(s.id, 1, Float32Array.of(2));
    await saveStem(s.id, 'src1', Float32Array.of(9));
    await clearTake(s.id);
    const after = (await getSession(s.id))!;
    expect(after).toMatchObject({ status: 'calibrated', durationSec: 0 });
    expect(after.activity.length).toBe(0);
    expect(after.sources[0]).toMatchObject({ name: 'JAY', micPreset: 'ribbon' });
    expect((await readMix(s.id)).length).toBe(0);
    expect(await readStem(s.id, 'src1')).toBeUndefined();
  });
});
