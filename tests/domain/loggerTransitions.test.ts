import { describe, expect, it } from 'vitest';
import {
  deriveLoggerExerciseViewState,
  findNextAutoAdvanceTarget,
  findNextIncompleteExercise,
  isExerciseCompleted,
  type LoggerExerciseLike,
} from '../../src/domain/workout/loggerTransitions';

function makeEx(
  id: string,
  name: string,
  sets: Array<{ id: string; isCompleted: boolean; setType?: 'working' | 'warmup' }>
): LoggerExerciseLike {
  return {
    id,
    name,
    sets: sets.map((s) => ({
      id: s.id,
      isCompleted: s.isCompleted,
      setType: s.setType ?? 'working',
    })),
  };
}

describe('Logger Transitions & Single-Source View State (A2, A4)', () => {
  it('advances strictly within the same exercise while unlogged working sets remain', () => {
    const exercises = [
      makeEx('ex1', 'Leg Press', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: false },
        { id: 's3', isCompleted: false },
      ]),
      makeEx('ex2', 'Lat Pulldown', [{ id: 's4', isCompleted: false }]),
    ];

    expect(findNextAutoAdvanceTarget(exercises, 0, 0)).toEqual({
      action: 'focus_set',
      exerciseIndex: 0,
      setIndex: 1,
    });
  });

  it('loops back to an earlier unlogged working set within the same exercise if user skipped ahead', () => {
    const exercises = [
      makeEx('ex1', 'Leg Press', [
        { id: 's1', isCompleted: false },
        { id: 's2', isCompleted: true },
      ]),
      makeEx('ex2', 'Lat Pulldown', [{ id: 's3', isCompleted: false }]),
    ];

    expect(findNextAutoAdvanceTarget(exercises, 0, 1)).toEqual({
      action: 'focus_set',
      exerciseIndex: 0,
      setIndex: 0,
    });
  });

  it('never jumps across exercises on final working set completion (returns exercise_complete)', () => {
    const exercises = [
      makeEx('ex1', 'Leg Press', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: true },
      ]),
      makeEx('ex2', 'Lat Pulldown', [
        { id: 's3', isCompleted: true, setType: 'warmup' },
        { id: 's4', isCompleted: false, setType: 'working' },
      ]),
    ];

    const result = findNextAutoAdvanceTarget(exercises, 0, 1);
    expect(result).toEqual({
      action: 'exercise_complete',
      exerciseIndex: 0,
      collapsedExerciseId: 'ex1',
      nextExerciseIndex: 1,
      nextExerciseId: 'ex2',
      nextExerciseName: 'Lat Pulldown',
      nextSetIndex: 1,
    });
  });

  it('wraps around when finding next incomplete exercise from the last exercise', () => {
    const exercises = [
      makeEx('ex1', 'Bench Press', [{ id: 's1', isCompleted: false }]),
      makeEx('ex2', 'Row', [{ id: 's2', isCompleted: true }]),
    ];
    expect(findNextIncompleteExercise(exercises, 1)).toEqual({
      exerciseIndex: 0,
      exerciseId: 'ex1',
      exerciseName: 'Bench Press',
      setIndex: 0,
    });
  });

  it('derives single-source pill, completion, and primary CTA state strictly from focusedExercise.sets[] (A4)', () => {
    const exercises = [
      makeEx('ex1', 'Bench Press', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: false },
        { id: 's3', isCompleted: false },
      ]),
      makeEx('ex2', 'Row', [{ id: 's4', isCompleted: false }]),
    ];

    const mid = deriveLoggerExerciseViewState(exercises, 0, 1);
    expect(mid).not.toBeNull();
    expect(mid?.activeSetOrdinal).toBe(2);
    expect(mid?.completedWorkingSetsCount).toBe(1);
    expect(mid?.totalWorkingSetsCount).toBe(3);
    expect(mid?.allWorkingSetsComplete).toBe(false);
    expect(mid?.primaryCtaLabel).toBe('Log Set 2');
    expect(mid?.nextExerciseTarget?.exerciseName).toBe('Row');

    const completedExercises = [
      makeEx('ex1', 'Bench Press', [
        { id: 's1', isCompleted: true },
        { id: 's2', isCompleted: true },
      ]),
      makeEx('ex2', 'Row', [{ id: 's4', isCompleted: false }]),
    ];
    const done = deriveLoggerExerciseViewState(completedExercises, 0, 1);
    expect(done?.allWorkingSetsComplete).toBe(true);
    expect(done?.primaryCtaLabel).toBe('Update Set 2');
    expect(done?.nextExerciseTarget?.exerciseId).toBe('ex2');
    expect(isExerciseCompleted(completedExercises[0]!)).toBe(true);
  });
});
