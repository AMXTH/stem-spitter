import { describe, it, expect } from 'vitest';
import { learnProfile, matchFrame } from '../../src/sep/fingerprint';

/** Stub embedder: a 2-D "voice print" from spectral centroid (zero-crossing rate) — enough to tell two pitches apart. */
const embed = async (x: Float32Array) => {
  let zc = 0;
  for (let i = 1; i < x.length; i++) if ((x[i - 1] < 0) !== (x[i] < 0)) zc++;
  const r = zc / x.length; // ~2f/16000
  const a = Math.min(1, Math.max(0, (r - 0.015) / 0.02));
  const v = Float32Array.of(1 - a, a), n = Math.hypot(v[0], v[1]) || 1;
  return v.map((q) => q / n);
};
const voice = (f0: number, sec: number, sr: number, amp = 0.3) => Float32Array.from({ length: Math.round(sec * sr) }, (_, i) => {
  let s = 0;
  for (let h = 1; h <= 4; h++) s += Math.sin((2 * Math.PI * f0 * h * i) / sr) / h;
  return amp * s / 2;
});

describe('learnProfile', () => {
  it('rejects a silent take', async () => {
    expect(await learnProfile(new Float32Array(48000 * 7), 48000, embed)).toEqual({ ok: false, reason: 'too-quiet' });
  });
  it('rejects a take under -45 dBFS', async () => {
    expect((await learnProfile(voice(140, 7, 48000, 0.003), 48000, embed)).ok).toBe(false);
  });
  it('learns a normal take', async () => {
    const r = await learnProfile(voice(140, 7, 48000), 48000, embed);
    expect(r.ok).toBe(true);
  });
});

describe('matchFrame', () => {
  it('scores voice B above voice A by at least 0.3 on a B window', async () => {
    const a = await learnProfile(voice(140, 7, 48000), 48000, embed), b = await learnProfile(voice(230, 7, 48000), 48000, embed);
    if (!a.ok || !b.ok) throw new Error('profiles');
    const win = voice(230, 1.5, 16000);
    const [sa, sb] = await matchFrame(win, [a.profile, b.profile], -60, embed);
    expect(sb - sa).toBeGreaterThanOrEqual(0.3);
  });
  it('is all zeros under the gate', async () => {
    const a = await learnProfile(voice(140, 7, 48000), 48000, embed);
    if (!a.ok) throw new Error();
    expect(await matchFrame(voice(140, 1.5, 16000, 0.0005), [a.profile], -60, embed)).toEqual([0]);
  });
});
