/**
 * HAKI Analytics, Double-Progression & PR Engine
 * - Deterministic double-progression hints (weighted + bodyweight)
 * - Equipment-aware swap weight scaling
 * - Bilateral dumbbell tonnage accuracy
 * - Weekly / Monthly / 90D muscle breakdown with custom targets
 * - Multi-metric Lift PRs (e1RM, Heaviest, 5RM, 8RM, 10RM, Best Session Vol)
 * - Body weight 7-day smoothing & body measurement series
 */

import { getExerciseById, MUSCLE_META } from './exercises.js';

export const ANALYTICS_MUSCLES = [
  { id: 'chest', label: 'Chest', weeklyTarget: 10 },
  { id: 'back', label: 'Back', weeklyTarget: 12 },
  { id: 'shoulders', label: 'Shoulders', weeklyTarget: 10 },
  { id: 'quads', label: 'Quads', weeklyTarget: 10 },
  { id: 'hamstrings', label: 'Hamstrings', weeklyTarget: 8 },
  { id: 'glutes', label: 'Glutes', weeklyTarget: 6 },
  { id: 'biceps', label: 'Biceps', weeklyTarget: 8 },
  { id: 'triceps', label: 'Triceps', weeklyTarget: 8 },
  { id: 'calves', label: 'Calves', weeklyTarget: 8 },
  { id: 'core', label: 'Core', weeklyTarget: 6 },
];

const EQUIPMENT_FACTOR = {
  barbell: 1.0,
  machine: 0.9,
  cable: 0.7,
  dumbbell: 0.36, // per hand compared to barbell total
  bodyweight: 0.75,
};

