/**
 * HAKI 2026 Pure Poster & Recap Layout Engine — 100% Pure TypeScript
 *
 * Enforces 2026 Swiss Technical Spec Sheet (`4:5`) & Leica Frame Story (`9:16`) Contracts:
 * - Canvas dimensions: 1080×1350 (4:5 Summary) and 1080×1920 (9:16 Selfie Story).
 * - Strict font floors on 1080px canvas:
 *   - Metadata / captions >= 22 px (`POSTER_MIN_META_PX`)
 *   - Headlines & exercise rows >= 28 px (`POSTER_MIN_ROW_PX`)
 * - Deterministic exercise row capping (`4:5`: up to 6 lifts in 2-col manifest;
 *   `9:16` photo story: top 3 lifts) + `+N more` overflow badge.
 * - Live Plate Strip model for the heaviest plate-loaded barbell lift in the session.
 * - Session muscle-set distribution map for 14-group anatomical heatmap rendering.
 */

import {
  addDaysToDateKey,
  computePeriodAnalytics,
  computeWorkoutVolumeKg,
  getCalendarMonthRecap,
  getIsoWeekStartKey,
  getTopMuscles,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  isWorkingSet,
  rankWorkoutMuscles,
} from '../analytics';
import {
  formatDateShort,
  formatDuration,
  formatMonthYear,
  formatMuscleLabel,
  formatSessionCount,
  formatSetCount,
  formatSetSummary,
  formatTonnage,
} from '../formatters';
import {
  computeBarbellPlates,
  DEFAULT_BAR_WEIGHT_KG,
  isBarbellExercise,
  STANDARD_METRIC_PLATES_KG,
  type BarbellPlateSolution,
} from '../plates';
import type {
  CanonicalMuscleId,
  ExerciseDefinition,
  WeightUnit,
  WorkoutExercise,
  WorkoutRecord,
} from '../types';

export type PosterAspect = '4:5' | '9:16';
export type PosterFrameMode = 'full' | 'framed';

export const POSTER_CANVAS: Readonly<
  Record<PosterAspect, { readonly width: number; readonly height: number }>
> = {
  '4:5': { width: 1080, height: 1350 },
  '9:16': { width: 1080, height: 1920 },
};

export const POSTER_MIN_META_PX = 22;
export const POSTER_MIN_ROW_PX = 28;

export interface PosterTypographySpec {
  readonly brandPx: number;
  readonly datePx: number;
  readonly titlePx: number;
  readonly statLabelPx: number;
  readonly statValuePx: number;
  readonly rowNamePx: number;
  readonly rowSummaryPx: number;
  readonly chipPx: number;
  readonly footerPx: number;
}

export interface PosterExerciseRow {
  readonly id: string;
  readonly name: string;
  readonly workingSetsCount: number;
  readonly topSetLabel: string;
  readonly hasPR: boolean;
}

export interface PosterHeaviestBarbellLift {
  readonly exerciseName: string;
  readonly weightKg: number;
  readonly reps: number;
  readonly topSetLabel: string;
  readonly plateSolution: BarbellPlateSolution;
}

export interface WorkoutPosterModel {
  readonly aspect: PosterAspect;
  readonly frameMode: PosterFrameMode;
  readonly hasBackgroundPhoto: boolean;
  readonly width: number;
  readonly height: number;
  readonly brandTag: string;
  readonly dateLabel: string;
  readonly durationLabel: string;
  readonly title: string;
  readonly stats: readonly { readonly label: string; readonly value: string }[];
  readonly topMuscles: readonly string[];
  readonly muscleSets: Readonly<Partial<Record<CanonicalMuscleId, number>>>;
  readonly heaviestBarbellLift: PosterHeaviestBarbellLift | null;
  readonly rows: readonly PosterExerciseRow[];
  readonly overflowCount: number;
  readonly overflowLabel: string | null;
  readonly prCount: number;
  readonly typography: PosterTypographySpec;
}

