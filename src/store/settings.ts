import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Settings = { ghToken: string; setToken(t: string): void };

export const useSettings = create<Settings>()(
  persist((set) => ({ ghToken: '', setToken: (ghToken) => set({ ghToken }) }), { name: 'ss.settings.v1' }),
);