export function computeE1RM(weightKg, reps) {
  const w = Number(weightKg) || 0;
  const r = Number(reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  if (r === 1) return w;
  return Math.round(w * (1 + Math.min(r, 20) / 30) * 10) / 10;
}

export function isBilateralDumbbellExercise(ex, customExercises = []) {
  if (ex?.bilateralDumbbell) return true;
  const cat = getExerciseById(ex?.exerciseId || ex?.id, customExercises);
  return Boolean(cat?.bilateralDumbbell);
}

export function getSetTonnageKg(setRow, { includeIncomplete = false } = {}) {
  if (!setRow || setRow.setType === 'warmup') return 0;
  if (!includeIncomplete && setRow.isCompleted === false) return 0;
  const w = Number(setRow.weightKg) || 0;
  const r = Number(setRow.reps) || 0;
  if (w <= 0 || r <= 0) return 0;
  return w * r;
}

export function computeWorkoutVolumeKg(workout, { includeIncomplete = false } = {}) {
  let vol = 0;
  for (const ex of workout?.exercises || []) {
    for (const s of ex?.sets || []) {
      vol += getSetTonnageKg(s, { includeIncomplete });
    }
  }
  return Math.round(vol);
}

export function getWorkoutMuscles(workout, customExercises = [], { limit = 3 } = {}) {
  const exercises = workout?.exercises || [];
  const hasAnyCompleted = exercises.some((ex) =>
    (ex.sets || []).some((s) => s.isCompleted !== false && s.setType !== 'warmup')
  );
  const byId = new Map();
  let orderSeq = 0;

  for (const ex of exercises) {
    const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const primary = ex.primaryMuscle || ex.muscle || catEx?.primaryMuscle || 'other';
    if (!primary || primary === 'other') continue;

    const workingCount = (ex.sets || []).filter(
      (s) => s.isCompleted !== false && s.setType !== 'warmup'
    ).length;
    const count = hasAnyCompleted ? workingCount : Math.max(1, (ex.sets || []).length);
    if (count <= 0) continue;

    if (!byId.has(primary)) {
      byId.set(primary, {
        id: primary,
        label: MUSCLE_META[primary]?.label || primary,
        sets: 0,
        order: orderSeq++,
      });
    }
    byId.get(primary).sets += count;
  }

  const sorted = Array.from(byId.values()).sort(
    (a, b) => b.sets - a.sets || a.order - b.order
  );
  const sliced = limit > 0 ? sorted.slice(0, limit) : sorted;
  return sliced.map(({ id, label, sets }) => ({ id, label, sets }));
}

export function scaleSwapWeightKg(currentWeightKg, fromExercise, toExercise, unit = 'kg') {
  const w = Number(currentWeightKg) || 0;
  if (w <= 0) return 0;
  const fromEq = fromExercise?.equipment || 'barbell';
  const toEq = toExercise?.equipment || 'barbell';
  if (fromEq === toEq) return w;
  const fromFactor = EQUIPMENT_FACTOR[fromEq] || 0.85;
  const toFactor = EQUIPMENT_FACTOR[toEq] || 0.85;
  const scaledKg = w * (toFactor / fromFactor);
  if (unit === 'lb') {
    const lb = Math.max(5, Math.round((scaledKg * 2.20462) / 5) * 5);
    return Math.round((lb / 2.20462) * 100) / 100;
  }
  return Math.max(2.5, Math.round(scaledKg / 2.5) * 2.5);
}

export function parseRepRange(repsStr) {
  if (typeof repsStr === 'number' && repsStr > 0) {
    return { repMin: repsStr, repMax: repsStr };
  }
  const match = String(repsStr || '8-12').match(/(\d+)\s*[–-]\s*(\d+)/);
  if (match) {
    const a = parseInt(match[1], 10);
    const b = parseInt(match[2], 10);
    return { repMin: Math.min(a, b), repMax: Math.max(a, b) };
  }
  const single = String(repsStr || '').match(/(\d+)/);
  if (single) {
    const v = parseInt(single[1], 10);
    return { repMin: Math.max(1, v - 2), repMax: v + 2 };
  }
  return { repMin: 8, repMax: 12 };
}

function dayDiff(dateKeyA, dateKeyB) {
  const a = Date.parse(`${dateKeyA}T12:00:00`);
  const b = Date.parse(`${dateKeyB}T12:00:00`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

/**
 * Pure Double-Progression Evaluator: suggestNext(lift, lastSession, opts)
 * Branches:
 *  - All working sets >= repMax & effort (if recorded) >= 1 RIR -> increase weight by lift increment (or global) and reset to repMin
 *  - Every set >= repMin but not all at repMax -> hold weight, aim for weakest set + 1 rep
 *  - Any set < repMin -> hold weight at repMin (or -5% after two consecutive sessions below repMin)
 *  - No history -> null
 */
export function suggestNext(lift, lastSession, opts = {}) {
  if (!lastSession) return null;
  const exId = lift?.exerciseId || lift?.id || lastSession?.exerciseId || lastSession?.id;
  const inferredHistory = Array.isArray(lastSession) && lastSession[0] && Array.isArray(lastSession[0].sets)
    ? lastSession
    : null;
  const rawSets = inferredHistory
    ? inferredHistory[0].sets
    : Array.isArray(lastSession)
      ? lastSession
      : Array.isArray(lastSession?.sets)
        ? lastSession.sets
        : ((lastSession?.exercises || []).find(
            e => e.exerciseId === exId || e.id === exId || e.name === lift?.name
          )?.sets || []);

  const working = rawSets.filter(
    s => s && s.isCompleted !== false && s.setType !== 'warmup' && s.setType !== 'dropset' && Number(s.reps) > 0
  );
  if (working.length === 0) return null;

  const repParsed = parseRepRange(lift?.reps || `${lift?.repMin || 8}-${lift?.repMax || 12}`);
  const repMin = Number(lift?.repMin) || repParsed.repMin;
  const repMax = Math.max(repMin, Number(lift?.repMax) || repParsed.repMax);
  const unit = opts?.unit === 'lb' ? 'lb' : 'kg';
  const isLb = unit === 'lb';
  const incKg = Number(lift?.increment) > 0
    ? Number(lift.increment)
    : (Number(opts?.globalIncrementKg) > 0 ? Number(opts.globalIncrementKg) : 2.5);

  const fmtWt = (kgVal) => {
    const n = Number(kgVal) || 0;
    const v = isLb ? Math.round(n * 2.20462 * 10) / 10 : Math.round(n * 10) / 10;
    return `${v} ${unit}`;
  };

  const weights = working.map(s => (s.weightKg == null ? 0 : (Number(s.weightKg) || 0)));
  const hasAnyPositiveWeight = weights.some(w => w > 0);
  const allNullWeight = working.every(s => s.weightKg == null);
  const W = hasAnyPositiveWeight ? Math.max(...weights) : 0;

  const repsList = working.map(s => Number(s.reps) || 0);
  const minReps = Math.min(...repsList);
  const allHitMax = repsList.every(r => r >= repMax);
  const anyBelowMin = repsList.some(r => r < repMin);

  const rirs = working.map(s => (s.rir == null || s.rir === '' ? null : Number(s.rir))).filter(r => r !== null && Number.isFinite(r));
  const minRir = rirs.length > 0 ? Math.min(...rirs) : null;
  const effortsReady = minRir === null || minRir >= 1;

  const cat = exId ? getExerciseById(exId, opts?.customExercises || []) : null;
  const isWeightedBW = Boolean(cat && ['pull_ups', 'chin_ups', 'dips'].includes(cat.id));
  const isPureBW = Boolean((cat?.bodyweight || lift?.bodyweight || lift?.equipment === 'bodyweight') && !hasAnyPositiveWeight);

  if (allHitMax && effortsReady) {
    if (W > 0 || isWeightedBW) {
      const nextW = Math.round((W + incKg) * 100) / 100;
      const incStr = isLb
        ? `${Math.round(incKg * 2.20462 * 10) / 10} lb`
        : `${Math.round(incKg * 100) / 100} kg`;
      return {
        action: 'increase_weight',
        weightKg: nextW,
        reps: repMin,
        incrementKg: incKg,
        summary: W > 0
          ? `Hit ${repMax}r at ${fmtWt(W)} · try +${incStr}`
          : `Mastered ${repMax} BW reps · add +${incStr}`,
      };
    }
    return {
      action: 'add_reps',
      weightKg: allNullWeight ? null : 0,
      reps: minReps + 1,
      incrementKg: incKg,
      summary: isPureBW ? `Aim for ${minReps + 1} BW reps` : `Aim for ${minReps + 1} reps`,
    };
  }

  if (!anyBelowMin && !allHitMax) {
    const nextReps = Math.min(repMax, minReps + 1);
    return {
      action: 'add_reps',
      weightKg: W > 0 ? W : (allNullWeight ? null : 0),
      reps: nextReps,
      incrementKg: incKg,
      summary: W > 0 ? `Aim for ${nextReps} reps at ${fmtWt(W)}` : `Aim for ${nextReps} reps`,
    };
  }

  if (allHitMax && minRir !== null && minRir <= 0) {
    return {
      action: 'repeat',
      weightKg: W > 0 ? W : (allNullWeight ? null : 0),
      reps: minReps,
      incrementKg: incKg,
      summary: W > 0 ? `Max effort last time · repeat ${fmtWt(W)}` : `Max effort · repeat ${minReps} reps`,
    };
  }

  let consecutiveMisses = 1;
  const prevSessions = inferredHistory && inferredHistory.length > 1
    ? inferredHistory.slice(1)
    : Array.isArray(opts?.history) && opts.history.length > 1
      ? opts.history.slice(1)
      : (opts?.previousSession ? [opts.previousSession] : []);

  for (const prev of prevSessions) {
    const pSets = Array.isArray(prev?.sets)
      ? prev.sets
      : ((prev?.exercises || []).find(e => e.exerciseId === exId || e.id === exId)?.sets || prev?.atTop || []);
    const pWorking = pSets.filter(s => s && s.isCompleted !== false && s.setType !== 'warmup' && Number(s.reps) > 0);
    if (pWorking.length === 0) break;
    const pMaxW = Math.max(...pWorking.map(s => Number(s.weightKg) || 0));
    if (Math.abs(pMaxW - W) > 0.05) break;
    if (pWorking.some(s => Number(s.reps) < repMin)) {
      consecutiveMisses++;
    } else {
      break;
    }
  }

  if (consecutiveMisses >= 2 && W > 0) {
    const raw5 = W * 0.95;
    const snapped = isLb
      ? Math.round((raw5 * 2.20462) / 5) * 5 / 2.20462
      : Math.round(raw5 / incKg) * incKg;
    const lighter = Math.max(incKg, Math.round(snapped * 100) / 100);
    return {
      action: 'reduce_weight',
      weightKg: lighter,
      reps: repMin,
      incrementKg: incKg,
      summary: `Below ${repMin}r twice · reset to ${fmtWt(lighter)}`,
    };
  }

  return {
    action: 'repeat',
    weightKg: W > 0 ? W : (allNullWeight ? null : 0),
    reps: repMin,
    incrementKg: incKg,
    summary: W > 0 ? `Hold ${fmtWt(W)} · aim for ${repMin} reps` : `Aim for ${repMin} reps`,
  };
}

/**
 * Deterministic Double-Progression Hint for weighted & bodyweight movements.
 */
export function suggestNextProgression({
  exerciseId,
  workouts = [],
  customExercises = [],
  todayKey,
  repMin = 8,
  repMax = 12,
  incrementKg = 2.5,
  targetRir = 2,
  unit = 'kg',
}) {
  if (!exerciseId) return null;
  const refToday = todayKey || getDateRangeAgo(0);
  const cat = getExerciseById(exerciseId, customExercises);
  const isCatalogBW = Boolean(cat?.bodyweight);

  const history = [];
  for (const w of workouts) {
    if (!w || !w.dateKey || w.dateKey > refToday) continue;
    const matchEx = (w.exercises || []).find(
      ex => ex.exerciseId === exerciseId || ex.id === exerciseId
    );
    if (!matchEx) continue;
    const exIsBW = Boolean(isCatalogBW || matchEx.bodyweight || matchEx.equipment === 'bodyweight');
    const working = (matchEx.sets || []).filter(
      s => s.isCompleted && s.setType !== 'warmup' && s.setType !== 'dropset' && Number(s.reps) > 0 && (Number(s.weightKg) > 0 || exIsBW)
    );
    if (working.length === 0) continue;
    const topW = Math.max(...working.map(s => Number(s.weightKg) || 0));
    const atTop = working.filter(s => Math.abs((Number(s.weightKg) || 0) - topW) < 0.01);
    history.push({ dateKey: w.dateKey, startTime: w.startTime || '', topW, atTop, sets: working });
  }

  history.sort((a, b) => b.dateKey.localeCompare(a.dateKey) || (b.startTime || '').localeCompare(a.startTime || ''));
  if (history.length === 0) return null;

  const last = history[0];
  const W = last.topW;
  const daysSince = dayDiff(last.dateKey, refToday);
  const roundInc = (val) => Math.max(incrementKg, Math.round(val / incrementKg) * incrementKg);

  if (daysSince >= 21 && W > 0) {
    const factor = daysSince >= 42 ? 0.9 : 0.95;
    const w = Math.min(W, roundInc(W * factor));
    return {
      action: 'ease_back',
      weightKg: w,
      reps: repMin,
      summary: `Ease back (${daysSince}d break)`,
    };
  }

  return suggestNext(
    { exerciseId, repMin, repMax, increment: incrementKg, bodyweight: isCatalogBW },
    { exerciseId, sets: last.sets },
    { history, customExercises, globalIncrementKg: incrementKg, targetRir, unit }
  );
}

function getDateRangeAgo(daysAgo, anchorDate = new Date()) {
  const d = new Date(anchorDate);
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function hasCompletedSets(workout) {
  return (workout?.exercises || []).some(ex =>
    (ex.sets || []).some(s => s.isCompleted !== false)
  );
}

export function getUniqueTrainingDays(workouts = [], startDateKey, endDateKey) {
  const set = new Set();
  for (const w of workouts) {
    if (!w?.dateKey || !hasCompletedSets(w)) continue;
    if (startDateKey && w.dateKey < startDateKey) continue;
    if (endDateKey && w.dateKey > endDateKey) continue;
    set.add(w.dateKey);
  }
  return set.size;
}

export function getNiceScale(rawMin, rawMax, tickCount = 3) {
  const lo = Number.isFinite(rawMin) ? rawMin : 0;
  const hi = Number.isFinite(rawMax) ? rawMax : 10;
  if (hi <= lo) {
    const pad = lo === 0 ? 5 : Math.max(1, Math.abs(lo) * 0.1);
    const minVal = lo === 0 ? 0 : Math.floor((lo - pad) * 10) / 10;
    const maxVal = Math.ceil((hi + pad) * 10) / 10;
    return {
      min: minVal,
      max: maxVal,
      mid: Math.round(((minVal + maxVal) / 2) * 10) / 10,
      ticks: [maxVal, Math.round(((minVal + maxVal) / 2) * 10) / 10, minVal],
      step: maxVal - minVal,
    };
  }
  const range = hi - lo;
  const roughStep = range / Math.max(1, tickCount - 1);
  const pow10 = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const frac = roughStep / pow10;
  let niceFrac = 1;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  else niceFrac = 10;
  const step = niceFrac * pow10;
  const niceMin = rawMin === 0 ? 0 : Math.max(0, Math.floor(lo / step) * step);
  const niceMax = Math.ceil(hi / step) * step;
  const safeMax = niceMax <= niceMin ? niceMin + step * 2 : niceMax;
  const mid = (niceMin + safeMax) / 2;
  return {
    min: Math.round(niceMin * 100) / 100,
    max: Math.round(safeMax * 100) / 100,
    mid: Math.round(mid * 100) / 100,
    ticks: [
      Math.round(safeMax * 100) / 100,
      Math.round(mid * 100) / 100,
      Math.round(niceMin * 100) / 100,
    ],
    step,
  };
}

export function computePeriodAnalytics({
  workouts = [],
  customExercises = [],
  split = null,
  programTargets = null,
  muscleTargets = {},
  days = 7,
  todayKey = null,
  anchorDate = new Date(),
}) {
  const resolvedAnchor =
    typeof todayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayKey)
      ? new Date(`${todayKey}T12:00:00`)
      : anchorDate;
  const currentEnd = getDateRangeAgo(0, resolvedAnchor);
  const currentStart = getDateRangeAgo(days - 1, resolvedAnchor);
  const prevEnd = getDateRangeAgo(days, resolvedAnchor);
  const prevStart = getDateRangeAgo(days * 2 - 1, resolvedAnchor);

  const summarize = (list) => {
    const validWorkouts = list.filter(hasCompletedSets);
    const sessions = validWorkouts.length;
    let workingSets = 0;
    let volumeKg = 0;
    let minutes = 0;
    let prs = 0;
    const muscleSets = {};
    for (const m of ANALYTICS_MUSCLES) muscleSets[m.id] = 0;

    for (const w of validWorkouts) {
      minutes += Number(w.durationMinutes) || 0;
      if (w.hasPR) prs++;
      for (const ex of w.exercises || []) {
        const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
        const primary = ex.primaryMuscle || cat?.primaryMuscle || 'other';
        const secondary = ex.secondaryMuscle || cat?.secondaryMuscle || null;

        for (const s of ex.sets || []) {
          if (!s.isCompleted || s.setType === 'warmup') continue;
          const credit = s.setType === 'dropset' ? 0.5 : 1;
          workingSets++;
          volumeKg += getSetTonnageKg(s);
          if (muscleSets[primary] !== undefined) {
            muscleSets[primary] += credit;
          }
          if (secondary && muscleSets[secondary] !== undefined) {
            muscleSets[secondary] += credit * 0.5;
          }
        }
      }
    }

    return {
      sessions,
      uniqueDays: getUniqueTrainingDays(validWorkouts),
      workingSets,
      volumeKg: Math.round(volumeKg),
      minutes,
      avgMinutes: sessions > 0 ? Math.round(minutes / sessions) : 0,
      prs,
      muscleSets,
    };
  };

  const currentList = workouts.filter(w => w.dateKey >= currentStart && w.dateKey <= currentEnd);
  const prevList = workouts.filter(w => w.dateKey >= prevStart && w.dateKey <= prevEnd);

  const current = summarize(currentList);
  const previous = summarize(prevList);

  let trainingDaysPerWeek = 4;
  if (split?.days) {
    const count = Object.values(split.days).filter(d => d && !d.isRest).length;
    if (count > 0) trainingDaysPerWeek = count;
  }
  const expectedSessions = Math.max(1, Math.round((trainingDaysPerWeek / 7) * days));
  const consistencyPct = Math.min(100, Math.round((current.uniqueDays / expectedSessions) * 100));

  const scale = days / 7;
  const muscleBreakdown = ANALYTICS_MUSCLES.map(m => {
    const sets = Math.round((current.muscleSets[m.id] || 0) * 10) / 10;
    const hasOverride = muscleTargets && Object.prototype.hasOwnProperty.call(muscleTargets, m.id)
      && muscleTargets[m.id] !== undefined && muscleTargets[m.id] !== null && muscleTargets[m.id] !== '';
    const hasProgTarget = programTargets && Object.prototype.hasOwnProperty.call(programTargets, m.id);
    const weeklyGoal = hasOverride
      ? Math.max(0, Number(muscleTargets[m.id]) || 0)
      : hasProgTarget
        ? Math.max(0, Number(programTargets[m.id]) || 0)
        : m.weeklyTarget;
    const isTargeted = weeklyGoal > 0;
    const target = isTargeted ? Math.max(1, Math.round(weeklyGoal * scale)) : 0;
    const rawPct = target > 0 ? Math.round((sets / target) * 100) : 0;
    return {
      id: m.id,
      label: m.label,
      weeklyGoal,
      isTargeted,
      inPlan: isTargeted,
      sets,
      target,
      pct: Math.min(100, rawPct),
      rawPct,
      heatRatio: target > 0 ? Math.min(1.25, sets / target) : (sets > 0 ? 0.55 : 0),
    };
  });

  return {
    days,
    currentStart,
    currentEnd,
    current,
    previous,
    expectedSessions,
    consistencyPct,
    volumeDeltaPct: previous.volumeKg > 0
      ? Math.round(((current.volumeKg - previous.volumeKg) / previous.volumeKg) * 100)
      : null,
    muscleBreakdown,
  };
}

export function getExerciseHistorySeries(workouts = [], exerciseIdOrName, _customExercises = []) {
  const rows = [];
  for (const w of workouts) {
    const match = (w.exercises || []).find(
      ex => ex.exerciseId === exerciseIdOrName || ex.id === exerciseIdOrName || ex.name === exerciseIdOrName
    );
    if (!match) continue;
    const working = (match.sets || []).filter(s => s.isCompleted && s.setType !== 'warmup');
    if (working.length === 0) continue;
    let bestE1rm = 0;
    let topWeightKg = 0;
    let topReps = 0;
    let volKg = 0;
    for (const s of working) {
      const wt = Number(s.weightKg) || 0;
      const rp = Number(s.reps) || 0;
      volKg += getSetTonnageKg(s);
      const e = computeE1RM(wt, rp);
      if (e > bestE1rm || (e === bestE1rm && rp > topReps)) {
        bestE1rm = e;
        topWeightKg = wt;
        topReps = rp;
      }
    }
    rows.push({
      workoutId: w.id,
      dateKey: w.dateKey,
      startTime: w.startTime || '',
      workoutName: w.name,
      bestE1rm,
      topWeightKg,
      topReps,
      volumeKg: Math.round(volKg),
      sets: working,
    });
  }
  return rows.sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.startTime || '').localeCompare(a.startTime || ''));
}

export function computeExercisePRRecords(workouts = [], exerciseIdOrName, customExercises = []) {
  const series = getExerciseHistorySeries(workouts, exerciseIdOrName, customExercises);
  let bestE1rm = null;
  let heaviest = null;
  let bestRepsBW = null;
  let best5RM = null;
  let best8RM = null;
  let best10RM = null;
  let bestSessionVolume = null;

  for (const row of series) {
    if (row.volumeKg > 0 && (!bestSessionVolume || row.volumeKg > bestSessionVolume.volumeKg)) {
      bestSessionVolume = { volumeKg: row.volumeKg, dateKey: row.dateKey };
    }
    for (const s of row.sets) {
      const w = Number(s.weightKg) || 0;
      const r = Number(s.reps) || 0;
      const e = computeE1RM(w, r);
      if (e > 0 && (!bestE1rm || e > bestE1rm.e1rm)) {
        bestE1rm = { e1rm: e, weightKg: w, reps: r, dateKey: row.dateKey };
      }
      if (w > 0 && (!heaviest || w > heaviest.weightKg || (w === heaviest.weightKg && r > heaviest.reps))) {
        heaviest = { weightKg: w, reps: r, dateKey: row.dateKey };
      }
      if (w === 0 && r > 0 && (!bestRepsBW || r > bestRepsBW.reps)) {
        bestRepsBW = { reps: r, dateKey: row.dateKey };
      }
      if (w > 0 && r >= 5 && (!best5RM || w > best5RM.weightKg || (w === best5RM.weightKg && r > best5RM.reps))) {
        best5RM = { weightKg: w, reps: r, dateKey: row.dateKey };
      }
      if (w > 0 && r >= 8 && (!best8RM || w > best8RM.weightKg || (w === best8RM.weightKg && r > best8RM.reps))) {
        best8RM = { weightKg: w, reps: r, dateKey: row.dateKey };
      }
      if (w > 0 && r >= 10 && (!best10RM || w > best10RM.weightKg || (w === best10RM.weightKg && r > best10RM.reps))) {
        best10RM = { weightKg: w, reps: r, dateKey: row.dateKey };
      }
    }
  }

  return {
    sessionsCount: series.length,
    bestE1rm,
    heaviest,
    bestRepsBW,
    best5RM,
    best8RM,
    best10RM,
    bestSessionVolume,
  };
}

export function compareWorkoutToPrevious(workout, workouts = []) {
  if (!workout) return null;
  const calcVol = (w) => {
    let sets = 0;
    for (const ex of w.exercises || []) {
      for (const s of ex.sets || []) {
        if (s.isCompleted !== false && s.setType !== 'warmup') {
          sets++;
        }
      }
    }
    return { volumeKg: computeWorkoutVolumeKg(w), workingSets: sets };
  };

  const cur = calcVol(workout);
  const nameNorm = (workout.name || '').trim().toLowerCase();
  const candidates = [...workouts]
    .filter(w => {
      if (!w || w.id === workout.id) return false;
      if ((w.name || '').trim().toLowerCase() !== nameNorm) return false;
      const dCmp = (w.dateKey || '').localeCompare(workout.dateKey || '');
      if (dCmp < 0) return true;
      if (dCmp > 0) return false;
      return (w.startTime || '').localeCompare(workout.startTime || '') < 0;
    })
    .sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.startTime || '').localeCompare(a.startTime || ''));
  const prev = candidates[0] || null;
  if (!prev) {
    return { ...cur, prevVolumeKg: null, volumeDeltaKg: null, volumeDeltaPct: null, prevDateKey: null };
  }
  const pStats = calcVol(prev);
  const deltaKg = cur.volumeKg - pStats.volumeKg;
  const deltaPct = pStats.volumeKg > 0 ? Math.round((deltaKg / pStats.volumeKg) * 100) : null;
  return {
    ...cur,
    prevVolumeKg: pStats.volumeKg,
    volumeDeltaKg: deltaKg,
    volumeDeltaPct: deltaPct,
    prevDateKey: prev.dateKey,
  };
}