export interface WeeklyRecapDayBar {
  readonly dateKey: string;
  readonly weekdayShort: string;
  readonly workingSets: number;
  readonly volumeKg: number;
  readonly barRatio: number; // 0..1
  readonly isActive: boolean;
}

export interface WeeklyRecapModel {
  readonly weekStartKey: string;
  readonly weekEndKey: string;
  readonly rangeLabel: string;
  readonly sessionCount: number;
  readonly activeDays: number;
  readonly totalWorkingSets: number;
  readonly totalVolumeLabel: string;
  readonly totalDurationLabel: string;
  readonly totalPRs: number;
  readonly topMuscles: readonly string[];
  readonly dayBars: readonly WeeklyRecapDayBar[];
  readonly densityMode: 'compact' | 'standard';
  readonly typography: PosterTypographySpec;
}

export interface MonthlyRecapModel {
  readonly monthPrefix: string;
  readonly monthLabel: string;
  readonly daysInMonth: number;
  readonly sessionCount: number;
  readonly activeDays: number;
  readonly totalWorkingSets: number;
  readonly totalVolumeLabel: string;
  readonly totalDurationLabel: string;
  readonly totalPRs: number;
  readonly topMuscles: readonly string[];
  readonly gridCells: readonly { readonly label: string; readonly value: string }[];
  readonly typography: PosterTypographySpec;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function getPosterTypographySpec(aspect: PosterAspect): PosterTypographySpec {
  const isStory = aspect === '9:16';
  return {
    brandPx: 24,
    datePx: 24,
    titlePx: isStory ? 62 : 64,
    statLabelPx: 22,
    statValuePx: isStory ? 44 : 46,
    rowNamePx: 30,
    rowSummaryPx: 28,
    chipPx: 24,
    footerPx: 22,
  };
}

function summarizeBestExerciseSet(
  ex: WorkoutExercise,
  unit: WeightUnit
): {
  readonly workingSetsCount: number;
  readonly topSetLabel: string;
  readonly bestWeightKg: number | null;
  readonly bestReps: number;
  readonly hasPR: boolean;
} {
  const working = ex.sets.filter(isWorkingSet);
  if (working.length === 0) {
    return {
      workingSetsCount: 0,
      topSetLabel: '—',
      bestWeightKg: null,
      bestReps: 0,
      hasPR: false,
    };
  }
  let best = working[0]!;
  let hasPR = false;
  for (const s of working) {
    if (s.isPR) hasPR = true;
    const bw = s.weightKg ?? 0;
    const bestW = best.weightKg ?? 0;
    if (bw > bestW || (bw === bestW && s.reps > best.reps)) {
      best = s;
    }
  }
  return {
    workingSetsCount: working.length,
    topSetLabel: formatSetSummary(best, Boolean(ex.bodyweight), unit),
    bestWeightKg: best.weightKg,
    bestReps: best.reps,
    hasPR,
  };
}

/**
 * Computes the deterministic layout model for a 2026 Workout Share Poster (`4:5` or `9:16`).
 */
export function buildWorkoutPosterModel(params: {
  readonly workout: WorkoutRecord;
  readonly unit: WeightUnit;
  readonly aspect: PosterAspect;
  readonly frameMode: PosterFrameMode;
  readonly hasBackgroundPhoto?: boolean;
  readonly customExercises?: readonly ExerciseDefinition[];
  readonly barWeightKg?: number;
  readonly availablePlatesKg?: readonly number[];
}): WorkoutPosterModel {
  const {
    workout,
    unit,
    aspect,
    frameMode,
    customExercises = [],
    barWeightKg = DEFAULT_BAR_WEIGHT_KG,
    availablePlatesKg = STANDARD_METRIC_PLATES_KG,
  } = params;
  const hasBackgroundPhoto = Boolean(params.hasBackgroundPhoto);
  const dims = POSTER_CANVAS[aspect];
  const typography = getPosterTypographySpec(aspect);

  // Strict row cap: 4:5 Swiss Spec Sheet shows up to 6 lifts; 9:16 photo story shows top 3 lifts
  const maxRows = aspect === '9:16' && hasBackgroundPhoto ? 3 : 6;

  const activeExercises: PosterExerciseRow[] = [];
  let prCount = 0;
  let heaviestBarbellCandidate: {
    readonly exerciseName: string;
    readonly weightKg: number;
    readonly reps: number;
    readonly topSetLabel: string;
  } | null = null;

  for (const ex of workout.exercises) {
    const info = summarizeBestExerciseSet(ex, unit);
    if (info.workingSetsCount === 0) continue;
    for (const s of ex.sets) {
      if (isWorkingSet(s) && s.isPR) prCount += 1;
    }
    activeExercises.push({
      id: ex.id,
      name: ex.name,
      workingSetsCount: info.workingSetsCount,
      topSetLabel: info.topSetLabel,
      hasPR: info.hasPR,
    });

    if (
      !ex.bodyweight &&
      isBarbellExercise(ex.equipment, ex.name) &&
      info.bestWeightKg !== null &&
      info.bestWeightKg >= barWeightKg
    ) {
      if (
        !heaviestBarbellCandidate ||
        info.bestWeightKg > heaviestBarbellCandidate.weightKg
      ) {
        heaviestBarbellCandidate = {
          exerciseName: ex.name,
          weightKg: info.bestWeightKg,
          reps: info.bestReps,
          topSetLabel: info.topSetLabel,
        };
      }
    }
  }

  const heaviestBarbellLift: PosterHeaviestBarbellLift | null = heaviestBarbellCandidate
    ? {
        ...heaviestBarbellCandidate,
        plateSolution: computeBarbellPlates(heaviestBarbellCandidate.weightKg, {
          barWeightKg,
          plateInventoryKg: availablePlatesKg,
        }),
      }
    : null;

  const visibleRows = activeExercises.slice(0, maxRows);
  const overflowCount = Math.max(0, activeExercises.length - visibleRows.length);
  const workingSets = getWorkingSetsCount(workout);
  const tonnage = formatTonnage(computeWorkoutVolumeKg(workout), unit, {
    compactTonnes: true,
  }).compact;
  const durationLabel = formatDuration(workout.durationMinutes);

  const topMuscles = getTopMuscles(workout, 3, customExercises).map(formatMuscleLabel);
  const sessionAnalytics = computePeriodAnalytics(
    [workout],
    1,
    workout.dateKey,
    customExercises
  );

  return {
    aspect,
    frameMode,
    hasBackgroundPhoto,
    width: dims.width,
    height: dims.height,
    brandTag: 'HAKI',
    dateLabel: formatDateShort(workout.dateKey),
    durationLabel,
    title: workout.name,
    stats: [
      { label: 'WORKING SETS', value: String(workingSets) },
      { label: 'TONNAGE', value: tonnage },
      { label: 'DURATION', value: durationLabel },
    ],
    topMuscles,
    muscleSets: sessionAnalytics.muscleSets,
    heaviestBarbellLift,
    rows: visibleRows,
    overflowCount,
    overflowLabel: overflowCount > 0 ? `+${overflowCount} more` : null,
    prCount,
    typography,
  };
}

/**
 * Adaptive Weekly Recap model (ISO Mon–Sun week containing `anchorDateKey`).
 */
export function buildWeeklyRecapModel(params: {
  readonly workouts: readonly WorkoutRecord[];
  readonly anchorDateKey: string;
  readonly unit: WeightUnit;
  readonly customExercises?: readonly ExerciseDefinition[];
}): WeeklyRecapModel {
  const { workouts, anchorDateKey, unit, customExercises = [] } = params;
  const weekStartKey = getIsoWeekStartKey(anchorDateKey);
  const weekEndKey = addDaysToDateKey(weekStartKey, 6);

  const inWeek = workouts.filter(
    (w) => hasCompletedWorkingSets(w) && w.dateKey >= weekStartKey && w.dateKey <= weekEndKey
  );

  const dayTotals = new Map<string, { workingSets: number; volumeKg: number }>();
  const allExercises: WorkoutExercise[] = [];
  let totalWorkingSets = 0;
  let totalVolumeKg = 0;
  let totalDurationMinutes = 0;
  let totalPRs = 0;

  for (const w of inWeek) {
    const sets = getWorkingSetsCount(w);
    const vol = computeWorkoutVolumeKg(w);
    totalWorkingSets += sets;
    totalVolumeKg += vol;
    totalDurationMinutes += Math.max(0, Number(w.durationMinutes) || 0);
    const prev = dayTotals.get(w.dateKey) ?? { workingSets: 0, volumeKg: 0 };
    dayTotals.set(w.dateKey, {
      workingSets: prev.workingSets + sets,
      volumeKg: prev.volumeKg + vol,
    });
    for (const ex of w.exercises) {
      allExercises.push(ex);
      for (const s of ex.sets) {
        if (isWorkingSet(s) && s.isPR) totalPRs += 1;
      }
    }
  }

  let maxDaySets = 1;
  for (const d of dayTotals.values()) {
    if (d.workingSets > maxDaySets) maxDaySets = d.workingSets;
  }

  const dayBars: WeeklyRecapDayBar[] = Array.from({ length: 7 }, (_, i) => {
    const dateKey = addDaysToDateKey(weekStartKey, i);
    const agg = dayTotals.get(dateKey) ?? { workingSets: 0, volumeKg: 0 };
    return {
      dateKey,
      weekdayShort: WEEKDAY_LABELS[i]!,
      workingSets: agg.workingSets,
      volumeKg: Math.round(agg.volumeKg * 100) / 100,
      barRatio: agg.workingSets > 0 ? Math.max(0.15, agg.workingSets / maxDaySets) : 0,
      isActive: agg.workingSets > 0,
    };
  });

  const topMuscles = rankWorkoutMuscles(allExercises, customExercises)
    .slice(0, 3)
    .map((m) => formatMuscleLabel(m.id));

  return {
    weekStartKey,
    weekEndKey,
    rangeLabel: `${formatDateShort(weekStartKey)} – ${formatDateShort(weekEndKey)}`,
    sessionCount: inWeek.length,
    activeDays: dayTotals.size,
    totalWorkingSets,
    totalVolumeLabel: formatTonnage(totalVolumeKg, unit, { compactTonnes: true }).compact,
    totalDurationLabel: formatDuration(totalDurationMinutes),
    totalPRs,
    topMuscles,
    dayBars,
    densityMode: inWeek.length <= 3 ? 'compact' : 'standard',
    typography: getPosterTypographySpec('4:5'),
  };
}

/**
 * Strict Calendar-Month Monthly Recap model (`DEC-2`).
 */
export function buildMonthlyRecapModel(params: {
  readonly workouts: readonly WorkoutRecord[];
  readonly monthPrefix: string;
  readonly unit: WeightUnit;
  readonly customExercises?: readonly ExerciseDefinition[];
}): MonthlyRecapModel {
  const { workouts, monthPrefix, unit, customExercises = [] } = params;
  const recap = getCalendarMonthRecap(workouts, monthPrefix, customExercises);
  const volumeLabel = formatTonnage(recap.totalVolumeKg, unit, { compactTonnes: true }).compact;
  const durationLabel = formatDuration(recap.totalDurationMinutes);

  return {
    monthPrefix,
    monthLabel: formatMonthYear(monthPrefix),
    daysInMonth: recap.daysInMonth,
    sessionCount: recap.sessionCount,
    activeDays: recap.activeDays,
    totalWorkingSets: recap.totalWorkingSets,
    totalVolumeLabel: volumeLabel,
    totalDurationLabel: durationLabel,
    totalPRs: recap.totalPRs,
    topMuscles: recap.topMuscles.map((m) => formatMuscleLabel(m.id)),
    gridCells: [
      { label: 'Sessions', value: formatSessionCount(recap.sessionCount) },
      { label: 'Working sets', value: formatSetCount(recap.totalWorkingSets) },
      { label: 'Tonnage', value: volumeLabel },
      { label: 'Active days', value: `${recap.activeDays}/${recap.daysInMonth}` },
    ],
    typography: getPosterTypographySpec('4:5'),
  };
}
