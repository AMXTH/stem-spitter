import * as ort from 'onnxruntime-web';
import { fetchModel, MODEL_FILES, type ModelKey } from './models';
import { runnerFor, type Runner } from './runner';
import { makeEmbedder } from './methods/embed';
import type { LocalModels } from './local-splitter';

ort.env.wasm.numThreads = 1;
const cache: Partial<Record<ModelKey, Promise<Runner>>> = {};

export function loadRunner(k: ModelKey, onBytes?: (got: number, total: number) => void): Promise<Runner> {
  return (cache[k] ??= (async () => {
    const bytes = await fetchModel(k, onBytes);
    const s = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
    return runnerFor(ort as never, s as never);
  })().catch((e) => { delete cache[k]; throw e; }));
}

export async function loadLocalModels(onProgress?: (p: number) => void): Promise<LocalModels> {
  const keys: ModelKey[] = ['embed', 'vocals', 'accompaniment'];
  const total = keys.reduce((a, k) => a + MODEL_FILES[k].mb, 0), got: Record<string, number> = {};
  const tick = (k: string) => (b: number) => { got[k] = b / 1e6; onProgress?.(Object.values(got).reduce((a, x) => a + x, 0) / total); };
  const [e, v, a] = await Promise.all(keys.map((k) => loadRunner(k, tick(k))));
  return { embed: makeEmbedder(e), vocals: v, accompaniment: a };
}
