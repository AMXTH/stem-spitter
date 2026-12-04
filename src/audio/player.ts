import type { Preset } from './types';
import { buildChain } from '../export/presets';

export interface PlayerTrack { id: string; pcm: Float32Array }
export interface Player {
  readonly duration: number;
  play(): void; pause(): void; seek(t: number): void;
  position(): number; playing(): boolean;
  setGain(id: string, g: number): void;
  setPreset(id: string, p: Preset): void;
  onEnd(f: () => void): void;
  dispose(): void;
}

/** Plays every stem in sync, each through its own live preset chain and gain. */
export function createPlayer(tracks: PlayerTrack[], sr: number): Player {
  const duration = Math.max(0, ...tracks.map((t) => t.pcm.length)) / sr;
  let ctx: AudioContext | null = null, offset = 0, startedAt = 0, live: AudioBufferSourceNode[] = [], end: (() => void) | null = null;
  const gains = new Map<string, number>(), presets = new Map<string, Preset>();
  type Node = { entry: GainNode; chain: { input: AudioNode; output: AudioNode }; gain: GainNode; buf: AudioBuffer };
  const nodes = new Map<string, Node>();

  const ensure = () => {
    if (ctx) return ctx;
    ctx = new AudioContext({ sampleRate: sr });
    for (const t of tracks) {
      const buf = ctx.createBuffer(1, Math.max(1, t.pcm.length), sr);
      buf.copyToChannel(t.pcm as Float32Array<ArrayBuffer>, 0);
      const entry = ctx.createGain(), gain = ctx.createGain();
      gain.gain.value = gains.get(t.id) ?? 1;
      const chain = buildChain(ctx, presets.get(t.id) ?? 'off');
      entry.connect(chain.input); chain.output.connect(gain); gain.connect(ctx.destination);
      nodes.set(t.id, { entry, chain, gain, buf });
    }
    return ctx;
  };
  const stopAll = () => { for (const s of live) { s.onended = null; try { s.stop(); } catch { /* already stopped */ } s.disconnect(); } live = []; };
  const position = () => (live.length && ctx ? Math.min(duration, offset + ctx.currentTime - startedAt) : offset);

  return {
    duration,
    position,
    playing: () => live.length > 0,
    play() {
      const c = ensure();
      void c.resume();
      if (offset >= duration - 0.01) offset = 0;
      stopAll();
      startedAt = c.currentTime + 0.03;
      for (const n of nodes.values()) {
        const s = c.createBufferSource(); s.buffer = n.buf; s.connect(n.entry); s.start(startedAt, offset); live.push(s);
      }
      if (live[0]) live[0].onended = () => { offset = duration; stopAll(); end?.(); };
    },
    pause() { offset = position(); stopAll(); },
    seek(t) { const was = live.length > 0; offset = Math.max(0, Math.min(duration, t)); if (was) this.play(); },
    setGain(id, g) { gains.set(id, g); const n = nodes.get(id); if (n && ctx) n.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.015); },
    setPreset(id, p) {
      presets.set(id, p);
      const n = nodes.get(id); if (!n || !ctx) return;
      n.entry.disconnect(); n.chain.output.disconnect();
      n.chain = buildChain(ctx, p);
      n.entry.connect(n.chain.input); n.chain.output.connect(n.gain);
    },
    onEnd(f) { end = f; },
    dispose() { stopAll(); void ctx?.close(); ctx = null; nodes.clear(); },
  };
}

/** Bar heights 0..1 for a strip, relative to `ref` (the loudest track) so quiet stems look quiet. */
export function peaks(x: Float32Array, bars: number, ref = 0): number[] {
  const out: number[] = [], step = Math.max(1, Math.floor(x.length / bars));
  for (let b = 0; b < bars; b++) { let m = 0; for (let i = b * step, e = Math.min(x.length, i + step); i < e; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } out.push(m); }
  const top = ref || Math.max(1e-9, ...out);
  return out.map((v) => Math.min(1, v / top));
}
