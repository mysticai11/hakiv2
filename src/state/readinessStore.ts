import { create } from 'zustand';

export type ReadinessMode = 'recover' | 'steady' | 'push';

interface ReadinessState {
  readonly mode: ReadinessMode;
  readonly targetRir: number;
  setMode: (mode: ReadinessMode) => void;
}

const TARGET_RIR: Readonly<Record<ReadinessMode, number>> = {
  recover: 3,
  steady: 2,
  push: 1,
};

export const useReadinessStore = create<ReadinessState>((set) => ({
  mode: 'steady',
  targetRir: TARGET_RIR.steady,
  setMode: (mode) => set({ mode, targetRir: TARGET_RIR[mode] }),
}));
