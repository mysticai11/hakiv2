import { describe, expect, it } from 'vitest';
import { computeEffectiveLoad, getSetE1rmWithModes, getSetTonnageWithModes } from '../../../src/domain/progression/loadModes';
import { applyReadinessLoadDelta } from '../../../src/domain/progression/readiness';
import { buildStrategyContext, evaluateWithStrategy, resolveStrategyForExercise } from '../../../src/domain/progression/strategies';
import { PROGRAM_TEMPLATES, archiveFinishedMesocycles, applyMesocycleWeekToDay, createProgramFromTemplate, getMesocycleProgress, getMesocycleWeekForDate, planMesocycle } from '../../../src/domain/programs';
import { applyCatchUp, classifyOccurrences, computeAdherence, computeCatchUpOptions, createRollingCycle, detectMissedWorkouts, getPlannedDayId, getRollingSlot, shiftRollingCycle, type ScheduleSource } from '../../../src/domain/scheduler';
import { estimateSwapLoad, rankSwapCandidates } from '../../../src/domain/swap';
import { generateFreshSession, freshSessionToProgramDay } from '../../../src/domain/freshGenerator';
import { buildTapeReview, toggleSetContextTag } from '../../../src/domain/tapeReview';
import { computePassport } from '../../../src/domain/passport';
import type { LiftPrescription } from '../../../src/domain/progression';
import type { ProgramDay, WorkoutExercise, WorkoutRecord, WorkoutSet } from '../../../src/domain/types';

function set(n: number, weightKg: number | null, reps: number, extra: Partial<WorkoutSet> = {}): WorkoutSet {
  return { id: 's' + String(n) + String(weightKg) + String(reps), setNumber: n, weightKg, reps, setType: 'working', isCompleted: true, ...extra };
}
function ex(exerciseId: string, name: string, sets: WorkoutSet[]): WorkoutExercise {
  return { id: 'e_' + exerciseId, exerciseId, name, sets };
}
function wo(id: string, dateKey: string, exercises: WorkoutExercise[], extra: Partial<WorkoutRecord> = {}): WorkoutRecord {
  return { id, dateKey, name: 'Push', durationMinutes: 60, exercises, ...extra };
}

describe('load modes', () => {
  it('computes effective loads', () => {
    expect(computeEffectiveLoad({ mode: 'external', enteredKg: 100 }).comparableKg).toBe(100);
    const pair = computeEffectiveLoad({ mode: 'per_side', enteredKg: 30, implements: 2 });
    expect(pair).toMatchObject({ comparableKg: 30, totalKg: 60, perSideKg: 30 });
    expect(computeEffectiveLoad({ mode: 'bw', enteredKg: null, bodyweightKg: 80 }).comparableKg).toBe(80);
    expect(computeEffectiveLoad({ mode: 'bw_plus', enteredKg: 20, bodyweightKg: 80 }).comparableKg).toBe(100);
    expect(computeEffectiveLoad({ mode: 'assisted', enteredKg: 25, bodyweightKg: 80 }).comparableKg).toBe(55);
    expect(computeEffectiveLoad({ mode: 'assisted', enteredKg: 200, bodyweightKg: 80 }).comparableKg).toBe(0);
    expect(computeEffectiveLoad({ mode: 'bw', enteredKg: null, bodyweightKg: null }).needsBodyweight).toBe(true);
  });
  it('tonnage and e1RM respect modes; bilateral dumbbells count both hands', () => {
    const pull = ex('pull_ups', 'Pull Ups', [set(1, 20, 5, { loadMode: 'bw_plus', bodyweightKgSnapshot: 80 })]);
    expect(getSetTonnageWithModes(pull.sets[0]!, pull, {})).toBe(500);
    expect(getSetE1rmWithModes(pull.sets[0]!, pull, {})).toBeCloseTo(100 * (1 + 5 / 30), 1);
    const db = ex('flat_db_press', 'DB Press', [set(1, 30, 10)]);
    expect(getSetTonnageWithModes(db.sets[0]!, db, {})).toBe(600);
    const assisted = ex('assisted_pullup', 'Assisted', [set(1, 30, 8, { bodyweightKgSnapshot: 80 })]);
    expect(getSetTonnageWithModes(assisted.sets[0]!, assisted, {})).toBe(400);
  });
});

