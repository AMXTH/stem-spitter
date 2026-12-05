import { describe, it, expect, vi } from 'vitest';
import { createCalibrator, CUE_SEC, ROOM_SEC, TAKE_SEC } from '../../src/screens/useCalibration';
import { addSource, lineupReady, updateSource } from '../../src/screens/lineup';
import { MicBlockedError, type MicSource } from '../../src/audio/capture';
import { learnProfile } from '../../src/sep/fingerprint';
import type { Source } from '../../src/audio/types';

const SR = 48000, BLOCK = 2400;
const flush = () => new Promise((r) => setTimeout(r, 0));

function fakeMic() {
  let cb: ((b: Float32Array) => void) | null = null, t = 0;
  const m = {
    opened: 0, closed: 0,
    open: async (): Promise<MicSource> => { m.opened++; return { sampleRate: SR, onBlock: (f) => { cb = f; }, close: async () => { m.closed++; cb = null; } }; },
    push(sec: number, amp: number) {
      for (let n = 0; n < Math.round((sec * SR) / BLOCK); n++) {
        const b = new Float32Array(BLOCK);
        for (let i = 0; i < BLOCK; i++, t++) b[i] = amp * Math.sin((2 * Math.PI * 220 * t) / SR) + (Math.random() - 0.5) * 2e-4;
        cb?.(b);
      }
    },
  };
  return m;
}
const embed = async () => new Float32Array([1, 0, 0]);

async function setup(n: number) {
  const mic = fakeMic();
  const learn = vi.fn((take: Float32Array, sr: number) => learnProfile(take, sr, embed));
  const cal = createCalibrator(n, { openMic: mic.open, learn }, () => {});
  await cal.start();
  return { mic, learn, cal };
}
async function take(mic: ReturnType<typeof fakeMic>, amp: number) { mic.push(CUE_SEC, 0); mic.push(TAKE_SEC, amp); await flush(); await flush(); }

describe('calibrator', () => {
  it('runs room 3 s, then each source for 7 s, then done', async () => {
    const { mic, cal } = await setup(2);
    expect(cal.state.step).toBe('room');
    expect(cal.state.phase).toBe('cue');
    mic.push(CUE_SEC, 0);
    expect(cal.state.phase).toBe('take');
    expect(cal.state.secondsLeft).toBe(ROOM_SEC);
    mic.push(1, 0.001);
    expect(cal.state.secondsLeft).toBe(2);
    mic.push(2, 0.001);
    expect(cal.state.floorDb).toBeLessThan(-50);
    expect(cal.state.step).toBe(0);
    await take(mic, 0.3);
    expect(cal.state.learned).toEqual([true, false]);
    expect(cal.state.step).toBe(1);
    await take(mic, 0.3);
    expect(cal.state.step).toBe('done');
    expect(cal.state.learned).toEqual([true, true]);
    expect(cal.state.profiles.every(Boolean)).toBe(true);
    expect(mic.closed).toBe(1);
  });

  it('a too-quiet take fails that source and waits; redo re-runs only it', async () => {
    const { mic, cal, learn } = await setup(3);
    mic.push(CUE_SEC + ROOM_SEC, 0.001);
    await take(mic, 0.3);
    await take(mic, 0.002); // -54 dBFS: too quiet
    expect(cal.state.failed).toBe(1);
    expect(cal.state.learned).toEqual([true, false, false]);
    expect(cal.state.phase).toBe('idle');
    mic.push(TAKE_SEC, 0.3); // ignored while waiting
    expect(learn).toHaveBeenCalledTimes(2);
    await cal.redo(1);
    expect(cal.state.failed).toBe(null);
    expect(cal.state.step).toBe(1);
    await take(mic, 0.3);
    expect(cal.state.step).toBe(2); // carries on to the next unlearned source
    await take(mic, 0.3);
    expect(cal.state.step).toBe('done');
    await cal.redo(0);
    await take(mic, 0.3);
    expect(cal.state.step).toBe('done');
    expect(learn).toHaveBeenCalledTimes(5);
  });

  it('a model that will not load fails the take instead of hanging', async () => {
    const mic = fakeMic();
    const cal = createCalibrator(1, { openMic: mic.open, learn: async () => { throw new Error('offline'); } }, () => {});
    await cal.start();
    mic.push(CUE_SEC + ROOM_SEC, 0.001);
    await take(mic, 0.3);
    expect(cal.state.phase).toBe('idle');
    expect(cal.state.failed).toBe(0);
    expect(cal.state.error).toBe('models');
  });

  it('a blocked mic reports mic-blocked and does not crash', async () => {
    const cal = createCalibrator(1, { openMic: async () => { throw new MicBlockedError(); }, learn: vi.fn() }, () => {});
    await cal.start();
    expect(cal.state.error).toBe('mic-blocked');
    expect(cal.state.phase).toBe('idle');
  });
});

describe('lineup', () => {
  it('refuses a blank name and a 5th source', () => {
    expect(addSource([], '  ', 'voice')).toEqual({ ok: false, reason: 'blank' });
    let list: Source[] = [];
    for (const n of ['Jay', 'Mia', 'Drums', 'Guitar']) { const r = addSource(list, n, n === 'Drums' || n === 'Guitar' ? 'instrument' : 'voice'); expect(r.ok).toBe(true); if (r.ok) list = r.list; }
    expect(list.map((s) => s.color)).toEqual(['#F2B632', '#4FC9BD', '#EF7193', '#8FB1FF']);
    expect(addSource(list, 'Bass', 'instrument')).toEqual({ ok: false, reason: 'full' });
  });

  it('renames and re-kinds a slot; a blank name blocks calibration', () => {
    const r = addSource([], 'Jay', 'voice'); if (!r.ok) throw new Error();
    let list = updateSource(r.list, 0, { name: 'Jay B', kind: 'instrument' });
    expect(list[0]).toMatchObject({ name: 'Jay B', kind: 'instrument', color: '#F2B632' });
    expect(lineupReady(list)).toBe(true);
    list = updateSource(list, 0, { name: '  ' });
    expect(lineupReady(list)).toBe(false);
  });
});
