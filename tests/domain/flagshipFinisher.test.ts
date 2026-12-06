import { describe, expect, it } from 'vitest';
import { getExerciseById } from '../../src/domain/exercises/catalog';
import { getReadinessBand } from '../../src/domain/fatigue';
import { formatSessionCount } from '../../src/domain/formatters';
import { buildMonthlyRecapModel, buildWorkoutPosterModel } from '../../src/domain/posters';
import {
  addLiftToProgramDay,
  addProgramDay,
  createProgramFromPreset,
  deleteProgramDay,
  detectSplitPresetId,
  duplicateProgramDay,
  removeLiftFromProgramDay,
  renameProgramDay,
  reorderLiftInProgramDay,
  reorderProgramDay,
  SPLIT_PRESETS,
  toggleDayWeekday,
  updateLiftInProgramDay,
} from '../../src/domain/program';
import type { ActiveSession, WorkoutExercise, WorkoutRecord } from '../../src/domain/types';
import { computePostSetAutoJump } from '../../src/domain/workout';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { getThemeTokens } from '../../src/theme/tokens';

function makeExercise(
  id: string,
  completedFlags: readonly boolean[]
): WorkoutExercise {
  return {
    id,
    exerciseId: 'barbell_bench_press',
    name: `Exercise ${id}`,
    primaryMuscle: 'chest',
    secondaryMuscle: 'triceps',
    equipment: 'barbell',
    bodyweight: false,
    restSeconds: 120,
    sets: completedFlags.map((isCompleted, idx) => ({
      id: `${id}_s${idx}`,
      setNumber: idx + 1,
      setType: 'working',
      weightKg: 80,
      reps: 8,
      rir: 2,
      isCompleted,
      isPR: false,
    })),
  };
}

describe('Multi-Split Preset Catalog & Full Split Studio CRUD', () => {
  it('verifies all 6 split presets reference valid catalog exercises and valid schedules', () => {
    expect(SPLIT_PRESETS).toHaveLength(6);

    for (const preset of SPLIT_PRESETS) {
      const program = createProgramFromPreset(preset.id, '2026-04-01');
      expect(program.days.length).toBeGreaterThanOrEqual(1);
      expect(detectSplitPresetId(program)).toBe(preset.id);

      const dayIds = new Set(program.days.map((d) => d.id));
      for (const day of program.days) {
        expect(day.title.trim().length).toBeGreaterThan(0);
        for (const lift of day.lifts) {
          const def = getExerciseById(lift.exerciseId);
          expect(def).not.toBeNull();
          expect(lift.sets).toBeGreaterThanOrEqual(1);
          expect(lift.repMax).toBeGreaterThanOrEqual(lift.repMin);
        }
      }

      for (const slot of Object.values(program.weekSchedule)) {
        if (slot.dayId) {
          expect(dayIds.has(slot.dayId)).toBe(true);
        }
      }
    }
  });

  it('supports adding, renaming, duplicating, reordering, weekday toggling, and deleting days', () => {
    let prog = createProgramFromPreset('fullbody_3d', '2026-04-01');
    const initialCount = prog.days.length;

    const addedRes = addProgramDay(prog, 'Arms & Core');
    prog = addedRes.program;
    expect(prog.days).toHaveLength(initialCount + 1);
    const added = prog.days.find((d) => d.id === addedRes.newDayId)!;
    expect(added.title).toBe('Arms & Core');

    prog = renameProgramDay(prog, added.id, 'Accessories');
    expect(prog.days.find((d) => d.id === added.id)?.title).toBe('Accessories');

    prog = toggleDayWeekday(prog, added.id, '6');
    expect(prog.weekSchedule['6']?.dayId).toBe(added.id);
    prog = toggleDayWeekday(prog, added.id, '6');
    expect(prog.weekSchedule['6']?.rest).toBe(true);

    prog = reorderProgramDay(prog, added.id, -1);
    expect(prog.days[prog.days.length - 2]?.id).toBe(added.id);

    const dupRes = duplicateProgramDay(prog, added.id);
    expect(dupRes).not.toBeNull();
    prog = dupRes!.program;
    expect(prog.days).toHaveLength(initialCount + 2);

    prog = deleteProgramDay(prog, added.id);
    expect(prog.days.find((d) => d.id === added.id)).toBeUndefined();
  });

  it('supports adding, updating, reordering, and removing lifts within a day', () => {
    let prog = createProgramFromPreset('custom', '2026-04-01');
    const added = addProgramDay(prog, 'Lift Lab');
    prog = added.program;
    const dayId = added.newDayId;
    const getDay = () => prog.days.find((d) => d.id === dayId)!;

    prog = addLiftToProgramDay(prog, dayId, 'bench');
    prog = addLiftToProgramDay(prog, dayId, 'back_squat');
    expect(getDay().lifts.map((l) => l.exerciseId)).toEqual([
      'bench',
      'back_squat',
    ]);

    prog = updateLiftInProgramDay(prog, dayId, 0, {
      sets: 5,
      repMin: 3,
      repMax: 5,
      targetRir: 1,
      restSec: 180,
    });
    expect(getDay().lifts[0]).toMatchObject({
      sets: 5,
      repMin: 3,
      repMax: 5,
      targetRir: 1,
      restSec: 180,
    });

    prog = reorderLiftInProgramDay(prog, dayId, 1, -1);
    expect(getDay().lifts[0]?.exerciseId).toBe('back_squat');

    prog = removeLiftFromProgramDay(prog, dayId, 0);
    expect(getDay().lifts).toHaveLength(1);
    expect(getDay().lifts[0]?.exerciseId).toBe('bench');
  });
});

