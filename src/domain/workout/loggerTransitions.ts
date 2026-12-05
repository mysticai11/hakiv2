/**
 * Pure Active Workout Logger Focus & Collapse State Transitions (`src/domain/workout/loggerTransitions.ts`).
 *
 * Enforces deterministic HAKI 2026 Auto-Advance Discipline:
 * - Logging any unlogged set advances focus to the next unlogged set in the same exercise.
 * - Logging the final working set collapses the completed exercise (`Done`) and advances focus
 *   to the next unlogged exercise's first unlogged set (or dismisses the keypad if all sets are complete).
 * - Reopening an active session initializes already-completed exercises as collapsed.
 */

import type { WorkoutExercise } from '../types';

export type LoggerAdvanceTransition =
  | {
      readonly action: 'focus_set';
      readonly exerciseIndex: number;
      readonly setIndex: number;
      readonly collapsedExerciseId?: string;
    }
  | {
      readonly action: 'dismiss_keypad';
      readonly collapsedExerciseId?: string;
    };

export function isExerciseCompleted(exercise: WorkoutExercise): boolean {
  const workingSets = exercise.sets.filter((s) => s.setType !== 'warmup');
  if (workingSets.length === 0) return false;
  return workingSets.every((s) => s.isCompleted);
}

/**
 * Computes the IDs of exercises that should initialize collapsed when opening an active workout.
 */
export function getInitialCollapsedExerciseIds(
  exercises: readonly WorkoutExercise[]
): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const ex of exercises) {
    if (isExerciseCompleted(ex)) {
      map[ex.id] = true;
    }
  }
  return map;
}

/**
 * Deterministically computes the next focus target after logging a set at
 * `(loggedExerciseIndex, loggedSetIndex)`.
 */
export function findNextAutoAdvanceTarget(
  exercises: readonly WorkoutExercise[],
  loggedExerciseIndex: number,
  loggedSetIndex: number
): LoggerAdvanceTransition {
  const currentExercise = exercises[loggedExerciseIndex];
  if (!currentExercise) {
    return { action: 'dismiss_keypad' };
  }

  // 1. Next unlogged set AFTER loggedSetIndex in the same exercise
  const nextInSameAfter = currentExercise.sets.findIndex(
    (s, idx) => idx > loggedSetIndex && !s.isCompleted
  );
  if (nextInSameAfter >= 0) {
    return {
      action: 'focus_set',
      exerciseIndex: loggedExerciseIndex,
      setIndex: nextInSameAfter,
    };
  }

  // 2. Any earlier unlogged working set in the same exercise (in case user jumped ahead)
  const earlierUnloggedInSame = currentExercise.sets.findIndex(
    (s, idx) => idx < loggedSetIndex && s.setType !== 'warmup' && !s.isCompleted
  );
  if (earlierUnloggedInSame >= 0) {
    return {
      action: 'focus_set',
      exerciseIndex: loggedExerciseIndex,
      setIndex: earlierUnloggedInSame,
    };
  }

  // Current exercise's working sets are all complete -> mark for collapse
  const completedId = isExerciseCompleted(currentExercise)
    ? currentExercise.id
    : undefined;

  // 3. Scan subsequent exercises (then wrap around) for the next unlogged set
  for (let offset = 1; offset < exercises.length; offset += 1) {
    const candidateExIdx = (loggedExerciseIndex + offset) % exercises.length;
    const candidateEx = exercises[candidateExIdx];
    if (!candidateEx) continue;

    const firstUnloggedWorkingIdx = candidateEx.sets.findIndex(
      (s) => s.setType !== 'warmup' && !s.isCompleted
    );
    const firstUnloggedAnyIdx =
      firstUnloggedWorkingIdx >= 0
        ? firstUnloggedWorkingIdx
        : candidateEx.sets.findIndex((s) => !s.isCompleted);

    if (firstUnloggedAnyIdx >= 0) {
      return {
        action: 'focus_set',
        exerciseIndex: candidateExIdx,
        setIndex: firstUnloggedAnyIdx,
        collapsedExerciseId: completedId,
      };
    }
  }

  // 4. Every set in the session is logged -> collapse completed exercise & dismiss keypad
  return {
    action: 'dismiss_keypad',
    collapsedExerciseId: completedId,
  };
}