/**
 * Computes chronological points with 7-entry rolling average overlay.
 */
export function computeSmoothedWeightSeries(weights = [], unit = 'kg') {
  const isLb = unit === 'lb';
  const asc = [...weights]
    .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || '') || (a.createdAt || '').localeCompare(b.createdAt || ''))
    .map(w => {
      const val = isLb ? Number(w.weightKg) * 2.20462 : Number(w.weightKg);
      return {
        dateKey: w.dateKey,
        value: Math.round(val * 10) / 10,
      };
    });

  return asc.map((pt, i) => {
    const start = Math.max(0, i - 6);
    const slice = asc.slice(start, i + 1);
    const avg = slice.reduce((acc, s) => acc + s.value, 0) / slice.length;
    return {
      ...pt,
      avg: Math.round(avg * 10) / 10,
    };
  });
}

function linearSlopeKgPerWeek(dailyPoints) {
  if (!Array.isArray(dailyPoints) || dailyPoints.length < 2) return null;
  const t0 = Date.parse(`${dailyPoints[0].dateKey}T12:00:00`);
  if (!Number.isFinite(t0)) return null;
  const xs = dailyPoints.map(p => (Date.parse(`${p.dateKey}T12:00:00`) - t0) / 86400000);
  const ys = dailyPoints.map(p => p.weightKg);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  if (den <= 0) return null;
  return (num / den) * 7; // kg per week
}

