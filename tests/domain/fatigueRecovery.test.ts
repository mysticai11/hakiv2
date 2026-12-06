import { describe, expect, it } from 'vitest';
import {
  classifyVolumeLandmark,
  computeAnatomy14Recovery,
  computeSystemicFatigueReport,
  computeWeightedWeeklyVolume,
  FATIGUE_REGION_IDS,
  getSystemicReadiness,
  getVolumeLandmarksForPreset,
  getWeeklyMuscleTargets,
} from '../../src/domain/fatigue';
import { CANONICAL_MUSCLE_ORDER } from '../../src/domain/exercises/catalog';
import type { WorkoutRecord, WorkoutSet } from '../../src/domain/types';

function makeWorkingSets(
  count: number,
  overrides: Partial<WorkoutSet> = {}
): WorkoutSet[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `s_${idx}_${Math.random().toString(36).slice(2, 7)}`,
    setNumber: idx + 1,
    setType: 'working',
    weightKg: 80,
    reps: 8,
    rir: 2,
    isCompleted: true,
    ...overrides,
  }));
}

describe('HAKI Volume Landmarks, 14-Region Recovery & Systemic Fatigue Engine', () => {
  it('scales MEV / MAV / MRV thresholds across beginner, intermediate, and advanced presets', () => {
    const beg = getVolumeLandmarksForPreset('beginner');
    const mid = getVolumeLandmarksForPreset('intermediate');
    const adv = getVolumeLandmarksForPreset('advanced');

    expect(beg.chest.mrv).toBeLessThan(mid.chest.mrv);
    expect(mid.chest.mrv).toBeLessThan(adv.chest.mrv);
    expect(classifyVolumeLandmark(4, mid.chest)).toBe('under_mev');
    expect(classifyVolumeLandmark(12, mid.chest)).toBe('optimal');
    expect(classifyVolumeLandmark(19, mid.chest)).toBe('near_mrv');
    expect(classifyVolumeLandmark(22, mid.chest)).toBe('over_mrv');
  });

  it('uses one deterministic 14-region readiness percentage and status for all consumers', () => {
    const nowMs = Date.parse('2026-04-12T18:00:00Z');
    const workouts: WorkoutRecord[] = [{
      id: 'readiness',
      name: 'Push',
      dateKey: '2026-04-12',
      durationMinutes: 45,
      endTime: new Date(nowMs - 2 * 3_600_000).toISOString(),
      exercises: [{
        id: 'bench',
        exerciseId: 'bench_press',
        name: 'Barbell Bench Press',
        primaryMuscle: 'chest',
        secondaryMuscle: 'triceps',
        sets: makeWorkingSets(5, { rir: 1 }),
      }],
    }];

    const first = getSystemicReadiness(workouts, nowMs, 'intermediate');
    const second = getSystemicReadiness(workouts, nowMs, 'intermediate');
    const report = computeSystemicFatigueReport({
      workouts,
      anchorDateKey: '2026-04-12',
      nowMs,
      preset: 'intermediate',
    });

    expect(first).toMatchObject({
      percentage: second.percentage,
      status: second.status,
    });
    expect(first.percentage).toBe(report.overallReadinessPct);
    expect(first.status).toBe(
      first.percentage < 40 ? 'recover' : first.percentage < 80 ? 'steady' : 'push'
    );
  });

  it('returns a positive planned or calibrated weekly set target for every canonical muscle', () => {
    const targets = getWeeklyMuscleTargets({ chest: 7, back: 0 }, 'intermediate');
    const landmarks = getVolumeLandmarksForPreset('intermediate');

    expect(Object.keys(targets)).toHaveLength(CANONICAL_MUSCLE_ORDER.length);
    for (const muscle of CANONICAL_MUSCLE_ORDER) {
      expect(targets[muscle]).toBeGreaterThan(0);
    }
    expect(targets.chest).toBe(7);
    expect(targets.back).toBe(landmarks.back.mav);
  });

  it('computes weighted 7-day volume (1.0 primary + 0.5 secondary) and excludes warm-up sets', () => {
    const workouts: WorkoutRecord[] = [
      {
        id: 'w1',
        name: 'Upper',
        dateKey: '2026-04-10',
        durationMinutes: 50,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: [
              ...makeWorkingSets(2, { setType: 'warmup' }),
              ...makeWorkingSets(4),
            ],
          },
        ],
      },
      {
        id: 'w_old',
        name: 'Stale Session',
        dateKey: '2026-03-20',
        durationMinutes: 40,
        exercises: [
          {
            id: 'e_old',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            secondaryMuscle: 'triceps',
            sets: makeWorkingSets(6),
          },
        ],
      },
    ];

    const vol = computeWeightedWeeklyVolume({
      workouts,
      anchorDateKey: '2026-04-12',
      preset: 'intermediate',
    });

    expect(vol.chest.weightedSets).toBe(4);
    expect(vol.triceps.weightedSets).toBe(2);
    expect(vol.chest.status).toBe('under_mev');
  });

  it('models 14-region muscular recovery decay over 24–72 h with RIR intensity modulation', () => {
    const nowMs = Date.parse('2026-04-12T18:00:00Z');
    const twoHoursAgoMs = nowMs - 2 * 3_600_000;
    const eightyHoursAgoMs = nowMs - 80 * 3_600_000;

    const hardWorkout: WorkoutRecord = {
      id: 'w_hard',
      name: 'Hard Push',
      dateKey: '2026-04-12',
      durationMinutes: 55,
      endTime: new Date(twoHoursAgoMs).toISOString(),
      exercises: [
        {
          id: 'e1',
          exerciseId: 'bench_press',
          name: 'Barbell Bench Press',
          primaryMuscle: 'chest',
          secondaryMuscle: 'triceps',
          sets: makeWorkingSets(6, { rir: 0, completedAtMs: twoHoursAgoMs }),
        },
      ],
    };

    const easyWorkout: WorkoutRecord = {
      ...hardWorkout,
      id: 'w_easy',
      exercises: [
        {
          ...hardWorkout.exercises[0]!,
          sets: makeWorkingSets(6, { rir: 3, completedAtMs: twoHoursAgoMs }),
        },
      ],
    };

    const oldWorkout: WorkoutRecord = {
      ...hardWorkout,
      id: 'w_old',
      endTime: new Date(eightyHoursAgoMs).toISOString(),
      exercises: [
        {
          ...hardWorkout.exercises[0]!,
          sets: makeWorkingSets(6, { rir: 1, completedAtMs: eightyHoursAgoMs }),
        },
      ],
    };

    const hardMap = computeAnatomy14Recovery({ workouts: [hardWorkout], nowMs });
    const easyMap = computeAnatomy14Recovery({ workouts: [easyWorkout], nowMs });
    const oldMap = computeAnatomy14Recovery({ workouts: [oldWorkout], nowMs });

    expect(Object.keys(hardMap)).toHaveLength(FATIGUE_REGION_IDS.length);
    expect(hardMap.chest.status).toBe('fatigued');
    expect(hardMap.chest.freshnessPct).toBeLessThan(40);
    expect(hardMap.chest.hoursRemaining).toBeGreaterThan(easyMap.chest.hoursRemaining);
    expect(hardMap.quads.status).toBe('fresh');
    expect(hardMap.quads.freshnessPct).toBe(100);
    expect(oldMap.chest.status).toBe('fresh');
    expect(oldMap.chest.hoursRemaining).toBe(0);
  });

  it('triggers systemic deload recommendation when >= 2 muscles exceed MRV or >= 2 lifts plateau', () => {
    const nowMs = Date.parse('2026-04-12T18:00:00Z');

    // Over-MRV trigger on beginner preset (chest MRV ~15, quads MRV ~15)
    const highVolumeWorkouts: WorkoutRecord[] = [
      {
        id: 'w1',
        name: 'High Vol 1',
        dateKey: '2026-04-08',
        durationMinutes: 65,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            sets: makeWorkingSets(9),
          },
          {
            id: 'e2',
            exerciseId: 'back_squat',
            name: 'Barbell Back Squat',
            primaryMuscle: 'quads',
            sets: makeWorkingSets(9),
          },
        ],
      },
      {
        id: 'w2',
        name: 'High Vol 2',
        dateKey: '2026-04-11',
        durationMinutes: 65,
        exercises: [
          {
            id: 'e3',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest',
            sets: makeWorkingSets(9),
          },
          {
            id: 'e4',
            exerciseId: 'back_squat',
            name: 'Barbell Back Squat',
            primaryMuscle: 'quads',
            sets: makeWorkingSets(9),
          },
        ],
      },
    ];

    const overMrvReport = computeSystemicFatigueReport({
      workouts: highVolumeWorkouts,
      anchorDateKey: '2026-04-12',
      nowMs,
      preset: 'beginner',
    });

    expect(overMrvReport.overMrvMuscles).toContain('chest');
    expect(overMrvReport.overMrvMuscles).toContain('quads');
    expect(overMrvReport.deloadRecommended).toBe(true);
    expect(overMrvReport.reason).toBeTruthy();

    // Baseline clean report (no deload)
    const cleanReport = computeSystemicFatigueReport({
      workouts: [],
      anchorDateKey: '2026-04-12',
      nowMs,
      preset: 'intermediate',
    });

    expect(cleanReport.deloadRecommended).toBe(false);
    expect(cleanReport.overallReadinessPct).toBe(100);
  });
});
