/**
 * HAKI Read-Only Training Insights Engine (Phase 4)
 * - Strictly pure/read-only functions layered cleanly over existing workouts/store snapshots.
 * - Excludes warm-up sets (setType === 'warmup') from every working metric, PR, e1RM, and volume summary.
 * - Labels all estimated metrics (e.g., Est. 1RM) clearly.
 * - Zero gamification or guilt-tripping streaks.
 */

import {
  computeE1RM,
  computePeriodAnalytics,
  hasCompletedSets,
  parseRepRange,
  suggestNextProgression,
} from '../data/analytics.js';
import { getExerciseById } from '../data/exercises.js';
import { formatWeightNumber, isExerciseBodyweight } from '../data/formatters.js';

function toLocalDateKey(d) {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mo}-${da}`;
}

function getMondayWeekKey(dateKey) {
  const dt = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return null;
  const dayOffset = (dt.getDay() + 6) % 7; // Mon=0 .. Sun=6
  dt.setDate(dt.getDate() - dayOffset);
  return toLocalDateKey(dt);
}

function addDays(dateKey, deltaDays) {
  const dt = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateKey;
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalDateKey(dt);
}

function dayDiff(fromKey, toKey) {
  const a = Date.parse(`${fromKey}T12:00:00`);
  const b = Date.parse(`${toKey}T12:00:00`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function fmtLoad(weightKg, reps, isBW, unit = 'kg') {
  const wDisp = formatWeightNumber(weightKg, unit);
  const r = Number(reps) || 0;
  if (isBW) {
    return Number(weightKg) > 0 ? `BW +${wDisp} ${unit} × ${r}` : `${r} BW reps`;
  }
  return `${wDisp} ${unit} × ${r}`;
}

function isWorkingCompletedSet(setRow) {
  return Boolean(setRow) && setRow.isCompleted !== false && setRow.setType !== 'warmup';
}

/**
 * 1. PR Detection (read-only across workouts, excludes warm-up sets).
 */
export function detectRecentPRs(
  workouts = [],
  { unit = 'kg', customExercises = [], todayKey = null, withinDays = 14, limit = 4 } = {}
) {
  const list = Array.isArray(workouts) ? workouts : [];
  if (list.length === 0) return { prs: [], recentCount: 0 };

  const ordered = [...list]
    .filter(w => w && w.dateKey && (!todayKey || w.dateKey <= todayKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || String(a.startTime || '').localeCompare(String(b.startTime || '')));

  const bestByExercise = new Map();
  const discovered = [];

  for (const w of ordered) {
    for (const ex of w.exercises || []) {
      const key = ex.exerciseId || ex.id || ex.name;
      if (!key) continue;
      const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
      const isBW = isExerciseBodyweight(ex, cat);
      const prevBest = bestByExercise.get(key) || { e1rm: 0, bwReps: 0 };

      let sessionBestE1RM = 0;
      let sessionBestBwReps = 0;
      let sessionBestSet = null;

      for (const s of ex.sets || []) {
        if (!isWorkingCompletedSet(s)) continue;
        const wt = Number(s.weightKg) || 0;
        const rp = Number(s.reps) || 0;
        if (rp <= 0) continue;

        if (wt > 0) {
          const e1rm = computeE1RM(wt, rp);
          if (e1rm > sessionBestE1RM) {
            sessionBestE1RM = e1rm;
            sessionBestSet = { weightKg: wt, reps: rp, e1rm };
          }
        } else if (isBW && rp > sessionBestBwReps) {
          sessionBestBwReps = rp;
          if (!sessionBestSet) sessionBestSet = { weightKg: 0, reps: rp, e1rm: 0 };
        }
      }

      if (sessionBestE1RM > prevBest.e1rm && sessionBestE1RM > 0) {
        const hadPrior = prevBest.e1rm > 0;
        bestByExercise.set(key, { ...prevBest, e1rm: sessionBestE1RM });
        if (hadPrior) {
          discovered.push({
            exerciseKey: key,
            name: ex.name,
            dateKey: w.dateKey,
            kind: 'e1rm',
            isEstimate: true,
            value: sessionBestE1RM,
            displayLoad: fmtLoad(sessionBestSet.weightKg, sessionBestSet.reps, isBW, unit),
            metricLabel: `Est. 1RM ${formatWeightNumber(sessionBestE1RM, unit)} ${unit}`,
          });
        }
      } else if (isBW && sessionBestBwReps > prevBest.bwReps) {
        const hadPrior = prevBest.bwReps > 0;
        bestByExercise.set(key, { ...prevBest, bwReps: sessionBestBwReps });
        if (hadPrior) {
          discovered.push({
            exerciseKey: key,
            name: ex.name,
            dateKey: w.dateKey,
            kind: 'bw',
            isEstimate: false,
            value: sessionBestBwReps,
            displayLoad: `${sessionBestBwReps} BW reps`,
            metricLabel: `Best ${sessionBestBwReps} reps`,
          });
        }
      }
    }
  }

  const refKey = todayKey || (ordered.length ? ordered[ordered.length - 1].dateKey : null);
  const recent = discovered
    .filter(item => !refKey || dayDiff(item.dateKey, refKey) <= withinDays)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  return {
    prs: recent.slice(0, limit),
    recentCount: recent.length,
  };
}

/**
 * 2. Next-session actionable target ("Beat last time: ...") excluding warm-ups.
 */
export function buildBeatLastTimeTarget(
  exercise,
  { workouts = [], customExercises = [], todayKey = null, unit = 'kg', incrementKg = 2.5 } = {}
) {
  if (!exercise) return null;
  const exId = exercise.exerciseId || exercise.id;
  if (!exId) return null;

  const cat = getExerciseById(exId, customExercises);
  const isBW = isExerciseBodyweight(exercise, cat);
  const { repMin, repMax } = parseRepRange(exercise.reps || exercise.repsTarget || '8-12');
  const inc = Number(exercise.increment) > 0 ? Number(exercise.increment) : incrementKg;

  const hint = suggestNextProgression({
    exerciseId: exId,
    workouts,
    customExercises,
    todayKey: todayKey || toLocalDateKey(new Date()),
    repMin,
    repMax,
    incrementKg: inc,
    unit,
  });

  if (!hint) return null;
  const loadText = fmtLoad(hint.weightKg || 0, hint.reps, isBW, unit);
  const prefix =
    hint.action === 'ease_back'
      ? 'Ease back:'
      : hint.action === 'reduce_weight'
        ? 'Reset load:'
        : 'Beat last time:';

  return {
    exerciseKey: exId,
    name: exercise.name || cat?.name || 'Exercise',
    action: hint.action,
    isEstimate: false,
    weightKg: hint.weightKg || 0,
    reps: hint.reps,
    headline: `${prefix} ${loadText}`,
  };
}

/**
 * 3. Progression & gentle plateau notices across lifts with >= 3 logged sessions (warm-ups excluded).
 */
export function analyzeProgressionAndPlateaus(
  workouts = [],
  { customExercises = [], unit = 'kg', todayKey = null, maxItems = 4 } = {}
) {
  const list = Array.isArray(workouts) ? workouts : [];
  const byLift = new Map();

  const sorted = [...list]
    .filter(w => w && w.dateKey && (!todayKey || w.dateKey <= todayKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  for (const w of sorted) {
    for (const ex of w.exercises || []) {
      const key = ex.exerciseId || ex.id || ex.name;
      if (!key) continue;
      const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
      const isBW = isExerciseBodyweight(ex, cat);
      const working = (ex.sets || []).filter(s => isWorkingCompletedSet(s) && (Number(s.reps) || 0) > 0);
      if (working.length === 0) continue;

      let bestScore = 0;
      let bestSet = null;
      let isEstimate = true;

      for (const s of working) {
        const wt = Number(s.weightKg) || 0;
        const rp = Number(s.reps) || 0;
        if (wt > 0) {
          const e1rm = computeE1RM(wt, rp);
          if (e1rm > bestScore) {
            bestScore = e1rm;
            bestSet = s;
            isEstimate = true;
          }
        } else if (isBW && rp > bestScore) {
          bestScore = rp;
          bestSet = s;
          isEstimate = false;
        }
      }

      if (bestScore <= 0 || !bestSet) continue;
      if (!byLift.has(key)) byLift.set(key, { key, name: ex.name, isBW, isEstimate, points: [] });
      byLift.get(key).points.push({
        dateKey: w.dateKey,
        score: bestScore,
        weightKg: Number(bestSet.weightKg) || 0,
        reps: Number(bestSet.reps) || 0,
      });
    }
  }

  const notices = [];
  for (const entry of byLift.values()) {
    if (entry.points.length < 3) continue;
    const recent3 = entry.points.slice(-3);
    const [p1, p2, p3] = recent3;
    const delta = p3.score - p1.score;
    const pctChange = p1.score > 0 ? Math.round((delta / p1.score) * 100) : 0;

    if (delta > (entry.isEstimate ? 1.5 : 1) && p3.score >= p2.score) {
      notices.push({
        exerciseKey: entry.key,
        name: entry.name,
        trend: 'up',
        isEstimate: entry.isEstimate,
        dateKey: p3.dateKey,
        metricLabel: entry.isEstimate
          ? `Est. 1RM ${formatWeightNumber(p3.score, unit)} ${unit}`
          : `${p3.score} reps`,
        deltaLabel: entry.isEstimate
          ? `+${formatWeightNumber(delta, unit)} ${unit} (+${pctChange}%)`
          : `+${delta} reps`,
        copy: `Steady strength rise over the last 3 sessions`,
        rank: 2 + Math.min(10, Math.abs(pctChange) / 5),
      });
    } else if (Math.abs(delta) <= (entry.isEstimate ? 0.6 : 0)) {
      notices.push({
        exerciseKey: entry.key,
        name: entry.name,
        trend: 'plateau',
        isEstimate: entry.isEstimate,
        dateKey: p3.dateKey,
        metricLabel: entry.isEstimate
          ? `Est. 1RM ${formatWeightNumber(p3.score, unit)} ${unit}`
          : `${p3.score} reps`,
        deltaLabel: 'Flat × 3',
        copy: `Holding steady (${fmtLoad(p3.weightKg, p3.reps, entry.isBW, unit)}) — aim for +1 rep next time`,
        rank: 1,
      });
    }
  }

  return notices.sort((a, b) => b.rank - a.rank).slice(0, maxItems);
}

/**
 * 4. Weekly consistency & supportive no-guilt streak summary.
 */
export function computeNoGuiltConsistency(
  workouts = [],
  { plannedDaysPerWeek = 3, todayKey = null, weeksWindow = 8 } = {}
) {
  const refToday = todayKey || toLocalDateKey(new Date());
  const thisWeekStart = getMondayWeekKey(refToday);
  const valid = (Array.isArray(workouts) ? workouts : []).filter(
    w => w && w.dateKey && w.dateKey <= refToday && hasCompletedSets(w)
  );

  const daysByWeek = new Map();
  for (const w of valid) {
    const wk = getMondayWeekKey(w.dateKey);
    if (!wk) continue;
    if (!daysByWeek.has(wk)) daysByWeek.set(wk, new Set());
    daysByWeek.get(wk).add(w.dateKey);
  }

  const goal = Math.max(1, Number(plannedDaysPerWeek) || 3);
  const thisWeekSessions = daysByWeek.get(thisWeekStart)?.size || 0;

  let activeWeeksInWindow = 0;
  let consecutiveActiveWeeks = 0;
  let streakBroken = false;

  for (let i = 0; i < weeksWindow; i++) {
    const wkStart = addDays(thisWeekStart, -i * 7);
    const count = daysByWeek.get(wkStart)?.size || 0;
    if (count > 0) {
      activeWeeksInWindow++;
      if (!streakBroken) consecutiveActiveWeeks++;
    } else if (i > 0) {
      // Allow current week to still be in progress without breaking streak
      streakBroken = true;
    }
  }

  let statusLabel = 'Ready to build rhythm';
  if (thisWeekSessions >= goal) {
    statusLabel = consecutiveActiveWeeks >= 2
      ? `${consecutiveActiveWeeks}-week steady rhythm`
      : 'Weekly target hit';
  } else if (consecutiveActiveWeeks >= 2) {
    statusLabel = `${consecutiveActiveWeeks}-week rhythm · ${thisWeekSessions}/${goal} this week`;
  } else if (thisWeekSessions > 0) {
    statusLabel = `${thisWeekSessions} of ${goal} sessions this week`;
  } else if (activeWeeksInWindow > 0) {
    statusLabel = `Rest week OK · ${activeWeeksInWindow}/${weeksWindow} active wks`;
  }

  return {
    thisWeekSessions,
    plannedDaysPerWeek: goal,
    activeWeeksInWindow,
    weeksWindow,
    streakWeeks: consecutiveActiveWeeks,
    statusLabel,
    isEstimate: false,
  };
}

/**
 * 5. Weekly per-muscle working-set volume summary (warm-ups excluded).
 */
export function summarizeWeeklyMuscleBalance(
  workouts = [],
  { muscleTargets = {}, programTargets = null, split = null, customExercises = [], todayKey = null, days = 7 } = {}
) {
  const analytics = computePeriodAnalytics({
    workouts,
    days,
    muscleTargets,
    programTargets,
    split,
    customExercises,
    todayKey: todayKey || toLocalDateKey(new Date()),
  });

  const targeted = analytics.muscleBreakdown.filter(m => m.inPlan);
  const metCount = targeted.filter(m => m.sets >= m.target).length;
  const underTarget = targeted
    .filter(m => m.sets < m.target)
    .sort((a, b) => (a.sets / Math.max(1, a.target)) - (b.sets / Math.max(1, b.target)));
  const topCompleted = targeted
    .filter(m => m.sets > 0)
    .sort((a, b) => b.pct - a.pct);

  return {
    workingSets: analytics.current.workingSets,
    muscles: targeted,
    metCount,
    totalTargeted: targeted.length,
    underTarget: underTarget.slice(0, 3),
    topCompleted: topCompleted.slice(0, 3),
    summaryLine:
      targeted.length > 0
        ? `${metCount} of ${targeted.length} muscle targets met (excludes warm-ups)`
        : `${analytics.current.workingSets} working sets in last ${days} days (excludes warm-ups)`,
  };
}

/**
 * Convenience aggregator returning all read-only insights for Today/History surfaces.
 */
export function buildTrainingInsights({
  workouts = [],
  customExercises = [],
  muscleTargets = {},
  programTargets = null,
  split = null,
  unit = 'kg',
  plannedDaysPerWeek = 3,
  todayKey = null,
} = {}) {
  const refToday = todayKey || toLocalDateKey(new Date());
  const prs = detectRecentPRs(workouts, { unit, customExercises, todayKey: refToday, limit: 3 });
  const notices = analyzeProgressionAndPlateaus(workouts, { customExercises, unit, todayKey: refToday, maxItems: 3 });
  const consistency = computeNoGuiltConsistency(workouts, { plannedDaysPerWeek, todayKey: refToday });
  const muscleSummary = summarizeWeeklyMuscleBalance(workouts, {
    muscleTargets,
    programTargets,
    split,
    customExercises,
    todayKey: refToday,
  });

  return { prs, notices, consistency, muscleSummary };
}
