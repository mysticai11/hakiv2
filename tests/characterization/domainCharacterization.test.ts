import { describe, expect, it } from 'vitest';
import { computeE1RM } from '../../src/domain/analytics';
import { computeAnatomy14Recovery, getSystemicReadiness } from '../../src/domain/fatigue';
import { formatLoadNumber, unitToKg } from '../../src/domain/formatters';
import { computeBarbellPlates } from '../../src/domain/plates';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import type { ActiveSession, WorkoutRecord, WorkoutSet } from '../../src/domain/types';
import { finalizeActiveSessionToWorkout } from '../../src/domain/workout';

function makeWorkingSet(
  id: string,
  setNumber: number,
  weightKg: number | null,
  reps: number,
  overrides: Partial<WorkoutSet> = {}
): WorkoutSet {
  return {
    id,
    setNumber,
    weightKg,
    reps,
    setType: 'working',
    isCompleted: true,
    rir: 2,
    effortSelected: true,
    isPR: false,
    ...overrides,
  };
}

function makeBenchWorkout(id: string, dateKey: string, sets: WorkoutSet[]): WorkoutRecord {
  return {
    id,
    dateKey,
    name: 'Push Day',
    durationMinutes: 45,
    endTime: `${dateKey}T10:00:00.000Z`,
    exercises: [
      {
        id: `${id}_ex1`,
        exerciseId: 'bench',
        name: 'Flat Barbell Bench Press',
        primaryMuscle: 'chest',
        secondaryMuscle: 'triceps',
        equipment: 'barbell',
        targetReps: '6-10',
        sets,
      },
    ],
  };
}

/**
 * Sprint 0.2 Characterization Suite:
 * Pins exact current outputs (including current edge behaviors before Sprint 3 updates)
 * so intentional behavioral changes in Sprint 3 show crystal-clear diffs.
 */