const BASE: LiftPrescription = { status: 'progress_reps', targetKg: 100, targetReps: 8, targetRir: 2, deltaLabel: '', summaryText: '', isPlateau: false, reason: 'Base.' };

describe('readiness deltas', () => {
  it('RECOVER trims ~5% and adds a rep in reserve', () => {
    const r = applyReadinessLoadDelta({ prescription: BASE, band: 'RECOVER', stepKg: 2.5 });
    expect(r.targetKg).toBe(95);
    expect(r.targetRir).toBe(3);
    expect(r.readinessApplied).toBe(true);
    expect(r.baseTargetKg).toBe(100);
  });
  it('PUSH nudges ~2.5% but never on progress_load, plateau, deload or baseline', () => {
    expect(applyReadinessLoadDelta({ prescription: BASE, band: 'PUSH', stepKg: 2.5 }).targetKg).toBe(102.5);
    expect(applyReadinessLoadDelta({ prescription: { ...BASE, status: 'progress_load' }, band: 'PUSH', stepKg: 2.5 }).readinessApplied).toBe(false);
    expect(applyReadinessLoadDelta({ prescription: { ...BASE, isPlateau: true }, band: 'PUSH', stepKg: 2.5 }).readinessApplied).toBe(false);
    expect(applyReadinessLoadDelta({ prescription: { ...BASE, status: 'deload' }, band: 'RECOVER', stepKg: 2.5 }).readinessApplied).toBe(false);
    expect(applyReadinessLoadDelta({ prescription: { ...BASE, status: 'baseline', targetKg: null }, band: 'PUSH', stepKg: 2.5 }).readinessApplied).toBe(false);
  });
  it('STEADY and tiny loads are no-ops / guaranteed to move one step', () => {
    expect(applyReadinessLoadDelta({ prescription: BASE, band: 'STEADY', stepKg: 2.5 }).targetKg).toBe(100);
    expect(applyReadinessLoadDelta({ prescription: { ...BASE, targetKg: 40 }, band: 'RECOVER', stepKg: 2.5 }).targetKg).toBe(37.5);
  });
});

describe('progression strategies', () => {
  const ctx = { exerciseId: 'bench', repMin: 6, repMax: 10, targetSets: 3, stepKg: 2.5, unit: 'kg' as const };
  it('standard double: reps then load', () => {
    const reps = evaluateWithStrategy('standard_double', { ...ctx, lastSets: [{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 7 }, { weightKg: 80, reps: 7 }] });
    expect(reps.status).toBe('progress_reps');
    expect(reps.sets.every((s) => s.weightKg === 80 && s.reps === 8)).toBe(true);
    const load = evaluateWithStrategy('standard_double', { ...ctx, lastSets: [{ weightKg: 80, reps: 10 }, { weightKg: 80, reps: 10 }, { weightKg: 80, reps: 10 }] });
    expect(load.status).toBe('progress_load');
    expect(load.sets[0]).toMatchObject({ weightKg: 82.5, reps: 6 });
    expect(load.summary).toContain('82.5');
  });
  it('dynamic double: per set', () => {
    const r = evaluateWithStrategy('dynamic_double', { ...ctx, lastSets: [{ weightKg: 80, reps: 10 }, { weightKg: 80, reps: 8 }] });
    expect(r.sets[0]).toMatchObject({ weightKg: 82.5, reps: 6 });
    expect(r.sets[1]).toMatchObject({ weightKg: 80, reps: 9 });
  });
  it('total rep goal', () => {
    const c = { ...ctx, repMax: 15, totalRepGoal: 50 };
    const miss = evaluateWithStrategy('total_rep_goal', { ...c, lastSets: [{ weightKg: 40, reps: 15 }, { weightKg: 40, reps: 12 }, { weightKg: 40, reps: 10 }] });
    expect(miss.status).toBe('progress_reps');
    expect(miss.lastTotalReps).toBe(37);
    const hit = evaluateWithStrategy('total_rep_goal', { ...c, lastSets: [{ weightKg: 40, reps: 15 }, { weightKg: 40, reps: 15 }, { weightKg: 40, reps: 12 }, { weightKg: 40, reps: 8 }] });
    expect(hit.status).toBe('progress_load');
    expect(hit.sets[0]!.weightKg).toBe(42.5);
  });
  it('top set + back-offs', () => {
    const r = evaluateWithStrategy('top_set_backoff', { ...ctx, backoffPct: 0.15, lastSets: [{ weightKg: 100, reps: 10, rir: 1 }, { weightKg: 90, reps: 10 }] });
    expect(r.sets[0]).toMatchObject({ kind: 'top', weightKg: 102.5 });
    expect(r.sets[1]).toMatchObject({ kind: 'backoff', weightKg: 87.5 });
  });
  it('baseline when no history, default assignment, and history-built context', () => {
    expect(evaluateWithStrategy('standard_double', { ...ctx, lastSets: [] }).status).toBe('baseline');
    expect(resolveStrategyForExercise({ bench: 'dynamic_double' }, 'bench').id).toBe('dynamic_double');
    expect(resolveStrategyForExercise({}, 'bench').id).toBe('standard_double');
    const c = buildStrategyContext({ workouts: [wo('w1', '2026-12-01', [ex('bench', 'Bench', [set(1, 80, 8), set(2, 80, 8)])])], exerciseId: 'bench', repMin: 6, repMax: 10, targetSets: 3, unit: 'kg' });
    expect(c.lastSets).toHaveLength(2);
    expect(c.stepKg).toBe(2.5);
  });
});

