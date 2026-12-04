/** Model files, pinned to exact Hugging Face revisions; cached on the phone after the first download. */
export const MODEL_FILES = {
  embed: { repo: 'csukuangfj/speaker-embedding-models', rev: 'a8055d6daef723a6a4ecf4de233708575bf4994f', file: 'wespeaker_en_voxceleb_CAM++.onnx', mb: 29.3 },
  sepformer: { repo: 'Mazino0/conv-tasnet-onnx', rev: 'a0d65e9a93656b90ecc2a042c52f392f8ac539ac', file: 'conv_tasnet_libri2mix_int8.onnx', mb: 31.2 },
  vocals: { repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-int8', rev: 'f315b4e699f7eab644977c7e69988733d877f6ee', file: 'vocals.int8.onnx', mb: 26.2 },
  accompaniment: { repo: 'csukuangfj/sherpa-onnx-spleeter-2stems-int8', rev: 'f315b4e699f7eab644977c7e69988733d877f6ee', file: 'accompaniment.int8.onnx', mb: 26.2 },
} as const;
export type ModelKey = keyof typeof MODEL_FILES;

export const modelUrl = (k: ModelKey) => {
  const m = MODEL_FILES[k];
  return `https://huggingface.co/${m.repo}/resolve/${m.rev}/${m.file}`;
};

/** Fetch with Cache API (falls back to plain fetch), reporting bytes received. */
export async function fetchModel(k: ModelKey, onBytes?: (got: number, total: number) => void): Promise<Uint8Array> {
  const url = modelUrl(k);
  let cache: Cache | null = null;
  try { cache = await caches.open('ss-models-v1'); } catch { /* no Cache API */ }
  const hit = cache && (await cache.match(url));
  if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); onBytes?.(b.length, b.length); return b; }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Model download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || MODEL_FILES[k].mb * 1e6;
  const reader = res.body.getReader(), parts: Uint8Array[] = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes?.(got, total); }
  const buf = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { buf.set(p, o); o += p.length; }
  try { await cache?.put(url, new Response(buf)); } catch { /* storage full: keep going */ }
  return buf;
}
