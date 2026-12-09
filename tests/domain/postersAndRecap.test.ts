import { describe, expect, it } from 'vitest';
import {
  buildMonthlyRecapModel,
  buildWeeklyRecapModel,
  buildWorkoutPosterModel,
  POSTER_CANVAS,
  POSTER_MIN_META_PX,
  POSTER_MIN_ROW_PX,
} from '../../src/domain/posters';
import type { WorkoutExercise, WorkoutRecord } from '../../src/domain/types';

function makeExercise(
  idx: number,
  name: string,
  muscle: WorkoutExercise['primaryMuscle'],
  weightKg: number,
  reps: number,
  workingSets = 3,
  isPR = false
): WorkoutExercise {
  return {
    id: `ex_${idx}`,
    exerciseId: `ex_id_${idx}`,
    name,
    primaryMuscle: muscle,
    sets: Array.from({ length: workingSets }, (_, sIdx) => ({
      id: `s_${idx}_${sIdx}`,
      setNumber: sIdx + 1,
      weightKg,
      reps,
      setType: 'working',
      isCompleted: true,
      isPR: isPR && sIdx === 0,
    })),
  };
}

function makeWorkout(
  id: string,
  dateKey: string,
  name: string,
  exercises: readonly WorkoutExercise[],
  durationMinutes = 45
): WorkoutRecord {
  return {
    id,
    dateKey,
    name,
    durationMinutes,
    exercises,
  };
}

