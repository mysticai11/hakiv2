import { afterEach, describe, expect, it } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import type { WorkoutExercise, WorkoutRecord } from '../../src/domain/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';

describe('Sprint 2 — Gym Loop Store Operations (Move, Swap, History Prefill, Undo)', () => {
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

  it('reorders exercises via moveExercise and persists to SQLite', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    await useActiveSessionStore.getState().startEmptySession('Push Day', '2026-12-06');
    await useActiveSessionStore.getState().addExerciseToSession('bench');
    await useActiveSessionStore.getState().addExerciseToSession('barbell_row');
    await useActiveSessionStore.getState().addExerciseToSession('lat_pulldown');

    await useActiveSessionStore.getState().togglePairSuperset(0);
    const paired = useActiveSessionStore.getState().activeSession!;
    expect(paired.exercises[0]?.supersetGroupId).toBeTruthy();
    expect(paired.exercises[0]?.supersetGroupId).toBe(paired.exercises[1]?.supersetGroupId);

    await useActiveSessionStore.getState().moveExercise(0, 2);
    const moved = useActiveSessionStore.getState().activeSession!;
    expect(moved.exercises.map((e: WorkoutExercise) => e.exerciseId)).toEqual([
      'barbell_row',
      'lat_pulldown',
      'bench',
    ]);

    const persisted = await repo.loadActiveSession();
    expect(persisted?.exercises.map((e: WorkoutExercise) => e.exerciseId)).toEqual([
      'barbell_row',
      'lat_pulldown',
      'bench',
    ]);

    await db.close();
  });

  it('prefills new exercise added mid-session from historical working sets (Sprint 2.3)', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);

    await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');
    const prior: WorkoutRecord = {
      id: 'wk_prior_prefill',
      dateKey: '2026-12-04',
      name: 'Prior Upper',
      durationMinutes: 40,
      exercises: [
        {
          id: 'ex_prior_bench',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { id: 's1', setNumber: 1, weightKg: 85, reps: 7, setType: 'working', isCompleted: true },
            { id: 's2', setNumber: 2, weightKg: 82.5, reps: 8, setType: 'working', isCompleted: true },
          ],
        },
      ],
    };
    await repo.saveWorkout('default', prior);
    await useActiveSessionStore.getState().hydrate();

    await useActiveSessionStore.getState().startEmptySession('Today', '2026-12-06');
    await useActiveSessionStore.getState().addExerciseToSession('bench');

    const added = useActiveSessionStore.getState().activeSession?.exercises[0];
    expect(added?.sets[0]?.weightKg).toBe(85);
    expect(added?.sets[0]?.reps).toBe(7);
    expect(added?.sets[1]?.weightKg).toBe(82.5);
    expect(added?.sets[1]?.reps).toBe(8);
    expect(added?.sets[0]?.isCompleted).toBe(false);

    await db.close();
  });

  it('restores a deleted set onto its exact exercise ID even after warm-up insertion and exercise reorder', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    await useActiveSessionStore.getState().startEmptySession('Undo Safety', '2026-12-06');
    await useActiveSessionStore.getState().addExerciseToSession('bench');
    await useActiveSessionStore.getState().addExerciseToSession('squat');
    await useActiveSessionStore.getState().insertWarmupRamp(0, 100);

    const benchBefore = useActiveSessionStore.getState().activeSession!.exercises[0]!;
    const initialCount = benchBefore.sets.length;
    const deletedSetId = benchBefore.sets[1]!.id;

    await useActiveSessionStore.getState().deleteSet(0, 1);
    expect(useActiveSessionStore.getState().activeSession!.exercises[0]!.sets).toHaveLength(
      initialCount - 1
    );

    await useActiveSessionStore.getState().moveExercise(0, 1);
    await useActiveSessionStore.getState().undoDeleteSet();

    const benchAfter = useActiveSessionStore
      .getState()
      .activeSession!.exercises.find((e) => e.id === benchBefore.id)!;
    expect(benchAfter.sets).toHaveLength(initialCount);
    expect(benchAfter.sets.some((s) => s.id === deletedSetId)).toBe(true);

    await db.close();
  });

  it('swaps an exercise cleanly while retaining sets and allows swapping an unstarted program day', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    const profile = useActiveSessionStore.getState().profile!;
    const dayA = profile.program!.days[0]!;
    const dayB = profile.program!.days[1]!;

    await useActiveSessionStore.getState().startProgramDaySession(dayA, '2026-12-06');
    expect(useActiveSessionStore.getState().activeSession?.programDayId).toBe(dayA.id);

    await useActiveSessionStore.getState().swapActiveSessionToProgramDay(dayB, '2026-12-06');
    expect(useActiveSessionStore.getState().activeSession?.programDayId).toBe(dayB.id);

    await useActiveSessionStore.getState().updateSetValues(0, 0, { weightKg: 70, reps: 9 });
    const firstEx = useActiveSessionStore.getState().activeSession!.exercises[0]!;
    const oldSetCount = firstEx.sets.length;

    // Compatible barbell -> barbell swap preserves loaded weight; incompatible barbell -> dumbbell clears weight safely
    await useActiveSessionStore.getState().swapExercise(0, 'tbar_row');
    const swappedCompatible = useActiveSessionStore.getState().activeSession!.exercises[0]!;
    expect(swappedCompatible.exerciseId).toBe('tbar_row');
    expect(swappedCompatible.sets).toHaveLength(oldSetCount);
    expect(swappedCompatible.sets[0]?.weightKg).toBe(70);

    await useActiveSessionStore.getState().swapExercise(0, 'incline_db_press');
    const swappedIncompatible = useActiveSessionStore.getState().activeSession!.exercises[0]!;
    expect(swappedIncompatible.exerciseId).toBe('incline_db_press');
    expect(swappedIncompatible.sets[0]?.weightKg).toBeNull();

    await db.close();
  });
});
