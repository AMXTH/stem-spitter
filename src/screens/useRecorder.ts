import { useEffect, useMemo, useState } from 'react';
import { FRAME, StorageFullError, startCapture, type Capture } from '../audio/capture';
import { dbfs } from '../audio/levels';
import { MAX_SOURCES } from '../audio/types';
import { smooth } from '../sep/activity';
import { resample } from '../sep/dsp/resample';
import { matchFrame } from '../sep/fingerprint';
import { clampOffset, gateThresholdDb, GATE_STEP_DB } from '../sep/gate';
import { startSplit } from '../sep/splitQueue';
import { workerEmbed } from '../sep/workerClient';
import { clearTake, saveSession, type Session } from '../store/sessions';
import { useView } from '../store/view';

export const HIST = 48;
export type RecTune = { matchEvery: number; winFrames: number; release: number };
/**
 * Live matching: re-check who's playing every 0.1 s on the last 0.5 s, fade fast.
 * Measured on voice→guitar and voice→voice hand-overs (tests/models/liveLag): the wrong window
 * now stays lit ~0.4–0.5 s per hand-over instead of ~1.3 s. If a phone is slower than 0.1 s per check,
 * checks simply run back to back (one at a time).
 */
export const TUNE: RecTune = { matchEvery: 2, winFrames: 10, release: 0.35 };
const MIN_FRAMES = 8;
const SAVE_EVERY = 100;          // frames (5 s)

export interface RecState {
  running: boolean; elapsedSec: number; sizeMB: number;
  /** Smoothed 0..1 per source: what lights each window. */
  activity: number[];
  /** Per source, last HIST frames of level × activity, for the scrolling wave. */
  hist: number[][];
  gateOffset: number; storageFull: boolean; error: string | null;
}
type Match = (win16k: Float32Array, profiles: Float32Array[], floorDb: number) => Promise<number[]>;
export interface RecDeps {
  capture: (o: { sessionId: string; onFrame: (f: Float32Array) => void; onError?: (e: Error) => void }) => Promise<Capture>;
  match: Match;
  save: (s: Session) => Promise<void>;
  split: (id: string) => unknown;
  /** Drops the previous take before a new one. */
  clear?: (id: string) => Promise<void>;
}

