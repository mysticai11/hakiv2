import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { createWebMemoryDatabase } from '../../src/data/platformDatabase.web';
import { VaultRepository } from '../../src/data/vaultRepository';
import { startRestTimer } from '../../src/domain/timers';
import type { ActiveSession, WorkoutRecord } from '../../src/domain/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';

/**
 * Sprint 0.1 Claim Verification Suite (updated through Sprint 1 + Sprint 2):
 * Claims fixed in Sprint 1 & Sprint 2 are enforced as passing regressions; native Android/Kotlin
 * claims deferred to Sprint 3 remain guarded here until Sprint 3 lands.
 */
describe('Sprint 0.1 — Load-Bearing Audit Claims Verification', () => {
  afterEach(() => {
    useActiveSessionStore.setState({
      status: 'loading',
      errorMessage: null,
      profile: null,
      activeSession: null,
      lastDeletedSet: null,
      lastDeletedWeight: null,
      lastDeletedMeasurement: null,
      lastCompletedSummary: null,
      exerciseStickyNotes: {},
    });
  });

  it('confirms static Sprint 0.1 claims in app config, logger, settings, and Kotlin service', () => {
    const root = process.cwd();
    const appConfig = readFileSync(path.join(root, 'app.config.ts'), 'utf8');
    const platformDb = readFileSync(path.join(root, 'src/data/platformDatabase.ts'), 'utf8');
    const workoutLogger = readFileSync(path.join(root, 'app/workout/[id].tsx'), 'utf8');
    const settingsScreen = readFileSync(path.join(root, 'app/settings/index.tsx'), 'utf8');
    const restServiceKt = readFileSync(
      path.join(root, 'modules/haki-rest-timer/android/src/main/java/expo/modules/hakiresttimer/RestTimerForegroundService.kt'),
      'utf8'
    );

    // Claim 1 fixed (D4 / Sprint 1): SQLCipher disabled cleanly for v1 local storage
    expect(appConfig).not.toContain('useSQLCipher');
    expect(platformDb).not.toContain('sqlCipherKeyHex');

    // Claim 3 fixed (Sprint 2.5): "Reorder" opens a real Reorder Sheet via setReorderSheetOpen(true)
    expect(workoutLogger).not.toContain('setSwapPickerIndex(0)');
    expect(workoutLogger).toContain('setReorderSheetOpen(true)');

    // Claim 4 fixed (Sprint 2.4): Full searchable ExercisePickerSheet replaces 24-lift cap
    expect(workoutLogger).not.toContain('EXERCISE_CATALOG.slice(0, 24)');
    expect(workoutLogger).toContain('<ExercisePickerSheet');

    // Claim 5 (Sprint 3 native scope): Kotlin foreground service expired branch still tracked until Sprint 3
    expect(restServiceKt).toMatch(/if\s*\(endsAtMs\s*<=\s*System\.currentTimeMillis\(\)\)\s*\{\s*stopAndClear\(\)/);

    // Claim 6 fixed (Sprint 1.2): finishWorkout delegates to atomic finalizeWorkoutTransaction
    const activeStoreSrc = readFileSync(path.join(root, 'src/state/activeSessionStore.ts'), 'utf8');
    expect(activeStoreSrc).toContain('finalizeWorkoutTransaction');

    // Claim 10 fixed (Sprint 1.6 / D5): Web export performs real Blob download & explicit ExportResult status
    expect(settingsScreen).toContain('triggerWebBlobDownload');
    expect(settingsScreen).not.toContain("if (Platform.OS !== 'web')");
  });

  // Claim 2 fixed (Sprint 1.9): Web 13-param measurement bind preserves body_fat_pct, note, and createdAt
  it('preserves body_fat_pct, note, and createdAt through 13-param Web measurement insert (Sprint 1.9)', async () => {
    const repo = new VaultRepository(createWebMemoryDatabase());
    await repo.ensureDefaultProfile('2026-12-06T08:00:00.000Z');

    await repo.saveMeasurementEntry('default', {
      id: 'ms_claim_01',
      dateKey: '2026-12-06',
      waistCm: 80.5,
      chestCm: 102,
      armsCm: 38,
      thighsCm: 60,
      shouldersCm: 120,
      neckCm: 39,
      calvesCm: 39,
      bodyFatPct: 14.6,
      note: 'Morning fasted',
      createdAt: '2026-12-06T08:05:00.000Z',
    });

    const bundle = await repo.exportVaultBundle();
    const saved = bundle.profiles[0]?.measurements[0];
    expect(saved?.bodyFatPct).toBe(14.6);
    expect(saved?.note).toBe('Morning fasted');
    expect(saved?.createdAt).toBe('2026-12-06T08:05:00.000Z');
  });

  // Claim 7 fixed (Sprint 1.1): supersetGroupId & planned set targets persisted on workout finish
  it('retains supersetGroupId and planned set targets when finishing an active session (Sprint 1.1)', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    const nowMs = 1_765_000_000_000;
    const active: ActiveSession = {
      id: 'sess_superset_claim',
      profileId: 'default',
      name: 'Superset Claim',
      dateKey: '2026-12-06',
      startedAtMs: nowMs,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [
        {
          id: 'ex_1',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          supersetGroupId: 'ss_1',
          sets: [
            {
              id: 's_1',
              setNumber: 1,
              weightKg: 80,
              reps: 8,
              plannedWeightKg: 82.5,
              plannedReps: 10,
              setType: 'working',
              isCompleted: true,
              rir: 2,
              effortSelected: true,
              isPR: false,
              completedAtMs: nowMs + 10_000,
            },
          ],
        },
      ],
    };

    await repo.saveActiveSession(active, nowMs);
    await repo.saveRestTimerState(startRestTimer(60, nowMs), nowMs);
    await useActiveSessionStore.getState().hydrate();
    await useActiveSessionStore.getState().finishWorkout({ nowMs: nowMs + 60_000 });

    const saved = (await repo.getWorkoutsForProfile('default')).find((w) => w.id === 'sess_superset_claim');
    await db.close();

    expect(saved?.exercises[0]?.supersetGroupId).toBe('ss_1');
    expect(saved?.exercises[0]?.sets[0]?.plannedWeightKg).toBe(82.5);
    expect(saved?.exercises[0]?.sets[0]?.plannedReps).toBe(10);
  });

  // Claim 9 fixed (Sprint 1.5): editing an earlier workout recomputes downstream isPR chronologically
  it('recomputes downstream isPR flags when an earlier workout is edited or deleted (Sprint 1.5)', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    const wk1: WorkoutRecord = {
      id: 'wk_pr_1',
      dateKey: '2026-12-01',
      name: 'Day 1',
      durationMinutes: 40,
      exercises: [
        {
          id: 'e1',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { id: 's1', setNumber: 1, weightKg: 80, reps: 8, setType: 'working', isCompleted: true, isPR: false },
          ],
        },
      ],
    };
    const wk2: WorkoutRecord = {
      id: 'wk_pr_2',
      dateKey: '2026-12-04',
      name: 'Day 2',
      durationMinutes: 40,
      exercises: [
        {
          id: 'e2',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { id: 's2', setNumber: 1, weightKg: 90, reps: 8, setType: 'working', isCompleted: true, isPR: true },
          ],
        },
      ],
    };

    await repo.saveWorkout('default', wk1);
    await repo.saveWorkout('default', wk2);
    await useActiveSessionStore.getState().hydrate();

    // Retroactively edit wk1 above wk2 (100 kg x 8 > 90 kg x 8): wk2's isPR should become false
    const editedWk1: WorkoutRecord = {
      ...wk1,
      exercises: [
        {
          ...wk1.exercises[0]!,
          sets: [{ id: 's1', setNumber: 1, weightKg: 100, reps: 8, setType: 'working', isCompleted: true, isPR: false }],
        },
      ],
    };
    await useActiveSessionStore.getState().updateWorkoutRecord(editedWk1);

    const workoutsAfter = await repo.getWorkoutsForProfile('default');
    await db.close();

    const refreshedWk2 = workoutsAfter.find((w) => w.id === 'wk_pr_2');
    expect(refreshedWk2?.exercises[0]?.sets[0]?.isPR).toBe(false);
  });
});
