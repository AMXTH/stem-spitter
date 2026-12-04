import { describe, it, expect, vi } from 'vitest';
import { startCapture, MicBlockedError, StorageFullError, type MicSource } from '../../src/audio/capture';
import { createSession, getSession, readMix } from '../../src/store/sessions';

function fakeMic() {
  let cb: ((b: Float32Array) => void) | null = null;
  const mic: MicSource = { sampleRate: 48000, onBlock: (f) => { cb = f; }, close: vi.fn(async () => {}) };
  const push = (samples: number, v = 0.1) => { for (let i = 0; i < samples; i += 128) cb!(new Float32Array(Math.min(128, samples - i)).fill(v)); };
  return { mic, push };
}
const tick = () => new Promise((r) => setTimeout(r, 10));

describe('capture', () => {
  it('turns a blocked mic into MicBlockedError', async () => {
    const s = await createSession();
    const err = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    await expect(startCapture({ sessionId: s.id, onFrame: () => {}, openMic: async () => { throw err; } })).rejects.toBeInstanceOf(MicBlockedError);
  });

  it('emits 50 ms frames and writes one chunk per second', async () => {
    const s = await createSession(), { mic, push } = fakeMic(), writes: number[] = [], frames: number[] = [];
    await startCapture({ sessionId: s.id, onFrame: (f) => frames.push(f.length), openMic: async () => mic, appendChunk: async (_id, _i, pcm) => { writes.push(pcm.length); } });
    push(2400 * 20);
    await tick();
    expect(frames.length).toBe(20);
    expect(frames.every((n) => n === 2400)).toBe(true);
    expect(writes).toEqual([48000]);
  });

  it('stops cleanly when storage is full and keeps what was saved', async () => {
    const s = await createSession(), { mic, push } = fakeMic(), onError = vi.fn();
    let n = 0;
    const cap = await startCapture({
      sessionId: s.id, onFrame: () => {}, onError, openMic: async () => mic,
      appendChunk: async (id, i, pcm) => { if (n++ >= 1) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); const { appendChunk } = await import('../../src/store/sessions'); await appendChunk(id, i, pcm); },
    });
    push(48000 * 2);
    await tick(); await tick();
    expect(cap.state).toBe('failed');
    expect(onError.mock.calls[0][0]).toBeInstanceOf(StorageFullError);
    expect((await getSession(s.id))?.status).toBe('interrupted');
    expect((await readMix(s.id)).length).toBe(48000);
    expect(mic.close).toHaveBeenCalled();
  });

  it('flushes the partial chunk when the page is hidden', async () => {
    const s = await createSession(), { mic, push } = fakeMic(), writes: number[] = [];
    await startCapture({ sessionId: s.id, onFrame: () => {}, openMic: async () => mic, appendChunk: async (_id, _i, pcm) => { writes.push(pcm.length); } });
    push(12000);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(writes).toEqual([12000]);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('stop() writes the tail and reports the duration', async () => {
    const s = await createSession(), { mic, push } = fakeMic(), writes: number[] = [];
    const cap = await startCapture({ sessionId: s.id, onFrame: () => {}, openMic: async () => mic, appendChunk: async (_id, _i, pcm) => { writes.push(pcm.length); } });
    push(48000 + 24000);
    const r = await cap.stop();
    expect(writes.reduce((a, b) => a + b, 0)).toBe(72000);
    expect(r.durationSec).toBeCloseTo(1.5, 1);
    expect(cap.state).toBe('stopped');
  });
});
