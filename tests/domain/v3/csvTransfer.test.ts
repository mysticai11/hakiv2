import { describe, expect, it } from 'vitest';
import { createCounterIdFactory } from '../../../src/domain/core/types';
import { buildCsvImport, detectCsvFormat, exportWorkoutsToCsv, parseCsv, parseLocaleNumber, previewCsvImport } from '../../../src/domain/csvTransfer';

const STRONG = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2026-11-02 18:30:00,Push A,1h 5m,Bench Press (Barbell),W,40,10,0,0,,,
2026-11-02 18:30:00,Push A,1h 5m,Bench Press (Barbell),1,80,8,0,0,"felt good, easy",,8
2026-11-02 18:30:00,Push A,1h 5m,Bench Press (Barbell),2,82.5,6,0,0,,,9.5
2026-11-02 18:30:00,Push A,1h 5m,Weird Machine Thing,1,30,12,0,0,,,
2026-11-04 18:00:00,Pull A,45m,Pull Up,1,0,10,0,0,,,
`;

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Legs","15 Mar 2026, 18:30","15 Mar 2026, 19:40","","Squat (Barbell)","","",0,"warmup",60,5,,,
"Legs","15 Mar 2026, 18:30","15 Mar 2026, 19:40","","Squat (Barbell)","","",1,"normal",100,5,,,8
`;

const FITNOTES = `Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time
2026-10-01,Flat Barbell Bench Press,Chest,80,8,,,
2026-10-01,Flat Barbell Bench Press,Chest,80,7,,,
2026-10-01,Deadlift,Back,"140,5",5,,,
`;

describe('csv primitives', () => {
  it('parses quotes, escaped quotes, CRLF, BOM and semicolons', () => {
    const t = parseCsv('\uFEFFa;b;c\r\n1;"x;y";"he said ""hi"""\r\n');
    expect(t.delimiter).toBe(';');
    expect(t.rows[0]).toEqual(['1', 'x;y', 'he said "hi"']);
  });
  it('parses locale numbers', () => {
    expect(parseLocaleNumber('82,5')).toBe(82.5);
    expect(parseLocaleNumber('1,000')).toBe(1000);
    expect(parseLocaleNumber('abc')).toBeNull();
  });
});

