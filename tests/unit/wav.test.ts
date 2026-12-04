import { describe, it, expect } from 'vitest';
import { encodeWav } from '../../src/export/wav';

const str = (b: Uint8Array, o: number) => String.fromCharCode(...b.subarray(o, o + 4));

describe('encodeWav (24-bit)', () => {
  const x = new Float32Array(48000);
  x[0] = 1; x[1] = -1; x[2] = 2;
  const b = encodeWav(x, 48000, 24), v = new DataView(b.buffer);
  it('has the right length and header', () => {
    expect(b.length).toBe(44 + 144000);
    expect(str(b, 0)).toBe('RIFF'); expect(str(b, 8)).toBe('WAVE');
    expect(v.getUint16(20, true)).toBe(1); expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint32(24, true)).toBe(48000); expect(v.getUint16(34, true)).toBe(24);
  });
  it('encodes full scale and clamps', () => {
    const s = (i: number) => b[44 + i * 3] | (b[45 + i * 3] << 8) | (b[46 + i * 3] << 16);
    expect(s(0)).toBe(0x7fffff);
    expect(s(1)).toBe(0x800000);
    expect(s(2)).toBe(0x7fffff);
  });
});
