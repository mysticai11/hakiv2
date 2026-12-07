import { describe, expect, it } from 'vitest';
import { createCounterIdFactory } from '../../../src/domain/core/types';
import { parseNotes, parsedNotesToWorkouts } from '../../../src/domain/notesParser';

const OPTS = { todayKey: '2026-12-06', dateOrder: 'dmy' as const };

function firstEx(text: string) {
  const r = parseNotes(text, OPTS);
  return r.sessions[0]!.exercises[0]!;
}

describe('notesParser', () => {
  it('splits multi-day pastes by date and flags duplicate dates', () => {
    const text = `2026-12-01\nBench 80x8\n\n02/12/2026 - Pull\nBarbell Row 70x10\n\n2026-12-01\nSquat 100x5`;
    const r = parseNotes(text, OPTS);
    expect(r.sessions.map((s) => s.dateKey)).toEqual(['2026-12-01', '2026-12-02', '2026-12-01']);
    expect(r.sessions[1]!.title).toBe('Pull');
    expect(r.duplicateDates).toEqual(['2026-12-01']);
    expect(r.sessions[2]!.issues.some((i) => i.code === 'duplicate_date')).toBe(true);
  });

  it('parses weight x reps with RIR / RPE', () => {
    const ex = firstEx('Bench 80x8, 82.5x6 @1');
    expect(ex.exerciseId).toBe('bench');
    expect(ex.sets).toHaveLength(2);
    expect(ex.sets[0]).toMatchObject({ weightKg: 80, reps: 8, rir: null });
    expect(ex.sets[1]).toMatchObject({ weightKg: 82.5, reps: 6, rir: 1, rirSource: 'rir' });
    const rpe = firstEx('Bench 80x8 @8');
    expect(rpe.sets[0]).toMatchObject({ rir: 2, rirSource: 'rpe' });
    expect(firstEx('Bench 80x8 RPE 9').sets[0]!.rir).toBe(1);
  });

  it('parses "65kg 3x10" and "3x10 @65kg"', () => {
    for (const line of ['Lat Pulldown 65kg 3x10', 'Lat Pulldown\n3x10 @65kg']) {
      const ex = firstEx(line);
      expect(ex.exerciseId).toBe('lat_pulldown');
      expect(ex.sets).toHaveLength(3);
      expect(ex.sets.every((s) => s.weightKg === 65 && s.reps === 10)).toBe(true);
    }
  });

  it('parses "40kg - 12, 10, 8"', () => {
    const ex = firstEx('Cable Row\n40kg - 12, 10, 8');
    expect(ex.sets.map((s) => [s.weightKg, s.reps])).toEqual([[40, 12], [40, 10], [40, 8]]);
  });

  it('parses "2x F" with inherited weight and failure type', () => {
    const ex = firstEx('Lateral Raise\n12x15\n2x F');
    const fail = ex.sets.filter((s) => s.toFailure);
    expect(fail).toHaveLength(2);
    expect(fail[0]).toMatchObject({ weightKg: 12, reps: null, setType: 'failure' });
  });

  it('marks warm-ups (line start and trailing)', () => {
    const a = firstEx('Squat\n(warmup) 60x5, 80x3\n120x5');
    expect(a.sets.map((s) => s.setType)).toEqual(['warmup', 'warmup', 'working']);
    const b = firstEx('Squat 60x5 (warmup), 120x5');
    expect(b.sets.map((s) => s.setType)).toEqual(['warmup', 'working']);
  });

  it('handles bodyweight, weighted and assisted', () => {
    const bw = firstEx('Pull Ups\nBW x 10\nBW+10kg x 8\n3x8');
    expect(bw.sets[0]).toMatchObject({ loadMode: 'bw', weightKg: null, reps: 10 });
    expect(bw.sets[1]).toMatchObject({ loadMode: 'bw_plus', weightKg: 10, reps: 8 });
    expect(bw.sets.slice(2)).toHaveLength(3);
    const assisted = firstEx('Assisted Pull Up\n-20kg x 8');
    expect(assisted.sets[0]).toMatchObject({ loadMode: 'assisted', weightKg: 20, reps: 8 });
  });

  it('converts lb when the default unit is lb', () => {
    const r = parseNotes('2026-12-01\nBench 135x5', { ...OPTS, defaultUnit: 'lb' });
    expect(r.sessions[0]!.exercises[0]!.sets[0]!.weightKg).toBeCloseTo(61.2, 1);
    const explicit = parseNotes('2026-12-01\nBench 100kg x 5', { ...OPTS, defaultUnit: 'lb' });
    expect(explicit.sessions[0]!.exercises[0]!.sets[0]!.weightKg).toBe(100);
  });

  it('never silently accepts low-confidence names', () => {
    const r = parseNotes('2026-12-01\nzzqx flibber 50x5', OPTS);
    const ex = r.sessions[0]!.exercises[0]!;
    expect(ex.exerciseId).toBeNull();
    expect(ex.needsReview).toBe(true);
    expect(r.stats.needsReview).toBe(1);
  });

  it('reports ambiguous dates and infers missing years', () => {
    const r = parseNotes('06/12\nBench 80x8', { ...OPTS, todayKey: '2026-12-06' });
    expect(r.sessions[0]!.dateKey).toBe('2026-12-06');
    expect(r.sessions[0]!.issues.map((i) => i.code)).toContain('ambiguous_date');
    const mdy = parseNotes('12/06/2026\nBench 80x8', { ...OPTS, dateOrder: 'mdy' });
    expect(mdy.sessions[0]!.dateKey).toBe('2026-12-06');
    const named = parseNotes('Dec 6\nBench 80x8', OPTS);
    expect(named.sessions[0]!.dateKey).toBe('2026-12-06');
  });

  it('treats an unmatched leading header as the workout title', () => {
    const r = parseNotes('2026-12-01\nPush Day\nBench 80x8', OPTS);
    expect(r.sessions[0]!.title).toBe('Push Day');
    expect(r.sessions[0]!.exercises).toHaveLength(1);
  });

  it('flags dates that already exist in history', () => {
    const r = parseNotes('2026-12-01\nBench 80x8', { ...OPTS, existingDateKeys: ['2026-12-01'] });
    expect(r.existingDates).toEqual(['2026-12-01']);
  });

  it('converts to WorkoutRecords and skips unresolved exercises', () => {
    const r = parseNotes('2026-12-01\nBench 80x8, 82.5x6 @1\nzzqx 10x10', OPTS);
    const out = parsedNotesToWorkouts(r, { profileId: 'p1', idFactory: createCounterIdFactory() });
    expect(out.workouts).toHaveLength(1);
    expect(out.workouts[0]!.exercises).toHaveLength(1);
    expect(out.workouts[0]!.exercises[0]!.sets[1]).toMatchObject({ weightKg: 82.5, reps: 6, rir: 1, isCompleted: true });
    expect(out.skipped).toHaveLength(1);
    const withResolution = parsedNotesToWorkouts(r, {
      profileId: 'p1',
      idFactory: createCounterIdFactory(),
      resolutions: { 'zzqx': 'leg_press' },
    });
    expect(withResolution.workouts[0]!.exercises).toHaveLength(2);
  });

  it('never throws on hostile input', () => {
    const junk = ['', '   ', '\n\n', '@@@', 'x x x', '80x', '🙂 bench 80x8', '1'.repeat(5000), 'Bench ' + 'x'.repeat(2000)];
    for (const j of junk) expect(() => parseNotes(j, OPTS)).not.toThrow();
  });
});
