import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SkinId } from '../ui/skins';

type SkinState = { skinId: SkinId; flips: Record<SkinId, boolean>; flipped: boolean; setSkin(id: SkinId): void; flip(): void };

const initialFlips: Record<SkinId, boolean> = { cream: true, redgreen: false, blueorange: false, violetyellow: false };

export const useSkin = create<SkinState>()(
  persist(
    (set) => ({
      skinId: 'cream',
      flips: initialFlips,
      flipped: true,
      setSkin: (id) => set((s) => ({ skinId: id, flipped: s.flips[id] })),
      flip: () => set((s) => { const f = !s.flips[s.skinId]; return { flips: { ...s.flips, [s.skinId]: f }, flipped: f }; }),
    }),
    { name: 'ss.skin.v1' },
  ),
);