describe('Active Logger Auto-Jump Logic', () => {
  it('focuses the next unlogged working set within the same exercise', () => {
    const exercises = [makeExercise('e1', [true, false, false]), makeExercise('e2', [false, false])];
    const result = computePostSetAutoJump({
      exercises,
      exerciseIndex: 0,
      completedSetIndex: 0,
      autoAdvanceEnabled: true,
    });

    expect(result.kind).toBe('next_set');
    if (result.kind === 'next_set') {
      expect(result.exerciseIndex).toBe(0);
      expect(result.setIndex).toBe(1);
    }
  });

  it('auto-advances to the next incomplete exercise when the final set is logged', () => {
    const exercises = [makeExercise('e1', [true, true]), makeExercise('e2', [false, false])];
    const result = computePostSetAutoJump({
      exercises,
      exerciseIndex: 0,
      completedSetIndex: 1,
      autoAdvanceEnabled: true,
    });

    expect(result.kind).toBe('advance_exercise');
    if (result.kind === 'advance_exercise') {
      expect(result.completedExerciseIndex).toBe(0);
      expect(result.nextExerciseIndex).toBe(1);
    }
  });

  it('returns none when autoAdvanceEnabled is false or exercise was already completed', () => {
    const exercises = [makeExercise('e1', [true, true]), makeExercise('e2', [false, false])];
    const disabled = computePostSetAutoJump({
      exercises,
      exerciseIndex: 0,
      completedSetIndex: 1,
      autoAdvanceEnabled: false,
    });
    expect(disabled.kind).toBe('none');

    const reopened = computePostSetAutoJump({
      exercises,
      exerciseIndex: 0,
      completedSetIndex: 1,
      autoAdvanceEnabled: true,
      wasAlreadyCompletedBeforeLog: true,
    });
    expect(reopened.kind).toBe('none');
  });

  it('returns workout_complete when all working sets across the session are completed', () => {
    const exercises = [makeExercise('e1', [true, true]), makeExercise('e2', [true, true])];
    const result = computePostSetAutoJump({
      exercises,
      exerciseIndex: 1,
      completedSetIndex: 1,
      autoAdvanceEnabled: true,
    });

    expect(result.kind).toBe('workout_complete');
  });
});

describe('Share Poster Overhaul & Selfie Dark/Light Tokens', () => {
  const sampleWorkout: WorkoutRecord = {
    id: 'w_poster',
    dateKey: '2026-04-06',
    name: 'Upper Power & Hypertrophy',
    durationMinutes: 54,
    exercises: [
      makeExercise('e1', [true, true, true]),
      makeExercise('e2', [true, true, true]),
      makeExercise('e3', [true, true]),
      makeExercise('e4', [true, true]),
      makeExercise('e5', [true, true]),
      makeExercise('e6', [true, true]),
      makeExercise('e7', [true, true]),
    ],
  };

  it('builds 4:5 summary model with setsRepsSummary, lifts count, and all 7 exercises visible without overflow', () => {
    const model = buildWorkoutPosterModel({
      workout: sampleWorkout,
      unit: 'kg',
      aspect: '4:5',
      frameMode: 'full',
    });

    expect(model.totalLiftsCount).toBe(7);
    expect(model.rows).toHaveLength(7);
    expect(model.overflowCount).toBe(0);
    expect(model.overflowLabel).toBeNull();
    expect(model.rows[0]?.setsRepsSummary).toBe('3×8 · 80 kg');
  });

  it('shows up to 7 exercises cleanly in 9:16 selfie model and exposes Dark & Light posterSelfie tokens', () => {
    const model = buildWorkoutPosterModel({
      workout: sampleWorkout,
      unit: 'kg',
      aspect: '9:16',
      frameMode: 'full',
      hasBackgroundPhoto: true,
    });

    expect(model.rows).toHaveLength(7);
    expect(model.overflowCount).toBe(0);
    expect(model.overflowLabel).toBeNull();

    const darkSelfie = getThemeTokens('dark').color.posterSelfie;
    const lightSelfie = getThemeTokens('light').color.posterSelfie;
    expect(darkSelfie.cardBg).not.toBe(lightSelfie.cardBg);
    expect(darkSelfie.inkPrimary).not.toBe(lightSelfie.inkPrimary);
    expect(model.compactDurationLabel).toBe('54m');
    expect(model.stats[2]).toEqual({ label: 'TIME', value: '54m' });
  });

  it('standardizes Monthly Recap grid cells to clean numeric values matching Weekly Recap', () => {
    const monthly = buildMonthlyRecapModel({
      workouts: [sampleWorkout],
      monthPrefix: '2026-04',
      unit: 'kg',
    });
    expect(monthly.gridCells[0]).toEqual({ label: 'Sessions', value: '1' });
    expect(monthly.gridCells[1]).toEqual({ label: 'Working sets', value: '16' });
  });
});

