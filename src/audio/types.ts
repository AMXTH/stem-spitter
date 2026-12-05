export type SourceKind = 'voice' | 'instrument';
export type Preset = 'off' | 'dynamic' | 'broadcast' | 'condenser' | 'ribbon';
export interface Source { id: string; name: string; kind: SourceKind; color: string; profile?: Float32Array; micPreset: Preset; mute: boolean; solo: boolean }
export const SR = 48000;
export const MAX_SOURCES = 4;
export const SOURCE_COLORS = ['#F2B632', '#4FC9BD', '#EF7193', '#8FB1FF'];
