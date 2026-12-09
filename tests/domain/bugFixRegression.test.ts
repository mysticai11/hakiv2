import { describe, expect, it } from 'vitest';
import {
  defaultLoad,
  stepBodyweightInDisplayUnit,
  stepLoadInDisplayUnit,
} from '../../src/domain/core/load';
import {
  formatBodyweightNumber,
  formatWeekRange,
  plural,
  unitToKg,
} from '../../src/domain/formatters';
import { createFullBody3DayProgram } from '../../src/domain/program';
import { evaluateExerciseProgression, readiness } from '../../src/domain';
import { createActiveSessionFromProgramDay } from '../../src/domain/workout';
import type { WorkoutRecord } from '../../src/domain/types';

describe('UI/UX & Math Fix List Regression Invariants', () => {
  it('B15: steps 220 lb + 5 lb cleanly to exact 225 lb without overshoot to 226/230', () => {
    const startKg = unitToKg(220, 'lb');
    const stepKg = unitToKg(5, 'lb');
    const up = stepLoadInDisplayUnit({
      currentKg: startKg,
      direction: 1,
      stepKg,
      unit: 'lb',
    });
    expect(Math.round(up.nextKg * 2.2046226218)).toBe(225);
    expect(up.clamped).toBe(false);

    const zeroDown = stepLoadInDisplayUnit({
      currentKg: 0,
      direction: -1,
      stepKg,
      unit: 'lb',
    });
    expect(zeroDown.nextKg).toBe(0);
    expect(zeroDown.clamped).toBe(true);
  });

  it('B14 + B15: formats body weight to 1 decimal and steps cleanly in lb and kg', () => {
    expect(formatBodyweightNumber(72.0, 'kg')).toBe('72.0');
    const startLbKg = unitToKg(180, 'lb');
    const stepped = stepBodyweightInDisplayUnit({
      currentKg: startLbKg,
      direction: 1,
      unit: 'lb',
    });
    expect(formatBodyweightNumber(stepped.nextKg, 'lb')).toBe('180.2');
  });

  it('B6: defaultLoad keeps weighted lifts null until entered and uses 0 only for bodyweight lifts', () => {
    expect(defaultLoad({ bodyweight: false }, null)).toBeNull();
    expect(defaultLoad({ bodyweight: true }, null)).toBe(0);
    expect(defaultLoad({ bodyweight: false }, { weightKg: 80 })).toBe(80);

    const program = createFullBody3DayProgram('2026-12-01');
    const session = createActiveSessionFromProgramDay({
      sessionId: 'sess-b6',
      profileId: 'default',
      dateKey: '2026-12-08',
      nowMs: 1700000000000,
      program,
      day: program.days[0]!,
      workouts: [],
    });
    for (const ex of session.exercises) {
      if (!ex.bodyweight) {
        expect(ex.sets[0]?.weightKg).toBeNull();
      }
    }
  });

  it('B7: plural handles singular and plural grammar cleanly across 0, 1, and >1', () => {
    expect(plural(0, 'set')).toBe('0\u00A0sets');
    expect(plural(1, 'set')).toBe('1\u00A0set');
    expect(plural(2, 'set')).toBe('2\u00A0sets');
    expect(plural(1, 'session')).toBe('1\u00A0session');
    expect(formatWeekRange('2026-12-07', '2026-12-13')).toContain('Dec');
  });

  it('B8: counting non-rest scheduled slots accurately reflects workout days rather than 7', () => {
    const program = createFullBody3DayProgram('2026-12-01');
    const activeDayCount = Object.values(program.weekSchedule).filter(
      (slot) => slot && !slot.rest && Boolean(slot.dayId)
    ).length;
    expect(activeDayCount).toBe(3);
  });

  it('B5: progression uses RIR-only steady adjustment for unified target and coaching summary', () => {
    const workouts: WorkoutRecord[] = [
      {
        id: 'w1',
        profileId: 'default',
        dateKey: '2026-12-05',
        name: 'Full Body A',
        durationMinutes: 45,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest',
            equipment: 'barbell',
            sets: [
              { id: 's1', setNumber: 1, weightKg: 80, reps: 10, setType: 'working', isCompleted: true, rir: 2 },
              { id: 's2', setNumber: 2, weightKg: 80, reps: 10, setType: 'working', isCompleted: true, rir: 2 },
              { id: 's3', setNumber: 3, weightKg: 80, reps: 10, setType: 'working', isCompleted: true, rir: 2 },
            ],
          },
        ],
      },
    ];
    const base = evaluateExerciseProgression({
      exercise: workouts[0]!.exercises[0]!,
      workouts,
      unit: 'kg',
      targetRir: 2,
    });
    const adjusted = readiness.applyReadinessToStrategyPrescription({
      basePrescription: base,
      band: 'STEADY',
      stepKg: 2.5,
      unit: 'kg',
      isBodyweight: false,
    });
    expect(adjusted.targetKg).toBe(base.targetKg);
    expect(adjusted.targetReps).toBe(base.targetReps);
    expect(adjusted.summaryText).not.toContain('·');
  });
});
