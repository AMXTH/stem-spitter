import { describe, it, expect, vi } from 'vitest';
import { createRecorder, TUNE } from '../../src/screens/useRecorder';
import { StorageFullError } from '../../src/audio/capture';
import type { Session } from '../../src/store/sessions';

const flush = () => new Promise((r) => setTimeout(r, 0));
const session = (): Session => ({
  id: 's1', name: 'Session 01', createdAt: 0, durationSec: 0, sampleRate: 48000, gateOffset: 0, noiseFloorDb: -70,
  activity: new Uint8Array(0), status: 'calibrated',
  sources: ['A', 'B'].map((n, i) => ({ id: `src${i + 1}`, name: n, kind: 'voice' as const, color: '#fff', profile: new Float32Array([i, 1 - i]), micPreset: 'off' as const, mute: false, solo: false })),
});

function rig() {
  let onFrame: ((f: Float32Array) => void) | null = null, onError: ((e: Error) => void) | undefined;
  const saved: Session[] = [];
  const deps = {
    capture: vi.fn(async (o: { onFrame: (f: Float32Array) => void; onError?: (e: Error) => void }) => {
      onFrame = o.onFrame; onError = o.onError;
      return { state: 'running' as const, stop: vi.fn(async () => ({ durationSec: 1 })) };
    }),
    match: vi.fn(async () => [0.9, 0.1]),
    save: vi.fn(async (s: Session) => { saved.push(structuredClone(s)); }),
    split: vi.fn(),
    clear: vi.fn(async () => {}),
  };
  const frame = (amp: number) => { const f = new Float32Array(2400); for (let i = 0; i < f.length; i++) f[i] = amp * Math.sin(i / 7); onFrame!(f); };
  return { deps, saved, frame, fail: (e: Error) => onError?.(e) };
}

describe('recorder', () => {
  it('toggle starts then stops; stop marks splitting and runs the split once', async () => {
    const r = rig();
    const rec = createRecorder(session(), r.deps, () => {});
    await rec.toggle();
    expect(rec.state.running).toBe(true);
    expect(r.saved.at(-1)!.status).toBe('recording');
    for (let i = 0; i < 20; i++) r.frame(0.3);
    await rec.toggle();
    expect(rec.state.running).toBe(false);
    const last = r.saved.at(-1)!;
    expect(last.status).toBe('splitting');
    expect(last.durationSec).toBe(1);
    expect(last.activity.length).toBe(80);
    expect(r.deps.split).toHaveBeenCalledTimes(1);
    expect(r.deps.split).toHaveBeenCalledWith('s1');
  });

  it('adds 4 activity bytes per 50 ms frame and lights the matched source', async () => {
    const r = rig();
    const rec = createRecorder(session(), r.deps, () => {});
    await rec.toggle();
    for (let i = 0; i < 30; i++) { r.frame(0.3); await flush(); }
    const bytes = rec.activityBytes();
    expect(bytes.length).toBe(120);
    expect(rec.state.elapsedSec).toBeCloseTo(1.5);
    expect(r.deps.match).toHaveBeenCalled();
    expect(rec.state.activity[0]).toBeGreaterThan(0.5);
    expect(rec.state.activity[1]).toBeLessThan(rec.state.activity[0]);
    expect(bytes[29 * 4 + 2]).toBe(0); // unused slot stays dark
  });

  it('silence below the gate stays dark', async () => {
    const r = rig();
    const rec = createRecorder(session(), r.deps, () => {});
    await rec.toggle();
    for (let i = 0; i < 30; i++) { r.frame(0.00001); await flush(); }
    expect(Math.max(...rec.state.activity)).toBeLessThan(0.01);
  });

  it('clamps the gate offset to -5..5 and saves it', async () => {
    const r = rig();
    const rec = createRecorder(session(), r.deps, () => {});
    await rec.setGateOffset(9);
    expect(rec.state.gateOffset).toBe(5);
    expect(r.saved.at(-1)!.gateOffset).toBe(5);
    await rec.setGateOffset(-7);
    expect(rec.state.gateOffset).toBe(-5);
  });

  it('a full phone stops recording and raises the storage warning', async () => {
    const r = rig();
    const rec = createRecorder(session(), r.deps, () => {});
    await rec.toggle();
    r.frame(0.3);
    r.fail(new StorageFullError());
    expect(rec.state.running).toBe(false);
    expect(rec.state.storageFull).toBe(true);
    expect(r.deps.split).not.toHaveBeenCalled();
  });

  it('re-checks who is playing at least every 0.1 s on at most 0.5 s of audio (note #3)', () => {
    expect(TUNE.matchEvery * 0.05).toBeLessThanOrEqual(0.1);
    expect(TUNE.winFrames * 0.05).toBeLessThanOrEqual(0.5);
  });

  it('recording again clears the old take first (note #1)', async () => {
    const r = rig();
    const rec = createRecorder({ ...session(), status: 'ready', durationSec: 12 }, r.deps, () => {});
    await rec.toggle();
    expect(r.deps.clear).toHaveBeenCalledWith('s1');
    expect(r.deps.clear.mock.invocationCallOrder[0]).toBeLessThan(r.deps.capture.mock.invocationCallOrder[0]);
  });

  it('a first take does not clear anything', async () => {
    const r = rig();
    await createRecorder(session(), r.deps, () => {}).toggle();
    expect(r.deps.clear).not.toHaveBeenCalled();
  });
});
