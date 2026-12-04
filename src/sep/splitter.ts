import type { SourceKind } from '../audio/types';

export type SplitSource = { id: string; kind: SourceKind; profile: Float32Array };

/** The seam for "make the tracks": the on-phone splitter now, a server HQ pass later. */
export interface Splitter {
  split(mix: Float32Array, sr: number, sources: SplitSource[], onProgress: (p: number) => void): Promise<Record<string, Float32Array>>;
}
