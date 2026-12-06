/**
 * Scoped Zustand Vault & Active Session Store
 *
 * Architectural Guarantees:
 * - Immediate write-through SQLite WAL persistence via `VaultRepository` on EVERY mutation
 *   (set log, edit, delete, warmup ramp, swap, superset, pause/resume, finish, discard).
 * - Logging any set while paused automatically resumes the session (`resumeActiveSession`).
 * - Stores ONLY persisted timestamps (`startedAtMs`, `pausedAtMs`, `accumulatedPausedMs`, `restEndsAtMs`)
 *   — zero screen-level `setInterval` ticks!
 */

import { create } from 'zustand';
import type { VaultRepository } from '../data/vaultRepository';
import { getExerciseById } from '../domain/exercises/catalog';
import type { VolumeLandmarkPreset } from '../domain/fatigue';
import {
  DEFAULT_BAR_WEIGHT_KG,
  STANDARD_METRIC_PLATES_KG,
} from '../domain/plates';
import {
  acknowledgeRestTimer,
  adjustRestTimer,
  createIdleRestTimerState,
  pauseActiveSession,
  resumeActiveSession,
  startRestTimer,
} from '../domain/timers';
import type {
  ActiveSession,
  ExerciseDefinition,
  MeasurementEntry,
  ProfileGoal,
  ProgramDay,
  RestTimerState,
  SetType,
  ThemeMode,
  TrainingProgram,
  UserProfile,
  WeightEntry,
  WorkoutExercise,
  WorkoutRecord,
  WorkoutSet,
} from '../domain/types';
import {
  buildWarmupRampSets,
  createActiveSessionFromProgramDay,
  createEmptyActiveSession,
  finalizeActiveSessionToWorkout,
  renumberSets,
} from '../domain/workout';
import { restTimerService } from '../native/restTimerService';
import { vaultBackupService } from '../native/vaultBackupService';
import { usePreferencesStore } from './preferencesStore';

export interface DeletedSetUndoSnapshot {
  readonly exerciseIndex: number;
  readonly setIndex: number;
  readonly setRow: WorkoutSet;
  readonly exerciseName: string;
}

export interface CompletedWorkoutSummary {
  readonly workout: WorkoutRecord;
  readonly prCount: number;
}

export interface LogAllExerciseSetsResult {
  readonly loggedCount: number;
  readonly skippedCount: number;
  readonly exerciseCompleted: boolean;
}

