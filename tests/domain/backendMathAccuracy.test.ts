import { describe, expect, it, beforeEach } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import {
  SPLIT_PRESETS,
  addDaysToDateKey,
  bodyTrend,
  computeBarbellPlates,
  computeE1RM,
  computePeriodConsistencyAndDailyBars,
  createProgramFromPreset,
  e1rm,
  freshGenerator,
  loadModes,
  programStudio,
  readiness,
  splitSimulator,
  tapeReview,
  type WorkoutRecord,
} from '../../src/domain';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';

function makeWorkout(
  id: string,
  dateKey: string,
  exerciseId: string,
  name: string,
  sets: Array<{ weightKg: number; reps: number; rir?: number; setType?: 'working' | 'warmup'; isCompleted?: boolean }>
): WorkoutRecord {
  return {
    id,
    dateKey,
    name: `${name} Session`,
    durationMinutes: 40,
    exercises: [
      {
        id: `${id}_ex`,
        exerciseId,
        name,
        sets: sets.map((s, idx) => ({
          id: `${id}_s${idx}`,
          setNumber: idx + 1,
          weightKg: s.weightKg,
          reps: s.reps,
          rir: s.rir ?? 2,
          setType: s.setType ?? 'working',
          isCompleted: s.isCompleted ?? true,
        })),
      },
    ],
  };
}