/**
 * Computes 7-day rolling weight average, ~14-day weekly gain rate (% bw/wk & kg/wk),
 * and rate-limited (once per 14 days, remember dismissals) lean-gain guidance nudges.
 */
export function computeBodyWeightProgress(weights = [], weightGoal = {}, anchorDate = new Date()) {
  const valid = (weights || [])
    .filter(w => w && Number(w.weightKg) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(w.dateKey || '')))
    .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || '') || (a.createdAt || '').localeCompare(b.createdAt || ''));

  const goalEnabled = weightGoal?.ratePctPerWeek === null ? false : weightGoal?.enabled !== false;
  const targetMinPct = Number(weightGoal?.targetMinPct) > 0 ? Number(weightGoal.targetMinPct) : 0.25;
  const targetMaxPct = Number(weightGoal?.targetMaxPct) > 0 ? Number(weightGoal.targetMaxPct) : 0.5;
  const anchorKey = getDateRangeAgo(0, anchorDate);

  if (valid.length === 0) {
    return {
      latestKg: null,
      avg7Kg: null,
      weighInsInWindow: 0,
      spanDays: 0,
      hasEnoughData: false,
      weeklyRateKg: null,
      weeklyRatePct: null,
      nudge: null,
      nudgeMessage: null,
      suppressedByCooldown: false,
      targetMinPct,
      targetMaxPct,
      goalEnabled,
    };
  }

  // Collapse multiple entries on the same calendar day into a daily average
  const byDay = new Map();
  for (const w of valid) {
    const cur = byDay.get(w.dateKey) || [];
    cur.push(Number(w.weightKg));
    byDay.set(w.dateKey, cur);
  }
  const daily = Array.from(byDay.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([dateKey, vals]) => ({
      dateKey,
      weightKg: vals.reduce((s, v) => s + v, 0) / vals.length,
    }));

  const latest = daily[daily.length - 1];
  const latestMs = Date.parse(`${latest.dateKey}T12:00:00`);
  const cutoff7 = new Date(latestMs);
  cutoff7.setDate(cutoff7.getDate() - 6);
  const cutoff7Key = getDateRangeAgo(0, cutoff7);
  const last7Daily = daily.filter(d => d.dateKey >= cutoff7Key && d.dateKey <= latest.dateKey);
  const avg7Slice = last7Daily.length > 0 ? last7Daily : daily.slice(-7);
  const avg7Kg = Math.round((avg7Slice.reduce((s, d) => s + d.weightKg, 0) / avg7Slice.length) * 100) / 100;

  // Trailing ~14-day window ending at latest weigh-in (15 calendar days inclusive)
  const cutoff14 = new Date(latestMs);
  cutoff14.setDate(cutoff14.getDate() - 14);
  const cutoff14Key = getDateRangeAgo(0, cutoff14);
  const window14 = daily.filter(d => d.dateKey >= cutoff14Key && d.dateKey <= latest.dateKey);
  const spanDays = window14.length >= 2
    ? Math.max(0, dayDiff(window14[0].dateKey, window14[window14.length - 1].dateKey))
    : 0;

  // Require at least 4 weigh-ins spread across >= 10 days inside the ~14-day window before judging
  const hasEnoughData = window14.length >= 4 && spanDays >= 10;

  let weeklyRateKg = null;
  let weeklyRatePct = null;
  let prevWeeklyRatePct = null;

  if (window14.length >= 2 && spanDays >= 3) {
    const slope = linearSlopeKgPerWeek(window14);
    if (slope !== null && avg7Kg > 0) {
      weeklyRateKg = Math.round(slope * 100) / 100;
      weeklyRatePct = Math.round(((slope / avg7Kg) * 100) * 100) / 100;
    }
  }

  // Prior check for "two consecutive checks" (shifted back by 1 weigh-in inside 21d window)
  if (hasEnoughData) {
    const prevLatest = daily[daily.length - 2];
    const prevCutoff14 = new Date(Date.parse(`${prevLatest.dateKey}T12:00:00`));
    prevCutoff14.setDate(prevCutoff14.getDate() - 14);
    const prevCutoffKey = getDateRangeAgo(0, prevCutoff14);
    const prevWin = daily.filter(d => d.dateKey >= prevCutoffKey && d.dateKey <= prevLatest.dateKey);
    const prevSpan = prevWin.length >= 2 ? dayDiff(prevWin[0].dateKey, prevWin[prevWin.length - 1].dateKey) : 0;
    if (prevWin.length >= 4 && prevSpan >= 7) {
      const prevSlope = linearSlopeKgPerWeek(prevWin);
      const prevMean = prevWin.reduce((s, d) => s + d.weightKg, 0) / prevWin.length;
      if (prevSlope !== null && prevMean > 0) {
        prevWeeklyRatePct = Math.round(((prevSlope / prevMean) * 100) * 100) / 100;
      }
    }
  }

  const dismissedKey = weightGoal?.dismissedDateKey || null;
  const daysSinceDismiss = dismissedKey ? Math.max(0, dayDiff(dismissedKey, anchorKey)) : null;
  const suppressedByCooldown = daysSinceDismiss !== null && daysSinceDismiss < 14;

  let nudge = null;
  let nudgeMessage = null;
  if (goalEnabled && hasEnoughData && weeklyRatePct !== null && !suppressedByCooldown) {
    if (weeklyRatePct > 0.75) {
      nudge = 'fast';
      nudgeMessage = `Weight is gaining quickly (+${weeklyRatePct.toFixed(2)}%/wk). Aiming for ${targetMinPct}-${targetMaxPct}%/wk keeps lean gain steady.`;
    } else if (weeklyRatePct < 0.15 && (prevWeeklyRatePct === null || prevWeeklyRatePct < 0.15)) {
      nudge = 'flat';
      nudgeMessage = 'Weight is flat. Consider adding about 150-200 kcal a day and recheck in 2 weeks.';
    }
  }

  return {
    latestKg: Math.round(latest.weightKg * 100) / 100,
    avg7Kg,
    weighInsInWindow: window14.length,
    spanDays,
    hasEnoughData,
    weeklyRateKg,
    weeklyRatePct,
    prevWeeklyRatePct,
    nudge,
    nudgeMessage,
    suppressedByCooldown,
    targetMinPct,
    targetMaxPct,
    goalEnabled,
  };
}

