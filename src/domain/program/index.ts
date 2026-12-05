/**
 * HAKIV2 Training Program & Split Engine — 100% Pure TypeScript
 *
 * Fixes Phase 0 Defects:
 * - Always reads `activeProgram?.targets` (never `muscleTargets`).
 * - Removes hardcoded `startDate: '2026-12-04'` — accepts injectable `startDate` and `anchorDateKey`.
 */

import { CANONICAL_MUSCLE_ORDER, getExerciseById } from '../exercises/catalog';
import { parseDateKeyParts } from '../formatters';
import type {
  CanonicalMuscleId,
  ExerciseDefinition,
  MuscleTargetMap,
  ProgramDay,
  SplitDay,
  SplitSchedule,
  TrainingProgram,
} from '../types';

export const FULL_BODY_3DAY_PROGRAM_ID = 'fullbody-3day-v1';

export const WEEKDAY_LABELS = [
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
  { day: 0, short: 'Sun', label: 'Sunday' },
] as const;

export const DEFAULT_FULL_BODY_DAYS: readonly ProgramDay[] = [
  {
    id: 'A',
    title: 'Full Body A',
    lifts: [
      { exerciseId: 'incline_bench', sets: 2, repMin: 6, repMax: 10, restSec: 150, alternates: ['incline_db_press'] },
      { exerciseId: 'lat_pulldown', sets: 3, repMin: 8, repMax: 12, restSec: 120, cue: 'Elbows down toward hips, full stretch at the top' },
      { exerciseId: 'lateral_raise_machine', sets: 3, repMin: 12, repMax: 15, restSec: 60, alternates: ['lateral_raise_db'], increment: 1.25 },
      { exerciseId: 'leg_press', sets: 2, repMin: 8, repMax: 12, restSec: 150 },
      { exerciseId: 'machine_row', sets: 2, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'pec_deck', sets: 2, repMin: 10, repMax: 15, restSec: 75, cue: 'Slow lowering, hold the stretch', increment: 1.25 },
      { exerciseId: 'ez_bar_curl', sets: 2, repMin: 8, repMax: 12, restSec: 90 },
    ],
  },
  {
    id: 'B',
    title: 'Full Body B',
    lifts: [
      { exerciseId: 'bench', sets: 2, repMin: 6, repMax: 10, restSec: 150, alternates: ['machine_chest_press'] },
      { exerciseId: 'machine_row', sets: 2, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'rdl', sets: 2, repMin: 8, repMax: 12, restSec: 150 },
      { exerciseId: 'shoulder_press_machine', sets: 2, repMin: 6, repMax: 10, restSec: 120 },
      { exerciseId: 'leg_extension', sets: 2, repMin: 10, repMax: 15, restSec: 90, increment: 1.25 },
      { exerciseId: 'lateral_raise_db', sets: 3, repMin: 12, repMax: 15, restSec: 60, alternates: ['lateral_raise_machine'], increment: 1.25 },
      { exerciseId: 'overhead_triceps_ext', sets: 2, repMin: 10, repMax: 15, restSec: 90, cue: 'Deep stretch at the bottom' },
    ],
  },
  {
    id: 'C',
    title: 'Full Body C',
    lifts: [
      { exerciseId: 'incline_db_press', sets: 2, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'neutral_lat_pulldown', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'leg_extension', sets: 2, repMin: 10, repMax: 15, restSec: 90, increment: 1.25 },
      { exerciseId: 'leg_curl', sets: 2, repMin: 10, repMax: 15, restSec: 90 },
      { exerciseId: 'lateral_raise_machine', sets: 3, repMin: 12, repMax: 15, restSec: 60, alternates: ['lateral_raise_db'], increment: 1.25 },
      { exerciseId: 'triceps_pushdown', sets: 2, repMin: 10, repMax: 15, restSec: 90 },
      { exerciseId: 'incline_db_curl', sets: 2, repMin: 8, repMax: 12, restSec: 75, cue: 'Stretch at the bottom' },
    ],
  },
];

export function deriveProgramTargets(
  program: Pick<TrainingProgram, 'weekSchedule' | 'days'> | null | undefined,
  customExercises: readonly ExerciseDefinition[] = []
): Record<CanonicalMuscleId, number> {
  const counts = {} as Record<CanonicalMuscleId, number>;
  for (const m of CANONICAL_MUSCLE_ORDER) {
    counts[m] = 0;
  }
  if (!program || !program.weekSchedule || !Array.isArray(program.days)) {
    return counts;
  }

  const dayMap = new Map(program.days.map((d) => [d.id, d]));
  for (const wd of WEEKDAY_LABELS) {
    const slot = program.weekSchedule[String(wd.day)];
    if (!slot || slot.rest || !slot.dayId) continue;
    const dayObj = dayMap.get(slot.dayId);
    if (!dayObj) continue;
    for (const lift of dayObj.lifts) {
      const cat = getExerciseById(lift.exerciseId, customExercises);
      const muscle = cat?.primaryMuscle;
      if (muscle && muscle !== 'other' && counts[muscle] !== undefined) {
        counts[muscle] += Math.max(1, Number(lift.sets) || 1);
      }
    }
  }
  return counts;
}

