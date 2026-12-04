import { describe, it, expect } from 'vitest';
import { planSplit } from '../../src/sep/local-splitter';

const src = (id: string, kind: 'voice' | 'instrument') => ({ id, kind, profile: Float32Array.of(1) });

describe('planSplit', () => {
  it('voices only: split by turns', () => {
    expect(planSplit([src('a', 'voice'), src('b', 'voice')])).toEqual({ spleeter: false, voices: ['a', 'b'], instruments: [] });
  });
  it('voice + instruments: spleeter first, then turns inside each side', () => {
    expect(planSplit([src('a', 'voice'), src('g', 'instrument'), src('d', 'instrument')])).toEqual({ spleeter: true, voices: ['a'], instruments: ['g', 'd'] });
  });
  it('instruments only: turns across instruments, no spleeter', () => {
    expect(planSplit([src('g', 'instrument'), src('d', 'instrument')])).toEqual({ spleeter: false, voices: [], instruments: ['g', 'd'] });
  });
});
