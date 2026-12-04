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
  ProgramDay,
  RestTimerState,
  SetType,
  UserProfile,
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

export interface ActiveSessionStoreState {
  readonly status: 'loading' | 'ready' | 'error';
  readonly errorMessage: string | null;
  readonly profile: UserProfile | null;
  readonly activeSession: ActiveSession | null;
  readonly restTimer: RestTimerState;
  readonly lastDeletedSet: DeletedSetUndoSnapshot | null;
  readonly lastCompletedSummary: CompletedWorkoutSummary | null;

  bindRepository: (repo: VaultRepository) => void;
  hydrate: () => Promise<void>;

  startProgramDaySession: (day: ProgramDay, dateKey: string, nowMs?: number, isExtra?: boolean) => Promise<ActiveSession>;
  startEmptySession: (name: string, dateKey: string, nowMs?: number) => Promise<ActiveSession>;

  logSet: (params: {
    readonly exerciseIndex: number;
    readonly setIndex: number;
    readonly weightKg: number | null;
    readonly reps: number;
    readonly rir?: number | null;
    readonly nowMs?: number;
    readonly autoStartRest?: boolean;
  }) => Promise<void>;

  toggleSetCompleted: (exerciseIndex: number, setIndex: number, nowMs?: number) => Promise<void>;
  updateSetType: (exerciseIndex: number, setIndex: number, setType: SetType) => Promise<void>;
  duplicateSet: (exerciseIndex: number, setIndex: number) => Promise<void>;
  deleteSet: (exerciseIndex: number, setIndex: number) => Promise<void>;
  undoDeleteSet: () => Promise<void>;
  clearUndoBanner: () => void;

  addSetToExercise: (exerciseIndex: number) => Promise<void>;
  insertWarmupRamp: (exerciseIndex: number, workingWeightKg: number) => Promise<void>;
  logAllExerciseSets: (exerciseIndex: number, nowMs?: number) => Promise<void>;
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
  lastCompletedSummary: null,

  bindRepository: (repo) => {
    boundRepo = repo;
  },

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
      const theme = await boundRepo.getSetting<'dark' | 'light'>('theme', 'dark');

      usePreferencesStore.getState().hydrateFromProfile({
        theme,
        unit: profile.unit,
        weightIncrementKg: profile.weightIncrementKg,
        weightIncrementLb: profile.weightIncrementLb,
        defaultRestSeconds: profile.defaultRestSeconds,
        autoStartRest: profile.autoStartRest,
        hapticsEnabled: profile.hapticsEnabled,
        soundEnabled: profile.soundEnabled,
      });

      set({
        status: 'ready',
        errorMessage: null,
        profile,
        activeSession,
        restTimer,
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
    if (!current) return;
    const baseSession = current.isPaused ? resumeActiveSession(current, nowMs) : current;
    const updatedExercises = baseSession.exercises.map((item, eIdx) => {
      if (eIdx !== exerciseIndex) return item;
      return {
        ...item,
        sets: item.sets.map((s) => {
          const validLoad = item.bodyweight || (s.weightKg !== null && s.weightKg > 0);
          if (!validLoad || s.reps <= 0) return s;
          return { ...s, isCompleted: true, completedAtMs: s.completedAtMs ?? nowMs };
        }),
      };
    });
    const nextSession: ActiveSession = { ...baseSession, exercises: updatedExercises };
    set({ activeSession: nextSession });
    await persistSessionWriteThrough(nextSession, nowMs);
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
}));