describe('programs + mesocycle', () => {
  it('library templates build valid programs with real catalog ids', () => {
    expect(PROGRAM_TEMPLATES.map((t) => t.id)).toEqual(['five_by_five', 'greyskull_lp', 'gzclp', 'phul', 'prime_hypertrophy_5', 'ppl_6', 'upper_lower_4', 'full_body_3']);
    for (const t of PROGRAM_TEMPLATES) {
      const p = createProgramFromTemplate(t.id, '2026-12-07')!;
      expect(p.days.length).toBeGreaterThan(0);
      expect(Object.keys(p.weekSchedule)).toHaveLength(7);
      expect(t.progression.rule.length).toBeGreaterThan(10);
    }
    expect(createProgramFromTemplate('nope')).toBeNull();
  });
  it('plans a 6-week block + deload with an RIR ramp', () => {
    const m = planMesocycle({ id: 'm1', startDateKey: '2026-12-07', accumulationWeeks: 6 });
    expect(m.weeks).toHaveLength(7);
    expect(m.weeks.slice(0, 6).map((w) => w.targetRir)).toEqual([3, 3, 2, 2, 1, 1]);
    expect(m.weeks[6]).toMatchObject({ kind: 'deload', label: 'Deload', setsMultiplier: 0.5 });
    expect(m.endDateKey).toBe('2027-01-24');
    expect(getMesocycleWeekForDate(m, '2026-12-20')!.index).toBe(2);
    expect(getMesocycleProgress(m, '2026-12-20').status).toBe('active');
    expect(getMesocycleProgress(m, '2027-02-01').status).toBe('complete');
    const day: ProgramDay = { id: 'd', title: 'D', lifts: [{ exerciseId: 'bench', sets: 4, repMin: 5, repMax: 8, restSec: 120, targetRir: 2 }] };
    expect(applyMesocycleWeekToDay(day, m.weeks[5]!).lifts[0]).toMatchObject({ sets: 6, targetRir: 1 });
    expect(applyMesocycleWeekToDay(day, m.weeks[6]!).lifts[0]).toMatchObject({ sets: 2, targetRir: 4 });
  });
  it('archives finished blocks once (idempotent)', () => {
    const m = planMesocycle({ id: 'm1', startDateKey: '2026-10-05', accumulationWeeks: 4, includeDeload: false });
    const w = [wo('w1', '2026-10-06', [ex('bench', 'Bench', [set(1, 80, 8), set(2, 80, 8)])])];
    const once = archiveFinishedMesocycles([m], w, '2026-12-07');
    expect(once).toHaveLength(1);
    expect(once[0]).toMatchObject({ workoutCount: 1, totalSets: 2 });
    expect(archiveFinishedMesocycles([m], w, '2026-12-07', once)).toHaveLength(1);
    expect(archiveFinishedMesocycles([m], w, '2026-10-20')).toHaveLength(0);
  });
});