export interface ActiveSessionStoreState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly errorMessage: string | null;
  readonly profile: UserProfile | null;
  readonly activeSession: ActiveSession | null;
  readonly restTimer: RestTimerState;
  readonly lastDeletedSet: DeletedSetUndoSnapshot | null;
  readonly lastDeletedWeight: WeightEntry | null;
  readonly lastDeletedMeasurement: MeasurementEntry | null;
  readonly lastCompletedSummary: CompletedWorkoutSummary | null;
  readonly exerciseStickyNotes: Readonly<Record<string, string>>;

  bindRepository: (repo: VaultRepository) => void;
  getRepository: () => VaultRepository | null;
  hydrate: () => Promise<void>;

  startProgramDaySession: (day: ProgramDay, dateKey: string, nowMs?: number, isExtra?: boolean) => Promise<ActiveSession>;
  startEmptySession: (name: string, dateKey: string, nowMs?: number) => Promise<ActiveSession>;
  repeatWorkoutSession: (source: WorkoutRecord, dateKey: string, nowMs?: number) => Promise<ActiveSession>;

  logSet: (params: {
    readonly exerciseIndex: number;
    readonly setIndex: number;
    readonly weightKg: number | null;
    readonly reps: number;
    readonly rir?: number | null;
    readonly nowMs?: number;
    readonly autoStartRest?: boolean;
  }) => Promise<void>;

  applyExercisePrescription: (
    exerciseIndex: number,
    params: {
      readonly weightKg: number | null;
      readonly reps: number;
      readonly rir?: number | null;
    }
  ) => Promise<void>;

  updateSetValues: (
    exerciseIndex: number,
    setIndex: number,
    values: { readonly weightKg?: number | null; readonly reps?: number; readonly rir?: number | null }
  ) => Promise<void>;
  toggleSetCompleted: (exerciseIndex: number, setIndex: number, nowMs?: number) => Promise<void>;
  updateSetType: (exerciseIndex: number, setIndex: number, setType: SetType) => Promise<void>;
  duplicateSet: (exerciseIndex: number, setIndex: number) => Promise<void>;
  deleteSet: (exerciseIndex: number, setIndex: number) => Promise<void>;
  undoDeleteSet: () => Promise<void>;
  clearUndoBanner: () => void;

  addSetToExercise: (exerciseIndex: number) => Promise<void>;
  insertWarmupRamp: (exerciseIndex: number, workingWeightKg: number) => Promise<void>;
  logAllExerciseSets: (exerciseIndex: number, nowMs?: number) => Promise<LogAllExerciseSetsResult>;
  swapExercise: (exerciseIndex: number, newExerciseId: string) => Promise<void>;
  togglePairSuperset: (exerciseIndex: number) => Promise<void>;
  addExerciseToSession: (exerciseId: string) => Promise<void>;

  pauseSession: (nowMs?: number) => Promise<void>;
  resumeSession: (nowMs?: number) => Promise<void>;

  startRest: (durationSeconds: number, exerciseName: string | null, nowMs?: number) => Promise<void>;
  adjustRest: (deltaSeconds: number, nowMs?: number) => Promise<void>;
  dismissRest: () => Promise<void>;

  finishWorkout: (params: {
    readonly overrideDurationMinutes?: number;
    readonly notes?: string;
    readonly nowMs?: number;
  }) => Promise<CompletedWorkoutSummary | null>;
  discardWorkout: () => Promise<void>;
  clearCompletedSummary: () => void;

  // Stage 5 & Stage 6 Vault Mutations
  updateWorkoutRecord: (workout: WorkoutRecord) => Promise<void>;
  deleteWorkoutRecord: (workoutId: string) => Promise<void>;
  logWeightEntry: (params: { readonly weightKg: number; readonly dateKey: string; readonly note?: string }) => Promise<WeightEntry | null>;
  deleteWeightEntry: (entryId: string) => Promise<void>;
  undoDeleteWeight: () => Promise<void>;
  logMeasurementEntry: (entry: Omit<MeasurementEntry, 'id' | 'createdAt'>) => Promise<MeasurementEntry | null>;
  deleteMeasurementEntry: (entryId: string) => Promise<void>;
  undoDeleteMeasurement: () => Promise<void>;
  updateProfile: (patch: Partial<Pick<UserProfile, 'name' | 'tagline' | 'unit' | 'defaultRestSeconds' | 'autoStartRest' | 'hapticsEnabled' | 'soundEnabled' | 'weightIncrementKg' | 'weightIncrementLb' | 'hasCompletedSetup' | 'lastBackupAt' | 'weightGoal'>>) => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setBarWeightKg: (kg: number) => Promise<void>;
  setAvailablePlatesKg: (plates: readonly number[]) => Promise<void>;
  setVolumeLandmarkPreset: (preset: VolumeLandmarkPreset) => Promise<void>;
  setAutoAdvanceExercise: (enabled: boolean) => Promise<void>;
  setProfileDisplayName: (name: string) => Promise<void>;
  setProfileAvatarUri: (uri: string | null) => Promise<void>;
  setProfileGoal: (goal: ProfileGoal) => Promise<void>;
  setOnboardingCompleted: (completed: boolean) => Promise<void>;
  saveExerciseStickyNote: (exerciseId: string, note: string) => Promise<void>;
  updateProgram: (program: TrainingProgram) => Promise<void>;
  addCustomExercise: (def: ExerciseDefinition) => Promise<void>;
}

let boundRepo: VaultRepository | null = null;

async function persistSessionWriteThrough(session: ActiveSession, nowMs: number): Promise<void> {
  if (!boundRepo) return;
  await boundRepo.saveActiveSession(session, nowMs);
}

async function persistRestWriteThrough(state: RestTimerState, nowMs: number): Promise<void> {
  if (!boundRepo) return;
  await boundRepo.saveRestTimerState(state, nowMs);
}

