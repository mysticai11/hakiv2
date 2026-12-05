import { describe, expect, it } from 'vitest';
import {
  computeExerciseRepMaxTable,
  evaluateExerciseProgression,
  getRecentLiftHistory,
  kgToQuarterUnits,
  quarterUnitsToKg,
  resolveEquipmentStepKg,
  roundQuarterKg,
} from '../../src/domain/progression';
import type { WorkoutRecord, WorkoutSet } from '../../src/domain/types';

function makeSet(overrides: Partial<WorkoutSet> = {}): WorkoutSet {
  return {
    id: `set_${Math.random().toString(36).slice(2, 8)}`,
    setNumber: 1,
    setType: 'working',
    weightKg: 80,
    reps: 10,
    rir: 2,
    isCompleted: true,
    ...overrides,
  };
}

function makeWorkout(params: {
  id: string;
  dateKey: string;
  exerciseId: string;
  name: string;
  equipment?: 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight';
  bodyweight?: boolean;
  targetReps?: string;
  sets: WorkoutSet[];
}): WorkoutRecord {
  return {
    id: params.id,
    name: 'Session',
    dateKey: params.dateKey,
    durationMinutes: 45,
    exercises: [
      {
        id: `ex_${params.id}`,
        exerciseId: params.exerciseId,
        name: params.name,
        equipment: params.equipment ?? 'barbell',
        bodyweight: params.bodyweight ?? false,
        targetReps: params.targetReps ?? '6-10',
        sets: params.sets,
      },
    ],
  };
}

