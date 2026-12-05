import { MAX_SOURCES, SOURCE_COLORS, type Source, type SourceKind } from '../audio/types';

export type AddResult = { ok: true; list: Source[] } | { ok: false; reason: 'blank' | 'full' };

/** Adds a source to the lineup; each slot keeps its fixed colour. */
export function addSource(list: Source[], name: string, kind: SourceKind): AddResult {
  const n = name.trim();
  if (!n) return { ok: false, reason: 'blank' };
  if (list.length >= MAX_SOURCES) return { ok: false, reason: 'full' };
  const id = `src${list.length + 1}`;
  return { ok: true, list: [...list, { id, name: n.slice(0, 12), kind, color: SOURCE_COLORS[list.length], micPreset: 'off', mute: false, solo: false }] };
}

export function removeSource(list: Source[], i: number): Source[] {
  return list.filter((_, k) => k !== i).map((s, k) => ({ ...s, id: `src${k + 1}`, color: SOURCE_COLORS[k] }));
}

/** Renames or re-kinds one source; a blank name is allowed while typing and caught before calibrating. */
export function updateSource(list: Source[], i: number, patch: Partial<Pick<Source, 'name' | 'kind'>>): Source[] {
  return list.map((s, k) => (k === i ? { ...s, ...patch, name: patch.name !== undefined ? patch.name.slice(0, 12) : s.name } : s));
}
export const lineupReady = (list: Source[]) => list.length > 0 && list.every((s) => s.name.trim());