describe('Surgical Bug-Kill Regressions: Readiness Band, Grammar & Log All Sets', () => {
  it('enforces one unified readiness band helper (<50 RECOVER, 50-79 STEADY, >=80 PUSH)', () => {
    expect(getReadinessBand(0)).toBe('RECOVER');
    expect(getReadinessBand(46)).toBe('RECOVER');
    expect(getReadinessBand(49)).toBe('RECOVER');
    expect(getReadinessBand(50)).toBe('STEADY');
    expect(getReadinessBand(79)).toBe('STEADY');
    expect(getReadinessBand(80)).toBe('PUSH');
    expect(getReadinessBand(100)).toBe('PUSH');
  });

  it('formats singular and plural session counts cleanly', () => {
    expect(formatSessionCount(0)).toBe('0 sessions');
    expect(formatSessionCount(1)).toBe('1 session');
    expect(formatSessionCount(2)).toBe('2 sessions');
  });

  it('logs all valid unlogged sets cleanly, skips blank rows, supports bodyweight, and handles invalid indexes', async () => {
    const nowMs = Date.parse('2026-12-06T12:00:00Z');
    const session: ActiveSession = {
      id: 'wk_bulk_test',
      profileId: 'default',
      name: 'Upper A',
      dateKey: '2026-12-06',
      programId: null,
      programDayId: null,
      isExtra: false,
      startedAtMs: nowMs - 600_000,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [
        {
          id: 'ex_weighted',
          exerciseId: 'bench',
          name: 'Bench Press',
          primaryMuscle: 'chest',
          equipment: 'barbell',
          bodyweight: false,
          sets: [
            { id: 's1', setNumber: 1, setType: 'working', weightKg: 80, reps: 8, isCompleted: true, completedAtMs: nowMs - 60_000 },
            { id: 's2', setNumber: 2, setType: 'working', weightKg: 80, reps: 8, isCompleted: false },
            { id: 's3', setNumber: 3, setType: 'working', weightKg: null, reps: 8, isCompleted: false },
            { id: 's4', setNumber: 4, setType: 'working', weightKg: 80, reps: 0, isCompleted: false },
          ],
        },
        {
          id: 'ex_bw',
          exerciseId: 'pullup',
          name: 'Pull-Up',
          primaryMuscle: 'back',
          equipment: 'bodyweight',
          bodyweight: true,
          sets: [
            { id: 'b1', setNumber: 1, setType: 'working', weightKg: null, reps: 10, isCompleted: false },
            { id: 'b2', setNumber: 2, setType: 'working', weightKg: null, reps: 9, isCompleted: false },
          ],
        },
      ],
    };

    useActiveSessionStore.setState({ activeSession: session });

    // Weighted exercise: logs only valid unlogged s2, skips blank s3 & 0-rep s4, preserves s1
    const res1 = await useActiveSessionStore.getState().logAllExerciseSets(0, nowMs);
    expect(res1).toEqual({ loggedCount: 1, skippedCount: 2, exerciseCompleted: false });
    const afterWeighted = useActiveSessionStore.getState().activeSession!.exercises[0]!;
    expect(afterWeighted.sets.map((s) => s.isCompleted)).toEqual([true, true, false, false]);
    expect(afterWeighted.sets[0]?.completedAtMs).toBe(nowMs - 60_000);

    // Calling again when only invalid sets remain is a clean no-op
    const resNoop = await useActiveSessionStore.getState().logAllExerciseSets(0, nowMs + 1000);
    expect(resNoop).toEqual({ loggedCount: 0, skippedCount: 2, exerciseCompleted: false });

    // Bodyweight exercise: allows weightKg: null with reps > 0 and completes the exercise
    const resBw = await useActiveSessionStore.getState().logAllExerciseSets(1, nowMs + 2000);
    expect(resBw).toEqual({ loggedCount: 2, skippedCount: 0, exerciseCompleted: true });
    expect(
      useActiveSessionStore.getState().activeSession!.exercises[1]!.sets.every((s) => s.isCompleted)
    ).toBe(true);

    // Out-of-bounds index returns clean zero result without throwing
    const resOob = await useActiveSessionStore.getState().logAllExerciseSets(99, nowMs + 3000);
    expect(resOob).toEqual({ loggedCount: 0, skippedCount: 0, exerciseCompleted: false });

    useActiveSessionStore.setState({ activeSession: null });
  });
});
