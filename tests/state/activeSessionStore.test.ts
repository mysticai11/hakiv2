import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import type { DatabasePort } from '../../src/data/databasePort';
import { VaultRepository } from '../../src/data/vaultRepository';
import {
  isShortSessionDuration,
  snapDurationMinus5,
  snapDurationPlus5,
} from '../../src/domain/workout';

vi.mock('../../src/native/restTimerService', () => ({
  restTimerService: {
    isNativeSupported: () => false,
    start: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
    getPersistedEndsAtMs: vi.fn(async () => null),
    subscribeToNotificationActions: () => () => undefined,
  },
}));

import { useActiveSessionStore } from '../../src/state/activeSessionStore';

describe('activeSessionStore SQLite WAL write-through & workout mechanics', () => {
  let db: DatabasePort;
  let repo: VaultRepository;

  beforeEach(async () => {
    db = await openNodeSqliteDatabase(':memory:');
    repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();
  });

  afterEach(async () => {
    await db.close();
  });

  it('writes through every set mutation immediately to SQLite WAL and auto-resumes when paused', async () => {
    const store = useActiveSessionStore.getState();
    const day = store.profile!.program!.days[0]!;
    const t0 = 1_700_000_000_000;

    await store.startProgramDaySession(day, '2026-04-12', t0);
    // Verify immediate write-through right after start
    const persistedStart = await repo.loadActiveSession();
    expect(persistedStart?.name).toBe(day.title);

    // Pause session at t0 + 60s
    await useActiveSessionStore.getState().pauseSession(t0 + 60_000);
    expect(useActiveSessionStore.getState().activeSession?.isPaused).toBe(true);
    expect((await repo.loadActiveSession())?.isPaused).toBe(true);

    // Logging a set at t0 + 120s MUST auto-resume and accumulate 60s paused time
    await useActiveSessionStore.getState().logSet({
      exerciseIndex: 0,
      setIndex: 0,
      weightKg: 61.25,
      reps: 8,
      rir: 1,
      nowMs: t0 + 120_000,
    });

    const persistedAfterLog = await repo.loadActiveSession();
    expect(persistedAfterLog).not.toBeNull();
    expect(persistedAfterLog!.isPaused).toBe(false);
    expect(persistedAfterLog!.accumulatedPausedMs).toBe(60_000);
    expect(persistedAfterLog!.exercises[0]!.sets[0]!.weightKg).toBe(61.25);
    expect(persistedAfterLog!.exercises[0]!.sets[0]!.reps).toBe(8);
    expect(persistedAfterLog!.exercises[0]!.sets[0]!.rir).toBe(1);
    expect(persistedAfterLog!.exercises[0]!.sets[0]!.isCompleted).toBe(true);

    // Rest timer also wrote through immediately
    const persistedRest = await repo.loadRestTimerState();
    expect(persistedRest.endsAtMs).toBeGreaterThan(t0 + 120_000);
  });

  it('supports warmup ramp (50/70/90%), set types, delete + undo, superset pairing, and finish persistence', async () => {
    const store = useActiveSessionStore.getState();
    const day = store.profile!.program!.days[0]!;
    const t0 = 1_700_000_000_000;

    await store.startProgramDaySession(day, '2026-04-12', t0);

    // Insert 3-step warmup ramp for 100 kg working load
    await useActiveSessionStore.getState().insertWarmupRamp(0, 100);
    const setsAfterRamp = useActiveSessionStore.getState().activeSession!.exercises[0]!.sets;
    expect(setsAfterRamp.slice(0, 3).map((s) => s.setType)).toEqual(['warmup', 'warmup', 'warmup']);
    expect(setsAfterRamp.slice(0, 3).map((s) => s.weightKg)).toEqual([50, 70, 90]);

    // Mark set 3 (first working set) as drop set and log it
    await useActiveSessionStore.getState().updateSetType(0, 3, 'drop');
    await useActiveSessionStore.getState().logSet({
      exerciseIndex: 0,
      setIndex: 3,
      weightKg: 80,
      reps: 10,
      nowMs: t0 + 90_000,
    });

    // Delete set 4 then undo
    const countBeforeDel = useActiveSessionStore.getState().activeSession!.exercises[0]!.sets.length;
    await useActiveSessionStore.getState().deleteSet(0, 4);
    expect(useActiveSessionStore.getState().activeSession!.exercises[0]!.sets.length).toBe(
      countBeforeDel - 1
    );
    await useActiveSessionStore.getState().undoDeleteSet();
    expect(useActiveSessionStore.getState().activeSession!.exercises[0]!.sets.length).toBe(
      countBeforeDel
    );

    // Pair superset on exercises 0 & 1
    await useActiveSessionStore.getState().togglePairSuperset(0);
    const paired = useActiveSessionStore.getState().activeSession!.exercises;
    expect(paired[0]!.supersetGroupId).not.toBeNull();
    expect(paired[0]!.supersetGroupId).toBe(paired[1]!.supersetGroupId);

    // Finish workout -> saves to workouts table (preserving 'drop' setType) and clears active_session
    const summary = await useActiveSessionStore.getState().finishWorkout({
      overrideDurationMinutes: 45,
      notes: 'Solid bar speed',
      nowMs: t0 + 45 * 60_000,
    });

    expect(summary).not.toBeNull();
    expect(summary!.workout.durationMinutes).toBe(45);
    expect(await repo.loadActiveSession()).toBeNull();

    const savedWorkouts = await repo.getWorkoutsForProfile(store.profile!.id);
    expect(savedWorkouts).toHaveLength(1);
    expect(savedWorkouts[0]!.exercises[0]!.sets[0]!.setType).toBe('drop');
  });

  it('snaps Finish Workout duration +5 (1->5->10->15) and clamps -5 at floor 1 min', () => {
    expect(snapDurationPlus5(1)).toBe(5);
    expect(snapDurationPlus5(5)).toBe(10);
    expect(snapDurationPlus5(10)).toBe(15);
    expect(snapDurationPlus5(7)).toBe(10);

    expect(snapDurationMinus5(15)).toBe(10);
    expect(snapDurationMinus5(10)).toBe(5);
    expect(snapDurationMinus5(5)).toBe(1);
    expect(snapDurationMinus5(1)).toBe(1);

    expect(isShortSessionDuration(9)).toBe(true);
    expect(isShortSessionDuration(10)).toBe(false);
  });
});
