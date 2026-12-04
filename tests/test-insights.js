import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectRecentPRs,
  buildBeatLastTimeTarget,
  analyzeProgressionAndPlateaus,
  computeNoGuiltConsistency,
  summarizeWeeklyMuscleBalance,
  buildTrainingInsights,
} from '../src/insights/engine.js';
import { areInsightsVisible, setInsightsVisible } from '../src/insights/visibility.js';

function makeWorkout(dateKey, exerciseId, name, primaryMuscle, sets) {
  return {
    id: `wk_${dateKey}_${exerciseId}`,
    name: 'Session',
    dateKey,
    durationMinutes: 45,
    exercises: [
      {
        id: `ex_${exerciseId}`,
        exerciseId,
        name,
        primaryMuscle,
        sets: sets.map((s, idx) => ({
          id: `st_${dateKey}_${idx}`,
          setNumber: idx + 1,
          setType: s.setType || 'working',
          weightKg: s.weightKg ?? 0,
          reps: s.reps ?? 0,
          isCompleted: s.isCompleted !== false,
        })),
      },
    ],
  };
}

test('Phase 4 Read-Only Insights Engine', async (t) => {
  await t.test('excludes warm-up sets from PRs, e1RM, and weekly working set balance', () => {
    const workouts = [
      makeWorkout('2026-11-26', 'bb_bench', 'Bench Press', 'chest', [
        { setType: 'working', weightKg: 60, reps: 8 },
      ]),
      makeWorkout('2026-12-01', 'bb_bench', 'Bench Press', 'chest', [
        // Heavy mislabeled warmup set must NEVER trigger PR or volume credit!
        { setType: 'warmup', weightKg: 140, reps: 10 },
        { setType: 'working', weightKg: 62.5, reps: 8 },
      ]),
    ];

    const prRes = detectRecentPRs(workouts, { todayKey: '2026-12-02', unit: 'kg' });
    assert.equal(prRes.recentCount, 1);
    assert.equal(prRes.prs[0].isEstimate, true);
    assert.ok(prRes.prs[0].metricLabel.startsWith('Est. 1RM'));
    // Expected e1RM of 62.5 * (1 + 8/30) = 79.2 kg, NOT warmup 140 kg
    assert.ok(prRes.prs[0].value < 85);

    const muscleSummary = summarizeWeeklyMuscleBalance(workouts, {
      todayKey: '2026-12-02',
      muscleTargets: { chest: 10 },
    });
    assert.equal(muscleSummary.workingSets, 2); // only 2 working sets in 7d window, warmup excluded
    const chest = muscleSummary.muscles.find(m => m.id === 'chest');
    assert.equal(chest?.sets, 2);
  });

  await t.test('builds Beat-last-time targets without counting warm-up sets', () => {
    const workouts = [
      makeWorkout('2026-11-30', 'bb_row', 'Barbell Row', 'back', [
        { setType: 'warmup', weightKg: 80, reps: 15 },
        { setType: 'working', weightKg: 60, reps: 12 },
        { setType: 'working', weightKg: 60, reps: 12 },
      ]),
    ];

    const target = buildBeatLastTimeTarget(
      { exerciseId: 'bb_row', name: 'Barbell Row', reps: '8-12', increment: 2.5 },
      { workouts, todayKey: '2026-12-02', unit: 'kg' }
    );
    assert.ok(target);
    assert.equal(target.action, 'increase_weight');
    assert.equal(target.weightKg, 62.5);
    assert.ok(target.headline.includes('Beat last time:'));
    assert.ok(target.headline.includes('62.5 kg'));
  });

  await t.test('identifies rising trend vs 3-session plateau clearly with Est. label', () => {
    const workouts = [
      // Rising bench
      makeWorkout('2026-11-20', 'bb_bench', 'Flat Barbell Bench Press', 'chest', [
        { setType: 'working', weightKg: 60, reps: 8 },
      ]),
      makeWorkout('2026-11-25', 'bb_bench', 'Flat Barbell Bench Press', 'chest', [
        { setType: 'working', weightKg: 62.5, reps: 8 },
      ]),
      makeWorkout('2026-12-01', 'bb_bench', 'Flat Barbell Bench Press', 'chest', [
        { setType: 'working', weightKg: 65, reps: 9 },
      ]),
      // Plateaued curl
      makeWorkout('2026-11-20', 'db_curl', 'Dumbbell Curl', 'biceps', [
        { setType: 'working', weightKg: 12.5, reps: 10 },
      ]),
      makeWorkout('2026-11-25', 'db_curl', 'Dumbbell Curl', 'biceps', [
        { setType: 'working', weightKg: 12.5, reps: 10 },
      ]),
      makeWorkout('2026-12-01', 'db_curl', 'Dumbbell Curl', 'biceps', [
        { setType: 'working', weightKg: 12.5, reps: 10 },
      ]),
    ];

    const notices = analyzeProgressionAndPlateaus(workouts, { todayKey: '2026-12-02', unit: 'kg' });
    const bench = notices.find(n => n.exerciseKey === 'bb_bench');
    const curl = notices.find(n => n.exerciseKey === 'db_curl');
    assert.equal(bench?.trend, 'up');
    assert.equal(bench?.isEstimate, true);
    assert.ok(bench?.metricLabel.includes('Est. 1RM'));
    assert.equal(curl?.trend, 'plateau');
    assert.ok(curl?.copy.includes('+1 rep'));
  });

  await t.test('computes no-guilt consistency safely across active and rest weeks', () => {
    const workouts = [
      makeWorkout('2026-11-16', 'bb_bench', 'Bench', 'chest', [{ weightKg: 60, reps: 8 }]),
      makeWorkout('2026-11-23', 'bb_bench', 'Bench', 'chest', [{ weightKg: 60, reps: 8 }]),
      // Current week Dec 2 (Mon Nov 30) still in progress with 0 sessions
    ];

    const consistency = computeNoGuiltConsistency(workouts, {
      plannedDaysPerWeek: 3,
      todayKey: '2026-12-02',
    });
    assert.equal(consistency.streakWeeks, 2);
    assert.equal(consistency.thisWeekSessions, 0);
    assert.equal(consistency.activeWeeksInWindow, 2);
    assert.ok(!/fail|missed|broken|lost/i.test(consistency.statusLabel));
  });

  await t.test('visibility preference toggles cleanly without throwing in Node', () => {
    assert.equal(areInsightsVisible(), true);
    setInsightsVisible(false);
    // In Node without localStorage, fallback stays safe boolean
    assert.equal(typeof areInsightsVisible(), 'boolean');
    const bundle = buildTrainingInsights({ workouts: [], todayKey: '2026-12-02' });
    assert.ok(bundle.consistency && bundle.prs && bundle.muscleSummary && bundle.notices);
  });
});
