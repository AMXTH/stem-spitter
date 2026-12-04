/// <reference lib="webworker" />
import { LocalSplitter } from './local-splitter';
import { loadLocalModels } from './loadModels';
import type { SplitSource } from './splitter';

type In =
  | { type: 'split'; id: number; mix: Float32Array; sr: number; sources: SplitSource[] }
  | { type: 'embed'; id: number; win: Float32Array }
  | { type: 'warm'; id: number };

let models: ReturnType<typeof loadLocalModels> | null = null;
const getModels = () => (models ??= loadLocalModels((p) => postMessage({ type: 'load', p })).catch((e) => { models = null; throw e; }));
const splitter = new LocalSplitter(getModels);

self.onmessage = async (ev: MessageEvent<In>) => {
  const m = ev.data;
  try {
    if (m.type === 'warm') { await getModels(); postMessage({ type: 'done', id: m.id }); }
    if (m.type === 'embed') { const e = await (await getModels()).embed(m.win); postMessage({ type: 'done', id: m.id, result: e }, [e.buffer]); }
    if (m.type === 'split') {
      const stems = await splitter.split(m.mix, m.sr, m.sources, (p) => postMessage({ type: 'progress', id: m.id, p }));
      postMessage({ type: 'done', id: m.id, result: stems }, Object.values(stems).map((s) => s.buffer));
    }
  } catch (e) {
    postMessage({ type: 'error', id: m.id, message: (e as Error).message });
  }
};
