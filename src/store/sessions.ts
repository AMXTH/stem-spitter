import { openDB, type IDBPDatabase } from 'idb';
import { SR, type Source } from '../audio/types';

export type SessionStatus = 'setup' | 'calibrated' | 'recording' | 'interrupted' | 'splitting' | 'ready' | 'error';
export interface Session {
  id: string; name: string; createdAt: number; durationSec: number; sampleRate: number;
  sources: Source[]; noiseFloorDb?: number; gateOffset: number;
  /** 4 bytes per 50 ms frame (one per source), 0–255: what lit the windows. */
  activity: Uint8Array;
  status: SessionStatus; splitProgress?: number; sizeBytes?: number;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  return (dbp ??= openDB('stem-spitter', 1, {
    upgrade(d) {
      d.createObjectStore('sessions', { keyPath: 'id' });
      d.createObjectStore('chunks');
      d.createObjectStore('stems');
      d.createObjectStore('meta');
    },
  }));
}

const uid = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export async function createSession(name?: string): Promise<Session> {
  const d = await db();
  const n = ((await d.get('meta', 'counter')) as number | undefined ?? 0) + 1;
  await d.put('meta', n, 'counter');
  const s: Session = { id: uid(), name: name?.trim() || `Session ${String(n).padStart(2, '0')}`, createdAt: Date.now(), durationSec: 0, sampleRate: SR, sources: [], gateOffset: 0, activity: new Uint8Array(0), status: 'setup' };
  await d.put('sessions', s);
  return s;
}

export async function saveSession(s: Session): Promise<void> { await (await db()).put('sessions', s); }
export async function getSession(id: string): Promise<Session | undefined> { return (await db()).get('sessions', id); }
export async function listSessions(): Promise<Session[]> {
  const all = (await (await db()).getAll('sessions')) as Session[];
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

const range = (id: string) => IDBKeyRange.bound([id, -Infinity], [id, Infinity]);
const srange = (id: string) => IDBKeyRange.bound([id, ''], [id, '￿']);

export async function deleteSession(id: string): Promise<void> {
  const d = await db(), tx = d.transaction(['sessions', 'chunks', 'stems'], 'readwrite');
  await Promise.all([tx.objectStore('sessions').delete(id), tx.objectStore('chunks').delete(range(id)), tx.objectStore('stems').delete(srange(id)), tx.done]);
}

/** Drops a session's recorded audio and stems, keeping its learned lineup and mic choices. */
export async function clearTake(id: string): Promise<void> {
  const d = await db(), tx = d.transaction(['sessions', 'chunks', 'stems'], 'readwrite');
  const s = (await tx.objectStore('sessions').get(id)) as Session | undefined;
  await Promise.all([tx.objectStore('chunks').delete(range(id)), tx.objectStore('stems').delete(srange(id))]);
  if (s) await tx.objectStore('sessions').put({ ...s, status: 'calibrated', durationSec: 0, activity: new Uint8Array(0), splitProgress: undefined, sizeBytes: undefined });
  await tx.done;
}

export async function appendChunk(id: string, idx: number, pcm: Float32Array): Promise<void> {
  await (await db()).put('chunks', pcm, [id, idx]);
}

export async function readMix(id: string): Promise<Float32Array> {
  const parts = (await (await db()).getAll('chunks', range(id))) as Float32Array[];
  const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export async function saveStem(id: string, sourceId: string, pcm: Float32Array): Promise<void> {
  await (await db()).put('stems', pcm, [id, sourceId]);
}
export async function readStem(id: string, sourceId: string): Promise<Float32Array | undefined> {
  return (await db()).get('stems', [id, sourceId]);
}

export async function storageEstimate(): Promise<{ usedMB: number; quotaMB: number }> {
  try {
    const e = await navigator.storage.estimate();
    return { usedMB: (e.usage ?? 0) / 1e6, quotaMB: (e.quota ?? 0) / 1e6 };
  } catch { return { usedMB: 0, quotaMB: 0 }; }
}
