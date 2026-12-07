import { describe, expect, it } from 'vitest';
import { isAutoAcceptable, matchExercise } from '../../../src/domain/matching';
import { EXERCISE_CATALOG } from '../../../src/domain/exercises/catalog';

describe('exerciseMatcher', () => {
  it('exact id / name / alias resolve with top confidence', () => {
    expect(matchExercise('bench').best?.exerciseId).toBe('bench');
    expect(matchExercise('Flat Barbell Bench Press').status).toBe('exact');
    expect(matchExercise('OHP').best?.exerciseId).toBe('ohp');
    expect(matchExercise('RDL').best?.exerciseId).toBe('rdl');
    expect(matchExercise('Bench Press (Dumbbell)').best?.exerciseId).toBe('flat_db_press');
  });

  it('maps shorthand and plurals', () => {
    expect(matchExercise('db incline press').best?.exerciseId).toBe('incline_db_press');
    expect(matchExercise('lateral raises').best?.exerciseId).toBe('lateral_raise_db');
    expect(matchExercise('tricep pushdowns').best?.exerciseId).toBe('triceps_pushdown');
    expect(matchExercise('pull ups').best?.exerciseId).toBe('pull_ups');
  });

  it('tolerates typos but reports reduced confidence', () => {
    const r = matchExercise('barbel benchpress');
    expect(r.best).not.toBeNull();
    expect(r.best!.confidence).toBeLessThan(0.97);
  });

  it('keeps qualifier-contradicting candidates behind the right one', () => {
    const cable = matchExercise('cable lateral raise');
    expect(cable.best?.exerciseId).toBe('cable_lateral');
    const db = matchExercise('dumbbell lateral raise');
    expect(db.best?.exerciseId).toBe('lateral_raise_db');
  });

  it('returns unmatched for nonsense and never auto-accepts it', () => {
    const r = matchExercise('zzqx flibber');
    expect(r.status).toBe('unmatched');
    expect(isAutoAcceptable(r)).toBe(false);
  });

  it('supports custom exercises and their aliases', () => {
    const custom = [
      {
        id: 'custom_zercher',
        name: 'Zercher Squat',
        primaryMuscle: 'quads' as const,
        movementPattern: 'squat',
        equipment: 'barbell' as const,
        swapGroup: 'squat',
        sets: 3,
        reps: '5-8',
        rest: 120,
        cue: '',
        aliases: ['zercher'],
        isCustom: true,
      },
    ];
    expect(matchExercise('zercher', { customExercises: custom }).best?.exerciseId).toBe('custom_zercher');
  });

  it('every catalog exercise resolves to itself by name', () => {
    for (const ex of EXERCISE_CATALOG) {
      const r = matchExercise(ex.name);
      expect(r.best?.exerciseId, ex.name).toBe(ex.id);
    }
  });
});
