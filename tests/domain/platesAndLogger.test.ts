import { describe, expect, it } from 'vitest';
import {
  computeBarbellPlates,
  isBarbellExercise,
} from '../../src/domain/plates';
import { formatVolume, unitToKg } from '../../src/domain/formatters';
import {
  findNextAutoAdvanceTarget,
  getInitialCollapsedExerciseIds,
} from '../../src/domain/workout/loggerTransitions';
import type { WorkoutExercise } from '../../src/domain/types';
import {
  applyKeypadCopyPrev,
  createKeypadDraft,
} from '../../src/ui/keypad/keypadLogic';

function makeExercise(
  id: string,
  sets: Array<{ id: string; isCompleted: boolean; setType?: 'working' | 'warmup' }>
): WorkoutExercise {
  return {
    id,
    exerciseId: id,
    name: id,
    primaryMuscle: 'chest',
    sets: sets.map((s, idx) => ({
      id: s.id,
      setNumber: idx + 1,
      weightKg: 60,
      reps: 8,
      setType: s.setType ?? 'working',
      isCompleted: s.isCompleted,
    })),
  };
}

describe('Pure Barbell Plate Calculator (Integer Quarter-Kg Engine)', () => {
  it('computes exact per-side plates for 62.5 kg on a 20 kg bar', () => {
    const res = computeBarbellPlates(62.5);
    expect(res.isExact).toBe(true);
    expect(res.isBarOnly).toBe(false);
    expect(res.loadableWeightKg).toBe(62.5);
    expect(res.perSideWeightKg).toBe(21.25);
    expect(res.perSide).toEqual([
      { weightKg: 20, count: 1 },
      { weightKg: 1.25, count: 1 },
    ]);
  });

  it('handles 20 kg bar-only load cleanly', () => {
    const res = computeBarbellPlates(20);
    expect(res.isBarOnly).toBe(true);
    expect(res.isExact).toBe(true);
    expect(res.perSide).toEqual([]);
    expect(res.sleeveDisks).toEqual([]);
  });

  it('handles micro-load 22.5 kg (1.25 kg per side) with zero floating-point drift', () => {
    const res = computeBarbellPlates(22.5);
    expect(res.isExact).toBe(true);
    expect(res.perSide).toEqual([{ weightKg: 1.25, count: 1 }]);
  });

  it('reports nearest loadable weight and remainder on unachievable loads (61 kg)', () => {
    const res = computeBarbellPlates(61);
    expect(res.isExact).toBe(false);
    expect(res.loadableWeightKg).toBe(60);
    expect(res.remainderKg).toBe(1);
    expect(res.perSide).toEqual([{ weightKg: 20, count: 1 }]);
  });

  it('flags only newly added plates vs prevWeightKg for 400ms Ember flash', () => {
    const res = computeBarbellPlates(62.5, { prevWeightKg: 60 });
    expect(res.hasChangesFromPrev).toBe(true);
    expect(res.sleeveDisks).toEqual([
      { weightKg: 20, isChanged: false },
      { weightKg: 1.25, isChanged: true },
    ]);
  });

  it('uses pound bars and pound plate inventory in lb mode without changing the displayed load', () => {
    const oneThirtyFive = computeBarbellPlates(unitToKg(135, 'lb'), { unit: 'lb' });
    expect(oneThirtyFive.unit).toBe('lb');
    expect(oneThirtyFive.displayBarWeight).toBe(45);
    expect(oneThirtyFive.displayLoadableWeight).toBe(135);
    expect(oneThirtyFive.displayPerSide).toEqual([{ weight: 45, count: 1 }]);
    expect(oneThirtyFive.isExact).toBe(true);

    const oneSixty = computeBarbellPlates(unitToKg(160, 'lb'), { unit: 'lb' });
    expect(oneSixty.displayPerSide).toEqual([
      { weight: 45, count: 1 },
      { weight: 10, count: 1 },
      { weight: 2.5, count: 1 },
    ]);

    const fractional = computeBarbellPlates(unitToKg(121.25, 'lb'), { unit: 'lb' });
    expect(fractional.displayTargetWeight).toBe(121.25);
    expect(fractional.displayBarWeight).toBe(45);
  });

  it('detects barbell lifts and hides plate strip on machines, cables, dumbbells, and bodyweight', () => {
    expect(isBarbellExercise('barbell', 'Flat Barbell Bench Press')).toBe(true);
    expect(isBarbellExercise('machine', 'Seated Chest Press Machine')).toBe(false);
    expect(isBarbellExercise('dumbbell', 'Flat Dumbbell Press')).toBe(false);
    expect(isBarbellExercise('cable', 'Lat Pulldown')).toBe(false);
    expect(isBarbellExercise('bodyweight', 'Pull-Ups')).toBe(false);
  });
});

describe('Active Workout Logger Auto-Advance & Collapse Transitions', () => {
  it('formats kg and lb workout volume with exactly one unit label', () => {
    expect(formatVolume(0, 'kg')).toBe('0 kg VOL');
    expect(formatVolume(0, 'lb')).toBe('0 lb VOL');
  });

  it('advances focus to the next unlogged set within the same exercise', () => {
    const exercises = [
      makeExercise('ex1', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: false },
        { id: 's3', isCompleted: false },
      ]),
      makeExercise('ex2', [{ id: 's4', isCompleted: false }]),
    ];

    expect(findNextAutoAdvanceTarget(exercises, 0, 0)).toEqual({
      action: 'focus_set',
      exerciseIndex: 0,
      setIndex: 1,
    });
  });

  it('collapses completed exercise and advances to next unlogged exercise first set', () => {
    const exercises = [
      makeExercise('ex1', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: true },
      ]),
      makeExercise('ex2', [
        { id: 's3', isCompleted: false },
        { id: 's4', isCompleted: false },
      ]),
    ];

    expect(findNextAutoAdvanceTarget(exercises, 0, 1)).toEqual({
      action: 'focus_set',
      exerciseIndex: 1,
      setIndex: 0,
      collapsedExerciseId: 'ex1',
    });
  });

  it('collapses final completed exercise and dismisses keypad when all sets are done', () => {
    const exercises = [
      makeExercise('ex1', [{ id: 's1', isCompleted: true }]),
      makeExercise('ex2', [{ id: 's2', isCompleted: true }]),
    ];

    expect(findNextAutoAdvanceTarget(exercises, 1, 0)).toEqual({
      action: 'dismiss_keypad',
      collapsedExerciseId: 'ex2',
    });
  });

  it('initializes already-completed exercises as collapsed on reopen', () => {
    const exercises = [
      makeExercise('ex1', [{ id: 's1', isCompleted: true }]),
      makeExercise('ex2', [
        { id: 's2', isCompleted: true },
        { id: 's3', isCompleted: false },
      ]),
    ];
    expect(getInitialCollapsedExerciseIds(exercises)).toEqual({ ex1: true });
  });

  it('Copy Prev populates weight and reps into keypad draft without losing precision', () => {
    const draft = createKeypadDraft({
      exerciseIndex: 0,
      setIndex: 1,
      field: 'reps',
      weightKg: null,
      reps: 0,
      isBodyweight: false,
      unit: 'kg',
      rir: null,
    });
    const copied = applyKeypadCopyPrev(draft, 61.25, 9, 'kg');
    expect(copied.weightText).toBe('61.25');
    expect(copied.repsText).toBe('9');
  });
});