describe('HAKI Double-Progression, RIR Autoregulation & Plateau Engine', () => {
  it('uses exact quarter-kg integer math without floating-point drift', () => {
    expect(roundQuarterKg(82.37)).toBe(82.25);
    expect(roundQuarterKg(82.38)).toBe(82.5);
    expect(kgToQuarterUnits(81.25)).toBe(325);
    expect(quarterUnitsToKg(325)).toBe(81.25);
  });

  it('returns baseline prescription when no prior history exists', () => {
    const res = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        equipment: 'barbell',
        targetReps: '6-10',
      },
      workouts: [],
      unit: 'kg',
    });

    expect(res.status).toBe('baseline');
    expect(res.targetKg).toBeNull();
    expect(res.targetReps).toBe(6);
    expect(res.isPlateau).toBe(false);
    expect(res.summaryText).toContain('BASELINE');
  });

  it('resolves equipment-aware increments for barbell micro-plates, dumbbells, cables/machines, and bodyweight', () => {
    expect(
      resolveEquipmentStepKg({
        equipment: 'barbell',
        availablePlatesKg: [20, 10, 5, 2.5, 1.25],
      })
    ).toBe(2.5);
    expect(
      resolveEquipmentStepKg({
        equipment: 'barbell',
        availablePlatesKg: [20, 10, 5, 2.5, 1.25, 0.5],
      })
    ).toBe(1.25);
    expect(resolveEquipmentStepKg({ equipment: 'dumbbell', currentWeightKg: 14 })).toBe(2);
    expect(resolveEquipmentStepKg({ equipment: 'dumbbell', currentWeightKg: 24 })).toBe(2.5);
    expect(resolveEquipmentStepKg({ equipment: 'cable', currentWeightKg: 45 })).toBe(2.5);
    expect(resolveEquipmentStepKg({ equipment: 'machine', currentWeightKg: 90 })).toBe(5);
    expect(resolveEquipmentStepKg({ equipment: 'bodyweight', currentWeightKg: 0 })).toBe(2.5);
  });

  it('progresses barbell load by +2.5 kg (or +1.25 kg with micro-plates) when all working sets clear max reps at RIR >= 2', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        sets: [
          makeSet({ setNumber: 1, setType: 'warmup', weightKg: 40, reps: 10, rir: 4 }),
          makeSet({ setNumber: 2, weightKg: 80, reps: 10, rir: 2 }),
          makeSet({ setNumber: 3, weightKg: 80, reps: 10, rir: 2 }),
        ],
      }),
    ];

    const standard = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        equipment: 'barbell',
        targetReps: '6-10',
      },
      workouts: history,
      availablePlatesKg: [20, 10, 5, 2.5, 1.25],
      unit: 'kg',
    });

    expect(standard.status).toBe('progress_load');
    expect(standard.targetKg).toBe(82.5);
    expect(standard.targetReps).toBe(6);
    expect(standard.deltaLabel).toBe('+2.5 kg');
    expect(standard.summaryText).toContain('82.5 kg');

    const micro = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        equipment: 'barbell',
        targetReps: '6-10',
      },
      workouts: history,
      availablePlatesKg: [20, 10, 5, 2.5, 1.25, 0.5],
      unit: 'kg',
    });

    expect(micro.status).toBe('progress_load');
    expect(micro.targetKg).toBe(81.25);
    expect(micro.deltaLabel).toBe('+1.25 kg');
  });

  it('progresses reps (+1 rep) inside the target band before bumping load', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'incline_db_press',
        name: 'Incline Dumbbell Press',
        equipment: 'dumbbell',
        targetReps: '8-12',
        sets: [
          makeSet({ setNumber: 1, weightKg: 24, reps: 9, rir: 2 }),
          makeSet({ setNumber: 2, weightKg: 24, reps: 9, rir: 2 }),
        ],
      }),
    ];

    const res = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'incline_db_press',
        name: 'Incline Dumbbell Press',
        equipment: 'dumbbell',
        targetReps: '8-12',
      },
      workouts: history,
      unit: 'kg',
    });

    expect(res.status).toBe('progress_reps');
    expect(res.targetKg).toBe(24);
    expect(res.targetReps).toBe(10);
    expect(res.deltaLabel).toBe('+1 rep');
  });

  it('holds load when working sets hit RIR 0 failure (autoregulation)', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'back_squat',
        name: 'Barbell Back Squat',
        sets: [
          makeSet({ setNumber: 1, weightKg: 120, reps: 8, rir: 0 }),
          makeSet({ setNumber: 2, weightKg: 120, reps: 7, rir: 0 }),
        ],
      }),
    ];

    const res = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'back_squat',
        name: 'Barbell Back Squat',
        equipment: 'barbell',
        targetReps: '6-10',
      },
      workouts: history,
      unit: 'kg',
    });

    expect(res.status).toBe('hold');
    expect(res.targetKg).toBe(120);
    expect(res.isPlateau).toBe(false);
  });

  it('progresses bodyweight exercises by reps first, then adds external load (+2.5 kg) after clearing max reps', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'pull_up',
        name: 'Pull-Up',
        equipment: 'bodyweight',
        bodyweight: true,
        targetReps: '6-10',
        sets: [
          makeSet({ setNumber: 1, weightKg: null, reps: 10, rir: 2 }),
          makeSet({ setNumber: 2, weightKg: null, reps: 10, rir: 2 }),
        ],
      }),
    ];

    const res = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'pull_up',
        name: 'Pull-Up',
        equipment: 'bodyweight',
        bodyweight: true,
        targetReps: '6-10',
      },
      workouts: history,
      unit: 'kg',
    });

    expect(res.status).toBe('progress_load');
    expect(res.targetKg).toBe(2.5);
    expect(res.targetReps).toBe(6);
  });

  it('detects a 3-session plateau across flat high-effort sessions and formats unit cleanly in lb', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'overhead_press',
        name: 'Overhead Press',
        sets: [makeSet({ weightKg: 60, reps: 8, rir: 1 })],
      }),
      makeWorkout({
        id: 'w2',
        dateKey: '2026-04-05',
        exerciseId: 'overhead_press',
        name: 'Overhead Press',
        sets: [makeSet({ weightKg: 60, reps: 8, rir: 1 })],
      }),
      makeWorkout({
        id: 'w3',
        dateKey: '2026-04-09',
        exerciseId: 'overhead_press',
        name: 'Overhead Press',
        sets: [
          makeSet({ setType: 'warmup', weightKg: 40, reps: 12, rir: 5 }),
          makeSet({ weightKg: 60, reps: 8, rir: 1 }),
        ],
      }),
    ];

    const res = evaluateExerciseProgression({
      exercise: {
        exerciseId: 'overhead_press',
        name: 'Overhead Press',
        equipment: 'barbell',
        targetReps: '6-10',
      },
      workouts: history,
      unit: 'lb',
    });

    expect(res.isPlateau).toBe(true);
    expect(res.status).toBe('hold');
    expect(res.deltaLabel).toBe('3-session plateau');
    expect(res.summaryText).toContain('lb');
  });

  it('computes rep-max highlights and recent lift history while excluding warm-up sets', () => {
    const history = [
      makeWorkout({
        id: 'w1',
        dateKey: '2026-04-01',
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        sets: [
          makeSet({ setType: 'warmup', weightKg: 140, reps: 10 }), // must be excluded!
          makeSet({ weightKg: 100, reps: 5 }),
          makeSet({ weightKg: 90, reps: 8 }),
        ],
      }),
      makeWorkout({
        id: 'w2',
        dateKey: '2026-04-08',
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        sets: [
          makeSet({ weightKg: 110, reps: 3 }),
          makeSet({ weightKg: 82.5, reps: 10 }),
        ],
      }),
    ];

    const rm = computeExerciseRepMaxTable(history, 'bench_press');
    expect(rm.rm3Kg).toBe(110);
    expect(rm.rm5Kg).toBe(100);
    expect(rm.rm8Kg).toBe(90);
    expect(rm.rm10Kg).toBe(82.5);
    expect(rm.rm1Kg).not.toBeNull();
    expect(rm.rm1Kg!).toBeLessThan(140);

    const recent = getRecentLiftHistory({
      workouts: history,
      exerciseIdOrName: 'bench_press',
      limit: 2,
      unit: 'kg',
    });
    expect(recent).toHaveLength(2);
    expect(recent[0]!.dateKey).toBe('2026-04-08');
    expect(recent[1]!.dateKey).toBe('2026-04-01');
  });
});