describe('scheduler', () => {
  const days: ProgramDay[] = [
    { id: 'U', title: 'Upper', lifts: [{ exerciseId: 'bench', sets: 4, repMin: 6, repMax: 10, restSec: 120 }] },
    { id: 'L', title: 'Lower', lifts: [{ exerciseId: 'back_squat', sets: 4, repMin: 5, repMax: 8, restSec: 180 }] },
  ];
  const cycle = createRollingCycle('c', ['U', 'L', 'rest'], '2026-12-01');
  const source: ScheduleSource = { kind: 'rolling', cycle, days };

  it('rolling cycles loop on any length and shift', () => {
    expect(getRollingSlot(cycle, '2026-12-04')).toEqual({ index: 0, dayId: 'U' });
    expect(getRollingSlot(cycle, '2026-11-30')).toEqual({ index: 2, dayId: null });
    expect(getRollingSlot(shiftRollingCycle(cycle, 1), '2026-12-02').dayId).toBe('U');
  });
  it('detects misses with grace and one-workout-one-occurrence', () => {
    const none = detectMissedWorkouts({ source, workouts: [], todayKey: '2026-12-04' });
    expect(none.map((m) => m.dayId)).toEqual(['U', 'L']);
    const late = wo('w1', '2026-12-02', [ex('bench', 'Bench', [set(1, 80, 8)])], { programDayId: 'U' });
    const after = detectMissedWorkouts({ source, workouts: [late], todayKey: '2026-12-04' });
    expect(after.map((m) => m.dayId)).toEqual(['L']);
    expect(classifyOccurrences({ source, workouts: [late], todayKey: '2026-12-04' })[0]).toMatchObject({ status: 'done', completedOn: '2026-12-02' });
  });
  it('shift_forward cascades into the next rest day; run_today swaps; skip excuses', () => {
    const missed = { dateKey: '2026-12-02', dayId: 'L', dayTitle: 'Lower', daysAgo: 2 };
    const opts = computeCatchUpOptions({ missed, source, todayKey: '2026-12-04' });
    const shift = opts.find((o) => o.action === 'shift_forward')!;
    expect(shift.overridesToAdd.map((o) => [o.dateKey, o.dayId])).toEqual([['2026-12-04', 'L'], ['2026-12-05', 'U'], ['2026-12-06', 'L']]);
    expect(shift.droppedDayIds).toEqual([]);
    const run = opts.find((o) => o.action === 'run_today')!;
    expect(run.overridesToAdd.map((o) => [o.dateKey, o.dayId])).toEqual([['2026-12-04', 'L'], ['2026-12-06', 'U']]);
    const skip = opts.find((o) => o.action === 'skip')!;
    expect(skip.volumeImpact.setsLost).toBe(4);
    expect(opts.every((o) => o.streakImpact === 'none')).toBe(true);

    let state = { overrides: [], resolved: [] } as ReturnType<typeof applyCatchUp>;
    state = applyCatchUp(state, shift);
    expect(getPlannedDayId(source, state.overrides, '2026-12-05')).toBe('U');
    expect(detectMissedWorkouts({ source, overrides: state.overrides, resolved: state.resolved, workouts: [], todayKey: '2026-12-04' }).map((m) => m.dayId)).toEqual(['U']);
  });
  it('skipped misses never break the streak', () => {
    const resolved = [{ dateKey: '2026-12-01', dayId: 'U', resolution: 'skip' as const }, { dateKey: '2026-12-02', dayId: 'L', resolution: 'skip' as const }];
    const a = computeAdherence({ source, resolved, workouts: [], todayKey: '2026-12-04' });
    expect(a).toMatchObject({ missed: 0, excused: 2, adherencePct: 100 });
    expect(computeAdherence({ source, workouts: [], todayKey: '2026-12-04' }).streak).toBe(0);
  });
});

