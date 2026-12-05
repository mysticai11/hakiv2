import { describe, expect, it } from 'vitest';
import {
  clampVernierValue,
  getVernierTickKind,
  snapVernierValue,
  valueToVernierOffset,
  valueToVernierStepIndex,
  vernierOffsetToValue,
} from '../../src/domain/vernier';
import {
  DEFAULT_BAR_WEIGHT_KG,
  STANDARD_METRIC_PLATES_KG,
} from '../../src/domain/plates';
import { usePreferencesStore } from '../../src/state/preferencesStore';

describe('HAKI 2026 Vernier Ruler Domain Math', () => {
  it('clamps and snaps 0.1 kg bodyweight steps cleanly without floating-point drift', () => {
    expect(clampVernierValue(NaN, 30, 220)).toBe(30);
    expect(clampVernierValue(15, 30, 220)).toBe(30);
    expect(clampVernierValue(280, 30, 220)).toBe(220);

    expect(snapVernierValue(72.40000000000001, 30, 220, 0.1)).toBe(72.4);
    expect(snapVernierValue(72.46, 30, 220, 0.1)).toBe(72.5);
    expect(snapVernierValue(72.44, 30, 220, 0.1)).toBe(72.4);
  });

  it('converts horizontal drag deltas into snapped values for both bodyweight (0.1) and duration (1 min)', () => {
    const bwSpec = { min: 30, max: 220, step: 0.1, pxPerStep: 12 };
    // Dragging left (-36 px) increases value by 3 steps (+0.3 kg)
    expect(vernierOffsetToValue(72.4, -36, bwSpec)).toBe(72.7);
    // Dragging right (+24 px) decreases value by 2 steps (-0.2 kg)
    expect(vernierOffsetToValue(72.4, 24, bwSpec)).toBe(72.2);
    expect(valueToVernierStepIndex(72.4, 30, 0.1)).toBe(424);
    expect(valueToVernierOffset(31, bwSpec)).toBeCloseTo(120, 5);

    const durSpec = { min: 1, max: 240, step: 1, pxPerStep: 14 };
    expect(vernierOffsetToValue(45, -70, durSpec)).toBe(50);
    expect(vernierOffsetToValue(5, 140, durSpec)).toBe(1); // clamps at min
  });

  it('classifies major, mid, and minor vernier ticks accurately', () => {
    // Bodyweight 0.1 kg: major every 10 (1.0 kg), mid every 5 (0.5 kg)
    expect(getVernierTickKind(0, 10, 5)).toBe('major');
    expect(getVernierTickKind(5, 10, 5)).toBe('mid');
    expect(getVernierTickKind(3, 10, 5)).toBe('minor');
    expect(getVernierTickKind(20, 10, 5)).toBe('major');

    // Duration 1 min: major every 5 (5 min), no mid
    expect(getVernierTickKind(0, 5)).toBe('major');
    expect(getVernierTickKind(5, 5)).toBe('major');
    expect(getVernierTickKind(2, 5)).toBe('minor');
  });
});

describe('HAKI 2026 Preferences Store & .haki v1 Safe Defaults', () => {
  it('defaults barWeightKg to 20 and availablePlatesKg to standard metric set', () => {
    const state = usePreferencesStore.getState();
    expect(state.barWeightKg).toBe(DEFAULT_BAR_WEIGHT_KG);
    expect(state.barWeightKg).toBe(20);
    expect(state.availablePlatesKg).toEqual(STANDARD_METRIC_PLATES_KG);
    expect(state.availablePlatesKg).toEqual([20, 15, 10, 5, 2.5, 1.25]);
  });

  it('falls back safely when hydrating legacy .haki v1 profiles missing or invalid bar/plate config', () => {
    const store = usePreferencesStore.getState();

    // Update to custom values first
    store.setBarWeightKg(15);
    store.setAvailablePlatesKg([25, 20, 10, 5]);
    expect(usePreferencesStore.getState().barWeightKg).toBe(15);
    expect(usePreferencesStore.getState().availablePlatesKg).toEqual([25, 20, 10, 5]);

    // Legacy v1 restore omits barWeightKg and availablePlatesKg -> restores safe defaults
    store.hydrateFromProfile({
      unit: 'kg',
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      defaultRestSeconds: 90,
      autoStartRest: true,
      hapticsEnabled: true,
      soundEnabled: false,
    });
    expect(usePreferencesStore.getState().barWeightKg).toBe(20);
    expect(usePreferencesStore.getState().availablePlatesKg).toEqual([20, 15, 10, 5, 2.5, 1.25]);

    // Invalid inputs also sanitize safely
    store.setBarWeightKg(-10);
    store.setAvailablePlatesKg([]);
    expect(usePreferencesStore.getState().barWeightKg).toBe(20);
    expect(usePreferencesStore.getState().availablePlatesKg).toEqual([20, 15, 10, 5, 2.5, 1.25]);
  });
});
