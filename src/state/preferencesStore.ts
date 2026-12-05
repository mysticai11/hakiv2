import { create } from 'zustand';
import {
  DEFAULT_BAR_WEIGHT_KG,
  STANDARD_METRIC_PLATES_KG,
} from '../domain/plates';
import type { VolumeLandmarkPreset } from '../domain/fatigue';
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
  readonly barWeightKg: number;
  readonly availablePlatesKg: readonly number[];
  readonly volumeLandmarkPreset: VolumeLandmarkPreset;
  setTheme: (theme: ThemeMode) => void;
  setUnit: (unit: WeightUnit) => void;
  setWeightIncrement: (step: number) => void;
  setDefaultRestSeconds: (seconds: number) => void;
  setAutoStartRest: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBarWeightKg: (kg: number) => void;
  setAvailablePlatesKg: (plates: readonly number[]) => void;
  setVolumeLandmarkPreset: (preset: VolumeLandmarkPreset) => void;
  hydrateFromProfile: (prefs: {
    readonly theme?: ThemeMode;
    readonly unit: WeightUnit;
    readonly weightIncrementKg: number;
    readonly weightIncrementLb: number;
    readonly defaultRestSeconds: number;
    readonly autoStartRest: boolean;
    readonly hapticsEnabled: boolean;
    readonly soundEnabled: boolean;
    readonly barWeightKg?: number;
    readonly availablePlatesKg?: readonly number[];
    readonly volumeLandmarkPreset?: VolumeLandmarkPreset;
  }) => void;
}

function sanitizeBarWeight(kg?: number): number {
  if (typeof kg === 'number' && Number.isFinite(kg) && kg >= 5 && kg <= 50) {
    return Math.round(kg * 4) / 4;
  }
  return DEFAULT_BAR_WEIGHT_KG;
}

function sanitizePlates(plates?: readonly number[]): readonly number[] {
  if (!Array.isArray(plates) || plates.length === 0) {
    return STANDARD_METRIC_PLATES_KG;
  }
  const cleaned = Array.from(
    new Set(
      plates
        .filter((p) => typeof p === 'number' && Number.isFinite(p) && p > 0 && p <= 50)
        .map((p) => Math.round(p * 4) / 4)
    )
  ).sort((a, b) => b - a);
  return cleaned.length > 0 ? cleaned : STANDARD_METRIC_PLATES_KG;
}

function sanitizeVolumePreset(preset?: string): VolumeLandmarkPreset {
  if (preset === 'beginner' || preset === 'intermediate' || preset === 'advanced') {
    return preset;
  }
  return 'intermediate';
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
  barWeightKg: DEFAULT_BAR_WEIGHT_KG,
  availablePlatesKg: STANDARD_METRIC_PLATES_KG,
  volumeLandmarkPreset: 'intermediate',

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
  setBarWeightKg: (kg) => set({ barWeightKg: sanitizeBarWeight(kg) }),
  setAvailablePlatesKg: (plates) => set({ availablePlatesKg: sanitizePlates(plates) }),
  setVolumeLandmarkPreset: (preset) =>
    set({ volumeLandmarkPreset: sanitizeVolumePreset(preset) }),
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
      barWeightKg: sanitizeBarWeight(prefs.barWeightKg),
      availablePlatesKg: sanitizePlates(prefs.availablePlatesKg),
      volumeLandmarkPreset: sanitizeVolumePreset(
        prefs.volumeLandmarkPreset ?? get().volumeLandmarkPreset
      ),
    });
  },
}));
