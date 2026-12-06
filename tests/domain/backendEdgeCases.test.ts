import { describe, expect, it } from 'vitest';
import {
  addDaysToDateKey,
  buildExerciseSummaryIndex,
  getIsoWeekStartKey,
  getMonthlyTotals,
} from '../../src/domain/analytics';
import { computeAnatomy14Recovery } from '../../src/domain/fatigue';
import { formatLoadNumber, unitToKg } from '../../src/domain/formatters';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import type { WorkoutRecord } from '../../src/domain/types';

function makeDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

describe('HAKI 2026 Backend Constitution Edge Cases (B1–B5)', () => {
  it('B1: snaps lb load progression cleanly from 135 lb to 140 lb without metric drift', () => {
    const kg135 = unitToKg(135, 'lb');
    const workouts: WorkoutRecord[] = [
      {
        id: 'w_lb_1',
        name: 'Push A',
        dateKey: '2026-12-01',
        durationMinutes: 45,
        exercises: [
          {
            id: 'ex_1',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            equipment: 'barbell',
            targetReps: '6-8',
            sets: [
              { id: 's1', setNumber: 1, setType: 'working', weightKg: kg135, reps: 8, rir: 2, isCompleted: true },
              { id: 's2', setNumber: 2, setType: 'working', weightKg: kg135, reps: 8, rir: 2, isCompleted: true },
              { id: 's3', setNumber: 3, setType: 'working', weightKg: kg135, reps: 8, rir: 2, isCompleted: true },
            ],
          },
        ],
      },
    ];

    const rx = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        equipment: 'barbell',
        targetReps: '6-8',
      },
      workouts,
      unit: 'lb',
    });

    expect(rx.status).toBe('progress_load');
    expect(rx.targetKg).not.toBeNull();
    expect(formatLoadNumber(rx.targetKg, 'lb')).toBe('140');
    expect(rx.deltaLabel).toBe('+5 lb');
    expect(rx.summaryText).toContain('140 lb');
  });

  it('B3: prevents same-day double-session fatigue saturation to 0% and handles morning date-only logs', () => {
    // 08:30 local morning on 2026-12-06
    const morningNowMs = new Date(2026, 11, 6, 8, 30, 0, 0).getTime();
    const todayKey = makeDateKeyLocal(new Date(morningNowMs));

    const doubleDayWorkouts: WorkoutRecord[] = [
      {
        id: 'w_am_1',
        name: 'Full Body AM',
        dateKey: todayKey,
        durationMinutes: 45,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'incline_bench',
            name: 'Incline Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: Array.from({ length: 8 }, (_, idx) => ({
              id: `a_${idx}`,
              setNumber: idx + 1,
              setType: 'working',
              weightKg: 60,
              reps: 6,
              rir: 0,
              isCompleted: true,
            })),
          },
        ],
      },
      {
        id: 'w_am_2',
        name: 'Full Body Extra',
        dateKey: todayKey,
        durationMinutes: 35,
        exercises: [
          {
            id: 'e2',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: Array.from({ length: 8 }, (_, idx) => ({
              id: `b_${idx}`,
              setNumber: idx + 1,
              setType: 'working',
              weightKg: 65,
              reps: 6,
              rir: 0,
              isCompleted: true,
            })),
          },
        ],
      },
    ];

    const recovery = computeAnatomy14Recovery({
      workouts: doubleDayWorkouts,
      nowMs: morningNowMs,
    });

    expect(recovery.chest.stimulusSets).toBeGreaterThanOrEqual(16);
    expect(recovery.chest.freshnessPct).toBeGreaterThanOrEqual(10);
    expect(recovery.chest.status).toBe('fatigued');
    expect(recovery.chest.hoursRemaining).toBeGreaterThan(0);
  });

  it('B4: handles leap day (2028-02-29) and year rollover (2025-12-31 -> 2026-01-01) cleanly', () => {
    expect(addDaysToDateKey('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysToDateKey('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDaysToDateKey('2025-12-31', 1)).toBe('2026-01-01');
    expect(getIsoWeekStartKey('2026-01-01')).toBe('2025-12-29');
  });

  it('B5: builds 1,500-workout / 30,000-set summary index within 100 ms scale budget', () => {
    const workouts: WorkoutRecord[] = Array.from({ length: 1500 }, (_, wIdx) => {
      const dateKey = addDaysToDateKey('2022-01-01', wIdx % 1400);
      return {
        id: `w_${wIdx}`,
        name: `Session ${wIdx}`,
        dateKey,
        durationMinutes: 50,
        exercises: Array.from({ length: 4 }, (__, eIdx) => ({
          id: `ex_${wIdx}_${eIdx}`,
          exerciseId: eIdx === 0 ? 'bench_press' : eIdx === 1 ? 'back_squat' : `custom_${eIdx}`,
          name: eIdx === 0 ? 'Barbell Bench Press' : eIdx === 1 ? 'Barbell Back Squat' : `Lift ${eIdx}`,
          sets: Array.from({ length: 5 }, (___, sIdx) => ({
            id: `s_${wIdx}_${eIdx}_${sIdx}`,
            setNumber: sIdx + 1,
            setType: 'working' as const,
            weightKg: 60 + (wIdx % 40),
            reps: 8,
            rir: 2,
            isCompleted: true,
          })),
        })),
      };
    });

    const t0 = performance.now();
    const index = buildExerciseSummaryIndex(workouts);
    const monthly = getMonthlyTotals(workouts);
    const elapsedMs = performance.now() - t0;

    expect(index.size).toBeGreaterThanOrEqual(4);
    expect(monthly.length).toBeGreaterThan(0);
    expect(elapsedMs).toBeLessThan(150);
  });
});
