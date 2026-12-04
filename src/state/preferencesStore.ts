import { create } from 'zustand';
import type { ThemeMode, WeightUnit } from '../domain/types';
import { setSoundEnabled } from '../native/audio';
import { setHapticsEnabled } from '../native/haptics';

export interface PreferencesState {
  readonly theme: ThemeMode;
  readonly unit: WeightUnit;
  readonly weightIncrementKg: number;
  readonly weightIncrementLb: number;
  readonly defaultRestSeconds: number;
  readonly autoStartRest: boolean;
  readonly hapticsEnabled: boolean;
  readonly soundEnabled: boolean;
  setTheme: (theme: ThemeMode) => void;
  setUnit: (unit: WeightUnit) => void;
  setWeightIncrement: (step: number) => void;
  setDefaultRestSeconds: (seconds: number) => void;
  setAutoStartRest: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  hydrateFromProfile: (prefs: {
    readonly theme?: ThemeMode;
    readonly unit: WeightUnit;
    readonly weightIncrementKg: number;
    readonly weightIncrementLb: number;
    readonly defaultRestSeconds: number;
    readonly autoStartRest: boolean;
    readonly hapticsEnabled: boolean;
    readonly soundEnabled: boolean;
  }) => void;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: 'dark',
  unit: 'kg',
  weightIncrementKg: 2.5,
  weightIncrementLb: 5,
  defaultRestSeconds: 90,
  autoStartRest: true,
  hapticsEnabled: true,
  soundEnabled: false,

  setTheme: (theme) => set({ theme }),
  setUnit: (unit) => set({ unit }),
  setWeightIncrement: (step) => {
    if (get().unit === 'lb') {
      set({ weightIncrementLb: step });
    } else {
      set({ weightIncrementKg: step });
    }
  },
  setDefaultRestSeconds: (defaultRestSeconds) =>
    set({ defaultRestSeconds: Math.max(15, Math.round(defaultRestSeconds)) }),
  setAutoStartRest: (autoStartRest) => set({ autoStartRest }),
  setHapticsEnabled: (enabled) => {
    setHapticsEnabled(enabled);
    set({ hapticsEnabled: enabled });
  },
  setSoundEnabled: (enabled) => {
    setSoundEnabled(enabled);
    set({ soundEnabled: enabled });
  },
  hydrateFromProfile: (prefs) => {
    setHapticsEnabled(prefs.hapticsEnabled);
    setSoundEnabled(prefs.soundEnabled);
    set({
      theme: prefs.theme ?? get().theme,
      unit: prefs.unit,
      weightIncrementKg: prefs.weightIncrementKg,
      weightIncrementLb: prefs.weightIncrementLb,
      defaultRestSeconds: prefs.defaultRestSeconds,
      autoStartRest: prefs.autoStartRest,
      hapticsEnabled: prefs.hapticsEnabled,
      soundEnabled: prefs.soundEnabled,
    });
  },
}));
