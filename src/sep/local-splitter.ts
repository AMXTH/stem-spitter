import type { Splitter, SplitSource } from './splitter';
import type { Embedder } from './methods/embed';
import type { Runner } from './runner';
import { splitByTurns } from './methods/turns';
import { splitVoiceInstrument } from './methods/spleeter';

export type SplitPlan = { spleeter: boolean; voices: string[]; instruments: string[] };

/** Voices and instruments mixed → Spleeter first, then turns within each side. One kind only → turns. */
export function planSplit(sources: Pick<SplitSource, 'id' | 'kind'>[]): SplitPlan {
  const voices = sources.filter((s) => s.kind === 'voice').map((s) => s.id);
  const instruments = sources.filter((s) => s.kind === 'instrument').map((s) => s.id);
  return { spleeter: voices.length > 0 && instruments.length > 0, voices, instruments };
}

export type LocalModels = { embed: Embedder; vocals: Runner; accompaniment: Runner };

export class LocalSplitter implements Splitter {
  constructor(private models: () => Promise<LocalModels>) {}
  async split(mix: Float32Array, sr: number, sources: SplitSource[], onProgress: (p: number) => void) {
    const m = await this.models();
    const plan = planSplit(sources), byId = new Map(sources.map((s) => [s.id, s]));
    const out: Record<string, Float32Array> = {};
    const turns = async (x: Float32Array, ids: string[], p0: number, p1: number) => {
      if (ids.length === 1) { out[ids[0]] = x; return; }
      const stems = await splitByTurns(x, sr, ids.map((id) => byId.get(id)!.profile), m.embed, (p) => onProgress(p0 + (p1 - p0) * p));
      ids.forEach((id, i) => { out[id] = stems[i]; });
    };
    if (plan.spleeter) {
      const { vocals, accompaniment } = await splitVoiceInstrument(mix, sr, m.vocals, m.accompaniment, (p) => onProgress(p * 0.4));
      await turns(vocals, plan.voices, 0.4, 0.7);
      await turns(accompaniment, plan.instruments, 0.7, 1);
    } else {
      await turns(mix, [...plan.voices, ...plan.instruments], 0, 1);
    }
    onProgress(1);
    return out;
  }
}
