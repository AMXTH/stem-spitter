import type { Splitter, SplitSource } from './splitter';
import type { Embedder } from './methods/embed';

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void; onProgress?: (p: number) => void };
let worker: Worker | null = null, seq = 0;
const pending = new Map<number, Pending>();
const loadListeners = new Set<(p: number) => void>();

function w(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./split.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'load') { loadListeners.forEach((f) => f(m.p)); return; }
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') p.onProgress?.(m.p);
    else { pending.delete(m.id); m.type === 'done' ? p.resolve(m.result) : p.reject(new Error(m.message)); }
  };
  return worker;
}

function call<T>(msg: Record<string, unknown>, transfer: Transferable[] = [], onProgress?: (p: number) => void): Promise<T> {
  const id = ++seq;
  return new Promise<T>((resolve, reject) => { pending.set(id, { resolve, reject, onProgress }); w().postMessage({ ...msg, id }, transfer); });
}

/** Downloads/starts the models in the worker; onProgress gets 0..1 of bytes. */
export function warmModels(onProgress?: (p: number) => void): Promise<void> {
  if (onProgress) loadListeners.add(onProgress);
  return call<void>({ type: 'warm' }).finally(() => onProgress && loadListeners.delete(onProgress));
}

export const workerEmbed: Embedder = (win) => { const c = win.slice(); return call<Float32Array>({ type: 'embed', win: c }, [c.buffer]); };

export const workerSplitter: Splitter = {
  split(mix: Float32Array, sr: number, sources: SplitSource[], onProgress: (p: number) => void) {
    const c = mix.slice();
    return call<Record<string, Float32Array>>({ type: 'split', mix: c, sr, sources }, [c.buffer], onProgress);
  },
};
