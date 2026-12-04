import { useEffect, useMemo, useRef, useState } from 'react';
import { MicBlockedError, openMicDefault, type MicSource } from '../audio/capture';
import { rms } from '../audio/levels';
import { measureNoiseFloor } from '../sep/gate';
import { learnProfile } from '../sep/fingerprint';
import { workerEmbed } from '../sep/workerClient';
import { saveSession, type Session } from '../store/sessions';

export const CUE_SEC = 2, ROOM_SEC = 3, TAKE_SEC = 7;

export type CalStep = 'room' | number | 'done';
export interface CalState {
  step: CalStep;
  /** cue: get ready (audio ignored) · take: listening · learning: working out the voice · idle: waiting for the user */
  phase: 'cue' | 'take' | 'learning' | 'idle';
  secondsLeft: number;
  learned: boolean[];
  failed: number | null;
  profiles: (Float32Array | undefined)[];
  floorDb?: number;
  level: number;
  error: null | 'mic-blocked' | 'mic-error' | 'models';
}
type Learn = (take: Float32Array, sr: number) => Promise<{ ok: true; profile: Float32Array } | { ok: false; reason: string }>;
export interface CalDeps { openMic: () => Promise<MicSource>; learn: Learn }

/** Sample-driven calibration: the countdown follows the audio that has actually arrived. */
export function createCalibrator(n: number, deps: CalDeps, onChange: (s: CalState) => void) {
  let s: CalState = { step: 'room', phase: 'idle', secondsLeft: ROOM_SEC, learned: Array(n).fill(false), failed: null, profiles: Array(n).fill(undefined), level: 0, error: null };
  let mic: MicSource | null = null, sr = 48000, buf: Float32Array[] = [], got = 0;
  const set = (p: Partial<CalState>) => { s = { ...s, ...p }; onChange(s); };
  const need = () => (s.phase === 'cue' ? CUE_SEC : s.step === 'room' ? ROOM_SEC : TAKE_SEC) * sr;
  const join = () => { const out = new Float32Array(got); let o = 0; for (const b of buf) { out.set(b.subarray(0, Math.min(b.length, got - o)), o); o += b.length; } return out; };
  const closeMic = async () => { const m = mic; mic = null; if (m) await m.close(); };

  const begin = (step: CalStep) => { buf = []; got = 0; set({ step, phase: 'cue', secondsLeft: CUE_SEC, failed: null, error: null }); };
  const nextAfter = () => {
    const i = s.learned.findIndex((x) => !x);
    if (i < 0) { set({ step: 'done', phase: 'idle', secondsLeft: 0 }); void closeMic(); } else begin(i);
  };

  async function finishTake(step: CalStep, take: Float32Array) {
    if (step === 'room') { set({ floorDb: measureNoiseFloor(take, sr) }); nextAfter(); return; }
    const i = step as number;
    set({ phase: 'learning' });
    let r: Awaited<ReturnType<Learn>>;
    try { r = await deps.learn(take, sr); }
    catch { set({ failed: i, phase: 'idle', error: 'models' }); void closeMic(); return; }
    if (r.ok) {
      const learned = s.learned.slice(), profiles = s.profiles.slice();
      learned[i] = true; profiles[i] = r.profile;
      set({ learned, profiles });
      nextAfter();
    } else {
      const learned = s.learned.slice(); learned[i] = false;
      set({ learned, failed: i, phase: 'idle' });
      void closeMic();
    }
  }

  function onBlock(b: Float32Array) {
    set({ level: rms(b) });
    if (s.phase !== 'cue' && s.phase !== 'take') return;
    if (s.phase === 'take') buf.push(b);
    got += b.length;
    const left = need() - got;
    if (left > 0) { set({ secondsLeft: Math.ceil(left / sr) }); return; }
    if (s.phase === 'cue') {
      buf = []; got = 0;
      set({ phase: 'take', secondsLeft: s.step === 'room' ? ROOM_SEC : TAKE_SEC });
      return;
    }
    const take = join();
    buf = []; got = 0;
    void finishTake(s.step, take);
  }

  async function ensureMic(): Promise<boolean> {
    if (mic) return true;
    try { mic = await deps.openMic(); sr = mic.sampleRate; mic.onBlock(onBlock); set({ error: null }); return true; }
    catch (e) { set({ error: e instanceof MicBlockedError || (e as Error)?.name === 'NotAllowedError' ? 'mic-blocked' : 'mic-error', phase: 'idle' }); return false; }
  }

  return {
    get state() { return s; },
    async start() { if (await ensureMic()) begin('room'); },
    async redo(i: number) {
      const learned = s.learned.slice(); learned[i] = false;
      set({ learned });
      if (await ensureMic()) begin(i);
    },
    stop: closeMic,
  };
}

/** React binding: runs the calibrator for a session and saves the lineup when every source is learned. */
export function useCalibration(session: Session | undefined, deps?: Partial<CalDeps>) {
  const [state, setState] = useState<CalState | null>(null);
  const cal = useMemo(() => session ? createCalibrator(session.sources.length, {
    openMic: deps?.openMic ?? openMicDefault,
    learn: deps?.learn ?? ((take, sr) => learnProfile(take, sr, workerEmbed)),
  }, setState) : null, [session?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = useRef<Promise<void> | null>(null);
  useEffect(() => () => { void cal?.stop(); }, [cal]);
  useEffect(() => {
    if (!session || !state || state.step !== 'done' || saved.current) return;
    saved.current = saveSession({ ...session, status: 'calibrated', noiseFloorDb: state.floorDb, sources: session.sources.map((src, i) => ({ ...src, profile: state.profiles[i] })) });
  }, [state, session]);
  const s = state ?? cal?.state;
  return {
    state: s,
    step: s?.step ?? 'room', secondsLeft: s?.secondsLeft ?? 0, learned: s?.learned ?? [], failed: s?.failed ?? null,
    ready: !!s && s.learned.length > 0 && s.learned.every(Boolean) && s.floorDb !== undefined && s.step === 'done',
    start: () => { saved.current = null; return cal?.start(); },
    redo: (i: number) => { saved.current = null; return cal?.redo(i); },
    /** Resolves once the learned lineup is stored. */
    saved: () => saved.current ?? Promise.resolve(),
  };
}
