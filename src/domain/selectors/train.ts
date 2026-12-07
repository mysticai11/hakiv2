import {
  addDaysToDateKey,
  buildExerciseSummaryIndex,
  computeE1RM,
  getIsoWeekStartKey,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  isWorkingSet,
} from '../analytics';
import { getExerciseById, normalizeExerciseName } from '../exercises/catalog';
import { formatSetCount } from '../formatters';
import type {
  ExerciseDefinition,
  WeightEntry,
  WorkoutRecord,
} from '../types';

export interface WeeklyHardSetSeriesPoint {
  readonly id: string;
  readonly dateKey: string;
  readonly value: number;
  readonly label: string;
}

export function selectWeeklyHardSetSeries(
  workouts: readonly WorkoutRecord[],
  todayKey: string,
  weeksCount = 6
): WeeklyHardSetSeriesPoint[] {
  const currentWeek = getIsoWeekStartKey(todayKey);
  const safeWeeks = Math.max(1, weeksCount);
  const countsByWeek = new Map<string, number>();

  for (const workout of workouts) {
    if (!hasCompletedWorkingSets(workout)) continue;
    const wk = getIsoWeekStartKey(workout.dateKey);
    countsByWeek.set(wk, (countsByWeek.get(wk) ?? 0) + getWorkingSetsCount(workout));
  }

  return Array.from({ length: safeWeeks }, (_, index) => {
    const weekStart = addDaysToDateKey(currentWeek, (index - (safeWeeks - 1)) * 7);
    const sets = countsByWeek.get(weekStart) ?? 0;
    return {
      id: weekStart,
      dateKey: weekStart,
      value: sets,
      label: formatSetCount(sets),
    };
  });
}

export interface RecentPRSummaryItem {
  readonly id: string;
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly isBodyweight: boolean;
  readonly weightKg: number | null;
  readonly reps: number;
  readonly e1rmKg: number | null;
  readonly dateKey: string;
}

export function selectRecentPRItems(
  workouts: readonly WorkoutRecord[],
  limit = 6
): RecentPRSummaryItem[] {
  const items: RecentPRSummaryItem[] = [];
  for (const w of workouts) {
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (!isWorkingSet(s) || !s.isPR) continue;
        items.push({
          id: `${w.id}_${ex.id}_${s.id}`,
          exerciseId: ex.exerciseId,
          exerciseName: ex.name,
          isBodyweight: Boolean(ex.bodyweight),
          weightKg: s.weightKg,
          reps: s.reps,
          e1rmKg: computeE1RM(s.weightKg, s.reps),
          dateKey: w.dateKey,
        });
      }
    }
  }
  return items.slice(0, Math.max(0, limit));
}

export interface CalendarDayLookup {
  readonly workoutsByDate: ReadonlyMap<string, readonly WorkoutRecord[]>;
  readonly prDateSet: ReadonlySet<string>;
  readonly weighInDateSet: ReadonlySet<string>;
}

export function selectCalendarDayLookup(
  workouts: readonly WorkoutRecord[],
  weights: readonly WeightEntry[]
): CalendarDayLookup {
  const workoutsByDate = new Map<string, WorkoutRecord[]>();
  const prDateSet = new Set<string>();

  for (const w of workouts) {
    const list = workoutsByDate.get(w.dateKey);
    if (list) {
      list.push(w);
    } else {
      workoutsByDate.set(w.dateKey, [w]);
    }
    if (w.exercises.some((ex) => ex.sets.some((s) => isWorkingSet(s) && s.isPR))) {
      prDateSet.add(w.dateKey);
    }
  }

  const weighInDateSet = new Set<string>();
  for (const wt of weights) {
    weighInDateSet.add(wt.dateKey);
  }

  return { workoutsByDate, prDateSet, weighInDateSet };
}

/**
 * Single-pass `O(total_sets)` PR exercise counter (`B5` compliant — replaces `O(E*W*S)` loops).
 */
