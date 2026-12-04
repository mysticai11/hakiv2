import test from 'node:test';
import assert from 'node:assert/strict';
import { store, getLocalDateKey } from '../src/data/store.js';
import { nativeBridge } from '../src/data/native.js';
import { backStack } from '../src/data/backStack.js';
import { searchExercises, getSwapAlternatives, getExerciseById } from '../src/data/exercises.js';
import { SPLIT_PRESETS } from '../src/data/templates.js';
import {
  FULL_BODY_3DAY_PROGRAM_ID,
  createFullBody3DayProgram,
  resolveProgramDay,
  deriveProgramTargets,
  getBlockWeekInfo,
} from '../src/data/program.js';
import {
  suggestNext,
  suggestNextProgression,
  scaleSwapWeightKg,
  computePeriodAnalytics,
  computeBodyWeightProgress,
  getExerciseHistorySeries,
  computeExercisePRRecords,
  compareWorkoutToPrevious,
  computeSmoothedWeightSeries,
  getMeasurementSeries,
  getSetTonnageKg,
  buildWidgetSnapshot,
} from '../src/data/analytics.js';

import { formatTonnageDisplay } from '../src/data/formatters.js';
import { formatPosterTitle } from '../src/data/shareCard.js';

test('HAKI Personal v2 Core Verification', async (t) => {
  await store.init();
  await store.resetAllData();

  await t.test('Theme strictly switches between dark and light', () => {
    store.setTheme('light');
    assert.equal(store.theme, 'light');
    store.setTheme('dark');
    assert.equal(store.theme, 'dark');
    store.setTheme('pro');
    assert.equal(store.theme, 'dark');
  });

  await t.test('Exercise catalog search, secondary muscles & swap alternatives work cleanly', () => {
    const bench = getExerciseById('bench');
    assert.ok(bench);
    assert.equal(bench.primaryMuscle, 'chest');
    assert.equal(bench.secondaryMuscle, 'triceps');

    // Legacy ID mapping
    assert.equal(getExerciseById('ex_bench')?.id, 'bench');

    const swaps = getSwapAlternatives('bench');
    assert.ok(swaps.length >= 2);
    assert.ok(swaps.every(s => s.id !== 'bench'));

    const chestHits = searchExercises({ muscle: 'chest' });
    assert.ok(chestHits.length >= 5);
  });

  await t.test('Split presets, custom day schedule, saved routines & friend sharing', () => {
    store.applySplitPreset('upper_lower_4');
    assert.equal(store.activeProfile.split.id, 'upper_lower_4');
    const mon = store.getSplitDay('2026-11-23'); // Monday
    assert.equal(mon.name, 'Upper A');
    assert.equal(mon.isRest, false);

    store.updateSplitDay(3, {
      name: 'Wednesday Arms',
      isRest: false,
      exercises: [{ id: 'ez_bar_curl', name: 'EZ-Bar Bicep Curl', sets: 3, reps: '8-12', rest: 90 }]
    });
    const wed = store.getSplitDay('2026-11-25');
    assert.equal(wed.name, 'Wednesday Arms');
    assert.equal(wed.exercises.length, 1);

    // Save routine, export & import
    const rtn = store.saveAsRoutine({ name: 'Pump Day', exercises: wed.exercises });
    assert.ok(rtn);
    const jsonShare = store.exportRoutineShare(rtn, 'routine');
    store.deleteRoutine(rtn.id);
    assert.equal(store.activeProfile.routines.length, 0);

    const imp = store.importRoutineShare(jsonShare);
    assert.equal(imp.kind, 'routine');
    assert.equal(store.activeProfile.routines.length, 1);
  });

  await t.test('Workout lifecycle: 0 sets save, PR recalculation on edit/delete, swap refresh & superset', () => {
    // 1. Freestyle 0-set save
    store.startFreestyleWorkout('2026-11-20', 'Quick Mobility');
    assert.ok(store.activeSession);
    const savedEmpty = store.finishActiveWorkout({ dateKey: '2026-11-20', durationMinutes: 18 });
    assert.ok(savedEmpty);
    assert.equal(savedEmpty.durationMinutes, 18);
    assert.equal(store.activeSession, null);

    // 2. Scheduled workout baseline + pause/resume + set types + notes
    const s1 = store.startScheduledWorkout('2026-11-23');
    assert.ok(s1.exercises.length > 0);
    store.toggleActiveWorkoutPause();
    assert.equal(store.activeSession.isPaused, true);
    store.toggleActiveWorkoutPause();
    assert.equal(store.activeSession.isPaused, false);

    store.updateActiveSession(s => {
      s.exercises[0].sets[0].weightKg = 60;
      s.exercises[0].sets[0].reps = 8;
      s.exercises[0].sets[0].setType = 'dropset';
      s.exercises[0].sets[0].note = 'Clean lockout';
      s.exercises[0].sets[0].isCompleted = true;
    });
    const w1 = store.finishActiveWorkout({ dateKey: '2026-11-23', durationMinutes: 50, notes: 'Felt strong' });
    assert.equal(w1.durationMinutes, 50);
    assert.equal(w1.notes, 'Felt strong');
    assert.equal(w1.exercises[0].sets[0].setType, 'dropset');
    assert.equal(w1.exercises[0].sets[0].note, 'Clean lockout');

    // 3. Swap exercise refreshes previousSets instead of leaking stale numbers
    const sSwap = store.startScheduledWorkout('2026-11-30');
    const targetExId = w1.exercises[0].exerciseId;
    assert.ok(sSwap.exercises[0].previousSets.length >= 1);
    const dbPress = getExerciseById('flat_db_press');
    store.swapSessionExercise(0, dbPress);
    assert.equal(store.activeSession.exercises[0].exerciseId, 'flat_db_press');
    assert.equal(store.activeSession.exercises[0].previousSets.length, 0); // clean for DB press!
    store.discardActiveWorkout();

    // 4. Heavier bench session triggers PR + edit set + delete/restore
    store.startScheduledWorkout('2026-11-30');
    const liveCheck = store.checkSetLivePR(targetExId, 80, 8, false);
    assert.equal(liveCheck.isPR, true);

    store.updateActiveSession(s => {
      s.exercises[0].exerciseId = targetExId;
      s.exercises[0].sets[0].weightKg = 80;
      s.exercises[0].sets[0].reps = 8;
      s.exercises[0].sets[0].isCompleted = true;
    });
    const w2 = store.finishActiveWorkout({ dateKey: '2026-11-30', durationMinutes: 45 });
    assert.equal(w2.hasPR, true);

    // Edit w2 set downward below w1 -> PR recalculates to false!
    const downExercises = JSON.parse(JSON.stringify(w2.exercises));
    downExercises[0].sets[0].weightKg = 50;
    const editedDown = store.updateWorkout(w2.id, { durationMinutes: 55, exercises: downExercises });
    assert.equal(editedDown.durationMinutes, 55);
    assert.equal(editedDown.hasPR, false);

    // Edit back to 85 -> PR recalculates to true!
    downExercises[0].sets[0].weightKg = 85;
    const editedUp = store.updateWorkout(w2.id, { exercises: downExercises });
    assert.equal(editedUp.hasPR, true);

    const removed = store.deleteWorkout(w2.id);
    assert.ok(removed);
    assert.ok(!store.activeProfile.workouts.some(w => w.id === w2.id));

    store.restoreWorkout(removed);
    assert.ok(store.activeProfile.workouts.some(w => w.id === w2.id));
  });

  await t.test('Body weight, 7-pt average, & measurements series tracking', () => {
    const wt1 = store.logWeight({ dateKey: '2026-11-24', weightKg: 77.0 });
    const wt2 = store.logWeight({ dateKey: '2026-11-25', weightKg: 76.0 });
    assert.ok(wt1 && wt2);

    const smoothed = computeSmoothedWeightSeries(store.activeProfile.weights, 'kg');
    assert.equal(smoothed.length, 2);
    assert.equal(smoothed[1].avg, 76.5);

    const m1 = store.logMeasurement({ dateKey: '2026-11-20', waistCm: 83.0 });
    const m2 = store.logMeasurement({ dateKey: '2026-11-25', waistCm: 81.5, chestCm: 102, armsCm: 38.5 });
    assert.ok(m1 && m2);
    const waistSeries = getMeasurementSeries(store.activeProfile.measurements, 'waistCm');
    assert.equal(waistSeries.length, 2);
    assert.equal(waistSeries[1].value, 81.5);
  });

  await t.test('Multi-profile switching isolates data AND preserves active workouts per profile', () => {
    store.startFreestyleWorkout('2026-11-28', 'Primary Session');
    const second = store.addProfile({ name: 'Second Profile', unit: 'lb' });
    assert.equal(store.activeProfile.id, second.id);
    assert.equal(store.activeSession, null); // Second profile starts clean

    store.switchProfile('default');
    assert.equal(store.activeProfile.id, 'default');
    assert.equal(store.activeSession?.name, 'Primary Session'); // Preserved!
    store.discardActiveWorkout();

    const deleted = store.deleteProfile(second.id);
    assert.equal(deleted, true);
  });

  await t.test('Backup export/import (.json, legacy v1 compatibility, and encrypted .haki)', async () => {
    const bundle = store.exportVaultBundle();
    assert.equal(bundle.app, 'haki');
    assert.ok(bundle.workouts.length >= 2);
    assert.ok(bundle.weights.length >= 1);

    const encrypted = await store.exportEncryptedVault('strongpass123');
    const header = store.inspectBackup(encrypted);
    assert.equal(header.isEncrypted, true);
    assert.equal(header.valid, true);

    await store.resetAllData();
    assert.equal(store.activeProfile.workouts.length, 0);

    await assert.rejects(
      () => store.importBackup(encrypted, { passphrase: 'wrongpassword' }),
      /Incorrect passphrase/
    );

    const restored = await store.importBackup(encrypted, { passphrase: 'strongpass123', mode: 'replace' });
    assert.ok(restored.workoutsCount >= 2);
    assert.ok(restored.weightsCount >= 1);

    const legacyV1 = {
      app: 'haki',
      version: '1.0.0',
      profile: { name: 'Legacy User', unitPreference: 'lb' },
      workouts: [
        {
          id: 'legacy_w1',
          name: 'Legacy Push',
          dateKey: '2026-10-01',
          durationSeconds: 3600,
          isCompleted: true,
          exercises: [
            { id: 'ex_bench', name: 'Barbell Bench Press', sets: [{ weightKg: 70, reps: 6, isCompleted: true }] }
          ]
        }
      ],
      weights: [{ id: 'legacy_wt1', dateKey: '2026-10-01', weightKg: 78 }]
    };

    const legacyRes = await store.importBackup(JSON.stringify(legacyV1), { mode: 'replace' });
    assert.equal(store.activeProfile.name, 'Legacy User');
    assert.equal(store.activeProfile.unit, 'lb');
    assert.equal(legacyRes.workoutsCount, 1);
    assert.equal(store.activeProfile.workouts[0].durationMinutes, 60);
    assert.equal(store.activeProfile.workouts[0].exercises[0].exerciseId, 'bench');
  });

  await t.test('getLocalDateKey produces clean YYYY-MM-DD', () => {
    const key = getLocalDateKey(new Date(2026, 10, 28, 21, 30));
    assert.equal(key, '2026-11-28');
  });

  await t.test('Custom exercises CRUD, search integration & backup persistence', async () => {
    await store.resetAllData();
    const cex = store.addCustomExercise({
      name: 'Pendulum Squat Machine',
      primaryMuscle: 'quads',
      secondaryMuscle: 'glutes',
      equipment: 'machine',
      sets: 4,
      reps: '8-12',
      rest: 120,
    });
    assert.ok(cex);
    assert.equal(store.activeProfile.customExercises.length, 1);

    const hits = searchExercises({ query: 'pendulum', customExercises: store.activeProfile.customExercises });
    assert.equal(hits.length, 1);
    assert.equal(hits[0].id, cex.id);

    const bundle = store.exportVaultBundle();
    assert.equal(bundle.customExercises.length, 1);
    assert.ok(store.activeProfile.lastBackupAt);
  });

  await t.test('Double-progression (weighted + bodyweight), bilateral DB volume, PR records & workout diff', () => {
    const sampleWorkouts = [
      {
        id: 'w_prev',
        name: 'Upper A',
        dateKey: '2026-11-20',
        durationMinutes: 48,
        hasPR: false,
        exercises: [
          {
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: [
              { weightKg: 75, reps: 10, rir: 2, isCompleted: true, setType: 'working' },
              { weightKg: 75, reps: 10, rir: 2, isCompleted: true, setType: 'working' },
            ]
          }
        ]
      },
      {
        id: 'w1',
        name: 'Upper A',
        dateKey: getLocalDateKey(),
        durationMinutes: 50,
        hasPR: true,
        exercises: [
          {
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: [
              { weightKg: 80, reps: 10, rir: 2, isCompleted: true, setType: 'working' },
              { weightKg: 80, reps: 10, rir: 2, isCompleted: true, setType: 'working' },
              { weightKg: 60, reps: 8, rir: 3, isCompleted: true, setType: 'warmup' },
            ]
          },
          {
            exerciseId: 'pull_ups',
            name: 'Pull-Ups',
            primaryMuscle: 'back',
            equipment: 'bodyweight',
            bodyweight: true,
            sets: [
              { weightKg: 0, reps: 9, rir: 2, isCompleted: true, setType: 'working' },
            ]
          }
        ]
      }
    ];

    // Weighted progression hint
    const hint = suggestNextProgression({
      exerciseId: 'bench',
      workouts: sampleWorkouts,
      todayKey: getLocalDateKey(),
      repMin: 6,
      repMax: 10,
      incrementKg: 2.5,
    });
    assert.equal(hint.action, 'increase_weight');
    assert.equal(hint.weightKg, 82.5);

    // Bodyweight progression hint (Pull-ups at 0 kg)
    const bwHint = suggestNextProgression({
      exerciseId: 'pull_ups',
      workouts: sampleWorkouts,
      todayKey: getLocalDateKey(),
      repMin: 6,
      repMax: 12,
      incrementKg: 2.5,
    });
    assert.equal(bwHint.action, 'add_reps');
    assert.equal(bwHint.weightKg, 0);
    assert.equal(bwHint.reps, 10);

    // Canonical set tonnage matches displayed weight x reps cleanly (no hidden 2x inflation)
    const dbTonnage = getSetTonnageKg({ weightKg: 20, reps: 10, isCompleted: true, setType: 'working' });
    assert.equal(dbTonnage, 200);

    // Swap scaling
    const dbLoad = scaleSwapWeightKg(100, { equipment: 'barbell' }, { equipment: 'dumbbell' }, 'kg');
    assert.ok(dbLoad > 20 && dbLoad < 50);

    // Custom muscle target support in analytics
    const weekly = computePeriodAnalytics({
      workouts: [sampleWorkouts[1]],
      muscleTargets: { chest: 14 },
      days: 7,
    });
    assert.equal(weekly.current.sessions, 1);
    assert.equal(weekly.current.workingSets, 3);
    assert.equal(weekly.current.volumeKg, 1600);
    const chestRow = weekly.muscleBreakdown.find(m => m.id === 'chest');
    assert.equal(chestRow.target, 14);
    assert.equal(chestRow.sets, 2);

    // Multi-PR record summary + comparison
    const prRec = computeExercisePRRecords(sampleWorkouts, 'bench');
    assert.equal(prRec.best10RM.weightKg, 80);
    assert.equal(prRec.bestSessionVolume.volumeKg, 1600);

    const cmp = compareWorkoutToPrevious(sampleWorkouts[1], sampleWorkouts);
    assert.equal(cmp.volumeDeltaKg, 100); // 1600 vs 1500

    // Lift progression series
    const series = getExerciseHistorySeries(sampleWorkouts, 'bench');
    assert.equal(series.length, 2);
    assert.equal(series[0].topWeightKg, 80);
  });

  await t.test('LIFO backStack pops topmost sheet cleanly', () => {
    const order = [];
    backStack.push('sheet_1', () => { order.push('1'); backStack.remove('sheet_1'); });
    backStack.push('sheet_2', () => { order.push('2'); backStack.remove('sheet_2'); });
    assert.equal(backStack.size, 2);
    assert.equal(backStack.popTop(), true);
    assert.equal(backStack.popTop(), true);
    assert.equal(backStack.popTop(), false);
    assert.deepEqual(order, ['2', '1']);
  });

  await t.test('Feedback preferences persist per profile and gate haptics/sound', async () => {
    await store.resetAllData();
    assert.equal(store.activeProfile.hapticsEnabled, true);
    assert.equal(store.activeProfile.soundEnabled, false);
    assert.equal(nativeBridge.hapticsEnabled, true);
    assert.equal(nativeBridge.soundEnabled, false);

    let vibrateCalls = 0;
    const prevNav = globalThis.navigator;
    const prevVibrate = prevNav?.vibrate;
    if (prevNav) {
      prevNav.vibrate = () => {
        vibrateCalls += 1;
        return true;
      };
    }

    try {
      await nativeBridge.hapticLight();
      await nativeBridge.hapticSuccess();
      if (prevNav) assert.equal(vibrateCalls, 0);

      store.updateProfile({ hapticsEnabled: false, soundEnabled: true });
      assert.equal(store.activeProfile.hapticsEnabled, false);
      assert.equal(store.activeProfile.soundEnabled, true);
      assert.equal(nativeBridge.hapticsEnabled, false);
      assert.equal(nativeBridge.soundEnabled, true);

      await nativeBridge.hapticLight();
      await nativeBridge.hapticSuccess();
      if (prevNav) assert.equal(vibrateCalls, 0);

      const p1Id = store.activeProfile.id;
      const p2 = store.addProfile({ name: 'Quiet Profile' });
      assert.equal(p2.hapticsEnabled, true);
      assert.equal(p2.soundEnabled, false);
      assert.equal(nativeBridge.hapticsEnabled, true);
      assert.equal(nativeBridge.soundEnabled, false);

      store.switchProfile(p1Id);
      assert.equal(nativeBridge.hapticsEnabled, false);
      assert.equal(nativeBridge.soundEnabled, true);
    } finally {
      if (prevNav) {
        if (prevVibrate === undefined) delete prevNav.vibrate;
        else prevNav.vibrate = prevVibrate;
      }
    }
  });

  await t.test('New exercises prefill low end of rep range instead of flat 10', async () => {
    await store.resetAllData();
    const s = store.startRoutine({
      name: 'Lower A',
      exercises: [
        { id: 'incline_bb_press', name: 'Incline Barbell Press', sets: 3, reps: '6-8', rest: 120 },
      ],
    });
    assert.equal(s.exercises[0].sets.length, 3);
    assert.equal(s.exercises[0].sets[0].reps, 6);
    assert.equal(s.exercises[0].sets[0].weightKg, 0);
    store.discardActiveWorkout();
  });

  await t.test('Volume formatter outputs exact kg and lb units cleanly without tonnage "t"', () => {
    const kgSmall = formatTonnageDisplay(450, 'kg');
    const kgLarge = formatTonnageDisplay(4850, 'kg');
    const lbLarge = formatTonnageDisplay(4850, 'lb');
    assert.equal(kgSmall.unit, 'kg');
    assert.equal(kgSmall.compact, '450 kg');
    assert.equal(kgLarge.unit, 'kg');
    assert.equal(kgLarge.compact, '4,850 kg');
    assert.equal(lbLarge.unit, 'lb');
    assert.ok(lbLarge.compact.endsWith(' lb'));
  });

  await t.test('Routine update preserves metadata, same-day chronology & Extra session rotation hold', async () => {
    await store.resetAllData();
    store.applySplitPreset('science_5day');
    const saved = store.saveAsRoutine({
      name: 'Upper Focus',
      exercises: [
        { id: 'incline_db_press', name: 'Incline Dumbbell Press', muscle: 'chest', sets: 3, reps: '8-12', rest: 120, cue: 'Pause 1s' },
      ],
    });
    assert.ok(saved);

    const updated = store.updateRoutine(saved.id, {
      name: 'Upper Heavy',
      exercises: [
        { exerciseId: 'incline_db_press', name: 'Incline Dumbbell Press', sets: 4, repRange: '5-7', restSeconds: 150, cue: 'Deep stretch' },
      ],
    });
    assert.equal(updated.exercises[0].reps, '5-7');
    assert.equal(updated.exercises[0].repRange, '5-7');
    assert.equal(updated.exercises[0].primaryMuscle, 'chest');
    assert.equal(updated.exercises[0].bilateralDumbbell, true);

    const sess = store.startRoutine(updated);
    assert.equal(sess.exercises[0].repsTarget, '5-7');
    assert.equal(sess.exercises[0].sets[0].reps, 5);
    assert.equal(sess.exercises[0].restSeconds, 150);
    store.discardActiveWorkout();

    // Split rotation should remember Chest & Back A even if user later logs a Freestyle/Extra session
    const today = getLocalDateKey();
    store.startRoutine({ name: 'Chest & Back A', exercises: [{ id: 'bench', name: 'Flat Barbell Bench Press', sets: 1, reps: '6-10' }] }, today, false);
    store.updateActiveSession(s => {
      s.startedAtMs = Date.now() - 10 * 60000;
      s.startTime = `${today}T09:00:00`;
      s.exercises[0].sets[0].weightKg = 80;
      s.exercises[0].sets[0].reps = 8;
      s.exercises[0].sets[0].isCompleted = true;
    });
    store.finishActiveWorkout({ dateKey: today });

    store.startFreestyleWorkout(today, 'Extra session');
    store.updateActiveSession(s => {
      s.startedAtMs = Date.now() - 5 * 60000;
      s.startTime = `${today}T18:00:00`;
      s.exercises.push(store._buildSessionExercise({ exerciseId: 'cable_crunch', name: 'Cable Crunch', sets: 1, reps: '12-15' }));
      s.exercises[0].sets[0].weightKg = 35;
      s.exercises[0].sets[0].reps = 15;
      s.exercises[0].sets[0].isCompleted = true;
    });
    store.finishActiveWorkout({ dateKey: today });

    const nextSplitDay = store.getNextScheduledWorkout(today);
    assert.equal(nextSplitDay?.cfg?.name, 'Legs & Shoulders A');
  });

  await t.test('Same-day comparison, lb progression summary, backup merge PRs & widget snapshot sync', async () => {
    await store.resetAllData();
    const today = getLocalDateKey();
    const morning = {
      id: 'w_am',
      name: 'Push A',
      dateKey: today,
      startTime: `${today}T08:00:00`,
      durationMinutes: 40,
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [{ weightKg: 80, reps: 10, rir: 2, isCompleted: true, setType: 'working' }],
        },
      ],
    };
    const evening = {
      id: 'w_pm',
      name: 'Push A',
      dateKey: today,
      startTime: `${today}T19:00:00`,
      durationMinutes: 42,
      exercises: [
        {
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [{ weightKg: 82.5, reps: 10, rir: 2, isCompleted: true, setType: 'working' }],
        },
      ],
    };
    const cmp = compareWorkoutToPrevious(evening, [morning, evening]);
    assert.equal(cmp.volumeDeltaKg, 25); // 825 vs 800

    const lbHint = suggestNextProgression({
      exerciseId: 'bench',
      workouts: [morning, evening],
      todayKey: today,
      repMin: 8,
      repMax: 10,
      incrementKg: 2.5,
      unit: 'lb',
    });
    assert.equal(lbHint.action, 'increase_weight');
    assert.ok(lbHint.summary.includes('lb'));
    assert.ok(!lbHint.summary.includes('kg'));

    // Backup merge recomputes PRs cleanly across merged history
    await store.importBackup({ workouts: [morning, evening] }, { mode: 'merge' });
    const eveningSaved = store.activeProfile.workouts.find(w => w.id === 'w_pm');
    assert.equal(eveningSaved.hasPR, true);

    store.logWeight({ dateKey: today, weightKg: 76.4 });
    store.logWeight({ dateKey: '2026-11-28', weightKg: 77.0 });
    const widgetSnap = buildWidgetSnapshot(store.activeProfile, {
      restTimerState: { isActive: true, remainingSeconds: 65 },
    });
    assert.ok(widgetSnap.streakWeeks >= 1);
    assert.ok(widgetSnap.sessionsThisWeek >= 1);
    assert.equal(widgetSnap.bodyWeight, '76.4 kg');
    assert.equal(widgetSnap.bodyWeightDelta, '-0.6 kg');
    assert.equal(widgetSnap.timerRemainingSec, 65);
  });

  await t.test('getPersonalBestMap preserves weighted PRs and ignores unweighted non-bodyweight sets', async () => {
    const wDay1 = {
      id: 'w_pb_day1',
      name: 'Legs',
      dateKey: '2026-12-01',
      startTime: '2026-12-01T10:00:00',
      durationMinutes: 40,
      exercises: [
        {
          exerciseId: 'leg_ext_pb',
          name: 'Leg Extension Test',
          primaryMuscle: 'quads',
          equipment: 'machine',
          bodyweight: false,
          sets: [{ weightKg: 55, reps: 11, isCompleted: true, setType: 'working' }],
        },
      ],
    };
    const wDay2 = {
      id: 'w_pb_day2',
      name: 'Back & Legs',
      dateKey: '2026-12-02',
      startTime: '2026-12-02T10:00:00',
      durationMinutes: 25,
      exercises: [
        {
          exerciseId: 'leg_ext_pb',
          name: 'Leg Extension Test',
          primaryMuscle: 'quads',
          equipment: 'machine',
          bodyweight: false,
          sets: [{ weightKg: 0, reps: 11, isCompleted: true, setType: 'working' }],
        },
        {
          exerciseId: 'cg_lat_pb',
          name: 'Close-Grip Lat Pulldown',
          primaryMuscle: 'back',
          equipment: 'cable',
          bodyweight: false,
          sets: [{ weightKg: 0, reps: 10, isCompleted: true, setType: 'working' }],
        },
        {
          exerciseId: 'pullups_pb',
          name: 'Pull-Ups',
          primaryMuscle: 'back',
          equipment: 'bodyweight',
          bodyweight: true,
          sets: [{ weightKg: 0, reps: 12, isCompleted: true, setType: 'working' }],
        },
      ],
    };

    await store.importBackup({ workouts: [wDay1, wDay2] }, { mode: 'merge' });
    const pb = store.getPersonalBestMap();
    const legExt = pb.get('leg_ext_pb');
    assert.ok(legExt);
    assert.equal(legExt.weightKg, 55);
    assert.equal(legExt.reps, 11);
    assert.equal(legExt.maxBwReps, 0);
    assert.ok(legExt.e1rm > 74);

    assert.equal(pb.has('cg_lat_pb'), false);

    const pullups = pb.get('pullups_pb');
    assert.ok(pullups);
    assert.equal(pullups.e1rm, 0);
    assert.equal(pullups.maxBwReps, 12);
    assert.equal(pullups.bwDateKey, '2026-12-02');
    assert.equal(pullups.primaryMuscle, 'back');
  });

  await t.test('Full Body 3-Day program source of truth, schedule, targets and target=0 analytics', async () => {
    await store.resetAllData();
    const prog = createFullBody3DayProgram();
    assert.equal(prog.id, FULL_BODY_3DAY_PROGRAM_ID);
    assert.equal(prog.days.length, 3);
    assert.equal(store.getWeeklyGoalTarget(), 3);

    // Day set counts: A = 16, B = 15, C = 16
    const setSum = (dayId) => prog.days.find(d => d.id === dayId).lifts.reduce((s, l) => s + l.sets, 0);
    assert.equal(setSum('A'), 16);
    assert.equal(setSum('B'), 15);
    assert.equal(setSum('C'), 16);

    // Mon/Wed/Fri schedule & Tue/Thu/Sat/Sun rest
    const friStart = resolveProgramDay(prog, '2026-12-04'); // Friday Dec 4 = Week 1 Day C
    assert.equal(friStart.dayId, 'C');
    assert.equal(friStart.weekNumber, 1);
    assert.equal(friStart.exercises.length, 7);
    const mon = resolveProgramDay(prog, '2026-12-07'); // Monday Dec 7 = Day A
    assert.equal(mon.dayId, 'A');
    assert.equal(mon.exercises[3].name, 'Leg Press');
    const wed = resolveProgramDay(prog, '2026-12-09'); // Wednesday Dec 9 = Day B
    assert.equal(wed.dayId, 'B');
    const tue = resolveProgramDay(prog, '2026-12-08'); // Tuesday = Rest
    assert.equal(tue.isRest, true);

    // Block week calculation & deload default off
    assert.equal(prog.block.deload.enabled, false);
    assert.equal(getBlockWeekInfo(prog.block, '2026-12-11').weekNumber, 2);

    // Derived weekly hard-set targets
    const targets = deriveProgramTargets(prog);
    assert.deepEqual(targets, {
      chest: 8,
      back: 10,
      shoulders: 11,
      quads: 6,
      hamstrings: 4,
      glutes: 0,
      biceps: 4,
      triceps: 4,
      calves: 0,
      core: 0,
    });

    // Period analytics handles 0 targets cleanly without division by zero
    const report = computePeriodAnalytics({
      workouts: [],
      customExercises: [],
      split: store.activeProfile.split,
      programTargets: targets,
      muscleTargets: {},
      days: 7,
    });
    const glutesRow = report.muscleBreakdown.find(m => m.id === 'glutes');
    const shouldersRow = report.muscleBreakdown.find(m => m.id === 'shoulders');
    assert.equal(glutesRow.target, 0);
    assert.equal(glutesRow.inPlan, false);
    assert.equal(glutesRow.isTargeted, false);
    assert.equal(shouldersRow.target, 11);
    assert.equal(shouldersRow.inPlan, true);
  });

  await t.test('suggestNext pure double-progression engine handles all branches safely', () => {
    const liftIso = { exerciseId: 'lat_raise_machine', repMin: 12, repMax: 15, increment: 1.25 };
    const liftCmp = { exerciseId: 'incline_bench', repMin: 6, repMax: 10 };

    // 1. All sets hit top of range with >= 1 RIR -> increase weight using lift increment (1.25 kg) & drop to repMin
    const up = suggestNext(
      liftIso,
      [{ sets: [{ weightKg: 25, reps: 15, rir: 1, isCompleted: true }, { weightKg: 25, reps: 15, rir: 1, isCompleted: true }] }],
      { unit: 'kg', incrementKg: 2.5 }
    );
    assert.equal(up.action, 'increase_weight');
    assert.equal(up.weightKg, 26.25);
    assert.equal(up.reps, 12);

    // 2. Hit repMin but below repMax -> hold weight & aim weakest + 1 rep
    const pushReps = suggestNext(
      liftCmp,
      [{ sets: [{ weightKg: 70, reps: 8, rir: 2, isCompleted: true }, { weightKg: 70, reps: 7, rir: 1, isCompleted: true }] }],
      { unit: 'kg', incrementKg: 2.5 }
    );
    assert.equal(pushReps.action, 'add_reps');
    assert.equal(pushReps.weightKg, 70);
    assert.equal(pushReps.reps, 8);

    // 3. One miss below repMin -> hold weight & aim repMin
    const singleMiss = suggestNext(
      liftCmp,
      [{ sets: [{ weightKg: 70, reps: 5, rir: 0, isCompleted: true }] }],
      { unit: 'kg', incrementKg: 2.5 }
    );
    assert.equal(singleMiss.action, 'repeat');
    assert.equal(singleMiss.weightKg, 70);
    assert.equal(singleMiss.reps, 6);

    // 4. Two misses in a row -> -5% deload reset
    const twoMisses = suggestNext(
      liftCmp,
      [
        { sets: [{ weightKg: 80, reps: 5, rir: 0, isCompleted: true }] },
        { sets: [{ weightKg: 80, reps: 5, rir: 0, isCompleted: true }] },
      ],
      { unit: 'kg', incrementKg: 2.5 }
    );
    assert.equal(twoMisses.action, 'reduce_weight');
    assert.equal(twoMisses.weightKg, 75);
    assert.equal(twoMisses.reps, 6);

    // 5. Null weights don't produce NaN
    const nullWt = suggestNext(
      { exerciseId: 'pullups', repMin: 8, repMax: 12 },
      [{ sets: [{ weightKg: null, reps: 12, rir: 1, isCompleted: true }] }],
      { unit: 'kg' }
    );
    assert.equal(Number.isFinite(nullWt.weightKg ?? 0), true);
  });

  await t.test('Body-weight trend progress, guardrails & 14-day nudge cooldown', () => {
    const sparse = computeBodyWeightProgress(
      [
        { id: 'w1', dateKey: '2026-12-01', weightKg: 74.0 },
        { id: 'w2', dateKey: '2026-12-02', weightKg: 74.1 },
      ],
      { ratePctPerWeek: 0.35 },
      '2026-12-02'
    );
    assert.equal(sparse.hasEnoughData, false);
    assert.equal(sparse.nudge, null);

    // Flat trend over 14 days (4+ weigh-ins across 12 days)
    const flatWeights = [
      { id: 'w4', dateKey: '2026-12-13', weightKg: 74.0 },
      { id: 'w3', dateKey: '2026-12-09', weightKg: 74.0 },
      { id: 'w2', dateKey: '2026-12-05', weightKg: 74.0 },
      { id: 'w1', dateKey: '2026-12-01', weightKg: 74.0 },
    ];
    const flatCheck = computeBodyWeightProgress(flatWeights, { ratePctPerWeek: 0.35 }, '2026-12-13');
    assert.equal(flatCheck.hasEnoughData, true);
    assert.equal(flatCheck.nudge, 'flat');
    assert.ok(flatCheck.nudgeMessage.includes('150-200 kcal'));

    // Dismissed within 14 days stays quiet, then returns after 14 days
    const dismissedCheck = computeBodyWeightProgress(
      flatWeights,
      { ratePctPerWeek: 0.35, dismissedDateKey: '2026-12-06' },
      '2026-12-13'
    );
    assert.equal(dismissedCheck.suppressedByCooldown, true);
    assert.equal(dismissedCheck.nudge, null);
    const expiredDismissal = computeBodyWeightProgress(
      flatWeights,
      { ratePctPerWeek: 0.35, dismissedDateKey: '2026-11-20' },
      '2026-12-13'
    );
    assert.equal(expiredDismissal.suppressedByCooldown, false);
    assert.equal(expiredDismissal.nudge, 'flat');

    // Rapid weight gain > 0.75%/wk
    const fastWeights = [
      { id: 'wf4', dateKey: '2026-12-13', weightKg: 76.2 },
      { id: 'wf3', dateKey: '2026-12-09', weightKg: 75.5 },
      { id: 'wf2', dateKey: '2026-12-05', weightKg: 74.8 },
      { id: 'wf1', dateKey: '2026-12-01', weightKg: 74.0 },
    ];
    const fastCheck = computeBodyWeightProgress(fastWeights, { ratePctPerWeek: 0.35 }, '2026-12-13');
    assert.equal(fastCheck.nudge, 'fast');
  });

  await t.test('Idempotent migration preserves 5-Day Hypertrophy, 45° Leg Press alias PRs & backup restore', async () => {
    const legacySplit = SPLIT_PRESETS.find(s => s.id === 'science_5day');
    const legacyV2Backup = {
      app: 'haki',
      version: '2.0.0',
      schemaVersion: 2,
      profile: { name: 'Mohit', unitPreference: 'kg' },
      profiles: [
        {
          id: 'default',
          name: 'Mohit',
          unit: 'kg',
          split: legacySplit,
          routines: [{ id: 'rtn_keep', name: 'Grip Work', exercises: [{ id: 'barbell_curl', name: 'Barbell Curl', sets: 3, reps: '8-12', rest: 90 }] }],
          workouts: [
            {
              id: 'wk_leg_legacy',
              name: 'Legs & Shoulders A',
              dateKey: '2026-11-30',
              startTime: '2026-11-30T10:00:00',
              durationMinutes: 40,
              exercises: [
                {
                  exerciseId: 'leg_press',
                  name: '45° Leg Press',
                  primaryMuscle: 'quads',
                  sets: [{ weightKg: 50, reps: 12, isCompleted: true }],
                },
              ],
            },
          ],
          weights: [{ id: 'wt_old', dateKey: '2026-11-30', weightKg: 74.5 }],
        },
      ],
    };

    // Import legacy backup -> upgrades cleanly to v3 with Full Body 3-Day active + 5-Day archived
    await store.importBackup(legacyV2Backup, { mode: 'replace' });
    assert.equal(store.getActiveProgram()?.id, FULL_BODY_3DAY_PROGRAM_ID);
    const archivedSplit = store.activeProfile.routines.find(r => r.kind === 'split' && r.sourceSplitId === 'science_5day');
    assert.ok(archivedSplit);
    assert.equal(store.activeProfile.routines.filter(r => r.kind === 'split').length, 1);

    // Existing workout & PR stayed linked and display name updated to Leg Press; searching "45°" still finds it
    const migratedWk = store.activeProfile.workouts.find(w => w.id === 'wk_leg_legacy');
    assert.equal(migratedWk.exercises[0].name, 'Leg Press');
    const pb = store.getPersonalBestMap().get('leg_press');
    assert.equal(pb?.name, 'Leg Press');
    assert.equal(pb?.weightKg, 50);
    assert.ok(searchExercises({ query: '45° Leg Press' }).some(e => e.id === 'leg_press'));

    // Re-running migration must NOT duplicate saved splits
    const migratedTwice = store._migrateProfileData(JSON.parse(JSON.stringify(store.activeProfile)), 3);
    assert.equal(migratedTwice.routines.filter(r => r.kind === 'split').length, 1);

    // Switching back to 5-Day Hypertrophy and back to Full Body 3-Day preserves everything
    store.switchToSavedSplit(archivedSplit.id);
    assert.equal(store.getActiveProgram(), null);
    assert.equal(store.activeProfile.split.name, legacySplit.name);
    store.switchToProgram();
    assert.equal(store.getActiveProgram()?.id, FULL_BODY_3DAY_PROGRAM_ID);

    // Export v3 -> reset -> restore Replace
    store.updateProgramBlock({ lengthWeeks: 10 });
    store.updateWeightGoal({ ratePctPerWeek: 0.5 });
    const v3Export = store.exportVaultBundle();
    assert.equal(v3Export.schemaVersion, 3);
    assert.equal(v3Export.program.block.lengthWeeks, 10);

    await store.resetAllData();
    assert.equal(store.activeProfile.workouts.length, 0);

    await store.importBackup(JSON.stringify(v3Export), { mode: 'replace' });
    assert.equal(store.activeProfile.workouts.length, 1);
    assert.equal(store.getActiveProgram()?.block.lengthWeeks, 10);
    assert.equal(store.activeProfile.weightGoal.ratePctPerWeek, 0.5);
    assert.equal(store.activeProfile.routines.filter(r => r.kind === 'split').length, 1);

    // Program workout flow -> Full Body C (16 sets) on 2026-12-04 carries program metadata + share poster title
    const friSession = store.startScheduledWorkout('2026-12-04');
    assert.equal(friSession.name, 'Full Body C');
    assert.equal(friSession.programId, FULL_BODY_3DAY_PROGRAM_ID);
    assert.equal(friSession.programDayId, 'C');
    assert.equal(friSession.programWeek, 1);
    assert.equal(friSession.exercises.length, 7);
    assert.equal(friSession.exercises.reduce((s, e) => s + e.sets.length, 0), 16);
    assert.equal(friSession.exercises[4].increment, 1.25); // Machine Lateral Raise
    assert.deepEqual(friSession.exercises[4].alternates, ['lateral_raise_db']);

    store.updateActiveSession(s => {
      s.exercises[0].sets[0].weightKg = 25;
      s.exercises[0].sets[0].reps = 10;
      s.exercises[0].sets[0].isCompleted = true;
    });
    const completedC = store.finishActiveWorkout({ dateKey: '2026-12-04', durationMinutes: 42 });
    assert.equal(completedC.programWeek, 1);
    assert.equal(formatPosterTitle(completedC), 'Full Body C · Week 1');
    assert.equal(formatPosterTitle({ name: 'Freestyle Session' }), 'Freestyle Session');
  });

  await t.test('Structural sharing updates preserve untouched exercise/set references & backup round-trip', async () => {
    await store.resetAllData();
    const session = store.startRoutine({
      name: 'Upper A',
      exercises: [
        { id: 'bench_barbell', name: 'Bench Press', sets: 2, reps: '6-8', rest: 120 },
        { id: 'lat_pulldown', name: 'Lat Pulldown', sets: 2, reps: '8-12', rest: 90 },
      ],
    });
    const ex0Before = session.exercises[0];
    const ex1Before = session.exercises[1];
    const ex0Set1Before = session.exercises[0].sets[1];

    store.updateActiveSet(0, 0, (st) => {
      st.weightKg = 80;
      st.reps = 8;
      st.isCompleted = true;
    });

    assert.notEqual(store.activeSession, session);
    assert.notEqual(store.activeSession.exercises[0], ex0Before);
    assert.equal(store.activeSession.exercises[0].sets[0].weightKg, 80);
    assert.equal(store.activeSession.exercises[0].sets[0].isCompleted, true);
    assert.equal(store.activeSession.exercises[0].sets[1], ex0Set1Before);
    assert.equal(store.activeSession.exercises[1], ex1Before);

    store.updateActiveExercise(0, (ex) => {
      ex.restSeconds = 150;
    });
    assert.equal(store.activeSession.exercises[0].restSeconds, 150);
    assert.equal(store.activeSession.exercises[1], ex1Before);

    const saved = store.finishActiveWorkout({ dateKey: '2026-12-03', durationMinutes: 35 });
    assert.equal(saved.exercises[0].sets[0].weightKg, 80);

    const backupJson = JSON.stringify(store.exportVaultBundle());
    await store.resetAllData();
    assert.equal(store.activeProfile.workouts.length, 0);
    await store.importBackup(backupJson, { mode: 'replace' });
    assert.equal(store.activeProfile.workouts.length, 1);
    assert.equal(store.activeProfile.workouts[0].exercises[0].sets[0].weightKg, 80);
  });
});