export function createFullBody3DayProgram(
  startDateKey: string | null = null,
  customExercises: readonly ExerciseDefinition[] = []
): TrainingProgram {
  const base = {
    id: FULL_BODY_3DAY_PROGRAM_ID,
    name: 'Full Body 3-Day',
    version: 1,
    weekSchedule: {
      '0': { rest: true },
      '1': { dayId: 'A' },
      '2': { rest: true },
      '3': { dayId: 'B' },
      '4': { rest: true },
      '5': { dayId: 'C' },
      '6': { rest: true },
    },
    days: DEFAULT_FULL_BODY_DAYS,
    block: {
      startDate: startDateKey,
      lengthWeeks: 8,
      deload: false,
    },
  };
  return {
    ...base,
    targets: deriveProgramTargets(base, customExercises),
  };
}

export function getActiveProgramTargets(
  program: TrainingProgram | null | undefined,
  fallbackTargets: MuscleTargetMap = {},
  customExercises: readonly ExerciseDefinition[] = []
): MuscleTargetMap {
  if (program?.targets && Object.keys(program.targets).length > 0) {
    return program.targets;
  }
  if (program) {
    return deriveProgramTargets(program, customExercises);
  }
  return fallbackTargets;
}

export function getProgramTrainingDaysCount(
  program: TrainingProgram | null | undefined,
  split: SplitSchedule | null | undefined = null
): number {
  if (program?.weekSchedule) {
    const count = WEEKDAY_LABELS.filter((wd) => {
      const slot = program.weekSchedule[String(wd.day)];
      return Boolean(slot && !slot.rest && slot.dayId);
    }).length;
    if (count > 0) return count;
  }
  if (split?.days) {
    const count = WEEKDAY_LABELS.filter((wd) => {
      const day = split.days[String(wd.day)];
      return Boolean(day && !day.isRest);
    }).length;
    if (count > 0) return count;
  }
  return 3;
}

export interface BlockWeekInfo {
  readonly weekNumber: number;
  readonly lengthWeeks: number;
  readonly isDeload: boolean;
  readonly startDate: string;
}

/**
 * Pure block week computation with NO hardcoded dates.
 */
export function getBlockWeekInfo(
  program: TrainingProgram | null | undefined,
  anchorDateKey: string
): BlockWeekInfo | null {
  if (!program?.block?.startDate) return null;
  const startParts = parseDateKeyParts(program.block.startDate);
  const anchorParts = parseDateKeyParts(anchorDateKey);
  if (!startParts || !anchorParts) return null;

  const startUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day);
  const anchorUtc = Date.UTC(anchorParts.year, anchorParts.month - 1, anchorParts.day);
  const diffDays = Math.max(0, Math.floor((anchorUtc - startUtc) / 86400000));
  const lengthWeeks = Math.max(1, program.block.lengthWeeks || 8);
  const weekNumber = (Math.floor(diffDays / 7) % lengthWeeks) + 1;

  return {
    weekNumber,
    lengthWeeks,
    isDeload: Boolean(program.block.deload),
    startDate: program.block.startDate,
  };
}

export function programToSplitShape(
  program: TrainingProgram,
  customExercises: readonly ExerciseDefinition[] = []
): SplitSchedule {
  const dayMap = new Map(program.days.map((d) => [d.id, d]));
  const days: Record<string, SplitDay> = {};

  for (const wd of WEEKDAY_LABELS) {
    const key = String(wd.day);
    const slot = program.weekSchedule[key];
    const dayObj = slot && !slot.rest && slot.dayId ? dayMap.get(slot.dayId) : null;
    if (!dayObj) {
      days[key] = { name: 'Rest', isRest: true, exercises: [] };
      continue;
    }
    days[key] = {
      name: dayObj.title,
      isRest: false,
      exercises: dayObj.lifts.map((lift) => {
        const cat = getExerciseById(lift.exerciseId, customExercises);
        return {
          exerciseId: lift.exerciseId,
          name: cat?.name ?? lift.exerciseId,
          primaryMuscle: cat?.primaryMuscle ?? 'other',
          sets: lift.sets,
          reps: `${lift.repMin}-${lift.repMax}`,
          rest: lift.restSec,
          increment: lift.increment,
          cue: lift.cue ?? cat?.cue,
        };
      }),
    };
  }

  return {
    id: program.id,
    name: program.name,
    days,
  };
}

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getScheduledProgramDay(
  program: TrainingProgram | null | undefined,
  dateKey: string
): ProgramDay | null {
  if (!program || !program.weekSchedule || !Array.isArray(program.days)) return null;
  const parts = parseDateKeyParts(dateKey);
  if (!parts) return null;
  const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay();
  const slot = program.weekSchedule[String(dow)];
  if (!slot || slot.rest || !slot.dayId) return null;
  return program.days.find((d) => d.id === slot.dayId) ?? null;
}