describe('Sprint 0.2 — Domain Characterization Golden Fixtures', () => {
  it('characterizes computeE1RM across rep boundaries, <=10 cap, and invalid inputs', () => {
    expect(computeE1RM(100, 1)).toBe(100);
    expect(computeE1RM(100, 5)).toBe(116.67);
    expect(computeE1RM(82.5, 10)).toBe(110);
    // Current >10 rep guardrail
    expect(computeE1RM(80, 11)).toBeNull();
    expect(computeE1RM(0, 8)).toBeNull();
    expect(computeE1RM(null, 8)).toBeNull();
    expect(computeE1RM(100, 0)).toBeNull();
  });

  it('characterizes evaluateExerciseProgression across baseline, load bump, rep bump, plateau, and null-RIR behaviors', () => {
    const template = {
      exerciseId: 'bench',
      name: 'Flat Barbell Bench Press',
      equipment: 'barbell' as const,
      targetReps: '6-10',
    };

    // 1. Baseline
    const baseline = evaluateExerciseProgression({
      exercise: template,
      workouts: [],
      unit: 'kg',
    });
    expect(baseline).toMatchObject({
      status: 'baseline',
      targetKg: null,
      targetReps: 6,
      targetRir: 2,
      isPlateau: false,
    });

    // 2. Cleared 10 reps at RIR 2 -> bumps +2.5 kg and resets to 6 reps
    const clearedMax = makeBenchWorkout('w1', '2026-12-01', [
      makeWorkingSet('s1', 1, 80, 10, { rir: 2 }),
      makeWorkingSet('s2', 2, 80, 10, { rir: 2 }),
    ]);
    const loadBump = evaluateExerciseProgression({
      exercise: template,
      workouts: [clearedMax],
      availablePlatesKg: [20, 10, 5, 2.5, 1.25],
      unit: 'kg',
      targetRir: 2,
    });
    expect(loadBump).toMatchObject({
      status: 'progress_load',
      targetKg: 82.5,
      targetReps: 6,
      deltaLabel: '+2.5 kg',
      isPlateau: false,
    });

    // 3. Sprint 1.8 fix: in Recover mode (targetRir >= 3) when RIR is omitted (null),
    // hasRirHeadroomForLoad is false, so Recover holds load conservatively instead of bumping load.
    const nullRirMax = makeBenchWorkout('w_null', '2026-12-01', [
      makeWorkingSet('s1', 1, 80, 10, { rir: null, effortSelected: false }),
    ]);
    const recoverWithNullRir = evaluateExerciseProgression({
      exercise: template,
      workouts: [nullRirMax],
      availablePlatesKg: [20, 10, 5, 2.5, 1.25],
      unit: 'kg',
      targetRir: 3,
    });
    expect(recoverWithNullRir.status).toBe('hold');
    expect(recoverWithNullRir.targetKg).toBe(80);

    // 4. Mid-range reps -> +1 rep
    const midRange = makeBenchWorkout('w2', '2026-12-01', [
      makeWorkingSet('s1', 1, 80, 8, { rir: 2 }),
      makeWorkingSet('s2', 2, 80, 8, { rir: 2 }),
    ]);
    const repBump = evaluateExerciseProgression({
      exercise: template,
      workouts: [midRange],
      unit: 'kg',
    });
    expect(repBump).toMatchObject({
      status: 'progress_reps',
      targetKg: 80,
      targetReps: 9,
      isPlateau: false,
    });

    // 5. 3-session flat load/reps at RIR 1 -> plateau hold
    const plateauWorkouts = [
      makeBenchWorkout('p1', '2026-11-25', [makeWorkingSet('ps1', 1, 90, 8, { rir: 1 })]),
      makeBenchWorkout('p2', '2026-11-28', [makeWorkingSet('ps2', 1, 90, 8, { rir: 1 })]),
      makeBenchWorkout('p3', '2026-12-01', [makeWorkingSet('ps3', 1, 90, 8, { rir: 1 })]),
    ];
    const plateau = evaluateExerciseProgression({
      exercise: template,
      workouts: plateauWorkouts,
      unit: 'kg',
    });
    expect(plateau).toMatchObject({
      status: 'hold',
      targetKg: 90,
      targetReps: 8,
      isPlateau: true,
    });

    // 6. B1 Fix: lb mode snaps cleanly to display lb step (+5 lb -> 140 lb)
    const lbBump = evaluateExerciseProgression({
      exercise: template,
      workouts: [makeBenchWorkout('w_lb', '2026-12-01', [makeWorkingSet('slb', 1, unitToKg(135, 'lb'), 10, { rir: 2 })])],
      unit: 'lb',
    });
    expect(lbBump.deltaLabel).toBe('+5 lb');
    expect(formatLoadNumber(lbBump.targetKg, 'lb')).toBe('140');
  });

  it('characterizes computeBarbellPlates in kg, lb, bar-only, unachievable remainder, and removed-plate changes', () => {
    const exactKg = computeBarbellPlates(102.5, { unit: 'kg' });
    expect(exactKg.isExact).toBe(true);
    expect(exactKg.perSide).toEqual([
      { weightKg: 20, count: 2 },
      { weightKg: 1.25, count: 1 },
    ]);

    const barOnly = computeBarbellPlates(20, { unit: 'kg' });
    expect(barOnly.isBarOnly).toBe(true);
    expect(barOnly.perSide).toEqual([]);

    const oneThirtyFiveLb = computeBarbellPlates(unitToKg(135, 'lb'), { unit: 'lb' });
    expect(oneThirtyFiveLb.isExact).toBe(true);
    expect(oneThirtyFiveLb.displayLoadableWeight).toBe(135);
    expect(oneThirtyFiveLb.displayPerSide).toEqual([{ weight: 45, count: 1 }]);

    const remainderKg = computeBarbellPlates(61, { unit: 'kg' });
    expect(remainderKg.isExact).toBe(false);
    expect(remainderKg.loadableWeightKg).toBe(60);
    expect(remainderKg.remainderKg).toBe(1);

    // Characterization: stepping down from 100 kg -> 60 kg currently sets hasChangesFromPrev = false
    const steppedDown = computeBarbellPlates(60, { unit: 'kg', prevWeightKg: 100 });
    expect(steppedDown.hasChangesFromPrev).toBe(false);
  });

  it('characterizes computeAnatomy14Recovery and getSystemicReadiness snapshots', () => {
    const nowMs = Date.parse('2026-12-06T12:00:00.000Z');
    const recentWorkouts: WorkoutRecord[] = [
      {
        id: 'w_rec_1',
        dateKey: '2026-12-06',
        name: 'Back & Quads',
        durationMinutes: 55,
        endTime: '2026-12-06T06:00:00.000Z', // 6 hours ago
        exercises: [
          {
            id: 'e_squat',
            exerciseId: 'back_squat',
            name: 'Barbell Back Squat',
            primaryMuscle: 'quads',
            secondaryMuscle: 'glutes',
            sets: [
              makeWorkingSet('sq1', 1, 120, 8, { rir: 1 }),
              makeWorkingSet('sq2', 2, 120, 8, { rir: 1 }),
              makeWorkingSet('sq3', 3, 120, 8, { rir: 1 }),
            ],
          },
          {
            id: 'e_curl',
            exerciseId: 'leg_curl',
            name: 'Seated / Lying Leg Curl',
            primaryMuscle: 'hamstrings',
            sets: [
              makeWorkingSet('lc1', 1, 50, 12, { rir: 2 }),
              makeWorkingSet('lc2', 2, 50, 12, { rir: 2 }),
            ],
          },
        ],
      },
    ];

    const recovery = computeAnatomy14Recovery({ workouts: recentWorkouts, nowMs });
    expect(recovery.quads).toMatchObject({
      canonicalMuscle: 'quads',
      stimulusSets: 3,
      freshnessPct: 44,
      status: 'recovering',
    });
    expect(recovery.glutes).toMatchObject({
      canonicalMuscle: 'glutes',
      stimulusSets: 1.5,
      freshnessPct: 53,
      status: 'recovering',
    });
    // Characterization: hamstring curls assign conservative carryover stimulus to lower_back
    expect(recovery.lower_back.stimulusSets).toBe(0.8);
    expect(recovery.chest.freshnessPct).toBe(100);

    const readiness = getSystemicReadiness(recentWorkouts, nowMs, 'intermediate');
    expect(readiness).toMatchObject({
      percentage: 89,
      status: 'push',
    });
  });

  it('characterizes finalizeActiveSessionToWorkout including warmups and baseline/subsequent PR rules', () => {
    const nowMs = Date.parse('2026-12-06T12:00:00.000Z');
    const makeSession = (id: string, dateKey: string): ActiveSession => ({
      id,
      profileId: 'default',
      name: 'Upper A',
      dateKey,
      startedAtMs: nowMs - 45 * 60_000,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [
        {
          id: `${id}_ex1`,
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { id: 'wu1', setNumber: 1, weightKg: 40, reps: 8, setType: 'warmup', isCompleted: true },
            { id: 'w1', setNumber: 2, weightKg: 80, reps: 8, setType: 'working', isCompleted: true },
            { id: 'w2', setNumber: 3, weightKg: 90, reps: 8, setType: 'working', isCompleted: true },
            { id: 'un', setNumber: 4, weightKg: 95, reps: 5, setType: 'working', isCompleted: false },
          ],
        },
      ],
    });

    // Characterization: first-ever session records prCount = 0 because priorBestE1rm starts at 0
    const firstFinish = finalizeActiveSessionToWorkout({
      session: makeSession('sess_1', '2026-12-01'),
      nowMs,
      priorWorkouts: [],
    });
    expect(firstFinish.prCount).toBe(0);
    expect(firstFinish.workout.exercises[0]?.sets.map((s) => s.setNumber)).toEqual([1, 2, 3]);
    expect(firstFinish.workout.exercises[0]?.sets.every((s) => !s.isPR)).toBe(true);

    // Subsequent session exceeding prior best marks ascending sets as PRs
    const secondFinish = finalizeActiveSessionToWorkout({
      session: {
        ...makeSession('sess_2', '2026-12-06'),
        exercises: [
          {
            id: 'sess_2_ex1',
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            sets: [
              { id: 's1', setNumber: 1, weightKg: 95, reps: 8, setType: 'working', isCompleted: true },
              { id: 's2', setNumber: 2, weightKg: 100, reps: 8, setType: 'working', isCompleted: true },
            ],
          },
        ],
      },
      nowMs,
      overrideDurationMinutes: 50,
      priorWorkouts: [firstFinish.workout],
    });
    expect(secondFinish.prCount).toBe(2);
    expect(secondFinish.workout.durationMinutes).toBe(50);
    expect(secondFinish.workout.exercises[0]?.sets.map((s) => s.isPR)).toEqual([true, true]);
  });
});
