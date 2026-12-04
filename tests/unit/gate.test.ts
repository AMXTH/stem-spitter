import { describe, it, expect } from 'vitest';
import { gateThresholdDb, measureNoiseFloor, applyGate } from '../../src/sep/gate';
import { dbfs } from '../../src/audio/levels';

const noise = (db: number, n: number) => { const a = 10 ** (db / 20) * Math.sqrt(3); let s = 7; return Float32Array.from({ length: n }, () => { s = (s * 16807) % 2147483647; return (s / 2147483647 * 2 - 1) * a; }); };

describe('gate', () => {
  it('threshold = floor + 6 + 3 dB per step, steps clamped to ±5', () => {
    expect(gateThresholdDb(-60, 0)).toBe(-54);
    expect(gateThresholdDb(-60, 9)).toBe(-39);
    expect(gateThresholdDb(-60, -9)).toBe(-69);
  });
  it('noise floor of steady hiss is near its level', () => {
    expect(measureNoiseFloor(noise(-62, 48000 * 3))).toBeGreaterThan(-63);
    expect(measureNoiseFloor(noise(-62, 48000 * 3))).toBeLessThan(-60);
  });
  it('cuts -70 dBFS hiss by at least 35 dB at a -54 threshold', () => {
    const x = noise(-70, 48000 * 2), y = applyGate(x, -54, 48000);
    expect(dbfs(x) - dbfs(y.subarray(4800))).toBeGreaterThanOrEqual(35);
  });
  it('lets a -20 dBFS signal through', () => {
    const x = noise(-20, 48000), y = applyGate(x, -54, 48000);
    expect(dbfs(x) - dbfs(y.subarray(4800))).toBeLessThan(0.5);
  });
});
