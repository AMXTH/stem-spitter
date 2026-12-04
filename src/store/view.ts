import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MeterMode } from '../ui/hw/kit';

export const useView = create<{ viewMode: MeterMode; setViewMode: (m: MeterMode) => void }>()(
  persist((set) => ({ viewMode: 'meter', setViewMode: (viewMode) => set({ viewMode }) }), { name: 'ss.view.v1' }),
);
