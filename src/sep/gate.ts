export const GATE_STEP_DB = 3, GATE_MAX_STEPS = 5;
export const clampOffset = (o: number) => Math.max(-GATE_MAX_STEPS, Math.min(GATE_MAX_STEPS, Math.round(o)));

/** Room noise floor: 90th-percentile 50 ms frame level of a silence take. */
export function measureNoiseFloor(silence: Float32Array, sr = 48000): number {
  const n = Math.round(sr * 0.05), lv: number[] = [];
  for (let i = 0; i + n <= silence.length; i += n) { let e = 0; for (let k = i; k < i + n; k++) e += silence[k] ** 2; lv.push(10 * Math.log10(e / n + 1e-12)); }
  if (!lv.length) return -90;
  lv.sort((a, b) => a - b);
  return lv[Math.min(lv.length - 1, Math.floor(lv.length * 0.9))];
}

export function gateThresholdDb(floorDb: number, offset: number): number {
  return floorDb + 6 + clampOffset(offset) * GATE_STEP_DB;
}

/** Downward gate: 5 ms attack, 120 ms release, -40 dB range, 10 ms RMS detector. */
export function applyGate(x: Float32Array, thresholdDb: number, sr: number): Float32Array {
  const y = new Float32Array(x.length), thr = 10 ** (thresholdDb / 10), floor = 10 ** (-40 / 20);
  const det = Math.exp(-1 / (0.01 * sr)), att = Math.exp(-1 / (0.005 * sr)), rel = Math.exp(-1 / (0.12 * sr));
  let env = 0, g = floor;
  for (let i = 0; i < x.length; i++) {
    env = det * env + (1 - det) * x[i] * x[i];
    const target = env > thr ? 1 : floor;
    g = target > g ? att * g + (1 - att) * target : rel * g + (1 - rel) * target;
    y[i] = x[i] * g;
  }
  return y;
}
