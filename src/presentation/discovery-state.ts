import { create } from 'zustand';
import type { Point } from '@/domain/capsule';

export const useDiscovery = create<{ point: Point | null; setPoint: (point: Point | null) => void }>((set) => ({
  point: null,
  setPoint: (point) => set({ point }),
}));
