import type { Preset } from '../audio/types';

export interface PresetSpec { hpHz: number; lowShelf: [number, number]; presence: [number, number, number]; highShelf: [number, number]; compRatio: number; drive: number }

/** Starting values, to be tuned by ear on real takes. */
export const PRESETS: Record<Exclude<Preset, 'off'>, PresetSpec> = {
  /** Stage dynamic (SM58-style): close-mic warmth, a presence lift, soft top. */
  dynamic: { hpHz: 90, lowShelf: [120, 2], presence: [5000, 5, 1.2], highShelf: [10000, -3], compRatio: 2.5, drive: 0.05 },
  broadcast: { hpHz: 80, lowShelf: [150, 2], presence: [3500, 4, 1], highShelf: [10000, -1], compRatio: 3, drive: 0.1 },
  condenser: { hpHz: 40, lowShelf: [150, 0], presence: [5000, 2, 0.8], highShelf: [12000, 3], compRatio: 1.5, drive: 0 },
  ribbon: { hpHz: 30, lowShelf: [200, 3], presence: [4000, -1, 0.9], highShelf: [9000, -4], compRatio: 1.2, drive: 0.2 },
};
export const PRESET_LABELS: Record<Preset, string> = { off: 'OFF', dynamic: 'DYNMC', broadcast: 'BRDCST', condenser: 'CONDSR', ribbon: 'RIBBON' };
export const PRESET_NAMES: Record<Preset, string> = { off: 'Off', dynamic: 'Dynamic', broadcast: 'Broadcast', condenser: 'Condenser', ribbon: 'Ribbon' };
export const PRESET_ORDER: Preset[] = ['off', 'dynamic', 'broadcast', 'condenser', 'ribbon'];

/** Soft-clip curve: tanh, normalised so full scale stays full scale. */
function driveCurve(amount: number): Float32Array {
  const k = 1 + amount * 6, n = 1024, c = new Float32Array(n), norm = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / norm; }
  return c;
}

/** Builds the preset's node chain on any BaseAudioContext; returns its input and output. */
export function buildChain(ctx: BaseAudioContext, p: Preset): { input: AudioNode; output: AudioNode } {
  const io = ctx.createGain();
  if (p === 'off') return { input: io, output: io };
  const s = PRESETS[p];
  const bq = (type: BiquadFilterType, hz: number, db = 0, q = 0.707) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.gain.value = db; f.Q.value = q; return f; };
  const hp = bq('highpass', s.hpHz), ls = bq('lowshelf', s.lowShelf[0], s.lowShelf[1]), pk = bq('peaking', s.presence[0], s.presence[1], s.presence[2]), hs = bq('highshelf', s.highShelf[0], s.highShelf[1]);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -20; comp.ratio.value = s.compRatio; comp.knee.value = 8; comp.attack.value = 0.008; comp.release.value = 0.18;
  let last: AudioNode = comp;
  io.connect(hp); hp.connect(ls); ls.connect(pk); pk.connect(hs); hs.connect(comp);
  if (s.drive > 0) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(s.drive) as Float32Array<ArrayBuffer>; ws.oversample = '2x'; comp.connect(ws); last = ws; }
  return { input: io, output: last };
}

/** Renders a track through its preset offline. `off` gives the input back untouched. */
export async function renderPreset(x: Float32Array, sr: number, p: Preset): Promise<Float32Array> {
  if (p === 'off' || !x.length) return x;
  const ctx = new OfflineAudioContext(1, x.length, sr);
  const buf = ctx.createBuffer(1, x.length, sr);
  buf.copyToChannel(x as Float32Array<ArrayBuffer>, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const { input, output } = buildChain(ctx, p);
  src.connect(input); output.connect(ctx.destination);
  src.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0).slice();
}
