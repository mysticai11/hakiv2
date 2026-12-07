import { create } from 'zustand';
import {
  DEFAULT_BAR_WEIGHT_KG,
  STANDARD_METRIC_PLATES_KG,
} from '../domain/plates';
import type { VolumeLandmarkPreset } from '../domain/fatigue';
import type { ProfileGoal, ThemeMode, WeightUnit } from '../domain/types';
import { setSoundEnabled } from '../native/audio';
import { setHapticsEnabled } from '../native/haptics';

export interface PreferencesState {
  readonly theme: ThemeMode;
  readonly unit: WeightUnit;
  readonly weightIncrementKg: number;
  readonly weightIncrementLb: number;
  readonly defaultRestSeconds: number;
  readonly autoStartRest: boolean;
  readonly autoAdvanceExercise: boolean;
  readonly trainingInsightsEnabled: boolean;
  readonly hapticsEnabled: boolean;
  readonly soundEnabled: boolean;
  readonly barWeightKg: number;
  readonly availablePlatesKg: readonly number[];
  readonly volumeLandmarkPreset: VolumeLandmarkPreset;
  readonly profileDisplayName: string;
  readonly profileAvatarUri: string | null;
  readonly profileGoal: ProfileGoal;
  readonly onboardingCompleted: boolean;
  setTheme: (theme: ThemeMode) => void;
  setUnit: (unit: WeightUnit) => void;
  setWeightIncrement: (step: number) => void;
  setDefaultRestSeconds: (seconds: number) => void;
  setAutoStartRest: (enabled: boolean) => void;
  setAutoAdvanceExercise: (enabled: boolean) => void;
  setTrainingInsightsEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBarWeightKg: (kg: number) => void;
  setAvailablePlatesKg: (plates: readonly number[]) => void;
  setVolumeLandmarkPreset: (preset: VolumeLandmarkPreset) => void;
  setProfileDisplayName: (name: string) => void;
  setProfileAvatarUri: (uri: string | null) => void;
  setProfileGoal: (goal: ProfileGoal) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  hydrateFromProfile: (prefs: {
    readonly theme?: ThemeMode;
    readonly unit: WeightUnit;
    readonly weightIncrementKg: number;
    readonly weightIncrementLb: number;
    readonly defaultRestSeconds: number;
    readonly autoStartRest: boolean;
    readonly autoAdvanceExercise?: boolean;
    readonly trainingInsightsEnabled?: boolean;
    readonly hapticsEnabled: boolean;
    readonly soundEnabled: boolean;
    readonly barWeightKg?: number;
    readonly availablePlatesKg?: readonly number[];
    readonly volumeLandmarkPreset?: VolumeLandmarkPreset;
    readonly profileDisplayName?: string;
    readonly profileAvatarUri?: string | null;
    readonly profileGoal?: ProfileGoal;
    readonly onboardingCompleted?: boolean;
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

function sanitizeProfileGoal(goal?: string): ProfileGoal {
  if (goal === 'Strength' || goal === 'Hypertrophy' || goal === 'Recomp' || goal === 'General') {
    return goal;
  }
  return 'Strength';
}

function sanitizeDisplayName(name?: string): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  return trimmed.length > 0 ? trimmed.slice(0, 32) : 'Athlete';
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: 'dark',
  unit: 'kg',
  weightIncrementKg: 2.5,
  weightIncrementLb: 5,
  defaultRestSeconds: 90,
  autoStartRest: true,
  autoAdvanceExercise: true,
  trainingInsightsEnabled: true,
  hapticsEnabled: true,
  soundEnabled: false,
  barWeightKg: DEFAULT_BAR_WEIGHT_KG,
  availablePlatesKg: STANDARD_METRIC_PLATES_KG,
  volumeLandmarkPreset: 'intermediate',
  profileDisplayName: 'Athlete',
  profileAvatarUri: null,
  profileGoal: 'Strength',
  onboardingCompleted: false,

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
  setAutoAdvanceExercise: (autoAdvanceExercise) => set({ autoAdvanceExercise }),
  setTrainingInsightsEnabled: (trainingInsightsEnabled) => set({ trainingInsightsEnabled }),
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
  setProfileDisplayName: (name) => set({ profileDisplayName: sanitizeDisplayName(name) }),
  setProfileAvatarUri: (uri) => set({ profileAvatarUri: uri && uri.trim().length > 0 ? uri : null }),
  setProfileGoal: (goal) => set({ profileGoal: sanitizeProfileGoal(goal) }),
  setOnboardingCompleted: (onboardingCompleted) => set({ onboardingCompleted }),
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
      autoAdvanceExercise: prefs.autoAdvanceExercise ?? get().autoAdvanceExercise,
      trainingInsightsEnabled:
        prefs.trainingInsightsEnabled ?? get().trainingInsightsEnabled,
      hapticsEnabled: prefs.hapticsEnabled,
      soundEnabled: prefs.soundEnabled,
      barWeightKg: sanitizeBarWeight(prefs.barWeightKg),
      availablePlatesKg: sanitizePlates(prefs.availablePlatesKg),
      volumeLandmarkPreset: sanitizeVolumePreset(
        prefs.volumeLandmarkPreset ?? get().volumeLandmarkPreset
      ),
      profileDisplayName:
        prefs.profileDisplayName !== undefined
          ? sanitizeDisplayName(prefs.profileDisplayName)
          : get().profileDisplayName,
      profileAvatarUri:
        prefs.profileAvatarUri !== undefined ? prefs.profileAvatarUri : get().profileAvatarUri,
      profileGoal:
        prefs.profileGoal !== undefined
          ? sanitizeProfileGoal(prefs.profileGoal)
          : get().profileGoal,
      onboardingCompleted:
        prefs.onboardingCompleted !== undefined
          ? Boolean(prefs.onboardingCompleted)
          : get().onboardingCompleted,
    });
  },
}));
