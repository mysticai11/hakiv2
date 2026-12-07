import { describe, expect, it } from 'vitest';
import {
  computeProgramWeekNumber,
  selectTodayDashboardModel,
} from '../../src/domain/selectors/today';
import {
  selectBodySiteSummaries,
  selectRecentWeightSeries,
} from '../../src/domain/selectors/body';
import {
  selectCalendarDayLookup,
  selectPRLedgerEntries,
  selectPRTrackedExerciseCount,
  selectRecentPRItems,
  selectWeeklyHardSetSeries,
} from '../../src/domain/selectors/train';
import { computeExercisePRRecords } from '../../src/domain/analytics';
import { computeExerciseRepMaxTable } from '../../src/domain/progression';
import type { MeasurementEntry, UserProfile, WeightEntry, WorkoutRecord } from '../../src/domain/types';

function makeEmptyProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'p1',
    name: 'Athlete',
    unit: 'kg',
    defaultRestSeconds: 90,
    autoStartRest: true,
    hapticsEnabled: true,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    hasCompletedSetup: true,
    hasDismissedEffortTip: false,
    lastBackupAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: null,
    program: null,
    split: null,
    weightGoal: null,
    muscleTargets: { chest: 10, back: 12 },
    workouts: [],
    customExercises: [],
    weights: [],
    measurements: [],
    ...overrides,
  };
}

function makeWorkout(id: string, dateKey: string, weightKg: number, reps: number, isPR = false): WorkoutRecord {
  return {
    id,
    dateKey,
    name: 'Full Body A',
    durationMinutes: 45,
    startTime: '09:00',
    exercises: [
      {
        id: `${id}_ex1`,
        exerciseId: 'bench_press',
        name: 'Bench Press',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        bodyweight: false,
        sets: [
          {
            id: `${id}_s1`,
            setNumber: 1,
            weightKg,
            reps,
            rir: 2,
            setType: 'working',
            isCompleted: true,
            isPR,
          },
        ],
      },
    ],
  };
}