describe('Stage 6 Poster & Recap Layout Engine', () => {
  it('enforces 1080px canvas dimensions and >= 22px meta / >= 28px headline-row font floors', () => {
    const workout = makeWorkout('w1', '2026-11-18', 'Full Body A', [
      makeExercise(1, 'Incline Bench Press', 'chest', 80, 8, 3, true),
      makeExercise(2, 'Lat Pulldown', 'back', 65, 10, 3),
    ]);

    for (const aspect of ['4:5', '9:16'] as const) {
      const model = buildWorkoutPosterModel({
        workout,
        unit: 'kg',
        aspect,
        frameMode: 'full',
      });

      expect(model.width).toBe(POSTER_CANVAS[aspect].width);
      expect(model.height).toBe(POSTER_CANVAS[aspect].height);
      expect(model.typography.brandPx).toBeGreaterThanOrEqual(POSTER_MIN_META_PX);
      expect(model.typography.datePx).toBeGreaterThanOrEqual(POSTER_MIN_META_PX);
      expect(model.typography.statLabelPx).toBeGreaterThanOrEqual(POSTER_MIN_META_PX);
      expect(model.typography.chipPx).toBeGreaterThanOrEqual(POSTER_MIN_META_PX);
      expect(model.typography.footerPx).toBeGreaterThanOrEqual(POSTER_MIN_META_PX);

      expect(model.typography.titlePx).toBeGreaterThanOrEqual(POSTER_MIN_ROW_PX);
      expect(model.typography.statValuePx).toBeGreaterThanOrEqual(POSTER_MIN_ROW_PX);
      expect(model.typography.rowNamePx).toBeGreaterThanOrEqual(POSTER_MIN_ROW_PX);
      expect(model.typography.rowSummaryPx).toBeGreaterThanOrEqual(POSTER_MIN_ROW_PX);
    }
  });

  it('caps exercise rows deterministically and emits +N more overflow badge', () => {
    const eightLifts = [
      makeExercise(1, 'Incline Bench Press', 'chest', 80, 8, 3),
      makeExercise(2, 'Lat Pulldown', 'back', 65, 10, 4),
      makeExercise(3, 'Leg Press', 'quads', 160, 10, 3),
      makeExercise(4, 'Lateral Raise', 'shoulders', 11.25, 12, 3),
      makeExercise(5, 'Machine Row', 'back', 70, 10, 2),
      makeExercise(6, 'EZ Bar Curl', 'biceps', 30, 10, 2),
      makeExercise(7, 'Triceps Pushdown', 'triceps', 25, 12, 2),
      makeExercise(8, 'Standing Calf Raise', 'calves', 90, 12, 2),
    ];
    const workout = makeWorkout('w_long', '2026-11-18', 'Full Body Marathon', eightLifts, 75);

    const feedModel = buildWorkoutPosterModel({
      workout,
      unit: 'kg',
      aspect: '4:5',
      frameMode: 'framed',
    });
    expect(feedModel.rows).toHaveLength(7);
    expect(feedModel.overflowCount).toBe(1);
    expect(feedModel.overflowLabel).toBe('+1 more lift');
    // Canonical top 3 muscles (Back = 6 sets, Chest/Quads/Shoulders = 3 sets -> tonnage breaks tie!)
    expect(feedModel.topMuscles[0]).toBe('Back');
    expect(feedModel.topMuscles).toHaveLength(3);

    const storyModel = buildWorkoutPosterModel({
      workout,
      unit: 'kg',
      aspect: '9:16',
      frameMode: 'full',
      hasBackgroundPhoto: false,
    });
    expect(storyModel.rows).toHaveLength(7);
    expect(storyModel.overflowCount).toBe(1);
    expect(storyModel.overflowLabel).toBe('+1 more lift');

    const selfieStoryModel = buildWorkoutPosterModel({
      workout,
      unit: 'kg',
      aspect: '9:16',
      frameMode: 'full',
      hasBackgroundPhoto: true,
    });
    expect(selfieStoryModel.rows).toHaveLength(7);
    expect(selfieStoryModel.overflowCount).toBe(1);
    expect(selfieStoryModel.overflowLabel).toBe('+1 more lift');
  });

  it('selects heaviest barbell lift for Live Plate Strip and respects custom bar/plate inventory', () => {
    const workout = makeWorkout('w_barbell', '2026-11-18', 'Strength Lower', [
      makeExercise(1, 'Leg Press', 'quads', 220, 10, 3), // machine: heavier, must be ignored
      makeExercise(2, 'Barbell Back Squat', 'quads', 120, 5, 3, true), // heaviest barbell
      makeExercise(3, 'Incline Bench Press', 'chest', 85, 8, 3),
    ]);

    const defaultModel = buildWorkoutPosterModel({
      workout,
      unit: 'kg',
      aspect: '4:5',
      frameMode: 'full',
    });
    expect(defaultModel.heaviestBarbellLift?.exerciseName).toBe('Barbell Back Squat');
    expect(defaultModel.heaviestBarbellLift?.weightKg).toBe(120);
    // 120 kg with 20 kg bar -> 50 kg/side -> 20 + 20 + 10
    expect(
      defaultModel.heaviestBarbellLift?.plateSolution.sleeveDisks.map((d) => d.weightKg)
    ).toEqual([20, 20, 10]);

    const customBarModel = buildWorkoutPosterModel({
      workout,
      unit: 'kg',
      aspect: '4:5',
      frameMode: 'full',
      barWeightKg: 15,
      availablePlatesKg: [25, 20, 15, 10, 5, 2.5],
    });
    // 120 kg with 15 kg bar -> 52.5 kg/side -> 25 + 25 + 2.5
    expect(customBarModel.heaviestBarbellLift?.plateSolution.barWeightKg).toBe(15);
    expect(
      customBarModel.heaviestBarbellLift?.plateSolution.sleeveDisks.map((d) => d.weightKg)
    ).toEqual([25, 25, 2.5]);
  });

  it('builds adaptive Weekly Recap for 1-3 session weeks with 7-day Mon-Sun bars', () => {
    // ISO week of 2026-11-18 (Wed) is Mon 2026-11-16 .. Sun 2026-11-22
    const workouts: WorkoutRecord[] = [
      makeWorkout('w_prev', '2026-11-15', 'Prior Sunday', [
        makeExercise(1, 'Bench Press', 'chest', 100, 5, 3),
      ]),
      makeWorkout('w_mon', '2026-11-16', 'Full Body A', [
        makeExercise(1, 'Bench Press', 'chest', 80, 8, 4, true),
      ]),
      makeWorkout('w_wed', '2026-11-18', 'Full Body B', [
        makeExercise(2, 'Lat Pulldown', 'back', 60, 10, 2),
      ]),
    ];

    const weekly = buildWeeklyRecapModel({
      workouts,
      anchorDateKey: '2026-11-18',
      unit: 'kg',
    });

    expect(weekly.weekStartKey).toBe('2026-11-16');
    expect(weekly.weekEndKey).toBe('2026-11-22');
    expect(weekly.sessionCount).toBe(2);
    expect(weekly.activeDays).toBe(2);
    expect(weekly.totalWorkingSets).toBe(6);
    expect(weekly.totalPRs).toBe(1);
    expect(weekly.densityMode).toBe('compact');
    expect(weekly.dayBars).toHaveLength(7);
    expect(weekly.dayBars[0]?.weekdayShort).toBe('Mon');
    expect(weekly.dayBars[0]?.barRatio).toBe(1); // 4/4 sets
    expect(weekly.dayBars[1]?.isActive).toBe(false);
    expect(weekly.dayBars[2]?.barRatio).toBe(0.5); // 2/4 sets
  });

  it('enforces strict calendar month aggregation in Monthly Recap (DEC-2)', () => {
    const workouts: WorkoutRecord[] = [
      makeWorkout('oct', '2026-10-31', 'Oct Session', [
        makeExercise(1, 'Bench Press', 'chest', 100, 5, 5),
      ]),
      makeWorkout('nov1', '2026-11-01', 'Nov Session 1', [
        makeExercise(1, 'Bench Press', 'chest', 80, 10, 3, true),
      ], 40),
      makeWorkout('nov2', '2026-11-29', 'Nov Session 2', [
        makeExercise(2, 'Romanian Deadlift', 'hamstrings', 100, 8, 4),
      ], 50),
      makeWorkout('dec', '2026-12-01', 'Dec Session', [
        makeExercise(1, 'Bench Press', 'chest', 90, 5, 5),
      ]),
    ];

    const monthly = buildMonthlyRecapModel({
      workouts,
      monthPrefix: '2026-11',
      unit: 'kg',
    });

    expect(monthly.monthLabel).toBe('November 2026');
    expect(monthly.daysInMonth).toBe(30);
    expect(monthly.sessionCount).toBe(2);
    expect(monthly.activeDays).toBe(2);
    expect(monthly.totalWorkingSets).toBe(7);
    expect(monthly.totalPRs).toBe(1);
    // 80*10*3 = 2400 + 100*8*4 = 3200 => 5,600 kg
    expect(monthly.totalVolumeLabel).toBe('5,600\u00A0kg');
    expect(monthly.gridCells).toHaveLength(4);
    expect(monthly.gridCells[3]?.value).toBe('2/30');
  });
});
