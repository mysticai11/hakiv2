import { Appearance } from 'react-native';
import { create } from 'zustand';
import {
  DEFAULT_BAR_WEIGHT_KG,
  STANDARD_METRIC_PLATES_KG,
} from '../domain/plates';
import type { VolumeLandmarkPreset } from '../domain/fatigue';
import type {
  GymSetup,
  ProfileGoal,
  SoundLevel,
  ThemeMode,
  ThemePreference,
  WeightUnit,
} from '../domain/types';
import { setSoundLevel as setNativeSoundLevel } from '../native/audio';
import { setHapticsEnabled } from '../native/haptics';

export function resolveThemePreference(pref: ThemePreference): ThemeMode {
  if (pref === 'light' || pref === 'dark') return pref;
  try {
    const scheme = Appearance.getColorScheme?.();
    return scheme === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export interface PreferencesState {
  readonly themePreference: ThemePreference;
  readonly theme: ThemeMode;
  readonly unit: WeightUnit;
  readonly weightIncrementKg: number;
  readonly weightIncrementLb: number;
  readonly defaultRestSeconds: number;
  readonly autoStartRest: boolean;
  readonly autoAdvanceExercise: boolean;
  readonly trainingInsightsEnabled: boolean;
  readonly hapticsEnabled: boolean;
  readonly soundLevel: SoundLevel;
  readonly soundEnabled: boolean;
  readonly barWeightKg: number;
  readonly availablePlatesKg: readonly number[];
  readonly volumeLandmarkPreset: VolumeLandmarkPreset;
  readonly profileDisplayName: string;
  readonly profileAvatarUri: string | null;
  readonly profileGoal: ProfileGoal;
  readonly gymSetup: GymSetup;
  readonly onboardingCompleted: boolean;
  setThemePreference: (pref: ThemePreference) => void;
  syncSystemTheme: (resolvedMode: ThemeMode) => void;
  setTheme: (theme: ThemeMode) => void;
  setUnit: (unit: WeightUnit) => void;
  setWeightIncrement: (step: number) => void;
  setDefaultRestSeconds: (seconds: number) => void;
  setAutoStartRest: (enabled: boolean) => void;
  setAutoAdvanceExercise: (enabled: boolean) => void;
  setTrainingInsightsEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setSoundLevel: (level: SoundLevel) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setBarWeightKg: (kg: number) => void;
  setAvailablePlatesKg: (plates: readonly number[]) => void;
  setVolumeLandmarkPreset: (preset: VolumeLandmarkPreset) => void;
  setProfileDisplayName: (name: string) => void;
  setProfileAvatarUri: (uri: string | null) => void;
  setProfileGoal: (goal: ProfileGoal) => void;
  setGymSetup: (setup: GymSetup) => void;
  setOnboardingCompleted: (completed: boolean) => void;
  hydrateFromProfile: (
    prefs: {
      readonly themePreference?: ThemePreference;
      readonly theme?: ThemeMode;
      readonly unit: WeightUnit;
      readonly weightIncrementKg: number;
      readonly weightIncrementLb: number;
      readonly defaultRestSeconds: number;
      readonly autoStartRest: boolean;
      readonly autoAdvanceExercise?: boolean;
      readonly trainingInsightsEnabled?: boolean;
      readonly hapticsEnabled: boolean;
      readonly soundLevel?: SoundLevel | null;
      readonly soundEnabled: boolean;
      readonly barWeightKg?: number;
      readonly availablePlatesKg?: readonly number[];
      readonly volumeLandmarkPreset?: VolumeLandmarkPreset;
      readonly profileDisplayName?: string;
      readonly profileAvatarUri?: string | null;
      readonly profileGoal?: ProfileGoal;
      readonly gymSetup?: GymSetup;
      readonly onboardingCompleted?: boolean;
    },
    options?: { readonly force?: boolean }
  ) => void;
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

function sanitizeGymSetup(setup?: string): GymSetup {
  if (setup === 'full_gym' || setup === 'barbell_db' || setup === 'home_db') {
    return setup;
  }
  return 'full_gym';
}

function sanitizeThemePreference(pref?: string): ThemePreference {
  if (pref === 'system' || pref === 'light' || pref === 'dark') {
    return pref;
  }
  return 'dark';
}

function sanitizeSoundLevel(level?: string | null, fallback: SoundLevel = 'subtle'): SoundLevel {
  if (level === 'off' || level === 'subtle' || level === 'crisp') {
    return level;
  }
  return fallback;
}

function sanitizeDisplayName(name?: string): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  return trimmed.length > 0 ? trimmed.slice(0, 32) : 'Athlete';
}

function sanitizeRestSeconds(seconds?: number): number {
  if (typeof seconds === 'number' && Number.isFinite(seconds)) {
    return Math.max(15, Math.min(600, Math.round(seconds)));
  }
  return 90;
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  themePreference: 'dark',
  theme: 'dark',
  unit: 'kg',
  weightIncrementKg: 2.5,
  weightIncrementLb: 5,
  defaultRestSeconds: 90,
  autoStartRest: true,
  autoAdvanceExercise: true,
  trainingInsightsEnabled: true,
  hapticsEnabled: true,
  soundLevel: 'subtle',
  soundEnabled: true,
  barWeightKg: DEFAULT_BAR_WEIGHT_KG,
  availablePlatesKg: STANDARD_METRIC_PLATES_KG,
  volumeLandmarkPreset: 'intermediate',
  profileDisplayName: 'Athlete',
  profileAvatarUri: null,
  profileGoal: 'Strength',
  gymSetup: 'full_gym',
  onboardingCompleted: false,

  setThemePreference: (pref) => {
    const clean = sanitizeThemePreference(pref);
    const resolved = resolveThemePreference(clean);
    set({ themePreference: clean, theme: resolved });
  },
  syncSystemTheme: (resolvedMode) => {
    if (get().themePreference !== 'system') return;
    if (get().theme === resolvedMode) return;
    set({ theme: resolvedMode });
  },
  setTheme: (theme) => set({ themePreference: theme, theme }),
  setUnit: (unit) => set({ unit: unit === 'lb' ? 'lb' : 'kg' }),
  setWeightIncrement: (step) => {
    if (!Number.isFinite(step) || step <= 0) return;
    if (get().unit === 'lb') {
      set({ weightIncrementLb: step });
    } else {
      set({ weightIncrementKg: step });
    }
  },
  setDefaultRestSeconds: (defaultRestSeconds) =>
    set({ defaultRestSeconds: sanitizeRestSeconds(defaultRestSeconds) }),
  setAutoStartRest: (autoStartRest) => set({ autoStartRest }),
  setAutoAdvanceExercise: (autoAdvanceExercise) => set({ autoAdvanceExercise }),
  setTrainingInsightsEnabled: (trainingInsightsEnabled) => set({ trainingInsightsEnabled }),
  setHapticsEnabled: (enabled) => {
    setHapticsEnabled(enabled);
    set({ hapticsEnabled: enabled });
  },
  setSoundLevel: (level) => {
    const clean = sanitizeSoundLevel(level, 'subtle');
    setNativeSoundLevel(clean);
    set({ soundLevel: clean, soundEnabled: clean !== 'off' });
  },
  setSoundEnabled: (enabled) => {
    const cur = get().soundLevel;
    const nextLevel: SoundLevel = !enabled ? 'off' : cur === 'off' ? 'subtle' : cur;
    setNativeSoundLevel(nextLevel);
    set({ soundLevel: nextLevel, soundEnabled: nextLevel !== 'off' });
  },
  setBarWeightKg: (kg) => set({ barWeightKg: sanitizeBarWeight(kg) }),
  setAvailablePlatesKg: (plates) => set({ availablePlatesKg: sanitizePlates(plates) }),
  setVolumeLandmarkPreset: (preset) =>
    set({ volumeLandmarkPreset: sanitizeVolumePreset(preset) }),
  setProfileDisplayName: (name) => set({ profileDisplayName: sanitizeDisplayName(name) }),
  setProfileAvatarUri: (uri) => set({ profileAvatarUri: uri && uri.trim().length > 0 ? uri : null }),
  setProfileGoal: (goal) => set({ profileGoal: sanitizeProfileGoal(goal) }),
  setGymSetup: (setup) => set({ gymSetup: sanitizeGymSetup(setup) }),
  setOnboardingCompleted: (onboardingCompleted) => set({ onboardingCompleted }),
  hydrateFromProfile: (prefs, _options) => {
    const cur = get();
    const nextThemePref = prefs.themePreference
      ? sanitizeThemePreference(prefs.themePreference)
      : prefs.theme
        ? sanitizeThemePreference(prefs.theme)
        : cur.themePreference;
    const nextTheme = resolveThemePreference(nextThemePref);
    const nextSoundLevel: SoundLevel =
      prefs.soundLevel !== undefined && prefs.soundLevel !== null
        ? sanitizeSoundLevel(prefs.soundLevel, prefs.soundEnabled ? 'subtle' : 'off')
        : prefs.soundEnabled
          ? cur.soundLevel === 'off'
            ? 'subtle'
            : cur.soundLevel
          : 'off';
    const nextSound = nextSoundLevel !== 'off';

    setHapticsEnabled(prefs.hapticsEnabled);
    setNativeSoundLevel(nextSoundLevel);

    set({
      themePreference: nextThemePref,
      theme: nextTheme,
      unit: prefs.unit,
      weightIncrementKg: prefs.weightIncrementKg,
      weightIncrementLb: prefs.weightIncrementLb,
      defaultRestSeconds: sanitizeRestSeconds(prefs.defaultRestSeconds),
      autoStartRest: prefs.autoStartRest,
      autoAdvanceExercise: prefs.autoAdvanceExercise ?? cur.autoAdvanceExercise,
      trainingInsightsEnabled: prefs.trainingInsightsEnabled ?? cur.trainingInsightsEnabled,
      hapticsEnabled: prefs.hapticsEnabled,
      soundLevel: nextSoundLevel,
      soundEnabled: nextSound,
      barWeightKg: sanitizeBarWeight(prefs.barWeightKg),
      availablePlatesKg: sanitizePlates(prefs.availablePlatesKg),
      volumeLandmarkPreset: sanitizeVolumePreset(
        prefs.volumeLandmarkPreset ?? cur.volumeLandmarkPreset
      ),
      profileDisplayName:
        prefs.profileDisplayName !== undefined
          ? sanitizeDisplayName(prefs.profileDisplayName)
          : cur.profileDisplayName,
      profileAvatarUri:
        prefs.profileAvatarUri !== undefined ? prefs.profileAvatarUri : cur.profileAvatarUri,
      profileGoal:
        prefs.profileGoal !== undefined ? sanitizeProfileGoal(prefs.profileGoal) : cur.profileGoal,
      gymSetup: prefs.gymSetup !== undefined ? sanitizeGymSetup(prefs.gymSetup) : cur.gymSetup,
      onboardingCompleted:
        prefs.onboardingCompleted !== undefined
          ? Boolean(prefs.onboardingCompleted)
          : cur.onboardingCompleted,
    });
  },
}));
