import { create } from 'zustand';

/** What the owner is looking at right now; dev notes attach it automatically. */
export type ProbeCtx = { route?: string; screen?: string; sessionId?: string; phase?: string; skin?: string };

export const useProbe = create<{ ctx: ProbeCtx; set(c: ProbeCtx): void }>((set) => ({
  ctx: {},
  set: (c) => set({ ctx: c }),
}));