describe('swap', () => {
  it('ranks same-muscle, same-pattern substitutes first and honors equipment', () => {
    const r = rankSwapCandidates({ exerciseId: 'bench', limit: 5 });
    expect(r.length).toBe(5);
    expect(r[0]!.samePrimary).toBe(true);
    expect(r.every((c) => c.exerciseId !== 'bench')).toBe(true);
    const db = rankSwapCandidates({ exerciseId: 'bench', availableEquipment: ['dumbbell'] });
    expect(db.length).toBeGreaterThan(0);
    expect(db.every((c) => c.equipment === 'dumbbell')).toBe(true);
    expect(rankSwapCandidates({ exerciseId: 'nope' })).toEqual([]);
  });
  it('converts barbell bench -> incline DB press per hand, conservatively', () => {
    const e = estimateSwapLoad({ fromExerciseId: 'bench', toExerciseId: 'incline_db_press', fromWorkingKg: 100, fromReps: 8, nowDateKey: '2026-12-07' });
    expect(e.perSide).toBe(true);
    expect(e.source).toBe('ratio');
    expect(e.confidence).toBe('medium');
    expect(e.startKg!).toBeGreaterThan(20);
    expect(e.startKg!).toBeLessThan(40);
  });
  it('prefers real history on the target lift', () => {
    const hist = [wo('w1', '2026-11-20', [ex('incline_db_press', 'Incline DB', [set(1, 32, 8)])])];
    const e = estimateSwapLoad({ fromExerciseId: 'bench', toExerciseId: 'incline_db_press', fromWorkingKg: 100, fromReps: 8, nowDateKey: '2026-12-07', workouts: hist });
    expect(e.source).toBe('history');
    expect(e.startKg!).toBeLessThanOrEqual(32);
  });
  it('bodyweight targets return no weight', () => {
    expect(estimateSwapLoad({ fromExerciseId: 'lat_pulldown', toExerciseId: 'pull_ups', fromWorkingKg: 60, fromReps: 10, nowDateKey: '2026-12-07' }).source).toBe('bodyweight');
  });
});

describe('fresh generator', () => {
  const nowMs = Date.UTC(2026, 11, 7, 12);
  it('respects equipment profiles', () => {
    const hotel = generateFreshSession({ workouts: [], nowMs, profile: 'hotel_bodyweight' });
    expect(hotel.exercises.length).toBeGreaterThanOrEqual(3);
    expect(hotel.warnings.join(' ')).toMatch(/Bodyweight/);
    const dbOnly = generateFreshSession({ workouts: [], nowMs, profile: 'dumbbells_only' });
    expect(dbOnly.exercises.length).toBeGreaterThanOrEqual(3);
    const full = generateFreshSession({ workouts: [], nowMs, profile: 'full_gym', durationMinutes: 60 });
    expect(full.exercises.length).toBeGreaterThanOrEqual(4);
    const muscles = new Set(full.exercises.map((e) => e.primaryMuscle));
    expect(muscles.size).toBeGreaterThanOrEqual(3);
  });
  it('skips freshly hammered muscles and seeds weights from history', () => {
    const recent = wo('w1', '2026-12-07', [
      ex('bench', 'Bench', [set(1, 100, 8), set(2, 100, 8), set(3, 100, 8), set(4, 100, 8), set(5, 100, 8)]),
      ex('incline_db_press', 'Incline', [set(1, 30, 10), set(2, 30, 10), set(3, 30, 10), set(4, 30, 10)]),
    ], { startTime: '2026-12-07T10:00:00', durationMinutes: 60 });
    const old = wo('w0', '2026-11-20', [ex('barbell_row', 'Row', [set(1, 70, 10), set(2, 70, 10)])]);
    const s = generateFreshSession({ workouts: [recent, old], nowMs, profile: 'full_gym', durationMinutes: 60 });
    expect(s.exercises.some((e) => e.primaryMuscle === 'chest')).toBe(false);
    expect(s.restingMuscles.map((m) => m.muscle)).toContain('chest');
    const row = s.exercises.find((e) => e.exerciseId === 'barbell_row');
    if (row) expect(row.loadSource).toBe('history');
    expect(freshSessionToProgramDay(s).lifts).toHaveLength(s.exercises.length);
  });
});

