import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeBodyWeightProgress,
  computeE1RM,
  computeExercisePRRecords,
  computeWeeklySplitStreak,
  computeWorkoutVolumeKg,
  getCalendarMonthRecap,
  getMonthlyTotals,
  getTopMuscles,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  suggestNextProgression,
} from '../../src/domain/analytics';
import { buildTrainingInsights } from '../../src/domain/insights';
import { createFullBody3DayProgram, getActiveProgramTargets, getBlockWeekInfo } from '../../src/domain/program';
import {
  acknowledgeRestTimer,
  adjustRestTimer,
  computeRestTimerSnapshot,
  computeSessionElapsedSeconds,
  pauseActiveSession,
  resumeActiveSession,
  startRestTimer,
} from '../../src/domain/timers';
import type { ActiveSession, VaultBundle, WorkoutRecord } from '../../src/domain/types';

const lightBundle = JSON.parse(
  readFileSync(path.resolve(process.cwd(), 'fixtures/light.json'), 'utf8')
) as VaultBundle;
const lightWorkouts = lightBundle.profiles[0]!.workouts;

describe('Phase 0 Analytics & Domain Bug Fixes', () => {
  it('caps computeE1RM strictly at <= 10 reps (returns null above 10 reps)', () => {
    expect(computeE1RM(100, 1)).toBe(100);
    expect(computeE1RM(100, 5)).toBeCloseTo(116.67, 2);
    expect(computeE1RM(100, 10)).toBeCloseTo(133.33, 2);
    expect(computeE1RM(100, 11)).toBeNull();
    expect(computeE1RM(11.25, 14)).toBeNull();
    expect(computeE1RM(100, 20)).toBeNull();
    expect(computeE1RM(0, 8)).toBeNull();
    expect(computeE1RM(80, 0)).toBeNull();
  });

  it('excludes warm-up sets from working sets, volume, PRs, E1RM, and hasCompletedWorkingSets', () => {
    const warmupOnly = lightWorkouts.find((w) => w.id === 'wk_light_warmup_only')!;
    expect(hasCompletedWorkingSets(warmupOnly)).toBe(false);
    expect(getWorkingSetsCount(warmupOnly)).toBe(0);
    expect(computeWorkoutVolumeKg(warmupOnly)).toBe(0);

    const dec02 = lightWorkouts.find((w) => w.id === 'wk_light_dec_02')!;
    // Warm-up set (40kg x 10 = 400kg) must NOT be counted
    expect(getWorkingSetsCount(dec02)).toBe(7);
    const expectedVol = 72.5 * 8 * 2 + 11.25 * 14 + 11.25 * 15 + 1.25 * 12 + 65 * 10 * 2;
    expect(computeWorkoutVolumeKg(dec02)).toBeCloseTo(expectedVol, 2);

    // High-rep lateral raises (14, 15, 12 reps) must NOT produce an Est. 1RM
    const latRaisePR = computeExercisePRRecords(lightWorkouts, 'lateral_raise_machine');
    expect(latRaisePR.bestE1rm).toBeNull();
    expect(latRaisePR.heaviest?.weightKg).toBe(11.25);
  });

  it('produces one canonical Top-3 muscle ranking (working sets -> tonnage -> canonical order)', () => {
    // wk_light_dec_01 has: Chest 2 sets (80*5*2 = 800kg), Back 2 sets (60*10*2 = 1200kg), Shoulders 1 set (Face Pull, secondary back)
    // Back wins tie over Chest due to higher primary tonnage (1200 > 800), NOT secondary assist score.
    const dec01 = lightWorkouts.find((w) => w.id === 'wk_light_dec_01')!;
    expect(getTopMuscles(dec01, 3)).toEqual(['back', 'chest', 'shoulders']);

    // When both sets AND tonnage are strictly tied, CANONICAL_MUSCLE_ORDER breaks ties deterministically
    const tiedWorkout: WorkoutRecord = {
      id: 'wk_tie',
      dateKey: '2026-12-04',
      name: 'Tie Test',
      durationMinutes: 30,
      exercises: [
        {
          id: 'e1',
          exerciseId: 'machine_row',
          name: 'Chest-Supported Machine Row',
          primaryMuscle: 'back',
          sets: [{ id: 's1', setNumber: 1, weightKg: 50, reps: 10, setType: 'working', isCompleted: true }],
        },
        {
          id: 'e2',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [{ id: 's2', setNumber: 1, weightKg: 50, reps: 10, setType: 'working', isCompleted: true }],
        },
      ],
    };
    // Chest precedes Back in CANONICAL_MUSCLE_ORDER even though Back appeared first in the workout
    expect(getTopMuscles(tiedWorkout, 3)).toEqual(['chest', 'back']);
  });

  it('includes the latest session in getMonthlyTotals (fixes slice(1) omission) and matches Calendar Month Recap (DEC-2)', () => {
    const months = getMonthlyTotals(lightWorkouts);
    const dec = months.find((m) => m.monthKey === '2026-12')!;
    const nov = months.find((m) => m.monthKey === '2026-11')!;

    // Warmup-only session on Dec 1 is excluded, leaving BOTH Dec 4 (Latest) and Dec 2 -> 2 sessions
    expect(dec.sessionCount).toBe(2);
    expect(dec.workouts.map((w) => w.id)).toContain('wk_light_dec_02');
    expect(nov.sessionCount).toBe(3);

    const decRecap = getCalendarMonthRecap(lightWorkouts, '2026-12');
    expect(decRecap.daysInMonth).toBe(31);
    expect(decRecap.sessionCount).toBe(dec.sessionCount);
    expect(decRecap.totalVolumeKg).toBe(dec.totalVolumeKg);

    const febRecap = getCalendarMonthRecap([], '2026-02');
    expect(febRecap.daysInMonth).toBe(28);
  });

  it('computes weekly split-target streak (DEC-1) without false mid-week breaks', () => {
    // Week of Nov 23..29 has 3 completed sessions (target 3/wk -> met!).
    // Current week (Dec 1..4) has 2 working sessions so far (warm-up-only Dec 1 excluded).
    const streakMidWeek = computeWeeklySplitStreak(lightWorkouts, 3, '2026-12-04');
    expect(streakMidWeek.currentWeekCompletedDays).toBe(2);
    expect(streakMidWeek.currentWeekMet).toBe(false);
    expect(streakMidWeek.currentStreakWeeks).toBe(1);

    // Add a 3rd working session on Dec 5 -> streak becomes 2 weeks!
    const withThird: WorkoutRecord[] = [
      ...lightWorkouts,
      {
        id: 'wk_light_dec_03',
        dateKey: '2026-12-05',
        name: 'Full Body C',
        durationMinutes: 45,
        exercises: [
          {
            id: 'e_c',
            exerciseId: 'leg_press',
            name: 'Leg Press',
            primaryMuscle: 'quads',
            sets: [{ id: 'sc1', setNumber: 1, weightKg: 140, reps: 10, setType: 'working', isCompleted: true }],
          },
        ],
      },
    ];
    const streakMet = computeWeeklySplitStreak(withThird, 3, '2026-12-05');
    expect(streakMet.currentWeekCompletedDays).toBe(3);
    expect(streakMet.currentWeekMet).toBe(true);
    expect(streakMet.currentStreakWeeks).toBe(2);
  });

  it('strips all nutrition/calorie strings from bodyweight progress and fixes program.targets & block startDate', () => {
    const flatWeights = [
      { id: 'w1', dateKey: '2026-11-01', weightKg: 70.0 },
      { id: 'w2', dateKey: '2026-11-15', weightKg: 70.0 },
    ];
    const progress = computeBodyWeightProgress(flatWeights, {
      targetWeightKg: 74,
      direction: 'gain',
    });
    expect(progress.status).toBe('slow');
    expect(progress.summary.toLowerCase()).not.toContain('kcal');
    expect(progress.summary.toLowerCase()).not.toContain('calorie');

    const prog = createFullBody3DayProgram('2026-11-02');
    expect(prog.block.startDate).toBe('2026-11-02');
    expect(createFullBody3DayProgram().block.startDate).toBeNull();
    expect(getBlockWeekInfo(prog, '2026-11-16')?.weekNumber).toBe(3);

    const targets = getActiveProgramTargets(prog);
    expect(targets.chest).toBe(8);
    expect(targets.back).toBe(10);

    const insights = buildTrainingInsights({
      workouts: lightWorkouts,
      anchorDateKey: '2026-12-04',
      activeProgram: prog,
    });
    const chestBalance = insights.muscleBalance.find((m) => m.muscleId === 'chest');
    expect(chestBalance?.targetSets).toBe(8);
  });

  it('suggests exact micro-loaded progression increments (1.25 kg)', () => {
    const next = suggestNextProgression(
      [
        { id: '1', setNumber: 1, weightKg: 11.25, reps: 15, setType: 'working', isCompleted: true },
        { id: '2', setNumber: 2, weightKg: 11.25, reps: 15, setType: 'working', isCompleted: true },
      ],
      '12-15',
      1.25
    );
    expect(next?.action).toBe('add_weight');
    expect(next?.weightKg).toBe(12.5);
    expect(next?.reps).toBe(12);
  });
});