export function getMeasurementSeries(measurements = [], field = 'waistCm') {
  return [...measurements]
    .filter(m => m && Number(m[field]) > 0)
    .sort((a, b) => (a.dateKey || '').localeCompare(b.dateKey || '') || (a.createdAt || '').localeCompare(b.createdAt || ''))
    .map(m => ({
      dateKey: m.dateKey,
      value: Number(m[field]),
    }));
}

/**
 * Computes a complete live Android Home Screen widget snapshot from profile telemetry.
 */
export function buildWidgetSnapshot(profile, { activeSession = null, restTimerState = null, anchorDate = new Date() } = {}) {
  const workouts = profile?.workouts || [];
  const weights = profile?.weights || [];
  const unit = profile?.unit === 'lb' ? 'lb' : 'kg';
  const split = profile?.split || null;
  const customExercises = profile?.customExercises || [];

  const period7d = computePeriodAnalytics({
    workouts,
    customExercises,
    split,
    programTargets: profile?.activeProgramId && profile?.program?.targets ? profile.program.targets : null,
    muscleTargets: profile?.muscleTargets || {},
    days: 7,
    anchorDate,
  });

  // Current Monday-Sunday week bitmap & session count
  const today = new Date(anchorDate);
  const jsDow = today.getDay();
  const mondayOffset = jsDow === 0 ? 6 : jsDow - 1;
  const monday = new Date(today);
  monday.setDate(today.getDate() - mondayOffset);

  const trainedDateSet = new Set(workouts.filter(hasCompletedSets).map(w => w.dateKey));
  const weekBits = [];
  let weekCompletedCount = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dk = getDateRangeAgo(0, d);
    const hit = trainedDateSet.has(dk);
    weekBits.push(hit ? '1' : '0');
    if (hit) weekCompletedCount++;
  }

  // Consecutive training weeks (including current week, or immediately preceding week if early this week)
  let streakWeeks = 0;
  for (let wIdx = 0; wIdx < 52; wIdx++) {
    let anyInWeek = false;
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const wd = new Date(monday);
      wd.setDate(monday.getDate() - wIdx * 7 + dIdx);
      if (trainedDateSet.has(getDateRangeAgo(0, wd))) {
        anyInWeek = true;
        break;
      }
    }
    if (anyInWeek) {
      streakWeeks++;
    } else if (wIdx === 0) {
      continue;
    } else {
      break;
    }
  }

  // Body weight snapshot + delta
  const sortedWeights = [...weights]
    .filter(w => w && Number(w.weightKg) > 0)
    .sort((a, b) => (b.dateKey || '').localeCompare(a.dateKey || '') || (b.createdAt || '').localeCompare(a.createdAt || ''));

  const convWt = (kg) => Math.round((unit === 'lb' ? kg * 2.20462 : kg) * 10) / 10;
  let bodyWeight = '—';
  let bodyWeightDelta = '—';
  if (sortedWeights.length > 0) {
    const latestDisp = convWt(Number(sortedWeights[0].weightKg));
    bodyWeight = `${latestDisp} ${unit}`;
    if (sortedWeights.length >= 2) {
      const prevDisp = convWt(Number(sortedWeights[1].weightKg));
      const diff = Math.round((latestDisp - prevDisp) * 10) / 10;
      bodyWeightDelta = diff === 0 ? `0 ${unit}` : `${diff > 0 ? '+' : ''}${diff} ${unit}`;
    }
  }

  // Active workout or next split day title
  const todayCfg = split?.days?.[jsDow] || split?.days?.[String(jsDow)];
  let workoutSetsLogged = 0;
  let workoutSetsTotal = 0;
  if (activeSession) {
    for (const ex of activeSession.exercises || []) {
      for (const s of ex.sets || []) {
        workoutSetsTotal++;
        if (s.isCompleted) workoutSetsLogged++;
      }
    }
  }

  return {
    streakWeeks,
    sessionsThisWeek: weekCompletedCount,
    consistencyPct: period7d.consistencyPct,
    weekDaysTrained: weekBits.join(','),
    bodyWeight,
    bodyWeightDelta,
    bodyWeightStreakDays: sortedWeights.length > 0 ? 1 : 0,
    workoutTitle: activeSession?.name || (todayCfg && !todayCfg.isRest ? todayCfg.name : 'Ready to train'),
    workoutSetsLogged,
    workoutSetsTotal,
    timerRemainingSec: restTimerState?.isActive ? Math.max(0, Number(restTimerState.remainingSeconds) || 0) : 0,
  };
}
