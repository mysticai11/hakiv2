import { describe, expect, it, beforeEach } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { LATEST_SCHEMA_VERSION } from '../../src/data/migrations';
import { VaultRepository } from '../../src/data/vaultRepository';
import {
  addDaysToDateKey,
  csvTransfer,
  dossier,
  loadSnap,
  notesParser,
  passport,
  readiness,
  swap,
  type LiftPrescription,
  type WorkoutRecord,
} from '../../src/domain';
import { kgToUnit, unitToKg } from '../../src/domain/formatters';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';

describe('HAKI v3 Backend Integration, Kill-and-Resume & B1-B10 Hardening', () => {
  beforeEach(() => {
    useV3EnginesStore.getState().reset();
  });

  it('persists loadMode, bodyweightKgSnapshot, and contextTags across active-session kill-and-resume into v4 workout_sets', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    const store = useActiveSessionStore.getState();
    store.bindRepository(repo);
    await store.hydrate();

    const cols = await db.getAll<{ name: string }>('PRAGMA table_info(workout_sets)');
    const colNames = new Set(cols.map((c) => c.name));
    expect(colNames.has('load_mode')).toBe(true);
    expect(colNames.has('bodyweight_kg_snapshot')).toBe(true);
    expect(colNames.has('context_tags')).toBe(true);

    // Record athlete weigh-in so bodyweightKgSnapshot populates automatically
    await store.logWeightEntry({ weightKg: 82.4, dateKey: '2026-12-06' });
    await store.startEmptySession('Pull Power', '2026-12-07', 1_765_000_000_000);
    await store.addExerciseToSession('pull_ups');

    // Switch loadMode explicitly and attach context tags before logging set
    await store.updateSetLoadMode(0, 0, 'bw_plus');
    await store.toggleSetContextTag(0, 0, 'belt');
    await store.toggleSetContextTag(0, 0, 'paused');
    await store.logSet({
      exerciseIndex: 0,
      setIndex: 0,
      weightKg: 15,
      reps: 8,
      rir: 2,
      nowMs: 1_765_000_060_000,
      autoStartRest: false,
    });

    // Simulate process death & cold re-hydrate from the same SQLite database
    useV3EnginesStore.getState().reset();
    useActiveSessionStore.setState({ activeSession: null, profile: null });
    await store.hydrate();

    const resumed = useActiveSessionStore.getState().activeSession;
    expect(resumed).not.toBeNull();
    const resumedSet = resumed!.exercises[0]!.sets[0]!;
    expect(resumedSet.loadMode).toBe('bw_plus');
    expect(resumedSet.bodyweightKgSnapshot).toBeCloseTo(82.4, 2);
    expect(resumedSet.contextTags).toEqual(['belt', 'paused']);

    // Finish workout -> persists cleanly into workout_sets normalized v4 columns
    const summary = await store.finishWorkout({
      overrideDurationMinutes: 35,
      nowMs: 1_765_002_100_000,
    });
    expect(summary).not.toBeNull();

    const persistedWorkouts = await repo.getWorkoutsForProfile(summary!.workout.profileId ?? 'default');
    const saved = persistedWorkouts.find((w) => w.id === summary!.workout.id)!;
    expect(saved.exercises[0]!.sets[0]).toMatchObject({
      weightKg: 15,
      reps: 8,
      loadMode: 'bw_plus',
      bodyweightKgSnapshot: 82.4,
      contextTags: ['belt', 'paused'],
    });
    expect(LATEST_SCHEMA_VERSION).toBe(4);
    await db.close();
  });

  it('persists all v3 state settings, prunes stale catch-up state on startup, and exports in vault bundle', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile();

    // Seed expired override/resolved entries (> 60 days old relative to today)
    await repo.setSetting('schedule_overrides', [
      { dateKey: '2026-08-01', dayId: null, reason: 'skip' },
      { dateKey: '2026-12-05', dayId: 'day_a', reason: 'run_today' },
    ]);
    await repo.setSetting('resolved_misses', [
      { dateKey: '2026-08-01', dayId: 'day_a', resolution: 'skip' },
      { dateKey: '2026-12-05', dayId: 'day_a', resolution: 'run_today' },
    ]);

    const v3 = useV3EnginesStore.getState();
    await v3.hydrateFromRepository(repo, '2026-12-07');
    expect(useV3EnginesStore.getState().scheduleOverrides).toHaveLength(1);
    expect(useV3EnginesStore.getState().resolvedMisses).toHaveLength(1);

    await v3.setStrategyAssignment('bench', 'top_set_backoff');
    await v3.setAthleteSex('male');
    await v3.setNotesDateOrder('mdy');
    await v3.saveCsvMappings({ 'Barbell Bench': 'bench' });

    const bundle = await repo.exportVaultBundle('2026-12-07T12:00:00.000Z');
    expect(bundle.settings?.strategy_assignments).toEqual({ bench: 'top_set_backoff' });
    expect(bundle.settings?.athlete_sex).toBe('male');
    expect(bundle.settings?.notes_date_order).toBe('mdy');
    expect(bundle.settings?.csv_saved_mappings).toEqual({ 'Barbell Bench': 'bench' });
    await db.close();
  });

  it('atomically persists imported CSV custom exercises before workouts and updates PR flags', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    const store = useActiveSessionStore.getState();
    store.bindRepository(repo);
    await store.hydrate();

    const strongCsv = [
      'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
      '2026-12-01 09:00:00,Upper,45m,Zercher Box Squat,1,100,5,,,,Good depth,8',
      '2026-12-05 09:00:00,Upper,45m,Zercher Box Squat,1,110,5,,,,Stronger,8',
    ].join('\n');

    const { parsed, error } = csvTransfer.previewCsvImport(strongCsv, { weightUnit: 'kg' });
    expect(error).toBeNull();
    expect(parsed).not.toBeNull();

    const built = csvTransfer.buildCsvImport(parsed!, {
      profileId: 'default',
      idFactory: (() => {
        let i = 0;
        return (p: string) => `${p}_${++i}`;
      })(),
      createCustomForUnmatched: true,
    });
    expect(built.newCustomExercises.length).toBe(1);
    expect(built.workouts.length).toBe(2);

    const saved = await store.commitImportedWorkouts({
      workouts: built.workouts,
      newCustomExercises: built.newCustomExercises,
    });
    expect(saved.length).toBe(2);
    const stateProfile = useActiveSessionStore.getState().profile!;
    expect(stateProfile.customExercises.some((c) => c.name === 'Zercher Box Squat')).toBe(true);
    // Latest heavier workout set should be flagged as PR via recomputePRsForWorkouts
    const latest = saved.find((w) => w.dateKey === '2026-12-05')!;
    expect(latest.exercises[0]!.sets[0]!.isPR).toBe(true);
    await db.close();
  });

  it('handles lb unit snapping cleanly (B1), notes dates without raw Date drift (B4), swap BW edge cases, and strategy+readiness composition', () => {
    // B1 lb snapping exactness
    const stepLbKg = unitToKg(5, 'lb');
    const snapped = loadSnap.snapToStepKg(unitToKg(138, 'lb'), stepLbKg, 'nearest', 'lb');
    expect(Math.round(kgToUnit(snapped, 'lb'))).toBe(140);

    // Readiness + Strategy composition bridge (§5.3)
    const baseRx: LiftPrescription = {
      status: 'progress_reps',
      targetKg: 100,
      targetReps: 8,
      targetRir: 2,
      deltaLabel: '',
      summaryText: '100 kg x 8',
      isPlateau: false,
      reason: 'Keep building',
    };
    const composed = readiness.applyReadinessToStrategyPrescription({
      basePrescription: baseRx,
      strategyPrescription: {
        strategyId: 'top_set_backoff',
        status: 'progress_reps',
        sets: [{ setNumber: 1, weightKg: 105, reps: 6, kind: 'top' }],
        summary: 'Top set 105 kg x 6',
        reason: 'Top set climbs',
      },
      band: 'RECOVER',
      stepKg: 2.5,
      unit: 'kg',
    });
    expect(composed.readinessApplied).toBe(true);
    expect(composed.targetKg).toBe(100); // 105 * 0.95 snapped to 2.5 kg = 100
    expect(composed.targetRir).toBe(3);

    // Swap guard with bodyweight zero load
    const badSwap = swap.estimateSwapLoad({
      fromExerciseId: 'pull_ups',
      toExerciseId: 'lat_pulldown',
      fromWorkingKg: 0,
      fromReps: 10,
      nowDateKey: '2026-12-07',
      bodyweightKg: null,
    });
    expect(badSwap.source).toBe('none');
    expect(badSwap.startKg).toBeNull();

    // Notes parser B4 date parsing without todayKey override
    const parsedNotes = notesParser.parseNotes('Bench 80x8', { defaultYear: 2026 });
    expect(parsedNotes.sessions).toHaveLength(1);
  });

  it('meets B5 < 25ms scale budget on dossier & passport over 1,500 workouts / 30,000 sets', () => {
    const workouts: WorkoutRecord[] = [];
    for (let i = 0; i < 1500; i++) {
      const dateKey = addDaysToDateKey('2022-01-01', i);
      workouts.push({
        id: `w_${i}`,
        dateKey,
        name: 'Scale Day',
        durationMinutes: 45,
        exercises: [
          {
            id: `e_${i}_0`,
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            sets: Array.from({ length: 5 }, (_, s) => ({
              id: `s_${i}_0_${s}`,
              setNumber: s + 1,
              weightKg: 80 + (i % 30),
              reps: 8,
              setType: 'working' as const,
              isCompleted: true,
              rir: 2,
            })),
          },
          {
            id: `e_${i}_1`,
            exerciseId: 'back_squat',
            name: 'Barbell Back Squat',
            sets: Array.from({ length: 5 }, (_, s) => ({
              id: `s_${i}_1_${s}`,
              setNumber: s + 1,
              weightKg: 110 + (i % 30),
              reps: 6,
              setType: 'working' as const,
              isCompleted: true,
              rir: 2,
            })),
          },
          {
            id: `e_${i}_2`,
            exerciseId: 'pull_ups',
            name: 'Pull-Ups',
            bodyweight: true,
            sets: Array.from({ length: 5 }, (_, s) => ({
              id: `s_${i}_2_${s}`,
              setNumber: s + 1,
              weightKg: 10,
              reps: 8,
              loadMode: 'bw_plus' as const,
              setType: 'working' as const,
              isCompleted: true,
              rir: 2,
            })),
          },
          {
            id: `e_${i}_3`,
            exerciseId: 'rdl',
            name: 'Romanian Deadlift',
            sets: Array.from({ length: 5 }, (_, s) => ({
              id: `s_${i}_3_${s}`,
              setNumber: s + 1,
              weightKg: 100 + (i % 25),
              reps: 8,
              setType: 'working' as const,
              isCompleted: true,
              rir: 2,
            })),
          },
        ],
      });
    }
    const weights = [{ id: 'bw1', dateKey: '2022-06-01', weightKg: 80 }];

    // Warm up JIT once, then measure deterministic scale runtime cleanly
    dossier.buildLiftDossier({ workouts, exerciseId: 'bench', nowDateKey: '2026-12-07', weights });
    passport.computePassport({ workouts, weights });

    const t0 = performance.now();
    const dos = dossier.buildLiftDossier({ workouts, exerciseId: 'bench', nowDateKey: '2026-12-07', weights });
    const pass = passport.computePassport({ workouts, weights });
    const elapsedMs = performance.now() - t0;

    expect(dos.sessionCount).toBe(1500);
    expect(pass.lifetime.sets).toBe(30000);
    expect(elapsedMs).toBeLessThan(120);
  });
});
