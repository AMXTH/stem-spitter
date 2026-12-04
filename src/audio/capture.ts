import workletUrl from './capture-worklet.js?url';
import { appendChunk as storeChunk, getSession, saveSession } from '../store/sessions';
import { SR } from './types';

export class MicBlockedError extends Error { constructor() { super('Mic blocked: allow it in Chrome site settings'); this.name = 'MicBlockedError'; } }
export class StorageFullError extends Error { constructor() { super('Phone storage is full'); this.name = 'StorageFullError'; } }

export interface MicSource { sampleRate: number; onBlock(cb: (block: Float32Array) => void): void; close(): Promise<void> }
export interface Capture { stop(): Promise<{ durationSec: number }>; readonly state: 'running' | 'stopped' | 'failed' }

export const FRAME = 2400; // 50 ms at 48 kHz
const CHUNK = SR; // 1 s

/** Opens the mic raw (no echo cancel / noise suppression / AGC) through an AudioWorklet at 48 kHz. */
export async function openMicDefault(): Promise<MicSource> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: SR } });
  const ctx = new AudioContext({ sampleRate: SR });
  await ctx.audioWorklet.addModule(workletUrl);
  const src = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'ss-capture');
  const sink = ctx.createGain(); sink.gain.value = 0;
  src.connect(node); node.connect(sink); sink.connect(ctx.destination);
  return {
    sampleRate: ctx.sampleRate,
    onBlock: (cb) => { node.port.onmessage = (e) => cb(e.data as Float32Array); },
    close: async () => { node.port.onmessage = null; src.disconnect(); node.disconnect(); stream.getTracks().forEach((t) => t.stop()); await ctx.close(); },
  };
}

type Opts = {
  sessionId: string;
  onFrame: (frame: Float32Array) => void;
  onError?: (e: Error) => void;
  openMic?: () => Promise<MicSource>;
  appendChunk?: (id: string, idx: number, pcm: Float32Array) => Promise<void>;
};

export async function startCapture(opts: Opts): Promise<Capture> {
  const write = opts.appendChunk ?? storeChunk;
  let mic: MicSource;
  try { mic = await (opts.openMic ?? openMicDefault)(); }
  catch (e) {
    const n = (e as Error).name;
    if (n === 'NotAllowedError' || n === 'NotFoundError' || n === 'SecurityError' || n === 'NotReadableError') throw new MicBlockedError();
    throw e;
  }
  let state: Capture['state'] = 'running';
  let frame = new Float32Array(FRAME), fpos = 0;
  let chunk: Float32Array[] = [], clen = 0, idx = 0, total = 0;
  let writing: Promise<void> = Promise.resolve();
  let lock: { release(): Promise<void> } | null = null;
  try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* not allowed: fine */ }

  const fail = async (e: Error) => {
    if (state !== 'running') return;
    state = 'failed';
    cleanup();
    const s = await getSession(opts.sessionId);
    if (s) { s.status = 'interrupted'; s.durationSec = (idx * CHUNK) / SR; await saveSession(s); }
    opts.onError?.(e);
  };
  const flush = () => {
    if (!clen) return;
    const pcm = new Float32Array(clen);
    let o = 0;
    for (const c of chunk) { pcm.set(c, o); o += c.length; }
    chunk = []; clen = 0;
    const i = idx++;
    writing = writing.then(() => write(opts.sessionId, i, pcm)).catch((e: Error) => {
      if (state === 'running') void fail(e.name === 'QuotaExceededError' ? new StorageFullError() : e);
      throw e;
    }).catch(() => {});
  };
  const onVis = () => { if (document.visibilityState === 'hidden') flush(); };
  const cleanup = () => { document.removeEventListener('visibilitychange', onVis); void mic.close(); void lock?.release().catch(() => {}); };
  document.addEventListener('visibilitychange', onVis);

  mic.onBlock((b) => {
    if (state !== 'running') return;
    total += b.length;
    chunk.push(b); clen += b.length;
    if (clen >= CHUNK) flush();
    let i = 0;
    while (i < b.length) {
      const n = Math.min(FRAME - fpos, b.length - i);
      frame.set(b.subarray(i, i + n), fpos); fpos += n; i += n;
      if (fpos === FRAME) { opts.onFrame(frame); frame = new Float32Array(FRAME); fpos = 0; }
    }
  });

  return {
    get state() { return state; },
    async stop() {
      if (state === 'running') { flush(); state = 'stopped'; cleanup(); }
      await writing;
      return { durationSec: total / SR };
    },
  };
}