function makeUid(prefix: string, nowMs: number): string {
  return `${prefix}_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;
}

export const useActiveSessionStore = create<ActiveSessionStoreState>((set, get) => ({
  status: 'loading',
  errorMessage: null,
  profile: null,
  activeSession: null,
  restTimer: createIdleRestTimerState(),
  lastDeletedSet: null,
  lastDeletedWeight: null,
  lastDeletedMeasurement: null,
  lastCompletedSummary: null,
  exerciseStickyNotes: {},

  bindRepository: (repo) => {
    boundRepo = repo;
  },

  getRepository: () => boundRepo,

  hydrate: async () => {
    if (!boundRepo) {
      set({ status: 'error', errorMessage: 'Vault repository not initialized.' });
      return;
    }
    try {
      set({ status: 'loading', errorMessage: null });
      const profile = await boundRepo.ensureDefaultProfile();
      const [activeSession, restTimer] = await Promise.all([
        boundRepo.loadActiveSession(),
        boundRepo.loadRestTimerState(),
      ]);
      const [
        theme,
        barWeightKg,
        availablePlatesKg,
        volumeLandmarkPreset,
        exerciseStickyNotes,
        autoAdvanceExercise,
        profileDisplayName,
        profileAvatarUri,
        profileGoal,
        onboardingCompleted,
      ] = await Promise.all([
        boundRepo.getSetting<'dark' | 'light'>('theme', 'dark'),
        boundRepo.getSetting<number>('bar_weight_kg', DEFAULT_BAR_WEIGHT_KG),
        boundRepo.getSetting<readonly number[]>('available_plates_kg', STANDARD_METRIC_PLATES_KG),
        boundRepo.getSetting<VolumeLandmarkPreset>('volume_landmark_preset', 'intermediate'),
        boundRepo.getSetting<Record<string, string>>('exercise_sticky_notes', {}),
        boundRepo.getSetting<boolean>('auto_advance_exercise', true),
        boundRepo.getSetting<string>(
          'profile_display_name',
          profile.name && profile.name !== 'Lifter' ? profile.name : 'Athlete'
        ),
        boundRepo.getSetting<string | null>('profile_avatar_uri', null),
        boundRepo.getSetting<ProfileGoal>('profile_goal', 'Strength'),
        boundRepo.getSetting<boolean>('onboarding_completed', false),
      ]);

      usePreferencesStore.getState().hydrateFromProfile({
        theme,
        unit: profile.unit,
        weightIncrementKg: profile.weightIncrementKg,
        weightIncrementLb: profile.weightIncrementLb,
        defaultRestSeconds: profile.defaultRestSeconds,
        autoStartRest: profile.autoStartRest,
        autoAdvanceExercise,
        hapticsEnabled: profile.hapticsEnabled,
        soundEnabled: profile.soundEnabled,
        barWeightKg,
        availablePlatesKg,
        volumeLandmarkPreset,
        profileDisplayName,
        profileAvatarUri,
        profileGoal,
        onboardingCompleted,
      });

      set({
        status: 'ready',
        errorMessage: null,
        profile,
        activeSession,
        restTimer,
        exerciseStickyNotes: exerciseStickyNotes && typeof exerciseStickyNotes === 'object' ? exerciseStickyNotes : {},
      });
    } catch (err) {
      set({
        status: 'error',
        errorMessage: err instanceof Error ? err.message : 'Failed to hydrate vault.',
      });
    }
  },

  startProgramDaySession: async (day, dateKey, nowMs = Date.now(), isExtra = false) => {
    const profile = get().profile;
    const session = createActiveSessionFromProgramDay({
      sessionId: makeUid('wk', nowMs),
      profileId: profile?.id ?? 'default',
      dateKey,
      nowMs,
      program: profile?.program ?? null,
      day,
      workouts: profile?.workouts ?? [],
      customExercises: profile?.customExercises ?? [],
      isExtra,
    });
    set({ activeSession: session, lastDeletedSet: null, lastCompletedSummary: null });
    await persistSessionWriteThrough(session, nowMs);
    return session;
  },

  startEmptySession: async (name, dateKey, nowMs = Date.now()) => {
    const profile = get().profile;
    const session = createEmptyActiveSession({
      sessionId: makeUid('wk', nowMs),
      profileId: profile?.id ?? 'default',
      dateKey,
      nowMs,
      name,
    });
    set({ activeSession: session, lastDeletedSet: null, lastCompletedSummary: null });
    await persistSessionWriteThrough(session, nowMs);
    return session;
  },

  repeatWorkoutSession: async (source, dateKey, nowMs = Date.now()) => {
    const profile = get().profile;
    const sessionId = makeUid('wk', nowMs);
    const exercises: WorkoutExercise[] = source.exercises.map((ex, eIdx) => ({
      ...ex,
      id: `${sessionId}_e${eIdx}`,
      sets: ex.sets.map((s, sIdx) => ({
        ...s,
        id: `${sessionId}_e${eIdx}_s${sIdx + 1}`,
        setNumber: sIdx + 1,
        plannedWeightKg: s.weightKg,
        plannedReps: s.reps,
        isCompleted: false,
        isPR: false,
        completedAtMs: null,
      })),
    }));
    const session: ActiveSession = {
      id: sessionId,
      profileId: profile?.id ?? 'default',
      name: source.name,
      dateKey,
      programId: source.programId ?? null,
      programDayId: source.programDayId ?? null,
      isExtra: false,
      startedAtMs: nowMs,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises,
    };
    set({ activeSession: session, lastDeletedSet: null, lastCompletedSummary: null });
    await persistSessionWriteThrough(session, nowMs);
    return session;
  },

  logSet: async ({
    exerciseIndex,
    setIndex,
    weightKg,
    reps,
    rir = null,
    nowMs = Date.now(),
    autoStartRest,
  }) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    if (!ex || !ex.sets[setIndex]) return;

    // Auto-resume if session was paused when the lifter logs a set!
    const baseSession = current.isPaused ? resumeActiveSession(current, nowMs) : current;

    const updatedExercises = baseSession.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      const updatedSets = item.sets.map((s, sIdx) => {
        if (sIdx !== setIndex) return s;
        return {
          ...s,
          weightKg,
          reps,
          rir: rir !== undefined ? rir : s.rir ?? null,
          effortSelected: rir !== null && rir !== undefined ? true : s.effortSelected,
          isCompleted: true,
          completedAtMs: nowMs,
        };
      });
      return { ...item, sets: updatedSets };
    });

    const nextSession: ActiveSession = { ...baseSession, exercises: updatedExercises };
    set({ activeSession: nextSession, lastDeletedSet: null });
    await persistSessionWriteThrough(nextSession, nowMs);

    const prefs = usePreferencesStore.getState();
    const shouldStartRest = autoStartRest ?? prefs.autoStartRest;
    const loggedSet = ex.sets[setIndex]!;
    if (shouldStartRest && loggedSet.setType !== 'warmup') {
      const restSec = ex.restSeconds ?? prefs.defaultRestSeconds;
      await get().startRest(restSec, ex.name, nowMs);
    }
  },

  applyExercisePrescription: async (exerciseIndex, { weightKg, reps, rir = null }) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    if (!ex) return;
    const nowMs = Date.now();
    const updatedExercises = current.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      return {
        ...item,
        sets: item.sets.map((s) => {
          if (s.isCompleted || s.setType === 'warmup') return s;
          return {
            ...s,
            weightKg: weightKg !== null ? weightKg : s.weightKg,
            reps: reps > 0 ? reps : s.reps,
            plannedWeightKg: weightKg !== null ? weightKg : s.plannedWeightKg,
            plannedReps: reps > 0 ? reps : s.plannedReps,
            rir: rir !== undefined ? rir : s.rir,
            isCompleted: false,
          };
        }),
      };
    });
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  updateSetValues: async (exerciseIndex, setIndex, values) => {
    const current = get().activeSession;
    const target = current?.exercises[exerciseIndex]?.sets[setIndex];
    if (!current || !target) return;
    const nowMs = Date.now();
    const updatedExercises = current.exercises.map((exercise, eIdx) => {
      if (eIdx !== exerciseIndex) return exercise;
      return {
        ...exercise,
        sets: exercise.sets.map((set, sIdx) =>
          sIdx === setIndex
            ? {
                ...set,
                ...(values.weightKg !== undefined ? { weightKg: values.weightKg } : {}),
                ...(values.reps !== undefined ? { reps: values.reps } : {}),
                ...(values.rir !== undefined ? { rir: values.rir } : {}),
              }
            : set
        ),
      };
    });
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  toggleSetCompleted: async (exerciseIndex, setIndex, nowMs = Date.now()) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    const target = ex?.sets[setIndex];
    if (!ex || !target) return;

    const nextCompleted = !target.isCompleted;
    const baseSession = nextCompleted && current.isPaused ? resumeActiveSession(current, nowMs) : current;

    const updatedExercises = baseSession.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      return {
        ...item,
        sets: item.sets.map((s, sIdx) =>
          sIdx === setIndex
            ? { ...s, isCompleted: nextCompleted, completedAtMs: nextCompleted ? nowMs : null }
            : s
        ),
      };
    });

    const nextSession: ActiveSession = { ...baseSession, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);

    if (nextCompleted && target.setType !== 'warmup' && usePreferencesStore.getState().autoStartRest) {
      await get().startRest(ex.restSeconds ?? usePreferencesStore.getState().defaultRestSeconds, ex.name, nowMs);
    }
  },

  updateSetType: async (exerciseIndex, setIndex, setType) => {
    const current = get().activeSession;
    if (!current) return;
    const nowMs = Date.now();
    const updatedExercises = current.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      return {
        ...item,
        sets: item.sets.map((s, sIdx) => (sIdx === setIndex ? { ...s, setType } : s)),
      };
    });
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  duplicateSet: async (exerciseIndex, setIndex) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    const src = ex?.sets[setIndex];
    if (!ex || !src) return;
    const nowMs = Date.now();
    const copy: WorkoutSet = {
      ...src,
      id: makeUid('set', nowMs),
      isCompleted: false,
      isPR: false,
      completedAtMs: null,
    };
    const nextSets = [...ex.sets.slice(0, setIndex + 1), copy, ...ex.sets.slice(setIndex + 1)];
    const updatedExercises = current.exercises.map((item, eIdx) =>
      eIdx === exerciseIndex ? { ...item, sets: renumberSets(nextSets) } : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  deleteSet: async (exerciseIndex, setIndex) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    const target = ex?.sets[setIndex];
    if (!ex || !target) return;
    const nowMs = Date.now();
    const remaining = ex.sets.filter((_, idx) => idx !== setIndex);
    const updatedExercises = current.exercises.map((item, eIdx) =>
      eIdx === exerciseIndex ? { ...item, sets: renumberSets(remaining) } : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({
      activeSession: nextSession,
      lastDeletedSet: {
        exerciseIndex,
        setIndex,
        setRow: target,
        exerciseName: ex.name,
      },
    });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  undoDeleteSet: async () => {
    const snapshot = get().lastDeletedSet;
    const current = get().activeSession;
    if (!snapshot || !current) return;
    const ex = current.exercises[snapshot.exerciseIndex];
    if (!ex) return;
    const nowMs = Date.now();
    const insertAt = Math.min(snapshot.setIndex, ex.sets.length);
    const restored = [
      ...ex.sets.slice(0, insertAt),
      snapshot.setRow,
      ...ex.sets.slice(insertAt),
    ];
    const updatedExercises = current.exercises.map((item, eIdx) =>
      eIdx === snapshot.exerciseIndex ? { ...item, sets: renumberSets(restored) } : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession, lastDeletedSet: null });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  clearUndoBanner: () => set({ lastDeletedSet: null }),

  addSetToExercise: async (exerciseIndex) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    if (!ex) return;
    const nowMs = Date.now();
    const prev = ex.sets[ex.sets.length - 1];
    const newSet: WorkoutSet = {
      id: makeUid('set', nowMs),
      setNumber: ex.sets.length + 1,
      weightKg: prev?.weightKg ?? null,
      reps: prev?.reps ?? 10,
      plannedWeightKg: prev?.weightKg ?? null,
      plannedReps: prev?.reps ?? 10,
      setType: 'working',
      isCompleted: false,
      rir: null,
      effortSelected: false,
      isPR: false,
      completedAtMs: null,
    };
    const updatedExercises = current.exercises.map((item, eIdx) =>
      eIdx === exerciseIndex ? { ...item, sets: [...item.sets, newSet] } : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  insertWarmupRamp: async (exerciseIndex, workingWeightKg) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    if (!ex) return;
    const nowMs = Date.now();
    const step = ex.incrementKg ?? usePreferencesStore.getState().weightIncrementKg;
    const ramp = buildWarmupRampSets(workingWeightKg, step, makeUid('wu', nowMs));
    const nonWarmupExisting = ex.sets.filter((s) => s.setType !== 'warmup');
    const updatedExercises = current.exercises.map((item, eIdx) =>
      eIdx === exerciseIndex ? { ...item, sets: renumberSets([...ramp, ...nonWarmupExisting]) } : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  logAllExerciseSets: async (exerciseIndex, nowMs = Date.now()) => {
    const current = get().activeSession;
    const targetEx = current?.exercises[exerciseIndex];
    if (!current || !targetEx) {
      return { loggedCount: 0, skippedCount: 0, exerciseCompleted: false };
    }

    let loggedCount = 0;
    let skippedCount = 0;
    let loggedWorkingSet = false;

    const nextSets = targetEx.sets.map((s) => {
      if (s.isCompleted) return s;
      const validLoad = targetEx.bodyweight
        ? s.weightKg === null || (Number.isFinite(s.weightKg) && s.weightKg >= 0)
        : s.weightKg !== null && Number.isFinite(s.weightKg) && s.weightKg > 0;
      const validReps = Number.isInteger(s.reps) && s.reps > 0 && s.reps <= 999;
      if (!validLoad || !validReps) {
        skippedCount += 1;
        return s;
      }
      loggedCount += 1;
      if (s.setType !== 'warmup') {
        loggedWorkingSet = true;
      }
      return {
        ...s,
        isCompleted: true,
        completedAtMs: nowMs,
      };
    });

    if (loggedCount === 0) {
      return { loggedCount: 0, skippedCount, exerciseCompleted: false };
    }

    const baseSession = current.isPaused ? resumeActiveSession(current, nowMs) : current;
    const updatedExercises = baseSession.exercises.map((item, eIdx) =>
      eIdx === exerciseIndex ? { ...item, sets: nextSets } : item
    );
    const nextSession: ActiveSession = { ...baseSession, exercises: updatedExercises };
    set({ activeSession: nextSession, lastDeletedSet: null });
    await persistSessionWriteThrough(nextSession, nowMs);

    const prefs = usePreferencesStore.getState();
    if (loggedWorkingSet && prefs.autoStartRest) {
      await get().startRest(
        targetEx.restSeconds ?? prefs.defaultRestSeconds,
        targetEx.name,
        nowMs
      );
    }

    const workingSets = nextSets.filter((s) => s.setType !== 'warmup');
    const exerciseCompleted =
      workingSets.length > 0
        ? workingSets.every((s) => s.isCompleted)
        : nextSets.length > 0 && nextSets.every((s) => s.isCompleted);

    return { loggedCount, skippedCount, exerciseCompleted };
  },

  swapExercise: async (exerciseIndex, newExerciseId) => {
    const current = get().activeSession;
    const profile = get().profile;
    if (!current) return;
    const cat = getExerciseById(newExerciseId, profile?.customExercises ?? []);
    if (!cat) return;
    const nowMs = Date.now();
    const updatedExercises = current.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      return {
        ...item,
        exerciseId: cat.id,
        name: cat.name,
        primaryMuscle: cat.primaryMuscle,
        secondaryMuscle: cat.secondaryMuscle ?? null,
        equipment: cat.equipment,
        bodyweight: Boolean(cat.bodyweight),
        restSeconds: cat.rest,
        cue: cat.cue,
      };
    });
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  togglePairSuperset: async (exerciseIndex) => {
    const current = get().activeSession;
    if (!current) return;
    const ex = current.exercises[exerciseIndex];
    const nextEx = current.exercises[exerciseIndex + 1];
    if (!ex) return;
    const nowMs = Date.now();

    if (ex.supersetGroupId) {
      const targetGroup = ex.supersetGroupId;
      const updatedExercises = current.exercises.map((item) =>
        item.supersetGroupId === targetGroup ? { ...item, supersetGroupId: null } : item
      );
      const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
      set({ activeSession: nextSession });
      await persistSessionWriteThrough(nextSession, nowMs);
      return;
    }

    if (!nextEx) return;
    const groupId = makeUid('ss', nowMs);
    const updatedExercises = current.exercises.map((item, idx) =>
      idx === exerciseIndex || idx === exerciseIndex + 1
        ? { ...item, supersetGroupId: groupId }
        : item
    );
    const nextSession: ActiveSession = { ...current, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  addExerciseToSession: async (exerciseId) => {
    const current = get().activeSession;
    const profile = get().profile;
    if (!current) return;
    const cat = getExerciseById(exerciseId, profile?.customExercises ?? []);
    if (!cat) return;
    const nowMs = Date.now();
    const exIdx = current.exercises.length;
    const setCount = Math.max(1, cat.sets || 3);
    const sets: WorkoutSet[] = Array.from({ length: setCount }, (_, sIdx) => ({
      id: `${current.id}_e${exIdx}_s${sIdx + 1}_${nowMs}`,
      setNumber: sIdx + 1,
      weightKg: null,
      reps: 10,
      plannedWeightKg: null,
      plannedReps: 10,
      setType: 'working',
      isCompleted: false,
      rir: null,
      effortSelected: false,
      isPR: false,
      completedAtMs: null,
    }));
    const newEx: WorkoutExercise = {
      id: `${current.id}_e${exIdx}_${nowMs}`,
      exerciseId: cat.id,
      name: cat.name,
      primaryMuscle: cat.primaryMuscle,
      secondaryMuscle: cat.secondaryMuscle ?? null,
      equipment: cat.equipment,
      bodyweight: Boolean(cat.bodyweight),
      targetSets: setCount,
      targetReps: cat.reps,
      restSeconds: cat.rest,
      cue: cat.cue,
      supersetGroupId: null,
      sets,
    };
    const nextSession: ActiveSession = {
      ...current,
      exercises: [...current.exercises, newEx],
    };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
  },

  pauseSession: async (nowMs = Date.now()) => {
    const current = get().activeSession;
    if (!current || current.isPaused) return;
    const paused = pauseActiveSession(current, nowMs);
    set({ activeSession: paused });
    await persistSessionWriteThrough(paused, nowMs);
  },

  resumeSession: async (nowMs = Date.now()) => {
    const current = get().activeSession;
    if (!current || !current.isPaused) return;
    const resumed = resumeActiveSession(current, nowMs);
    set({ activeSession: resumed });
    await persistSessionWriteThrough(resumed, nowMs);
  },

  startRest: async (durationSeconds, exerciseName, nowMs = Date.now()) => {
    const next = startRestTimer(durationSeconds, nowMs, exerciseName);
    set({ restTimer: next });
    await persistRestWriteThrough(next, nowMs);
    if (next.endsAtMs !== null) {
      await restTimerService.start(next.endsAtMs, next.totalSeconds, next.exerciseName);
    }
  },

  adjustRest: async (deltaSeconds, nowMs = Date.now()) => {
    const next = adjustRestTimer(get().restTimer, deltaSeconds, nowMs);
    set({ restTimer: next });
    await persistRestWriteThrough(next, nowMs);
    if (next.endsAtMs !== null && next.endsAtMs > nowMs) {
      await restTimerService.update(next.endsAtMs, next.totalSeconds);
    } else {
      await restTimerService.stop();
    }
  },

  dismissRest: async () => {
    const nowMs = Date.now();
    const next = acknowledgeRestTimer(get().restTimer);
    set({ restTimer: next });
    await persistRestWriteThrough(next, nowMs);
    await restTimerService.stop();
  },

  finishWorkout: async ({ overrideDurationMinutes, notes, nowMs = Date.now() }) => {
    const current = get().activeSession;
    const profile = get().profile;
    if (!current || !profile) return null;

    const { workout, prCount } = finalizeActiveSessionToWorkout({
      session: current,
      nowMs,
      overrideDurationMinutes,
      notes,
      priorWorkouts: profile.workouts,
      customExercises: profile.customExercises,
    });

    if (boundRepo) {
      await boundRepo.saveWorkout(profile.id, workout);
      await boundRepo.clearActiveSession();
      await boundRepo.saveRestTimerState(createIdleRestTimerState(), nowMs);
    }
    await restTimerService.stop();

    const updatedProfile: UserProfile = {
      ...profile,
      workouts: [workout, ...profile.workouts.filter((w) => w.id !== workout.id)],
    };

    const summary: CompletedWorkoutSummary = { workout, prCount };
    set({
      profile: updatedProfile,
      activeSession: null,
      restTimer: createIdleRestTimerState(),
      lastDeletedSet: null,
      lastCompletedSummary: summary,
    });

    // Fire-and-forget encrypted SAF auto-backup if user configured BOTH folder + Keystore passphrase
    if (boundRepo) {
      const repoRef = boundRepo;
      void (async () => {
        try {
          const bundle = await repoRef.exportVaultBundle(new Date(nowMs).toISOString());
          const writeRes = await vaultBackupService.runAutoBackupIfConfigured(
            JSON.stringify(bundle),
            nowMs
          );
          if (writeRes) {
            await get().updateProfile({ lastBackupAt: new Date(nowMs).toISOString() });
          }
        } catch {
          // Never interrupt session completion if SAF backup fails
        }
      })();
    }

    return summary;
  },

  discardWorkout: async () => {
    const nowMs = Date.now();
    if (boundRepo) {
      await boundRepo.clearActiveSession();
      await boundRepo.saveRestTimerState(createIdleRestTimerState(), nowMs);
    }
    await restTimerService.stop();
    set({
      activeSession: null,
      restTimer: createIdleRestTimerState(),
      lastDeletedSet: null,
    });
  },

  clearCompletedSummary: () => set({ lastCompletedSummary: null }),

  updateWorkoutRecord: async (workout) => {
    const profile = get().profile;
    if (!profile) return;
    if (boundRepo) {
      await boundRepo.saveWorkout(profile.id, workout);
    }
    const nextWorkouts = profile.workouts
      .map((w) => (w.id === workout.id ? workout : w))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    set({ profile: { ...profile, workouts: nextWorkouts } });
  },

  deleteWorkoutRecord: async (workoutId) => {
    const profile = get().profile;
    if (!profile) return;
    if (boundRepo) {
      await boundRepo.deleteWorkout(workoutId);
    }
    set({
      profile: {
        ...profile,
        workouts: profile.workouts.filter((w) => w.id !== workoutId),
      },
    });
  },

  logWeightEntry: async ({ weightKg, dateKey, note }) => {
    const profile = get().profile;
    if (!profile || !Number.isFinite(weightKg) || weightKg <= 0) return null;
    const nowMs = Date.now();
    const entry: WeightEntry = {
      id: makeUid('wt', nowMs),
      dateKey,
      weightKg: Math.round(weightKg * 100) / 100,
      note: note?.trim() || undefined,
      createdAt: new Date(nowMs).toISOString(),
    };
    if (boundRepo) {
      await boundRepo.saveWeightEntry(profile.id, entry);
    }
    const nextWeights = [entry, ...profile.weights].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    );
    set({ profile: { ...profile, weights: nextWeights }, lastDeletedWeight: null });
    return entry;
  },

  deleteWeightEntry: async (entryId) => {
    const profile = get().profile;
    if (!profile) return;
    const target = profile.weights.find((w) => w.id === entryId) ?? null;
    if (!target) return;
    if (boundRepo) {
      await boundRepo.deleteWeightEntry(entryId);
    }
    set({
      profile: {
        ...profile,
        weights: profile.weights.filter((w) => w.id !== entryId),
      },
      lastDeletedWeight: target,
    });
  },

  undoDeleteWeight: async () => {
    const profile = get().profile;
    const target = get().lastDeletedWeight;
    if (!profile || !target) return;
    if (boundRepo) {
      await boundRepo.saveWeightEntry(profile.id, target);
    }
    const nextWeights = [target, ...profile.weights].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    );
    set({ profile: { ...profile, weights: nextWeights }, lastDeletedWeight: null });
  },

  logMeasurementEntry: async (entryInput) => {
    const profile = get().profile;
    if (!profile) return null;
    const nowMs = Date.now();
    const entry: MeasurementEntry = {
      ...entryInput,
      id: makeUid('ms', nowMs),
      createdAt: new Date(nowMs).toISOString(),
    };
    if (boundRepo) {
      await boundRepo.saveMeasurementEntry(profile.id, entry);
    }
    const nextMeasurements = [entry, ...profile.measurements].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    );
    set({
      profile: { ...profile, measurements: nextMeasurements },
      lastDeletedMeasurement: null,
    });
    return entry;
  },

  deleteMeasurementEntry: async (entryId) => {
    const profile = get().profile;
    if (!profile) return;
    const target = profile.measurements.find((m) => m.id === entryId) ?? null;
    if (!target) return;
    if (boundRepo) {
      await boundRepo.deleteMeasurementEntry(entryId);
    }
    set({
      profile: {
        ...profile,
        measurements: profile.measurements.filter((m) => m.id !== entryId),
      },
      lastDeletedMeasurement: target,
    });
  },

  undoDeleteMeasurement: async () => {
    const profile = get().profile;
    const target = get().lastDeletedMeasurement;
    if (!profile || !target) return;
    if (boundRepo) {
      await boundRepo.saveMeasurementEntry(profile.id, target);
    }
    const nextMeasurements = [target, ...profile.measurements].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
    );
    set({
      profile: { ...profile, measurements: nextMeasurements },
      lastDeletedMeasurement: null,
    });
  },

  updateProfile: async (patch) => {
    const profile = get().profile;
    if (!profile) return;
    const updated: UserProfile = { ...profile, ...patch };
    if (boundRepo) {
      await boundRepo.saveProfile(updated);
    }
    usePreferencesStore.getState().hydrateFromProfile({
      theme: usePreferencesStore.getState().theme,
      unit: updated.unit,
      weightIncrementKg: updated.weightIncrementKg,
      weightIncrementLb: updated.weightIncrementLb,
      defaultRestSeconds: updated.defaultRestSeconds,
      autoStartRest: updated.autoStartRest,
      hapticsEnabled: updated.hapticsEnabled,
      soundEnabled: updated.soundEnabled,
      barWeightKg: usePreferencesStore.getState().barWeightKg,
      availablePlatesKg: usePreferencesStore.getState().availablePlatesKg,
    });
    set({ profile: updated });
  },

  setThemeMode: async (mode) => {
    usePreferencesStore.getState().setTheme(mode);
    if (boundRepo) {
      await boundRepo.setSetting<ThemeMode>('theme', mode);
    }
  },

  setBarWeightKg: async (kg) => {
    usePreferencesStore.getState().setBarWeightKg(kg);
    if (boundRepo) {
      await boundRepo.setSetting<number>('bar_weight_kg', usePreferencesStore.getState().barWeightKg);
    }
  },

  setAvailablePlatesKg: async (plates) => {
    usePreferencesStore.getState().setAvailablePlatesKg(plates);
    if (boundRepo) {
      await boundRepo.setSetting<readonly number[]>(
        'available_plates_kg',
        usePreferencesStore.getState().availablePlatesKg
      );
    }
  },

  setVolumeLandmarkPreset: async (preset) => {
    usePreferencesStore.getState().setVolumeLandmarkPreset(preset);
    if (boundRepo) {
      await boundRepo.setSetting<VolumeLandmarkPreset>(
        'volume_landmark_preset',
        usePreferencesStore.getState().volumeLandmarkPreset
      );
    }
  },

  setAutoAdvanceExercise: async (enabled) => {
    usePreferencesStore.getState().setAutoAdvanceExercise(enabled);
    if (boundRepo) {
      await boundRepo.setSetting<boolean>('auto_advance_exercise', enabled);
    }
  },

  setProfileDisplayName: async (name) => {
    usePreferencesStore.getState().setProfileDisplayName(name);
    const sanitized = usePreferencesStore.getState().profileDisplayName;
    if (boundRepo) {
      await boundRepo.setSetting<string>('profile_display_name', sanitized);
    }
    const profile = get().profile;
    if (profile && profile.name !== sanitized) {
      await get().updateProfile({ name: sanitized });
    }
  },

  setProfileAvatarUri: async (uri) => {
    usePreferencesStore.getState().setProfileAvatarUri(uri);
    const sanitized = usePreferencesStore.getState().profileAvatarUri;
    if (boundRepo) {
      await boundRepo.setSetting<string | null>('profile_avatar_uri', sanitized);
    }
  },

  setProfileGoal: async (goal) => {
    usePreferencesStore.getState().setProfileGoal(goal);
    const sanitized = usePreferencesStore.getState().profileGoal;
    if (boundRepo) {
      await boundRepo.setSetting<ProfileGoal>('profile_goal', sanitized);
    }
  },

  setOnboardingCompleted: async (completed) => {
    usePreferencesStore.getState().setOnboardingCompleted(completed);
    if (boundRepo) {
      await boundRepo.setSetting<boolean>('onboarding_completed', completed);
    }
    const profile = get().profile;
    if (profile && profile.hasCompletedSetup !== completed) {
      await get().updateProfile({ hasCompletedSetup: completed });
    }
  },

  saveExerciseStickyNote: async (exerciseId, note) => {
    const trimmed = note.trim();
    const current = get().exerciseStickyNotes;
    const next: Record<string, string> = { ...current };
    if (trimmed.length === 0) {
      delete next[exerciseId];
    } else {
      next[exerciseId] = trimmed;
    }
    set({ exerciseStickyNotes: next });
    if (boundRepo) {
      await boundRepo.setSetting<Record<string, string>>('exercise_sticky_notes', next);
    }
  },

  updateProgram: async (program) => {
    const profile = get().profile;
    if (!profile) return;
    const updated: UserProfile = {
      ...profile,
      activeProgramId: program.id,
      program,
      muscleTargets: program.targets,
    };
    if (boundRepo) {
      await boundRepo.saveProfile(updated);
    }
    set({ profile: updated });
  },

  addCustomExercise: async (def) => {
    const profile = get().profile;
    if (!profile) return;
    if (boundRepo) {
      await boundRepo.saveCustomExercise(profile.id, def);
    }
    set({
      profile: {
        ...profile,
        customExercises: [...profile.customExercises.filter((e) => e.id !== def.id), def],
      },
    });
  },
}));