describe('csv importers', () => {
  it('detects formats', () => {
    expect(detectCsvFormat(parseCsv(STRONG).headers)).toBe('strong');
    expect(detectCsvFormat(parseCsv(HEVY).headers)).toBe('hevy');
    expect(detectCsvFormat(parseCsv(FITNOTES).headers)).toBe('fitnotes');
  });

  it('previews Strong with counts and mappings', () => {
    const { preview } = previewCsvImport(STRONG);
    expect(preview!.counts.workouts).toBe(2);
    expect(preview!.counts.sets).toBe(5);
    expect(preview!.dateRange).toEqual({ from: '2026-11-02', to: '2026-11-04' });
    const bench = preview!.mappings.find((m) => m.sourceName.startsWith('Bench'))!;
    expect(bench.exerciseId).toBe('bench');
    expect(preview!.mappings.find((m) => m.sourceName === 'Weird Machine Thing')!.exerciseId).toBeNull();
  });

  it('builds Strong workouts: warmups, RPE->RIR, lb conversion, duration', () => {
    const { parsed } = previewCsvImport(STRONG);
    const out = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory() });
    const push = out.workouts.find((w) => w.name === 'Push A')!;
    expect(push.durationMinutes).toBe(65);
    const benchSets = push.exercises.find((e) => e.exerciseId === 'bench')!.sets;
    expect(benchSets.map((s) => s.setType)).toEqual(['warmup', 'working', 'working']);
    expect(benchSets[1]).toMatchObject({ rir: 2, weightKg: 80 });
    expect(benchSets[2]!.rir).toBe(0.5);
    expect(out.skippedSets).toBe(1);

    const lb = previewCsvImport(STRONG, { weightUnit: 'lb' });
    const outLb = buildCsvImport(lb.parsed!, { profileId: 'p', idFactory: createCounterIdFactory() });
    expect(outLb.workouts[0]!.exercises[0]!.sets[1]!.weightKg).toBeCloseTo(36.29, 1);
  });

  it('creates custom exercises for unmatched names when asked', () => {
    const { parsed } = previewCsvImport(STRONG);
    const out = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory(), createCustomForUnmatched: true });
    expect(out.newCustomExercises.map((c) => c.name)).toEqual(['Weird Machine Thing']);
    expect(out.skippedSets).toBe(0);
  });

  it('parses Hevy times, set types and duration', () => {
    const { parsed } = previewCsvImport(HEVY);
    const out = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory() });
    expect(out.workouts[0]!.durationMinutes).toBe(70);
    expect(out.workouts[0]!.exercises[0]!.exerciseId).toBe('back_squat');
    expect(out.workouts[0]!.exercises[0]!.sets[0]!.setType).toBe('warmup');
    expect(out.workouts[0]!.exercises[0]!.sets[1]!.rir).toBe(2);
  });

  it('parses FitNotes grouped by date with decimal comma', () => {
    const { parsed, preview } = previewCsvImport(FITNOTES);
    expect(preview!.counts.workouts).toBe(1);
    const out = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory() });
    const dl = out.workouts[0]!.exercises.find((e) => e.exerciseId === 'deadlift')!;
    expect(dl.sets[0]!.weightKg).toBe(140.5);
  });

  it('is idempotent: re-importing the same file marks everything duplicate', () => {
    const first = previewCsvImport(STRONG);
    const built = buildCsvImport(first.parsed!, { profileId: 'p', idFactory: createCounterIdFactory(), createCustomForUnmatched: true });
    const again = previewCsvImport(STRONG, { existingWorkouts: built.workouts });
    expect(again.preview!.counts.duplicateWorkouts).toBe(2);
    const rebuilt = buildCsvImport(again.parsed!, {
      profileId: 'p', idFactory: createCounterIdFactory(100), existingWorkouts: built.workouts, createCustomForUnmatched: true,
    });
    expect(rebuilt.workouts).toHaveLength(0);
    expect(rebuilt.duplicateWorkouts).toHaveLength(2);
  });

  it('returns a friendly error for unknown CSVs', () => {
    expect(previewCsvImport('a,b\n1,2').error).toMatch(/Unrecognized/);
  });

  it('exports and round-trips through the HAKI format', () => {
    const { parsed } = previewCsvImport(STRONG);
    const built = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory(), createCustomForUnmatched: true });
    const csv = exportWorkoutsToCsv(built.workouts);
    expect(csv.split('\r\n')[0]).toContain('Weight (kg)');
    const back = previewCsvImport(csv, { customExercises: built.newCustomExercises });
    expect(back.preview!.format).toBe('haki');
    const rebuilt = buildCsvImport(back.parsed!, { profileId: 'p', idFactory: createCounterIdFactory(500), customExercises: built.newCustomExercises });
    const a = built.workouts.flatMap((w) => w.exercises.flatMap((e) => e.sets.map((s) => [s.weightKg, s.reps])));
    const b = rebuilt.workouts.flatMap((w) => w.exercises.flatMap((e) => e.sets.map((s) => [s.weightKg, s.reps])));
    expect(b).toEqual(a);
  });

  it('neutralizes spreadsheet formula injection in exported text', () => {
    const { parsed } = previewCsvImport(STRONG);
    const built = buildCsvImport(parsed!, { profileId: 'p', idFactory: createCounterIdFactory() });
    const evil = { ...built.workouts[0]!, name: '=HYPERLINK("x")' };
    expect(exportWorkoutsToCsv([evil])).toContain("'=HYPERLINK");
  });
});
