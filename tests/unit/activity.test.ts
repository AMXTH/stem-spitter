import { describe, it, expect } from 'vitest';
import { smooth } from '../../src/sep/activity';

describe('smooth', () => {
  it('a one-frame spike only reaches 0.5', () => {
    expect(smooth([0], [1])[0]).toBeCloseTo(0.5);
  });
  it('falls slowly (release 0.08)', () => {
    expect(smooth([1], [0])[0]).toBeCloseTo(0.92);
  });
});
