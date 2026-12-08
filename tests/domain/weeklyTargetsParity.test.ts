import { describe, expect, it } from 'vitest';
import { CANONICAL_MUSCLE_ORDER } from '../../src/domain/exercises/catalog';
import { deriveEffectiveWeeklyTargets, getVolumeLandmarksForPreset } from '../../src/domain/fatigue';

describe('Single-Source Weekly Targets Parity (B8)', () => {
  it('floors unplanned unskipped muscles at >= 4 / MEV so Stats never shows green 0 / 0 target', () => {
    const landmarks = getVolumeLandmarksForPreset('intermediate');
    const targets = deriveEffectiveWeeklyTargets({
      plannedWeeklySets: {
        chest: 12,
        back: 14,
        calves: 0,
        glutes: 0,
      },
      preset: 'intermediate',
      excludedMuscles: [],
    });

    expect(targets.chest.targetSets).toBe(12);
    expect(targets.back.targetSets).toBe(14);
    // Unplanned but unskipped muscles must floor at MEV (>= 4), never 0
    expect(targets.calves.isExcluded).toBe(false);
    expect(targets.calves.targetSets).toBe(Math.max(4, landmarks.calves.mev));
    expect(targets.calves.targetSets).toBeGreaterThanOrEqual(4);
    expect(targets.glutes.targetSets).toBeGreaterThanOrEqual(4);

    for (const muscle of CANONICAL_MUSCLE_ORDER) {
      expect(targets[muscle].targetSets).toBeGreaterThanOrEqual(4);
    }
  });

  it('marks intentionally skipped muscles as excluded with targetSets 0', () => {
    const targets = deriveEffectiveWeeklyTargets({
      plannedWeeklySets: { chest: 10, calves: 0 },
      preset: 'intermediate',
      excludedMuscles: ['calves', 'core'],
    });

    expect(targets.calves.isExcluded).toBe(true);
    expect(targets.calves.targetSets).toBe(0);
    expect(targets.core.isExcluded).toBe(true);
    expect(targets.core.targetSets).toBe(0);
    expect(targets.chest.isExcluded).toBe(false);
    expect(targets.chest.targetSets).toBe(10);
  });

  it('respects beginner and advanced landmark presets consistently', () => {
    const beginner = deriveEffectiveWeeklyTargets({
      plannedWeeklySets: { quads: 2 },
      preset: 'beginner',
    });
    const advanced = deriveEffectiveWeeklyTargets({
      plannedWeeklySets: { quads: 2 },
      preset: 'advanced',
    });
    expect(beginner.quads.targetSets).toBeGreaterThanOrEqual(4);
    expect(advanced.quads.targetSets).toBeGreaterThan(beginner.quads.targetSets);
  });
});
