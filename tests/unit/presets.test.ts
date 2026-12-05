import { describe, it, expect, vi, afterEach } from 'vitest';
import { PRESETS, renderPreset, PRESET_LABELS } from '../../src/export/presets';

class FakeNode { connect = vi.fn((n: unknown) => n); type = ''; frequency = { value: 0 }; gain = { value: 0 }; Q = { value: 0 }; threshold = { value: 0 }; ratio = { value: 0 }; knee = { value: 0 }; attack = { value: 0 }; release = { value: 0 }; curve: Float32Array | null = null; oversample = ''; buffer: unknown = null; start = vi.fn(); }
class FakeOffline {
  static last: FakeOffline;
  nodes: FakeNode[] = [];
  destination = new FakeNode();
  constructor(public ch: number, public len: number, public sr: number) { FakeOffline.last = this; }
  private mk() { const n = new FakeNode(); this.nodes.push(n); return n; }
  createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { copyToChannel: (x: Float32Array) => d.set(x), getChannelData: () => d }; }
  createBufferSource() { return this.mk(); }
  createBiquadFilter() { return this.mk(); }
  createDynamicsCompressor() { return this.mk(); }
  createWaveShaper() { return this.mk(); }
  createGain() { return this.mk(); }
  async startRendering() { const d = new Float32Array(this.len).fill(0.5); return { getChannelData: () => d }; }
}

afterEach(() => { vi.unstubAllGlobals(); });

describe('mic presets', () => {
  it('off returns the input unchanged', async () => {
    const x = new Float32Array([0.1, -0.2, 0.3]);
    const y = await renderPreset(x, 48000, 'off');
    expect(Array.from(y)).toEqual(Array.from(x));
  });

  it('renders the broadcast chain offline at the right settings', async () => {
    vi.stubGlobal('OfflineAudioContext', FakeOffline);
    const y = await renderPreset(new Float32Array(480), 48000, 'broadcast');
    expect(y.length).toBe(480);
    const f = FakeOffline.last.nodes.filter((n) => n.type);
    expect(f.map((n) => n.type)).toEqual(['highpass', 'lowshelf', 'peaking', 'highshelf']);
    expect(f[0].frequency.value).toBe(PRESETS.broadcast.hpHz);
    expect(f[2].gain.value).toBe(4);
    expect(FakeOffline.last.nodes.some((n) => n.ratio.value === 3)).toBe(true);
  });

  it('has a short label for each preset', () => {
    expect(PRESET_LABELS).toEqual({ off: 'OFF', dynamic: 'DYNMC', broadcast: 'BRDCST', condenser: 'CONDSR', ribbon: 'RIBBON' });
  });

  it('each track keeps its own preset: dynamic and condenser differ (note #5)', () => {
    expect(PRESETS.dynamic.presence).not.toEqual(PRESETS.condenser.presence);
    expect(PRESETS.dynamic.hpHz).toBe(90);
  });
});
