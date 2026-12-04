import { describe, it, expect } from 'vitest';
import { fft, stft, istft } from '../../src/sep/dsp/fft';
import { resample } from '../../src/sep/dsp/resample';
import { fbank } from '../../src/sep/dsp/fbank';

const sine = (f: number, sr: number, n: number) => Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * f * i) / sr));

describe('fft', () => {
  it('puts a bin-aligned sine in its bin', () => {
    const n = 64, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 5 * i) / n);
    fft(re, im);
    expect(Math.hypot(re[5], im[5])).toBeCloseTo(32, 5);
    expect(Math.hypot(re[6], im[6])).toBeCloseTo(0, 5);
  });
});

describe('stft/istft', () => {
  it('reconstructs a signal within 1e-3', () => {
    const x = sine(440, 16000, 16000);
    const S = stft(x, 1024, 256);
    const y = istft(S, 1024, 256, x.length);
    let err = 0;
    for (let i = 2048; i < x.length - 2048; i++) err = Math.max(err, Math.abs(x[i] - y[i]));
    expect(err).toBeLessThan(1e-3);
  });
});

describe('resample', () => {
  it('changes length by the rate ratio', () => {
    expect(resample(new Float32Array(48000), 48000, 16000).length).toBe(16000);
    expect(resample(new Float32Array(8000), 8000, 48000).length).toBe(48000);
  });
  it('keeps a 1 kHz sine at 1 kHz', () => {
    const y = resample(sine(1000, 48000, 48000), 48000, 16000);
    // zero crossings per second ≈ 2000
    let zc = 0;
    for (let i = 1; i < y.length; i++) if ((y[i - 1] < 0) !== (y[i] < 0)) zc++;
    expect(Math.abs(zc - 2000)).toBeLessThan(20);
  });
});

describe('fbank', () => {
  it('gives 80 mel bins per 10 ms frame', () => {
    const f = fbank(sine(300, 16000, 16000));
    expect(f.dims).toBe(80);
    expect(f.frames).toBe(98); // (16000 - 400) / 160 + 1
  });
  it('puts most energy of a 300 Hz tone in low mel bins', () => {
    const f = fbank(sine(300, 16000, 16000), { cmn: false });
    const row = f.data.subarray(50 * 80, 51 * 80);
    const peak = row.indexOf(Math.max(...row));
    expect(peak).toBeLessThan(20);
  });
});
