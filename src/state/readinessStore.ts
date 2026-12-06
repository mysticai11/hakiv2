import { create } from 'zustand';

export type ReadinessMode = 'recover' | 'steady' | 'push';

interface ReadinessState {
  readonly mode: ReadinessMode;
  readonly targetRir: number;
  setMode: (mode: ReadinessMode) => void;
  hydrateMode: (mode: ReadinessMode) => void;
}

const TARGET_RIR: Readonly<Record<ReadinessMode, number>> = {
  recover: 3,
  steady: 2,
  push: 1,
};

let persistReadinessHandler: ((mode: ReadinessMode) => Promise<void>) | null = null;

export function bindReadinessPersistence(handler: ((mode: ReadinessMode) => Promise<void>) | null): void {
  persistReadinessHandler = handler;
}

export const useReadinessStore = create<ReadinessState>((set) => ({
  mode: 'steady',
  targetRir: TARGET_RIR.steady,
  setMode: (mode) => {
    set({ mode, targetRir: TARGET_RIR[mode] });
    if (persistReadinessHandler) {
      void persistReadinessHandler(mode).catch(() => {});
    }
  },
  hydrateMode: (mode) => {
    const safeMode: ReadinessMode =
      mode === 'recover' || mode === 'push' ? mode : 'steady';
    set({ mode: safeMode, targetRir: TARGET_RIR[safeMode] });
  },
}));
