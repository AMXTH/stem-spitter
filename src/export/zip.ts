import { zipSync } from 'fflate';
import type { Session } from '../store/sessions';
import { encodeWav } from './wav';

const clean = (s: string) => s.replace(/[/\\:*?"<>|]/g, '').trim().replace(/\s+/g, '-');
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function exportName(s: Session): string { return `${clean(s.name) || 'Session'}_${day(s.createdAt)}`; }

/** 00-MIX.wav plus 01-NAME.wav … as 24-bit mono WAVs, every one the length of the mix. Stored, not deflated: WAV barely compresses. */
export async function buildZip(s: Session, mix: Float32Array, stems: Record<string, Float32Array>): Promise<Blob> {
  const dir = exportName(s), files: Record<string, [Uint8Array, { level: 0 }]> = {};
  const fit = (x?: Float32Array) => { const o = new Float32Array(mix.length); if (x) o.set(x.subarray(0, mix.length)); return o; };
  files[`${dir}/00-MIX.wav`] = [encodeWav(mix, s.sampleRate), { level: 0 }];
  s.sources.forEach((src, i) => {
    files[`${dir}/${String(i + 1).padStart(2, '0')}-${clean(src.name) || `SOURCE-${i + 1}`}.wav`] = [encodeWav(fit(stems[src.id]), s.sampleRate), { level: 0 }];
  });
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

/** Android share sheet when it can take files; otherwise a plain download. */
export async function shareZip(blob: Blob, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], `${name}.zip`, { type: 'application/zip' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${name}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  return 'downloaded';
}
