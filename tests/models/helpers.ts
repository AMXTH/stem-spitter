import { existsSync, readFileSync } from 'node:fs';
import * as ort from 'onnxruntime-node';
import { runnerFor, type Runner } from '../../src/sep/runner';

export const MODELS = process.env.SS_MODELS ?? '/tmp/claude-0/s/894372249650/scratchpad/models';
export const have = (f: string) => existsSync(`${MODELS}/${f}`);

export async function runner(file: string): Promise<Runner> {
  const s = await ort.InferenceSession.create(`${MODELS}/${file}`);
  return runnerFor(ort as never, s as never);
}

/** Reads a 16-bit PCM mono/stereo WAV, returns mono float + rate. */
export function readWav(path: string): { x: Float32Array; sr: number } {
  const b = readFileSync(path);
  let p = 12, sr = 16000, ch = 1, bits = 16;
  while (p < b.length) {
    const id = b.toString('ascii', p, p + 4), size = b.readUInt32LE(p + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); sr = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
    if (id === 'data') {
      const n = size / (bits / 8) / ch, x = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < ch; c++) s += b.readInt16LE(p + 8 + (i * ch + c) * 2); x[i] = s / ch / 32768; }
      return { x, sr };
    }
    p += 8 + size;
  }
  throw new Error('no data chunk');
}

/** Seconds a stem keeps more than 30% of the mix's energy on the wrong side of a cut, averaged over cuts. */
export function spill(stem: Float32Array, mix: Float32Array, sr: number, owns: (t: number) => boolean): number {
  const f = Math.round(sr * 0.05); let bad = 0;
  for (let i = 0; i + f <= mix.length; i += f) {
    let a = 0, b = 0; for (let k = i; k < i + f; k++) { a += stem[k] * stem[k]; b += mix[k] * mix[k]; }
    if (b > 1e-6 && !owns(i / sr) && a / b > 0.3) bad += 0.05;
  }
  return bad;
}