describe('tape review', () => {
  const prev = wo('p', '2026-12-01', [ex('bench', 'Bench', [set(1, 80, 8, { rir: 2 }), set(2, 80, 8, { rir: 2 })])], { programDayId: 'U', durationMinutes: 64 });
  const cur = wo('c', '2026-12-05', [ex('bench', 'Bench', [set(1, 82.5, 8, { rir: 1 }), set(2, 82.5, 7, { rir: 1 })])], { programDayId: 'U', durationMinutes: 60 });
  it('diffs against the previous run of the same template', () => {
    const r = buildTapeReview({ current: cur, history: [prev, cur] });
    expect(r.previous).toMatchObject({ workoutId: 'p', matchedBy: 'program_day' });
    expect(r.tonnageDeltaKg).toBe(82.5 * 15 - 80 * 16);
    expect(r.durationDeltaMinutes).toBe(-4);
    expect(r.avgRirDelta).toBe(-1);
    expect(r.headline).toContain('4 min faster');
    expect(r.exercises[0]!.sets[0]).toMatchObject({ weightDeltaKg: 2.5, repsDelta: 0 });
    expect(r.exercises[0]!.sets[1]!.repsDelta).toBe(-1);
  });
  it('handles first runs, pacing and tags', () => {
    expect(buildTapeReview({ current: cur, history: [cur] }).previous).toBeNull();
    const timed = wo('t', '2026-12-05', [ex('bench', 'Bench', [set(1, 80, 8, { completedAtMs: 1000 }), set(2, 80, 8, { completedAtMs: 91000 })])]);
    expect(buildTapeReview({ current: timed, history: [] }).pacing.avgRestSeconds).toBe(90);
    const tagged = toggleSetContextTag(set(1, 80, 5), 'belt');
    expect(tagged.contextTags).toEqual(['belt']);
    expect(toggleSetContextTag(tagged, 'belt').contextTags).toEqual([]);
    const withTag = wo('g', '2026-12-05', [ex('bench', 'Bench', [tagged, toggleSetContextTag(set(2, 80, 5), 'grinder')])]);
    expect(buildTapeReview({ current: withTag, history: [] }).tagCounts).toMatchObject({ belt: 1, grinder: 1, straps: 0 });
  });
});

describe('passport', () => {
  it('stamps with first-achieved dates, clubs and lifetime stats', () => {
    const w = [
      wo('1', '2026-01-10', [ex('bench', 'Bench', [set(1, 60, 5)]), ex('back_squat', 'Squat', [set(1, 100, 5)]), ex('deadlift', 'DL', [set(1, 140, 3)])], { durationMinutes: 60 }),
      wo('2', '2026-03-10', [ex('bench', 'Bench', [set(1, 100, 3)]), ex('back_squat', 'Squat', [set(1, 160, 3)]), ex('deadlift', 'DL', [set(1, 200, 3)])], { durationMinutes: 90 }),
    ];
    const weights = [{ id: 'b', dateKey: '2026-01-01', weightKg: 80 }];
    const p = computePassport({ workouts: w, weights });
    const byId = new Map(p.stamps.map((s) => [s.id, s]));
    expect(byId.get('bench_plate_1')!.achievedDateKey).toBe('2026-01-10');
    expect(byId.get('bench_plate_2')!.achievedDateKey).toBe('2026-03-10');
    expect(byId.get('bench_plate_3')!.achievedDateKey).toBeNull();
    expect(byId.get('bench_plate_3')!.progress).toBeCloseTo(100 / 140, 1);
    expect(byId.get('deadlift_bw_2')!.achievedDateKey).toBe('2026-03-10');
    expect(byId.get('back_squat_bw_1.5')!.achievedDateKey).toBe('2026-03-10');
    expect(byId.get('club_1000lb')!.achievedDateKey).toBe('2026-03-10');
    expect(byId.get('club_500kg')!.achievedDateKey).toBe('2026-03-10');
    expect(p.clubTotalKg).toBeCloseTo(110 + 176 + 220, 0);
    expect(p.lifetime).toMatchObject({ workouts: 2, hours: 2.5, firstWorkoutDateKey: '2026-01-10' });
    expect(p.lifetime.tonnageKg).toBe(60 * 5 + 100 * 5 + 140 * 3 + 100 * 3 + 160 * 3 + 200 * 3);
    expect(p.achievedStamps[0]!.achievedDateKey).toBe('2026-01-10');
  });
});

import { readinessModeToBand } from '../../../src/domain/progression/readiness';
describe('readiness adapter', () => {
  it('maps store modes to bands', () => {
    expect(readinessModeToBand('recover')).toBe('RECOVER');
    expect(readinessModeToBand('steady')).toBe('STEADY');
    expect(readinessModeToBand('push')).toBe('PUSH');
  });
});
