import { runSplit } from './runSplit';
import type { Splitter } from './splitter';
import { workerSplitter } from './workerClient';

/** One split per session at a time; keeps running while the user moves between screens. */
const running = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
const ping = () => listeners.forEach((f) => f());

export function startSplit(id: string, splitter: Splitter = workerSplitter): Promise<void> {
  let p = running.get(id);
  if (!p) {
    p = runSplit(id, splitter).finally(() => { running.delete(id); ping(); });
    running.set(id, p); ping();
  }
  return p;
}
export const isSplitting = (id: string) => running.has(id);
export function onSplitChange(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; }