export function selectPRTrackedExerciseCount(
  workouts: readonly WorkoutRecord[],
  customExercises: readonly ExerciseDefinition[] = []
): number {
  const index = buildExerciseSummaryIndex(workouts, customExercises);
  let count = 0;
  for (const entry of index.values()) {
    if (entry.bestE1rmKg !== null || entry.workingSetsCount > 0) {
      count += 1;
    }
  }
  return count;
}

export interface PRLedgerRepMaxChip {
  readonly repTarget: 1 | 3 | 5 | 8 | 10;
  readonly weightKg: number | null;
}

export interface PRLedgerEntry {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly isBodyweight: boolean;
  readonly e1rmKg: number | null;
  readonly topWeightKg: number | null;
  readonly topReps: number;
  readonly dateKey: string;
  readonly repMaxes: readonly PRLedgerRepMaxChip[];
}

/**
 * Single-pass `O(total_sets)` PR Vault & Rep-Max Table selector (`B2` & `B5` compliant).
 * Replaces `O(E * W * S)` per-exercise history scans while preserving strict `1 <= reps <= 10`
 * E1RM bounds, warm-up exclusion, and bodyweight-only isolation.
 */
export function selectPRLedgerEntries(
  workouts: readonly WorkoutRecord[],
  customExercises: readonly ExerciseDefinition[] = []
): PRLedgerEntry[] {
  interface Acc {
    exerciseId: string;
    exerciseName: string;
    latestDateKey: string;
    isBodyweight: boolean;
    bestE1rmKg: number;
    bestE1rmWeightKg: number;
    bestE1rmReps: number;
    bestE1rmDateKey: string;
    heaviestKg: number;
    heaviestReps: number;
    heaviestDateKey: string;
    bestRepsBW: number;
    bestRepsBWDateKey: string;
    rm1Kg: number;
    rm3Kg: number;
    rm5Kg: number;
    rm8Kg: number;
    rm10Kg: number;
  }

  const resolvedCatCache = new Map<string, ExerciseDefinition | undefined>();
  const accByKey = new Map<string, Acc>();

  for (const w of workouts) {
    const wDateKey = w.dateKey;
    for (const ex of w.exercises) {
      if (ex.sets.length === 0) continue;

      const lookupKey = ex.exerciseId || ex.name;
      let cat = resolvedCatCache.get(lookupKey);
      if (cat === undefined && !resolvedCatCache.has(lookupKey)) {
        cat = getExerciseById(lookupKey, customExercises) ?? undefined;
        resolvedCatCache.set(lookupKey, cat);
      }
      const key = cat?.id ?? (ex.exerciseId || normalizeExerciseName(ex.name));
      let acc = accByKey.get(key);

      for (const s of ex.sets) {
        if (!s.isCompleted || s.setType === 'warmup') continue;
        const reps = s.reps ?? 0;
        if (reps <= 0) continue;
        const wKg = s.weightKg ?? 0;

        if (!acc) {
          acc = {
            exerciseId: cat?.id ?? ex.exerciseId,
            exerciseName: ex.name || cat?.name || key,
            latestDateKey: wDateKey,
            isBodyweight: Boolean(ex.bodyweight || cat?.bodyweight),
            bestE1rmKg: 0,
            bestE1rmWeightKg: 0,
            bestE1rmReps: 0,
            bestE1rmDateKey: '',
            heaviestKg: 0,
            heaviestReps: 0,
            heaviestDateKey: '',
            bestRepsBW: 0,
            bestRepsBWDateKey: '',
            rm1Kg: 0,
            rm3Kg: 0,
            rm5Kg: 0,
            rm8Kg: 0,
            rm10Kg: 0,
          };
          accByKey.set(key, acc);
        } else if (ex.name && wDateKey >= acc.latestDateKey) {
          acc.exerciseName = ex.name;
          acc.latestDateKey = wDateKey;
        }

        if (wKg <= 0) {
          if (
            reps > acc.bestRepsBW ||
            (reps === acc.bestRepsBW &&
              (acc.bestRepsBWDateKey === '' || wDateKey < acc.bestRepsBWDateKey))
          ) {
            acc.bestRepsBW = reps;
            acc.bestRepsBWDateKey = wDateKey;
          }
          continue;
        }

        if (reps <= 10) {
          const e1rm = computeE1RM(wKg, reps);
          if (e1rm !== null) {
            if (
              e1rm > acc.bestE1rmKg ||
              (e1rm === acc.bestE1rmKg &&
                (acc.bestE1rmDateKey === '' || wDateKey < acc.bestE1rmDateKey))
            ) {
              acc.bestE1rmKg = e1rm;
              acc.bestE1rmWeightKg = wKg;
              acc.bestE1rmReps = reps;
              acc.bestE1rmDateKey = wDateKey;
            }
            if (e1rm > acc.rm1Kg) {
              acc.rm1Kg = e1rm;
            }
          }
        }
        if (
          wKg > acc.heaviestKg ||
          (wKg === acc.heaviestKg && reps > acc.heaviestReps) ||
          (wKg === acc.heaviestKg &&
            reps === acc.heaviestReps &&
            (acc.heaviestDateKey === '' || wDateKey < acc.heaviestDateKey))
        ) {
          acc.heaviestKg = wKg;
          acc.heaviestReps = reps;
          acc.heaviestDateKey = wDateKey;
        }
        if (reps >= 3 && wKg > acc.rm3Kg) acc.rm3Kg = wKg;
        if (reps >= 5 && wKg > acc.rm5Kg) acc.rm5Kg = wKg;
        if (reps >= 8 && wKg > acc.rm8Kg) acc.rm8Kg = wKg;
        if (reps >= 10 && wKg > acc.rm10Kg) acc.rm10Kg = wKg;
      }
    }
  }

  const out: PRLedgerEntry[] = [];
  for (const acc of accByKey.values()) {
    const repMaxes: PRLedgerRepMaxChip[] = [];
    if (acc.rm1Kg > 0) repMaxes.push({ repTarget: 1, weightKg: acc.rm1Kg });
    if (acc.rm3Kg > 0) repMaxes.push({ repTarget: 3, weightKg: acc.rm3Kg });
    if (acc.rm5Kg > 0) repMaxes.push({ repTarget: 5, weightKg: acc.rm5Kg });
    if (acc.rm8Kg > 0) repMaxes.push({ repTarget: 8, weightKg: acc.rm8Kg });
    if (acc.rm10Kg > 0) repMaxes.push({ repTarget: 10, weightKg: acc.rm10Kg });

    if (acc.bestE1rmKg > 0) {
      out.push({
        exerciseId: acc.exerciseId,
        exerciseName: acc.exerciseName,
        isBodyweight: acc.isBodyweight,
        e1rmKg: acc.bestE1rmKg,
        topWeightKg: acc.bestE1rmWeightKg,
        topReps: acc.bestE1rmReps,
        dateKey: acc.bestE1rmDateKey,
        repMaxes,
      });
    } else if (acc.heaviestKg > 0) {
      out.push({
        exerciseId: acc.exerciseId,
        exerciseName: acc.exerciseName,
        isBodyweight: acc.isBodyweight,
        e1rmKg: null,
        topWeightKg: acc.heaviestKg,
        topReps: acc.heaviestReps,
        dateKey: acc.heaviestDateKey,
        repMaxes,
      });
    } else if (acc.bestRepsBW > 0) {
      out.push({
        exerciseId: acc.exerciseId,
        exerciseName: acc.exerciseName,
        isBodyweight: true,
        e1rmKg: null,
        topWeightKg: 0,
        topReps: acc.bestRepsBW,
        dateKey: acc.bestRepsBWDateKey,
        repMaxes,
      });
    }
  }

  return out.sort((a, b) => (a.dateKey < b.dateKey ? 1 : a.dateKey > b.dateKey ? -1 : 0));
}