describe('Phase 0 extracted selector seams', () => {
  it('handles zero-workout Today model cleanly with zero NaN', () => {
    const profile = makeEmptyProfile();
    const model = selectTodayDashboardModel({
      profile,
      activeSession: null,
      todayKey: '2026-12-06',
      nowMs: new Date('2026-12-06T12:00:00Z').getTime(),
      unit: 'kg',
      volumeLandmarkPreset: 'intermediate',
      availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
    });

    expect(model.cadenceDays).toHaveLength(7);
    expect(model.cadenceDays[0]?.dateKey).toBe('2026-11-30');
    expect(model.cadenceDays[6]?.isToday).toBe(true);
    expect(model.weeklySessionCount).toBe(0);
    expect(model.muscleTiles).toHaveLength(2);
    expect(model.readinessPct).toBe(100);
    expect(Number.isFinite(model.programWeek)).toBe(true);

    const fallbackModel = selectTodayDashboardModel({
      profile: makeEmptyProfile({ muscleTargets: {} }),
      activeSession: null,
      todayKey: '2026-12-06',
      nowMs: new Date('2026-12-06T12:00:00Z').getTime(),
      unit: 'kg',
      volumeLandmarkPreset: 'intermediate',
      availablePlatesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
    });
    expect(fallbackModel.muscleTiles).toHaveLength(4);
  });

  it('computes program week safely across leap day and year rollover', () => {
    expect(computeProgramWeekNumber('2026-12-28', '2027-01-04')).toBe(2);
    expect(computeProgramWeekNumber('2028-02-24', '2028-03-02')).toBe(2);
  });

  it('summarizes body measurement sites and weight series', () => {
    const measurements: MeasurementEntry[] = [
      { id: 'm2', dateKey: '2026-12-06', waistCm: 79.5, createdAt: '2026-12-06T08:00:00Z' },
      { id: 'm1', dateKey: '2026-12-01', waistCm: 81.0, createdAt: '2026-12-01T08:00:00Z' },
    ];
    const summaries = selectBodySiteSummaries(measurements);
    const waist = summaries.find((s) => s.spec.key === 'waistCm');
    expect(waist?.latest?.val).toBe(79.5);
    expect(waist?.delta).toBeCloseTo(-1.5, 5);

    const weights: WeightEntry[] = [
      { id: 'w1', dateKey: '2026-12-01', weightKg: 76.0 },
      { id: 'w2', dateKey: '2026-12-06', weightKg: 75.5 },
    ];
    const seriesLb = selectRecentWeightSeries(weights, 'lb');
    expect(seriesLb).toHaveLength(2);
    expect(seriesLb[0]?.value).toBeGreaterThan(165);
  });

  it('keeps single-pass PR & weekly series under 25 ms on 1500 workouts / 30000 sets', () => {
    const workouts: WorkoutRecord[] = [];
    for (let i = 0; i < 1500; i += 1) {
      const sets = Array.from({ length: 20 }, (_, sIdx) => ({
        id: `s_${i}_${sIdx}`,
        setNumber: sIdx + 1,
        weightKg: 80 + (i % 20),
        reps: 5,
        rir: 2,
        setType: 'working' as const,
        isCompleted: true,
        isPR: sIdx === 0 && i < 5,
      }));
      workouts.push({
        id: `w_${i}`,
        dateKey: i % 2 === 0 ? '2026-12-05' : '2026-11-28',
        name: 'Benchmark Session',
        durationMinutes: 50,
        exercises: [
          {
            id: `ex_${i}`,
            exerciseId: i % 3 === 0 ? 'bench_press' : i % 3 === 1 ? 'squat' : 'deadlift',
            name: i % 3 === 0 ? 'Bench Press' : i % 3 === 1 ? 'Back Squat' : 'Deadlift',
            primaryMuscle: 'chest',
            equipment: 'barbell',
            bodyweight: false,
            sets,
          },
        ],
      });
    }

    const t0 = performance.now();
    const prCount = selectPRTrackedExerciseCount(workouts);
    const prMs = performance.now() - t0;

    const t1 = performance.now();
    const weekly = selectWeeklyHardSetSeries(workouts, '2026-12-06', 6);
    const weeklyMs = performance.now() - t1;

    const t2 = performance.now();
    const prs = selectRecentPRItems(workouts, 6);
    const prsMs = performance.now() - t2;

    const t3 = performance.now();
    const lookup = selectCalendarDayLookup(workouts, []);
    const lookupMs = performance.now() - t3;

    expect(prCount).toBe(3);
    expect(weekly).toHaveLength(6);
    expect(prs.length).toBeGreaterThan(0);
    expect(lookup.prDateSet.has('2026-12-05')).toBe(true);
    expect(prMs).toBeLessThan(25);
    expect(weeklyMs).toBeLessThan(25);
    expect(prsMs).toBeLessThan(25);
    expect(lookupMs).toBeLessThan(25);
  });

  it('produces valid trend points across single and multiple workouts', () => {
    const single = makeWorkout('w1', '2026-12-06', 100, 5, true);
    expect(selectRecentPRItems([single]).length).toBe(1);
    expect(selectRecentPRItems([]).length).toBe(0);
  });

  it('computes single-pass PR ledger with 100% parity (B2 warmups, >10r E1RM cap, BW) and < 25 ms on 30,000 sets (B5)', () => {
    const sampleWorkouts: WorkoutRecord[] = [
      {
        id: 'w_a',
        dateKey: '2026-12-01',
        name: 'Upper',
        durationMinutes: 45,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            equipment: 'barbell',
            sets: [
              { id: 'w1', setNumber: 1, weightKg: 140, reps: 5, setType: 'warmup', isCompleted: true },
              { id: 's1', setNumber: 2, weightKg: 100, reps: 5, setType: 'working', isCompleted: true },
              { id: 's2', setNumber: 3, weightKg: 80, reps: 15, setType: 'working', isCompleted: true },
            ],
          },
          {
            id: 'e2',
            exerciseId: 'pullup',
            name: 'Pull-Up',
            primaryMuscle: 'back',
            equipment: 'bodyweight',
            bodyweight: true,
            sets: [
              { id: 'bw1', setNumber: 1, weightKg: null, reps: 14, setType: 'working', isCompleted: true },
            ],
          },
        ],
      },
      {
        id: 'w_b',
        dateKey: '2026-12-05',
        name: 'Upper 2',
        durationMinutes: 48,
        exercises: [
          {
            id: 'e3',
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            equipment: 'barbell',
            sets: [
              { id: 's3', setNumber: 1, weightKg: 95, reps: 8, setType: 'working', isCompleted: true },
              { id: 's4', setNumber: 2, weightKg: 90, reps: 10, setType: 'working', isCompleted: true },
            ],
          },
        ],
      },
    ];

    const entries = selectPRLedgerEntries(sampleWorkouts);
    expect(entries).toHaveLength(2);

    const benchEntry = entries.find((e) => e.exerciseId === 'bench');
    const expectedBenchPR = computeExercisePRRecords(sampleWorkouts, 'bench');
    const expectedBenchRM = computeExerciseRepMaxTable(sampleWorkouts, 'bench');
    expect(benchEntry?.e1rmKg).toBe(expectedBenchPR.bestE1rm?.e1rmKg);
    expect(benchEntry?.topWeightKg).toBe(expectedBenchPR.bestE1rm?.weightKg);
    expect(benchEntry?.topReps).toBe(expectedBenchPR.bestE1rm?.reps);
    expect(benchEntry?.repMaxes.find((r) => r.repTarget === 5)?.weightKg).toBe(expectedBenchRM.rm5Kg);
    expect(benchEntry?.repMaxes.find((r) => r.repTarget === 8)?.weightKg).toBe(expectedBenchRM.rm8Kg);
    expect(benchEntry?.repMaxes.find((r) => r.repTarget === 10)?.weightKg).toBe(expectedBenchRM.rm10Kg);

    const bwEntry = entries.find((e) => e.isBodyweight);
    expect(bwEntry?.e1rmKg).toBeNull();
    expect(bwEntry?.topReps).toBe(14);

    // Scale benchmark: 1,500 workouts x 20 sets = 30,000 sets across 30 distinct exercises
    const largeWorkouts: WorkoutRecord[] = [];
    for (let i = 0; i < 1500; i += 1) {
      const exIdx = i % 30;
      largeWorkouts.push({
        id: `lw_${i}`,
        dateKey: i % 2 === 0 ? '2026-12-05' : '2026-11-20',
        name: 'Scale Session',
        durationMinutes: 50,
        exercises: [
          {
            id: `lex_${i}`,
            exerciseId: `custom_ex_${exIdx}`,
            name: `Exercise ${exIdx}`,
            primaryMuscle: 'chest',
            equipment: 'barbell',
            sets: Array.from({ length: 20 }, (_, sIdx) => ({
              id: `ls_${i}_${sIdx}`,
              setNumber: sIdx + 1,
              weightKg: 60 + (sIdx % 10) * 5,
              reps: 3 + (sIdx % 8),
              setType: 'working' as const,
              isCompleted: true,
            })),
          },
        ],
      });
    }

    const tStart = performance.now();
    const scaleLedger = selectPRLedgerEntries(largeWorkouts);
    const elapsedMs = performance.now() - tStart;
    expect(scaleLedger).toHaveLength(30);
    expect(elapsedMs).toBeLessThan(25);
  });
});