export function createRecorder(session: Session, deps: RecDeps, onChange: (s: RecState) => void, tune: RecTune = TUNE) {
  const n = session.sources.length;
  const profiles = session.sources.map((s) => s.profile ?? new Float32Array(192));
  let sess = session;
  let s: RecState = { running: false, elapsedSec: 0, sizeMB: 0, activity: Array(n).fill(0), hist: session.sources.map(() => Array(HIST).fill(0)), gateOffset: clampOffset(session.gateOffset ?? 0), storageFull: false, error: null };
  const set = (p: Partial<RecState>) => { s = { ...s, ...p }; onChange(s); };
  let cap: Capture | null = null, frames = 0, bytes = new Uint8Array(4 * 1024);
  // Before the first match, every window shows a faint (dimmed) wave.
  let ring: Float32Array[] = [], w: number[] = n === 1 ? [1] : Array(n).fill(0.12), matching = false;
  const floor = () => session.noiseFloorDb ?? -70;
  const thr = () => gateThresholdDb(floor(), s.gateOffset);
  const activity = () => bytes.slice(0, frames * 4);

  const push = (vals: number[]) => {
    if ((frames + 1) * 4 > bytes.length) { const b = new Uint8Array(bytes.length * 2); b.set(bytes); bytes = b; }
    for (let i = 0; i < MAX_SOURCES; i++) bytes[frames * 4 + i] = Math.round(Math.max(0, Math.min(1, vals[i] ?? 0)) * 255);
    frames++;
  };

  const runMatch = () => {
    if (matching || n < 2 || ring.length < Math.min(MIN_FRAMES, tune.winFrames)) return;
    matching = true;
    const win = new Float32Array(ring.length * FRAME);
    ring.forEach((f, i) => win.set(f, i * FRAME));
    deps.match(resample(win, session.sampleRate, 16000), profiles, thr() - 6)
      .then((r) => { const m = Math.max(...r); w = m > 0 ? r.map((x) => x / m) : r.map(() => 0); })
      .catch(() => { /* keep last weights */ })
      .finally(() => { matching = false; });
  };

  const onFrame = (f: Float32Array) => {
    if (!s.running) return;
    ring.push(f); if (ring.length > tune.winFrames) ring.shift();
    const db = dbfs(f), t = thr();
    const loud = db < t ? 0 : 0.4 + 0.6 * Math.min(1, (db - t) / 24);
    const act = smooth(s.activity, w.map((x) => x * loud), 0.5, tune.release);
    const lvl = Math.max(0, Math.min(1, (db + 60) / 60));
    push(act);
    if (frames % tune.matchEvery === 0) runMatch();
    set({ activity: act, hist: s.hist.map((h, i) => [...h.slice(1), lvl * act[i]]), elapsedSec: frames * FRAME / session.sampleRate, sizeMB: (frames * FRAME * 4) / 1e6 });
    if (frames % SAVE_EVERY === 0) void deps.save(sess = { ...sess, status: 'recording', activity: activity(), durationSec: s.elapsedSec });
  };

  const onError = (e: Error) => {
    const full = e instanceof StorageFullError;
    set({ running: false, storageFull: full, error: full ? null : e.message });
    // capture has already marked the session interrupted; add what lit the windows.
    void deps.save(sess = { ...sess, status: 'interrupted', activity: activity(), durationSec: s.elapsedSec });
  };

  async function start() {
    if (sess.durationSec > 0 || sess.status === 'ready' || sess.status === 'interrupted' || sess.status === 'error' || sess.status === 'splitting') {
      await deps.clear?.(session.id);
      sess = { ...sess, durationSec: 0, activity: new Uint8Array(0), splitProgress: undefined, sizeBytes: undefined };
    }
    frames = 0; bytes = new Uint8Array(4 * 1024); ring = [];
    set({ running: true, storageFull: false, error: null, elapsedSec: 0, sizeMB: 0, activity: Array(n).fill(0), hist: session.sources.map(() => Array(HIST).fill(0)) });
    await deps.save(sess = { ...sess, status: 'recording', gateOffset: s.gateOffset });
    try { cap = await deps.capture({ sessionId: session.id, onFrame, onError }); }
    catch (e) { set({ running: false, error: (e as Error).name === 'MicBlockedError' ? 'Mic blocked: allow it in Chrome site settings' : (e as Error).message }); await deps.save(sess = { ...sess, status: 'calibrated' }); }
  }
  async function stop() {
    set({ running: false });
    const c = cap; cap = null;
    const { durationSec } = c ? await c.stop() : { durationSec: s.elapsedSec };
    await deps.save(sess = { ...sess, status: 'splitting', splitProgress: 0, durationSec, activity: activity(), gateOffset: s.gateOffset, sizeBytes: Math.round(durationSec * session.sampleRate * 4) });
    deps.split(session.id);
  }

  return {
    get state() { return s; },
    activityBytes: activity,
    toggle: () => (s.running ? stop() : start()),
    async setGateOffset(o: number) {
      const g = clampOffset(o);
      set({ gateOffset: g });
      if (!s.running) await deps.save(sess = { ...sess, gateOffset: g });
      else sess = { ...sess, gateOffset: g };
    },
    dispose() { if (s.running) void stop(); },
  };
}

export const gateLabel = (o: number) => (o === 0 ? 'AUTO' : `AUTO ${o > 0 ? '+' : '−'}${Math.abs(o)}`);
export const gateDbLabel = (floor: number | undefined, o: number) => `gate ${Math.round(gateThresholdDb(floor ?? -70, o))} dB`;
export { GATE_STEP_DB };

/** React binding. Under reduced motion the screen refreshes 4× a second instead of every frame. */
export function useRecorder(session: Session, deps?: Partial<RecDeps>) {
  const [state, setState] = useState<RecState | null>(null);
  const { viewMode, setViewMode } = useView();
  const rec = useMemo(() => {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last = 0;
    return createRecorder(session, {
      capture: deps?.capture ?? startCapture,
      match: deps?.match ?? ((win, profiles, floorDb) => matchFrame(win, profiles, floorDb, workerEmbed)),
      save: deps?.save ?? saveSession,
      split: deps?.split ?? ((id) => startSplit(id)),
      clear: deps?.clear ?? clearTake,
    }, (s) => { const now = performance.now(); if (!reduce || !s.running || now - last > 250) { last = now; setState(s); } });
  }, [session.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => rec.dispose(), [rec]);
  const s = state ?? rec.state;
  return { ...s, viewMode, setViewMode, toggle: rec.toggle, setGateOffset: rec.setGateOffset };
}
