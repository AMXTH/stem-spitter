import { describe, it, expect } from 'vitest';
import { unzipSync } from 'fflate';
import { buildZip, exportName } from '../../src/export/zip';
import type { Session } from '../../src/store/sessions';

const sess = (names: string[]): Session => ({
  id: 's1', name: 'Band Practice 04', createdAt: new Date(2026, 11, 4, 20, 30).getTime(), durationSec: 1, sampleRate: 48000, gateOffset: 0,
  activity: new Uint8Array(0), status: 'ready',
  sources: names.map((name, i) => ({ id: `src${i + 1}`, name, kind: 'voice' as const, color: '#fff', micPreset: 'off' as const, mute: false, solo: false })),
});
const bytes = (b: Blob) => new Promise<ArrayBuffer>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as ArrayBuffer); r.readAsArrayBuffer(b); });
const entries = async (b: Blob) => unzipSync(new Uint8Array(await bytes(b)));

describe('export zip', () => {
  it('names the folder after the session and date', () => {
    expect(exportName(sess([]))).toBe('Band-Practice-04_2026-12-04');
    expect(exportName({ ...sess([]), name: 'a/b\\c:d*e?f"g<h>i|j k' })).toBe('abcdefghij-k_2026-12-04');
  });

  it('holds exactly the mix and one WAV per source, all the same length', async () => {
    const mix = new Float32Array(4800).fill(0.1);
    const z = await entries(await buildZip(sess(['JAY', 'MIA']), mix, { src1: new Float32Array(4800), src2: new Float32Array(4000) }));
    const names = Object.keys(z).sort();
    expect(names).toEqual(['Band-Practice-04_2026-12-04/00-MIX.wav', 'Band-Practice-04_2026-12-04/01-JAY.wav', 'Band-Practice-04_2026-12-04/02-MIA.wav']);
    const lens = names.map((n) => z[n].length);
    expect(new Set(lens).size).toBe(1);
    expect(lens[0]).toBe(44 + 4800 * 3);
  });

  it('sanitises a source name with a slash', async () => {
    const z = await entries(await buildZip(sess(['AC/DC']), new Float32Array(10), {}));
    expect(Object.keys(z)).toContain('Band-Practice-04_2026-12-04/01-ACDC.wav');
  });
});
