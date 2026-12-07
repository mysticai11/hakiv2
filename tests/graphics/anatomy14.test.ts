import { describe, expect, it } from 'vitest';
import {
  ANATOMY_AXIS_X,
  ANATOMY_REGIONS,
  ANATOMY_SILHOUETTE_PATHS,
  BACK_ANATOMY_REGIONS,
  buildAnatomy14Telemetry,
  computeAnatomyHeatLevel,
  FRONT_ANATOMY_REGIONS,
  getAnatomyHeatColor,
  getPrimaryAnatomyRegionForMuscle,
  hitTestAnatomyRegion,
  mirrorSvgPathX,
} from '../../src/graphics/anatomy/anatomyVectors';
import type { CanonicalMuscleId } from '../../src/domain/types';

describe('HAKI 2026 14-Group Medical-Atlas Anatomy Vector System', () => {
  it('defines exactly 14 interactive muscle groups (6 front + 8 back)', () => {
    expect(ANATOMY_REGIONS).toHaveLength(14);
    expect(FRONT_ANATOMY_REGIONS).toHaveLength(6);
    expect(BACK_ANATOMY_REGIONS).toHaveLength(8);

    const uniqueIds = new Set(ANATOMY_REGIONS.map((r) => r.id));
    expect(uniqueIds.size).toBe(14);
  });

  it('enforces exact mathematical bilateral symmetry around x = 120', () => {
    for (const region of ANATOMY_REGIONS) {
      // Every region is built in mirrored left/right pairs (2 paths, or 4 for abs + obliques)
      expect(region.paths.length % 2).toBe(0);
      for (let i = 0; i < region.paths.length; i += 2) {
        const left = region.paths[i]!;
        const right = region.paths[i + 1]!;
        expect(mirrorSvgPathX(left, ANATOMY_AXIS_X)).toBe(right);
        // Double-mirror involution must reproduce the original left path
        expect(mirrorSvgPathX(right, ANATOMY_AXIS_X)).toBe(left);
      }
    }

    // Outer body silhouette halves must mirror each other exactly
    for (const side of ['front', 'back'] as const) {
      const [, leftBody, rightBody] = ANATOMY_SILHOUETTE_PATHS[side];
      expect(leftBody).toBeTruthy();
      expect(rightBody).toBeTruthy();
      expect(mirrorSvgPathX(leftBody!, ANATOMY_AXIS_X)).toBe(rightBody);
    }
  });

  it('maps working set percentages cleanly onto the 5-step Ember heat ramp in Dark and Light modes', () => {
    expect(computeAnatomyHeatLevel(0, 12)).toBe(0);
    expect(computeAnatomyHeatLevel(3, 12)).toBe(1); // 25%
    expect(computeAnatomyHeatLevel(6, 12)).toBe(2); // 50%
    expect(computeAnatomyHeatLevel(9, 12)).toBe(3); // 75%
    expect(computeAnatomyHeatLevel(12, 12)).toBe(4); // 100%
    expect(computeAnatomyHeatLevel(18, 12)).toBe(4); // >100%

    const samplePalettes = [
      {
        color: {
          heat: {
            level0: '#161719',
            level1: '#42231B',
            level2: '#7A3825',
            level3: '#B35234',
            level4: '#D96B48',
          },
        },
      },
      {
        color: {
          heat: {
            level0: '#EBE8E1',
            level1: '#F1D4C8',
            level2: '#E09A80',
            level3: '#C86646',
            level4: '#A63E1E',
          },
        },
      },
    ] as const;

    for (const tokens of samplePalettes) {
      const palette = ([0, 1, 2, 3, 4] as const).map((lvl) =>
        getAnatomyHeatColor(lvl, tokens)
      );
      expect(new Set(palette).size).toBe(5);
      expect(palette[0]).toBe(tokens.color.heat.level0);
      expect(palette[4]).toBe(tokens.color.heat.level4);
    }
  });

  it('builds 14-region telemetry with recency and deterministic hit-testing + 12dp tolerance', () => {
    const telemetry = buildAnatomy14Telemetry({
      muscleSets: { chest: 12, back: 6, quads: 3 },
      targets: { chest: 12, back: 12, quads: 12 },
      workouts: [
        {
          id: 'w1',
          dateKey: '2026-11-16',
          name: 'Upper A',
          durationMinutes: 45,
          exercises: [
            {
              id: 'e1',
              exerciseId: 'bench_press',
              name: 'Barbell Bench Press',
              primaryMuscle: 'chest',
              sets: [
                {
                  id: 's1',
                  setNumber: 1,
                  weightKg: 80,
                  reps: 8,
                  setType: 'working',
                  isCompleted: true,
                },
              ],
            },
          ],
        },
      ],
      anchorDateKey: '2026-11-18',
    });

    expect(telemetry.chest.heatLevel).toBe(4);
    expect(telemetry.chest.lastTrainedDaysAgo).toBe(2);
    expect(telemetry.lats.heatLevel).toBe(2);
    expect(telemetry.quads.heatLevel).toBe(1);
    expect(telemetry.calves.heatLevel).toBe(0);

    // Direct hits on both left and mirrored right halves
    expect(hitTestAnatomyRegion('front', 95, 118)).toBe('chest');
    expect(hitTestAnatomyRegion('front', 145, 118)).toBe('chest');
    expect(hitTestAnatomyRegion('back', 92, 380)).toBe('calves');
    expect(hitTestAnatomyRegion('back', 148, 380)).toBe('calves');

    // Tolerance hit just outside forearm box (x=32..60, y=183..237)
    expect(hitTestAnatomyRegion('front', 24, 210, 12)).toBe('forearms');

    // Distant corner misses cleanly
    expect(hitTestAnatomyRegion('front', 4, 4, 12)).toBeNull();
    expect(hitTestAnatomyRegion('back', 236, 456, 12)).toBeNull();
  });

  it('maps every canonical muscle to its primary Anatomy Atlas region and Front/Back side for Today tile deep-links', () => {
    const expectedSides: Record<CanonicalMuscleId, 'front' | 'back'> = {
      chest: 'front',
      shoulders: 'front',
      biceps: 'front',
      core: 'front',
      quads: 'front',
      back: 'back',
      triceps: 'back',
      glutes: 'back',
      hamstrings: 'back',
      calves: 'back',
    };

    const validIds = new Set(ANATOMY_REGIONS.map((r) => r.id));

    for (const [muscle, expectedSide] of Object.entries(expectedSides) as Array<
      [CanonicalMuscleId, 'front' | 'back']
    >) {
      const mapped = getPrimaryAnatomyRegionForMuscle(muscle);
      expect(validIds.has(mapped.regionId)).toBe(true);
      expect(mapped.side).toBe(expectedSide);
      const spec = ANATOMY_REGIONS.find((r) => r.id === mapped.regionId);
      expect(spec?.side).toBe(expectedSide);
    }
  });
});
