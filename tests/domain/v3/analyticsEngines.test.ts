import { describe, expect, it } from 'vitest';
import { buildLiftDossier, detectLiftPlateau, evaluateStrengthStandard } from '../../../src/domain/dossier';
import { computeBodyTrend } from '../../../src/domain/bodyTrend';
import { applyDraftEdit, diffSimulations, draftFromRollingPattern, simulateSplit } from '../../../src/domain/splitSimulator';
import { addDaysToDateKey } from '../../../src/domain/core/dateKey';
import type { WeightEntry, WorkoutRecord } from '../../../src/domain/types';

function benchWorkout(dateKey: string, kg: number, reps: number, rir: number | null = null): WorkoutRecord {
  return {
    id: 'w_' + dateKey, dateKey, name: 'Push', durationMinutes: 60,
    exercises: [{
      id: 'e_' + dateKey, exerciseId: 'bench', name: 'Bench Press',
      sets: [
        { id: 's1' + dateKey, setNumber: 1, weightKg: kg, reps, setType: 'working', isCompleted: true, rir },
        { id: 's2' + dateKey, setNumber: 2, weightKg: kg - 10, reps: reps + 2, setType: 'working', isCompleted: true, rir },
      ],
    }],
  };
}

describe('dossier', () => {
  const workouts = [
    benchWorkout('2026-08-01', 80, 8), benchWorkout('2026-08-15', 82.5, 8), benchWorkout('2026-09-01', 85, 8),
    benchWorkout('2026-09-15', 85, 8), benchWorkout('2026-10-01', 85, 8), benchWorkout('2026-10-15', 85, 7),
  ];
  it('builds curve, matrix, standards and plateau', () => {
    const d = buildLiftDossier({ workouts, exerciseId: 'bench', nowDateKey: '2026-10-20', bodyweightKg: 80, sex: 'male' });
    expect(d.sessionCount).toBe(6);
    expect(d.curve[0]!.isPR).toBe(true);
    expect(d.currentE1rmKg).toBeCloseTo(85 * (1 + 8 / 30), 1);
    expect(d.repMaxMatrix.map((c) => c.reps)).toEqual([1, 3, 5, 8, 10, 12]);
    expect(d.repMaxMatrix[3]!.actualBest?.weightKg).toBe(85);
    expect(d.standards?.level).toBeDefined();
    expect(d.plateau.status).toBe('plateau');
  });
  it('filters by range and uses RIR when present', () => {
    const d1m = buildLiftDossier({ workouts, exerciseId: 'bench', nowDateKey: '2026-10-20', range: '1M' });
    expect(d1m.curve.length).toBe(2);
    const withRir = buildLiftDossier({ workouts: [benchWorkout('2026-10-01', 100, 5, 2)], exerciseId: 'bench', nowDateKey: '2026-10-02' });
    expect(withRir.currentE1rmKg).toBeCloseTo(100 * (1 + 7 / 30), 1);
  });
  it('plateau needs enough history and tolerates noise', () => {
    expect(detectLiftPlateau([{ dateKey: 'a', e1rmKg: 1 }], '2026-10-20').status).toBe('insufficient_data');
    const rising = [100, 102, 104, 106, 108].map((e, i) => ({ dateKey: '2026-09-0' + String(i + 1), e1rmKg: e }));
    expect(detectLiftPlateau(rising, '2026-10-20').status).toBe('progressing');
  });
  it('standards produce level + next target', () => {
    const r = evaluateStrengthStandard({ exerciseId: 'back_squat', e1rmKg: 100, bodyweightKg: 80, sex: 'male' })!;
    expect(r.level).toBe('novice');
    expect(r.nextLevel).toBe('intermediate');
    expect(r.nextTargetKg).toBe(120);
    expect(evaluateStrengthStandard({ exerciseId: 'plank', e1rmKg: 10, bodyweightKg: 80 })).toBeNull();
  });
});

