import test from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../src/data/store.js';
import {
  getSetTonnageKg,
  computeWorkoutVolumeKg,
  getWorkoutMuscles,
  computePeriodAnalytics,
} from '../src/data/analytics.js';

function workingSet(weightKg, reps, isCompleted = true, setType = 'working') {
  return { weightKg, reps, rir: 2, isCompleted, setType };
}

test('Phase 4 Data Integrity: Volume, Muscle Tags, Backdating, Weigh-in & Migrations', async (t) => {
  await store.resetAllData();

  await t.test('Full Body B exact volume: 2x30x12 + 2x5x6 = 780 kg (warm-ups & uncompleted excluded)', () => {
    const workoutB = {
      id: 'wk_fb_b',
      name: 'Full Body B',
      dateKey: '2026-12-01',
      exercises: [
        {
          exerciseId: 'db_rdl',
          name: 'Dumbbell RDL',
          primaryMuscle: 'hamstrings',
          equipment: 'dumbbell',
          bilateralDumbbell: true,
          sets: [
            workingSet(20, 8, true, 'warmup'), // warmup excluded
            workingSet(30, 12, true, 'working'),
            workingSet(30, 12, true, 'working'),
            workingSet(30, 12, false, 'working'), // uncompleted excluded
          ],
        },
        {
          exerciseId: 'db_curl',
          name: 'Dumbbell Curl',
          primaryMuscle: 'biceps',
          equipment: 'dumbbell',
          bilateralDumbbell: true,
          sets: [
            workingSet(5, 6, true, 'working'),
            workingSet(5, 6, true, 'working'),
          ],
        },
      ],
    };

    assert.equal(getSetTonnageKg(workingSet(30, 12)), 360);
    assert.equal(getSetTonnageKg(workingSet(20, 8, true, 'warmup')), 0);
    assert.equal(getSetTonnageKg(workingSet(30, 12, false, 'working')), 0);
    assert.equal(computeWorkoutVolumeKg(workoutB), 780);
  });

  await t.test('Full Body A exact volume across 6 exercises = 3,240 kg', () => {
    const workoutA = {
      id: 'wk_fb_a',
      name: 'Full Body A',
      dateKey: '2026-12-02',
      exercises: [
        { name: 'Ex 1', primaryMuscle: 'chest', bilateralDumbbell: true, sets: [workingSet(10, 12), workingSet(10, 12)] }, // 240
        { name: 'Ex 2', primaryMuscle: 'back', sets: [workingSet(40, 8), workingSet(40, 8)] }, // 640
        { name: 'Ex 3', primaryMuscle: 'shoulders', bilateralDumbbell: true, sets: [workingSet(5, 14), workingSet(5, 14)] }, // 140
        { name: 'Ex 4', primaryMuscle: 'quads', sets: [workingSet(50, 8), workingSet(50, 8)] }, // 800
        { name: 'Ex 5', primaryMuscle: 'hamstrings', sets: [workingSet(30, 12), workingSet(30, 12)] }, // 720
        { name: 'Ex 6', primaryMuscle: 'triceps', sets: [workingSet(35, 10), workingSet(35, 10)] }, // 700
      ],
    };

    assert.equal(computeWorkoutVolumeKg(workoutA), 3240);

    const period = computePeriodAnalytics({
      workouts: [workoutA],
      days: 7,
      todayKey: '2026-12-03',
    });
    assert.equal(period.current.volumeKg, 3240);
    assert.equal(period.current.workingSets, 12);
    assert.equal(period.current.sessions, 1);
  });

  await t.test('Muscle selector is consistent (primary working muscles only; secondary does not leak)', () => {
    const pushPullWorkout = {
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          secondaryMuscle: 'triceps',
          sets: [workingSet(60, 10), workingSet(60, 10)],
        },
        {
          exerciseId: 'cable_row',
          name: 'Seated Cable Row',
          primaryMuscle: 'back',
          secondaryMuscle: 'biceps',
          sets: [workingSet(50, 10), workingSet(50, 10)],
        },
      ],
    };

    const muscles = getWorkoutMuscles(pushPullWorkout, [], { limit: 3 });
    assert.deepEqual(
      muscles.map((m) => m.label),
      ['Chest', 'Back']
    );
  });

  await t.test('Set logging, backdating workout finish, weigh-in, JSON round-trip & stale total recomputation', async () => {
    await store.resetAllData();
    const session = store.startFreestyleWorkout('2026-12-03');
    const built = store._buildSessionExercise({
      exerciseId: 'bench',
      name: 'Flat Barbell Bench Press',
      muscle: 'chest',
      sets: 2,
      reps: '8-12',
      restSeconds: 90,
    });
    store.updateActiveSession((s) => {
      s.name = 'Backdated Upper';
      s.exercises.push(built);
      s.exercises[0].sets[0].weightKg = 60;
      s.exercises[0].sets[0].reps = 10;
      s.exercises[0].sets[0].isCompleted = true;
      s.exercises[0].sets[1].weightKg = 60;
      s.exercises[0].sets[1].reps = 10;
      s.exercises[0].sets[1].isCompleted = true;
    });
    assert.ok(session.id);

    const finished = store.finishActiveWorkout({
      dateKey: '2026-11-18',
      durationMinutes: 38,
      notes: 'Smooth barbell speed',
    });
    assert.equal(finished.dateKey, '2026-11-18');
    assert.equal(finished.durationMinutes, 38);
    assert.equal(finished.totalVolumeKg, 1200);

    // Log body weight
    const wEntry = store.logWeight({
      dateKey: '2026-12-03',
      weightKg: 74.2,
      note: 'Morning weigh-in',
    });
    assert.equal(wEntry.weightKg, 74.2);

    // Export JSON bundle, corrupt cached totalVolumeKg to verify recompute on import
    const bundle = store.exportVaultBundle();
    const cloned = JSON.parse(JSON.stringify(bundle));
    cloned.profiles[0].workouts[0].totalVolumeKg = 9999;

    await store.resetAllData();
    const stats = await store.importBackup(JSON.stringify(cloned), { mode: 'replace' });
    assert.equal(stats.workoutsCount, 1);
    assert.equal(stats.weightsCount, 1);
    assert.equal(store.activeProfile.workouts[0].totalVolumeKg, 1200);
    assert.equal(computeWorkoutVolumeKg(store.activeProfile.workouts[0]), 1200);
    assert.equal(store.activeProfile.weights[0].weightKg, 74.2);
  });

  await t.test('Legacy v1 storage shape migrates cleanly & recomputes volume', async () => {
    const legacyV1Backup = {
      app: 'haki',
      version: '1.0.0',
      profile: { name: 'Legacy Athlete', unitPreference: 'kg' },
      workouts: [
        {
          id: 'legacy_1',
          name: 'Legacy Session',
          dateKey: '2025-11-10',
          durationMinutes: 45,
          totalVolumeKg: 999,
          isCompleted: true,
          exercises: [
            {
              name: 'Flat Barbell Bench Press',
              primaryMuscle: 'chest',
              sets: [
                { weightKg: 50, reps: 10, setType: 'working', isCompleted: true },
                { weightKg: 30, reps: 10, isWarmup: true, isCompleted: true },
              ],
            },
          ],
        },
      ],
      weights: [{ id: 'w1', dateKey: '2025-11-10', weightKg: 71.5 }],
    };

    const stats = await store.importBackup(legacyV1Backup, { mode: 'replace' });
    assert.equal(stats.workoutsCount, 1);
    assert.equal(stats.weightsCount, 1);
    assert.equal(store.activeProfile.workouts[0].totalVolumeKg, 500);
    assert.equal(computeWorkoutVolumeKg(store.activeProfile.workouts[0]), 500);
  });
});