describe('HAKI Backend Math & Edge-Case Accuracy (B1-B10)', () => {
  beforeEach(() => {
    useV3EnginesStore.getState().reset();
  });

  it('enforces B2 e1RM bounds (reps 1..10, finite weights, RIR offset)', () => {
    expect(computeE1RM(100, 1)).toBe(100);
    expect(computeE1RM(100, 5)).toBeCloseTo(116.7, 1);
    expect(computeE1RM(100, 10)).toBeCloseTo(133.3, 1);
    expect(computeE1RM(100, 11)).toBeNull();
    expect(computeE1RM(0, 5)).toBeNull();
    expect(computeE1RM(null, 5)).toBeNull();

    const rirZero = e1rm.computeEffortE1RM(100, 8, 0);
    const rirTwo = e1rm.computeEffortE1RM(100, 8, 2);
    expect(rirZero).not.toBeNull();
    expect(rirTwo).not.toBeNull();
    expect(rirTwo!).toBeGreaterThan(rirZero!);
  });

  it('computes loadModes comparable vs total tonnage accurately', () => {
    const dbLoad = loadModes.computeEffectiveLoad({
      mode: 'per_side',
      enteredKg: 25,
      implements: 2,
    });
    expect(dbLoad.comparableKg).toBe(25);
    expect(dbLoad.totalKg).toBe(50);

    const bwPlus = loadModes.computeEffectiveLoad({
      mode: 'bw_plus',
      enteredKg: 15,
      bodyweightKg: 80,
      bodyweightFactor: 1,
    });
    expect(bwPlus.comparableKg).toBe(95);
    expect(bwPlus.totalKg).toBe(95);

    const workout = makeWorkout('wk_lm', '2026-12-01', 'flat_db_press', 'Flat Dumbbell Press', [
      { weightKg: 20, reps: 10, setType: 'warmup' },
      { weightKg: 30, reps: 8, setType: 'working' },
    ]);
    // 30 kg per hand x 2 hands x 8 reps = 480 kg (warmup excluded)
    expect(loadModes.getWorkoutTonnageWithModes(workout)).toBe(480);
  });

  it('solves barbell plate loading exactly across metric, custom inventory, and lb modes', () => {
    const kg100 = computeBarbellPlates(100, { unit: 'kg', barWeightKg: 20 });
    expect(kg100.isExact).toBe(true);
    expect(kg100.displayLoadableWeight).toBe(100);
    expect(kg100.displayPerSide).toEqual([
      { weight: 20, count: 2 },
    ]);

    // Without 20kg plates, uses 15 + 10 + 10? Wait: 40kg/side -> 15x2 + 10 = 40
    const custom = computeBarbellPlates(100, {
      unit: 'kg',
      barWeightKg: 20,
      plateInventoryKg: [15, 10, 5, 2.5],
    });
    expect(custom.isExact).toBe(true);
    expect(custom.displayPerSide).toEqual([
      { weight: 15, count: 2 },
      { weight: 10, count: 1 },
    ]);

    const lb135 = computeBarbellPlates(135 * 0.45359237, { unit: 'lb', barWeightLb: 45 });
    expect(lb135.isExact).toBe(true);
    expect(lb135.displayLoadableWeight).toBe(135);
    expect(lb135.displayPerSide).toEqual([{ weight: 45, count: 1 }]);
  });

  it('computes BodyTrend EWMA smoothly without NaN on single or sparse entries', () => {
    const empty = bodyTrend.computeBodyTrend({ entries: [], todayKey: '2026-12-07' });
    expect(empty.trendKg).toBeNull();

    const single = bodyTrend.computeBodyTrend({
      entries: [{ id: 'w1', dateKey: '2026-12-01', weightKg: 78.5 }],
      todayKey: '2026-12-07',
    });
    expect(single.trendKg).toBe(78.5);

    const series = bodyTrend.computeBodyTrend({
      entries: [
        { id: 'w1', dateKey: '2026-11-10', weightKg: 80.0 },
        { id: 'w2', dateKey: '2026-11-17', weightKg: 79.4 },
        { id: 'w3', dateKey: '2026-11-24', weightKg: 78.8 },
        { id: 'w4', dateKey: '2026-12-01', weightKg: 78.2 },
        { id: 'w5', dateKey: '2026-12-07', weightKg: 77.7 },
      ],
      goalKg: 75,
      todayKey: '2026-12-07',
    });
    expect(series.weeklyRateKg).not.toBeNull();
    expect(series.weeklyRateKg!).toBeLessThan(0);
    expect(series.cone.length).toBeGreaterThan(0);
  });

  it('computes period consistency % and daily activity bars anchored strictly to todayKey', () => {
    const workouts: WorkoutRecord[] = [
      makeWorkout('w1', '2026-12-01', 'bench', 'Bench', [{ weightKg: 80, reps: 8 }]),
      makeWorkout('w2', '2026-12-04', 'bench', 'Bench', [{ weightKg: 85, reps: 8 }]),
      makeWorkout('w3', '2026-12-07', 'bench', 'Bench', [{ weightKg: 90, reps: 6 }]),
      // Outside 7-day window (2026-11-20) should not count in 7D report
      makeWorkout('w_old', '2026-11-20', 'bench', 'Bench', [{ weightKg: 70, reps: 10 }]),
    ];

    const report7d = computePeriodConsistencyAndDailyBars(workouts, 7, '2026-12-07', 3);
    expect(report7d.dailyBars).toHaveLength(7);
    expect(report7d.dailyBars[0]!.dateKey).toBe('2026-12-01');
    expect(report7d.dailyBars[6]!.dateKey).toBe('2026-12-07');
    expect(report7d.activeDays).toBe(3);
    expect(report7d.consistencyPct).toBe(100);
    expect(report7d.dailyBars[6]!.workingSets).toBe(1);

    const report30d = computePeriodConsistencyAndDailyBars(workouts, 30, '2026-12-07', 4);
    expect(report30d.dailyBars).toHaveLength(30);
    expect(report30d.activeDays).toBe(4);
    expect(report30d.dailyBars[0]!.dateKey).toBe(addDaysToDateKey('2026-12-07', -29));
  });

  it('tracks TapeReview pacing and head-to-head deltas plus Readiness + Strategy snapping', () => {
    const prev = makeWorkout('t1', '2026-12-01', 'bench', 'Bench', [
      { weightKg: 80, reps: 8, rir: 2 },
    ]);
    const curr = makeWorkout('t2', '2026-12-07', 'bench', 'Bench', [
      { weightKg: 85, reps: 8, rir: 2 },
    ]);
    const rev = tapeReview.buildTapeReview({ current: curr, history: [prev] });
    expect(rev.tonnageKg).toBe(680);
    expect(rev.tonnageDeltaKg).toBe(40);
    expect(rev.exercises[0]?.sets[0]?.weightDeltaKg).toBe(5);

    const composed = readiness.applyReadinessToStrategyPrescription({
      basePrescription: {
        status: 'hold',
        targetKg: 100,
        targetReps: 8,
        targetRir: 2,
        deltaLabel: '',
        summaryText: '100 x 8',
        isPlateau: false,
        reason: 'Base',
      },
      strategyPrescription: {
        strategyId: 'top_set_backoff',
        status: 'hold',
        sets: [{ setNumber: 1, weightKg: 100, reps: 8, kind: 'top' }],
        summary: '100 x 8',
        reason: 'Strategy',
      },
      band: 'PUSH',
      stepKg: 2.5,
      unit: 'kg',
    });
    expect(composed.readinessApplied).toBe(true);
    expect(composed.targetKg).toBeGreaterThan(100);
  });

  it('builds 5-Day Prime Hypertrophy cleanly and honors excludedMuscles without punishing athletes', () => {
    const preset = SPLIT_PRESETS.find((p) => p.id === 'prime_hypertrophy_5d');
    expect(preset).toBeDefined();
    expect(programStudio.PROGRAM_TEMPLATES.some((t) => t.id === 'prime_hypertrophy_5')).toBe(true);

    const primeProg = createProgramFromPreset('prime_hypertrophy_5d');
    expect(primeProg.days).toHaveLength(5);

    // Strip calves from Chest & Back A to ensure a calf gap triggers when not excluded,
    // and resolves cleanly without penalty when excluded.
    const noCalvesDays = primeProg.days.map((d) => ({
      ...d,
      lifts: d.lifts.filter((e) => e.exerciseId !== 'calf_raise' && e.exerciseId !== 'standing_calf_raise' && e.exerciseId !== 'seated_calf_raise'),
    }));
    const noCalvesDraft = splitSimulator.draftFromProgram({ ...primeProg, days: noCalvesDays });

    const withWarning = splitSimulator.simulateSplit(noCalvesDraft, { preset: 'intermediate' });
    const calvesBandBefore = withWarning.bands.find((m) => m.muscle === 'calves');
    expect(calvesBandBefore?.status).toBe('under_mev');
    expect(withWarning.suggestions.some((s) => s.muscle === 'calves' && Boolean(s.rationale))).toBe(true);

    const nonPunitive = splitSimulator.simulateSplit(noCalvesDraft, {
      preset: 'intermediate',
      excludedMuscles: ['calves'],
    });
    const calvesBandAfter = nonPunitive.bands.find((m) => m.muscle === 'calves');
    expect(calvesBandAfter?.isExcluded).toBe(true);
    expect(nonPunitive.radar.find((r) => r.muscle === 'calves')?.status).toBe('excluded');
    expect(nonPunitive.neglected).not.toContain('calves');
    expect(nonPunitive.suggestions.some((s) => s.muscle === 'calves')).toBe(false);
    expect(nonPunitive.pushPullRatio).not.toBeNull();

    const fresh = freshGenerator.generateFreshSession({
      workouts: [],
      nowMs: 1_765_000_000_000,
      profile: 'full_gym',
      excludedMuscles: ['calves', 'core'],
    });
    for (const ex of fresh.exercises) {
      expect(ex.exerciseId).not.toBe('standing_calf_raise');
      expect(ex.exerciseId).not.toBe('hanging_leg_raise');
    }
  });

  it('persists excluded_muscles through SQLite settings & supports 1-tap unlogLastCompletedSet', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');
    await useV3EnginesStore.getState().hydrateFromRepository(repo, '2026-12-07');
    await useV3EnginesStore.getState().toggleExcludedMuscle('calves');
    expect(useV3EnginesStore.getState().excludedMuscles).toEqual(['calves']);

    useV3EnginesStore.getState().reset();
    await useV3EnginesStore.getState().hydrateFromRepository(repo, '2026-12-07');
    expect(useV3EnginesStore.getState().excludedMuscles).toEqual(['calves']);

    const sessionStore = useActiveSessionStore.getState();
    sessionStore.bindRepository(repo);
    await sessionStore.hydrate();
    await sessionStore.startEmptySession('Quick Push', '2026-12-07', 1_765_000_000_000);
    await sessionStore.addExerciseToSession('bench');
    await sessionStore.logSet({
      exerciseIndex: 0,
      setIndex: 0,
      weightKg: 80,
      reps: 8,
      rir: 2,
      nowMs: 1_765_000_010_000,
    });
    expect(useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0]?.isCompleted).toBe(true);
    expect(useActiveSessionStore.getState().lastLoggedSetCursor).not.toBeNull();

    await sessionStore.unlogLastCompletedSet();
    expect(useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0]?.isCompleted).toBe(false);
    expect(useActiveSessionStore.getState().lastLoggedSetCursor).toBeNull();
    expect(useActiveSessionStore.getState().restTimer.endsAtMs).toBeNull();
    await db.close();
  });
});