function weights(start: string, days: number, from: number, perDay: number, noise = 0.3): WeightEntry[] {
  return Array.from({ length: days }, (_, i) => ({
    id: 'w' + String(i), dateKey: addDaysToDateKey(start, i),
    weightKg: Math.round((from + perDay * i + (i % 2 === 0 ? noise : -noise)) * 10) / 10,
  }));
}

describe('bodyTrend', () => {
  it('needs enough data', () => {
    expect(computeBodyTrend({ entries: weights('2026-11-01', 3, 80, 0), goalKg: 75, todayKey: '2026-11-04' }).status).toBe('insufficient_data');
  });
  it('returns a window (never a single date) when trending toward the goal', () => {
    const r = computeBodyTrend({ entries: weights('2026-10-01', 40, 85, -0.07), goalKg: 78, todayKey: '2026-11-10' });
    expect(['on_track', 'slow']).toContain(r.status);
    expect(r.arrival).not.toBeNull();
    expect(r.arrival!.earliestDateKey <= r.arrival!.medianDateKey).toBe(true);
    if (r.arrival!.latestDateKey) expect(r.arrival!.medianDateKey <= r.arrival!.latestDateKey).toBe(true);
    expect(r.cone.length).toBeGreaterThan(5);
    expect(r.cone[6]!.lowKg).toBeLessThan(r.cone[6]!.highKg);
  });
  it('reports off_track instead of a date when moving away', () => {
    const r = computeBodyTrend({ entries: weights('2026-10-01', 40, 80, 0.05), goalKg: 74, todayKey: '2026-11-10' });
    expect(r.status).toBe('off_track');
    expect(r.arrival).toBeNull();
  });
  it('flags unsafe loss rates and stale data', () => {
    const r = computeBodyTrend({ entries: weights('2026-10-01', 30, 90, -0.2, 0.1), goalKg: 80, todayKey: '2026-12-01' });
    expect(r.rateWarning).toBe('too_fast_loss');
    expect(r.stale).toBe(true);
  });
  it('detects reached', () => {
    expect(computeBodyTrend({ entries: weights('2026-10-01', 30, 80, 0, 0.1), goalKg: 80.1, todayKey: '2026-10-31' }).status).toBe('reached');
  });
});

describe('splitSimulator', () => {
  const ppl = draftFromRollingPattern([
    { name: 'Push', exercises: [{ exerciseId: 'bench', sets: 4 }, { exerciseId: 'lateral_raise_db', sets: 3 }, { exerciseId: 'triceps_pushdown', sets: 3 }] },
    { name: 'Pull', exercises: [{ exerciseId: 'barbell_row', sets: 4 }, { exerciseId: 'lat_pulldown', sets: 3 }, { exerciseId: 'barbell_curl', sets: 3 }] },
    'rest',
  ]);
  it('scales rolling cycles to 7 days and flags neglected muscles', () => {
    const sim = simulateSplit(ppl);
    expect(sim.trainingDays).toBe(2);
    const chest = sim.bands.find((b) => b.muscle === 'chest')!;
    expect(chest.weeklySets).toBeCloseTo((4 * 1 * 7) / 3, 1);
    expect(sim.neglected).toContain('quads');
    expect(sim.suggestions.find((s) => s.muscle === 'quads')?.exerciseIds.length).toBeGreaterThan(0);
    expect(sim.radar).toHaveLength(12);
    expect(sim.radar.find((a) => a.muscle === 'quads')!.status).toBe('missing');
  });
  it('edits and diffs in real time', () => {
    const before = simulateSplit(ppl);
    const edited = applyDraftEdit(ppl, { type: 'add', dayKey: 'slot2', exerciseId: 'back_squat', sets: 5 });
    const after = simulateSplit(edited);
    const diff = diffSimulations(before, after);
    expect(diff.radar.find((r) => r.muscle === 'quads')!.deltaSets).toBeGreaterThan(0);
    expect(diff.statusChanges.some((c) => c.muscle === 'quads')).toBe(true);
    expect(applyDraftEdit(ppl, { type: 'remove', dayKey: 'slot0', exerciseId: 'bench' }).days[0]!.exercises).toHaveLength(2);
  });
});
