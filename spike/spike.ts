import * as ort from 'onnxruntime-web';
import { fetchModel, MODEL_FILES, type ModelKey } from '../src/sep/models';
import { runnerFor, type Runner } from '../src/sep/runner';
import { makeEmbedder, type Embedder } from '../src/sep/methods/embed';
import { profileFrom, splitByTurns } from '../src/sep/methods/turns';
import { splitTwoVoices } from '../src/sep/methods/sepformer';
import { splitVoiceInstrument } from '../src/sep/methods/spleeter';

ort.env.wasm.numThreads = 1;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const runners: Partial<Record<ModelKey, Runner>> = {};
let embed: Embedder | null = null;
let sr = 48000;
const profiles: (Float32Array | null)[] = [null, null];
let take: Float32Array | null = null;
const results: { method: string; seconds: number; procSec: number; rtf: number; outputs: { name: string; score?: number }[] }[] = [];
const paint = () => new Promise((r) => setTimeout(r, 30));

function report() {
  const lines = [
    `Stem Spitter splitting test · ${new Date().toLocaleString()}`,
    `Device: ${navigator.userAgent}`,
    `Cores: ${navigator.hardwareConcurrency ?? '?'} · memory: ${(navigator as any).deviceMemory ?? '?'} GB · mic rate: ${sr} Hz`,
    ...results.map((r) => `- ${r.method}: ${r.seconds.toFixed(1)} s take, processed in ${r.procSec.toFixed(1)} s (×${r.rtf.toFixed(2)} realtime) · ` + r.outputs.map((o) => `${o.name} ${o.score ?? '?'}/5`).join(', ')),
  ];
  $<HTMLTextAreaElement>('report').value = lines.join('\n');
}

$('load').onclick = async () => {
  $<HTMLButtonElement>('load').disabled = true;
  const keys = Object.keys(MODEL_FILES) as ModelKey[];
  const total = keys.reduce((a, k) => a + MODEL_FILES[k].mb, 0);
  let doneMb = 0;
  try {
    for (const k of keys) {
      $('loadMsg').textContent = `Downloading ${MODEL_FILES[k].file}…`;
      const bytes = await fetchModel(k, (got) => { $('loadBar').style.width = `${Math.min(100, ((doneMb + got / 1e6) / total) * 100)}%`; });
      doneMb += MODEL_FILES[k].mb;
      $('loadMsg').textContent = `Starting ${MODEL_FILES[k].file}…`;
      await paint();
      const s = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
      runners[k] = runnerFor(ort as never, s as never);
    }
    embed = makeEmbedder(runners.embed!);
    $('loadMsg').textContent = 'Models ready.';
    $('loadBar').style.width = '100%';
    $<HTMLButtonElement>('enA').disabled = false;
    $<HTMLButtonElement>('enB').disabled = false;
  } catch (e) {
    $('loadMsg').textContent = `Couldn't load: ${(e as Error).message}`;
    $<HTMLButtonElement>('load').disabled = false;
  }
};

/** Raw mic capture (no echo cancel / noise suppression / AGC). */
async function capture(seconds: number, onTick: (left: number) => void, stopBtn?: HTMLButtonElement): Promise<Float32Array> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
  const ctx = new AudioContext();
  sr = ctx.sampleRate;
  const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), chunks: Float32Array[] = [];
  proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  src.connect(proc); proc.connect(ctx.destination);
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    let stop = false;
    if (stopBtn) stopBtn.onclick = () => { stop = true; };
    const iv = setInterval(() => {
      const left = seconds - (performance.now() - t0) / 1000;
      onTick(Math.max(0, left));
      if (left <= 0 || stop) { clearInterval(iv); resolve(); }
    }, 100);
  });
  proc.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop()); await ctx.close();
  const n = chunks.reduce((a, c) => a + c.length, 0), x = new Float32Array(n);
  let o = 0;
  for (const c of chunks) { x.set(c, o); o += c.length; }
  return x;
}

const rmsDb = (x: Float32Array) => { let s = 0; for (const v of x) s += v * v; return 10 * Math.log10(s / x.length + 1e-12); };

for (const [i, id] of [[0, 'enA'], [1, 'enB']] as const) {
  $(id).onclick = async () => {
    const msg = $(id + 'msg');
    try {
      const x = await capture(7, (l) => { msg.innerHTML = `<span class="led rec"></span>listening… ${l.toFixed(1)} s`; });
      if (rmsDb(x) < -45) { msg.innerHTML = '<span class="led"></span>too quiet, try again closer'; return; }
      msg.innerHTML = '<span class="led"></span>learning…'; await paint();
      profiles[i] = await profileFrom(x, sr, embed!);
      msg.innerHTML = '<span class="led on"></span>learned';
      if (profiles[0] && profiles[1]) $<HTMLButtonElement>('rec').disabled = false;
    } catch (e) { msg.textContent = `Mic problem: ${(e as Error).message}`; }
  };
}

