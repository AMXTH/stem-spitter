import { describe, it, expect } from 'vitest';
import { rms, dbfs } from '../../src/audio/levels';

describe('levels', () => {
  it('full-scale sine is about -3.01 dBFS', () => {
    const x = Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 1000 * i) / 48000));
    expect(dbfs(x)).toBeCloseTo(-3.01, 1);
    expect(rms(x)).toBeCloseTo(Math.SQRT1_2, 3);
  });
  it('silence is -Infinity', () => {
    expect(dbfs(new Float32Array(100))).toBe(-Infinity);
  });
});