describe('Timestamp-Derived Session & Rest Timers', () => {
  it('derives accurate elapsed session time across backgrounding and pause/resume cycles', () => {
    const t0 = 1_700_000_000_000;
    let session: ActiveSession = {
      id: 'sess_1',
      profileId: 'default',
      name: 'Full Body A',
      dateKey: '2026-12-04',
      startedAtMs: t0,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [],
    };

    // After 8 seconds
    expect(computeSessionElapsedSeconds(session, t0 + 8_000)).toBe(8);
    // After 25 minutes backgrounded (must NEVER freeze at 00:08!)
    expect(computeSessionElapsedSeconds(session, t0 + 1_500_000)).toBe(1500);

    // Pause at 10s, remain paused for 60s -> stays at 10s while paused
    session = pauseActiveSession(session, t0 + 10_000);
    expect(computeSessionElapsedSeconds(session, t0 + 70_000)).toBe(10);

    // Resume at 70s, advance another 15s -> 25s total active time
    session = resumeActiveSession(session, t0 + 70_000);
    expect(session.accumulatedPausedMs).toBe(60_000);
    expect(computeSessionElapsedSeconds(session, t0 + 85_000)).toBe(25);
  });

  it('reports explicit expired status on cold restart instead of silently dropping rest timer', () => {
    const t0 = 1_700_000_000_000;
    let state = startRestTimer(90, t0, 'Incline Barbell Bench Press');

    // Mid-rest
    const running = computeRestTimerSnapshot(state, t0 + 30_000);
    expect(running.status).toBe('running');
    expect(running.remainingSeconds).toBe(60);

    // Adjust +15s
    state = adjustRestTimer(state, 15, t0 + 30_000);
    expect(computeRestTimerSnapshot(state, t0 + 30_000).remainingSeconds).toBe(75);

    // App force-stopped & reopened 45 seconds AFTER expiry -> MUST report 'expired'
    const expired = computeRestTimerSnapshot(state, t0 + 150_000);
    expect(expired.status).toBe('expired');
    expect(expired.isExpired).toBe(true);
    expect(expired.remainingSeconds).toBe(0);
    expect(expired.elapsedSinceExpirySeconds).toBe(45);
    expect(expired.exerciseName).toBe('Incline Barbell Bench Press');

    // Once user acknowledges, returns cleanly to idle
    state = acknowledgeRestTimer(state);
    expect(computeRestTimerSnapshot(state, t0 + 155_000).status).toBe('idle');
  });
});