$('rec').onclick = async () => {
  const btn = $<HTMLButtonElement>('rec');
  const stopBtn = document.createElement('button');
  stopBtn.textContent = '■ Stop';
  btn.after(stopBtn); btn.disabled = true;
  take = await capture(30, (l) => { $('recMsg').textContent = `recording… ${(30 - l).toFixed(1)} s`; }, stopBtn);
  stopBtn.remove(); btn.disabled = false; btn.textContent = '● Record again';
  $('recMsg').textContent = `take: ${(take.length / sr).toFixed(1)} s`;
  for (const m of ['mTurns', 'mSep', 'mSpl']) $<HTMLButtonElement>(m).disabled = false;
};

function wav16(x: Float32Array, rate: number): Blob {
  const b = new DataView(new ArrayBuffer(44 + x.length * 2)), w = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return new Blob([b.buffer], { type: 'audio/wav' });
}

async function runMethod(name: string, fn: (onP: (p: number) => void) => Promise<{ name: string; x: Float32Array }[]>) {
  if (!take) return;
  for (const m of ['mTurns', 'mSep', 'mSpl']) $<HTMLButtonElement>(m).disabled = true;
  $('splitMsg').textContent = `${name}: working… (the page may freeze, that's expected)`;
  $('splitBar').style.width = '0%';
  await paint();
  const t0 = performance.now();
  try {
    const outs = await fn((p) => { $('splitBar').style.width = `${Math.round(p * 100)}%`; });
    const procSec = (performance.now() - t0) / 1000, seconds = take.length / sr;
    const r = { method: name, seconds, procSec, rtf: procSec / seconds, outputs: outs.map((o) => ({ name: o.name, score: undefined as number | undefined })) };
    results.push(r);
    $('splitMsg').textContent = `${name}: done in ${procSec.toFixed(1)} s (×${r.rtf.toFixed(2)} realtime)`;
    const box = document.createElement('div');
    box.className = 'out';
    box.innerHTML = `<b>${name}</b>`;
    const mixA = document.createElement('audio'); mixA.controls = true; mixA.src = URL.createObjectURL(wav16(take, sr));
    box.append('Original take', mixA);
    outs.forEach((o, i) => {
      const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(wav16(o.x, sr));
      const stars = document.createElement('div'); stars.className = 'row stars';
      for (let s = 1; s <= 5; s++) {
        const b = document.createElement('button'); b.textContent = String(s);
        b.onclick = () => { r.outputs[i].score = s; [...stars.children].forEach((c, k) => c.classList.toggle('on', k < s)); report(); };
        stars.append(b);
      }
      box.append(o.name, a, stars);
    });
    $('outs').prepend(box);
    report();
  } catch (e) {
    $('splitMsg').textContent = `${name} failed: ${(e as Error).message}`;
  }
  for (const m of ['mTurns', 'mSep', 'mSpl']) $<HTMLButtonElement>(m).disabled = false;
}

$('mTurns').onclick = () => runMethod('Turns', async (p) => {
  const [a, b] = await splitByTurns(take!, sr, profiles as Float32Array[], embed!, p);
  return [{ name: 'Source A', x: a }, { name: 'Source B', x: b }];
});
$('mSep').onclick = () => runMethod('Overlap (SepFormer)', async (p) => {
  const [a, b] = await splitTwoVoices(take!, sr, profiles as Float32Array[], runners.sepformer!, embed!, p);
  return [{ name: 'Source A', x: a }, { name: 'Source B', x: b }];
});
$('mSpl').onclick = () => runMethod('Voice / instrument (Spleeter)', async (p) => {
  const { vocals, accompaniment } = await splitVoiceInstrument(take!, sr, runners.vocals!, runners.accompaniment!, p);
  return [{ name: 'Voice (A)', x: vocals }, { name: 'Instrument (B)', x: accompaniment }];
});

$('copy').onclick = async () => {
  report();
  try { await navigator.clipboard.writeText($<HTMLTextAreaElement>('report').value); $('copyMsg').textContent = 'Copied'; }
  catch { $<HTMLTextAreaElement>('report').select(); $('copyMsg').textContent = 'Select-all and copy by hand'; }
};
report();
