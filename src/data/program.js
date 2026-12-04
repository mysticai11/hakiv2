/**
 * HAKI Training Program — Single Source of Truth
 * Versioned 3-day Full Body program definition, scheduler, block progression,
 * and derived primary-muscle weekly targets.
 *
 * Weekday keys use JS Date.getDay() convention (0 = Sun, 1 = Mon ... 6 = Sat)
 * matching HAKI's WEEKDAY_LABELS and store/split conventions.
 */

import { getExerciseById } from './exercises.js';
import { ANALYTICS_MUSCLES, parseRepRange } from './analytics.js';
import { WEEKDAY_LABELS } from './templates.js';

export const FULL_BODY_3DAY_PROGRAM_ID = 'fullbody-3day-v1';

export const EFFORT_GUIDANCE_TIP =
  'Stop compounds 1-2 reps before failure. Take the last set of each isolation lift to failure. Lower slowly and pause in the stretched position.';

const DEFAULT_FULL_BODY_DAYS = [
  {
    id: 'A',
    title: 'Full Body A',
    lifts: [
      {
        exerciseId: 'incline_bench',
        sets: 2,
        repMin: 6,
        repMax: 10,
        restSec: 150,
        alternates: ['incline_db_press'],
      },
      {
        exerciseId: 'lat_pulldown',
        sets: 3,
        repMin: 8,
        repMax: 12,
        restSec: 120,
        cue: 'Elbows down toward hips, full stretch at the top',
      },
      {
        exerciseId: 'lateral_raise_machine',
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 60,
        alternates: ['lateral_raise_db'],
        increment: 1.25,
      },
      {
        exerciseId: 'leg_press',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 150,
      },
      {
        exerciseId: 'machine_row',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 120,
      },
      {
        exerciseId: 'pec_deck',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 75,
        cue: 'Slow lowering, hold the stretch',
        increment: 1.25,
      },
      {
        exerciseId: 'ez_bar_curl',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 90,
      },
    ],
  },
  {
    id: 'B',
    title: 'Full Body B',
    lifts: [
      {
        exerciseId: 'bench',
        sets: 2,
        repMin: 6,
        repMax: 10,
        restSec: 150,
        alternates: ['machine_chest_press'],
      },
      {
        exerciseId: 'machine_row',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 120,
      },
      {
        exerciseId: 'rdl',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 150,
      },
      {
        exerciseId: 'shoulder_press_machine',
        sets: 2,
        repMin: 6,
        repMax: 10,
        restSec: 120,
      },
      {
        exerciseId: 'leg_extension',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 90,
        increment: 1.25,
      },
      {
        exerciseId: 'lateral_raise_db',
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 60,
        alternates: ['lateral_raise_machine'],
        increment: 1.25,
      },
      {
        exerciseId: 'overhead_triceps_ext',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 90,
        cue: 'Deep stretch at the bottom',
      },
    ],
  },
  {
    id: 'C',
    title: 'Full Body C',
    lifts: [
      {
        exerciseId: 'incline_db_press',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 120,
      },
      {
        exerciseId: 'neutral_lat_pulldown',
        sets: 3,
        repMin: 8,
        repMax: 12,
        restSec: 90,
      },
      {
        exerciseId: 'leg_extension',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 90,
        increment: 1.25,
      },
      {
        exerciseId: 'leg_curl',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 90,
      },
      {
        exerciseId: 'lateral_raise_machine',
        sets: 3,
        repMin: 12,
        repMax: 15,
        restSec: 60,
        alternates: ['lateral_raise_db'],
        increment: 1.25,
      },
      {
        exerciseId: 'triceps_pushdown',
        sets: 2,
        repMin: 10,
        repMax: 15,
        restSec: 90,
      },
      {
        exerciseId: 'incline_db_curl',
        sets: 2,
        repMin: 8,
        repMax: 12,
        restSec: 75,
        cue: 'Stretch at the bottom',
      },
    ],
  },
];

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function toDayOfWeek(dateOrDow) {
  if (typeof dateOrDow === 'number' && Number.isInteger(dateOrDow) && dateOrDow >= 0 && dateOrDow <= 6) {
    return dateOrDow;
  }
  if (dateOrDow instanceof Date) {
    return dateOrDow.getDay();
  }
  if (typeof dateOrDow === 'string') {
    const trimmed = dateOrDow.trim();
    if (/^[0-6]$/.test(trimmed)) return Number(trimmed);
    const parsed = new Date(`${trimmed}T12:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed.getDay();
  }
  return new Date().getDay();
}

export function deriveProgramTargets(program, customExercises = []) {
  const counts = {};
  for (const m of ANALYTICS_MUSCLES) counts[m.id] = 0;
  if (!program || !program.weekSchedule || !Array.isArray(program.days)) {
    return counts;
  }

  const dayMap = new Map(program.days.map(d => [d.id, d]));
  for (const wd of WEEKDAY_LABELS) {
    const slot = program.weekSchedule[wd.day] ?? program.weekSchedule[String(wd.day)];
    if (!slot || slot.rest || !slot.dayId) continue;
    const dayObj = dayMap.get(slot.dayId);
    if (!dayObj || !Array.isArray(dayObj.lifts)) continue;

    for (const lift of dayObj.lifts) {
      const cat = getExerciseById(lift.exerciseId, customExercises);
      const muscle = lift.primaryMuscle || cat?.primaryMuscle || 'other';
      if (counts[muscle] !== undefined) {
        counts[muscle] += Math.max(1, Number(lift.sets) || 1);
      }
    }
  }
  return counts;
}

export function createFullBody3DayProgram(customExercises = []) {
  const prog = {
    id: FULL_BODY_3DAY_PROGRAM_ID,
    name: 'Full Body 3-Day',
    version: 1,
    weekSchedule: {
      1: { dayId: 'A' },
      2: { rest: true },
      3: { dayId: 'B' },
      4: { rest: true },
      5: { dayId: 'C' },
      6: { rest: true },
      0: { rest: true },
    },
    days: cloneJson(DEFAULT_FULL_BODY_DAYS),
    block: {
      startDate: '2026-12-04',
      lengthWeeks: 8,
      deload: { enabled: false, week: 4, setMultiplier: 0.6 },
    },
    targets: {},
  };
  prog.targets = deriveProgramTargets(prog, customExercises);
  return prog;
}

export function normalizeProgram(rawProgram, customExercises = []) {
  if (!rawProgram || typeof rawProgram !== 'object') {
    return createFullBody3DayProgram(customExercises);
  }
  const base = createFullBody3DayProgram(customExercises);
  const weekSchedule = {};
  for (const wd of WEEKDAY_LABELS) {
    const rawSlot = rawProgram.weekSchedule?.[wd.day] ?? rawProgram.weekSchedule?.[String(wd.day)];
    if (rawSlot && !rawSlot.rest && rawSlot.dayId) {
      weekSchedule[wd.day] = { dayId: String(rawSlot.dayId) };
    } else if (rawSlot && rawSlot.rest) {
      weekSchedule[wd.day] = { rest: true };
    } else {
      weekSchedule[wd.day] = base.weekSchedule[wd.day];
    }
  }

  const days = Array.isArray(rawProgram.days) && rawProgram.days.length > 0
    ? rawProgram.days.map(d => ({
        id: String(d.id || 'A'),
        title: String(d.title || d.name || `Day ${d.id || 'A'}`),
        lifts: (Array.isArray(d.lifts) ? d.lifts : []).map(lift => {
          const cat = getExerciseById(lift.exerciseId || lift.id || lift.name, customExercises);
          const repParsed = parseRepRange(lift.reps || `${lift.repMin || 8}-${lift.repMax || 12}`);
          const repMin = Number(lift.repMin) || repParsed.repMin;
          const repMax = Number(lift.repMax) || repParsed.repMax;
          return {
            exerciseId: cat?.id || lift.exerciseId || lift.id,
            name: cat?.name || lift.name || 'Exercise',
            primaryMuscle: lift.primaryMuscle || cat?.primaryMuscle || undefined,
            sets: Math.max(1, Number(lift.sets) || cat?.sets || 2),
            repMin,
            repMax: Math.max(repMin, repMax),
            restSec: Math.max(15, Number(lift.restSec ?? lift.rest ?? cat?.rest) || 90),
            ...(Number(lift.increment) > 0 ? { increment: Number(lift.increment) } : {}),
            ...(Array.isArray(lift.alternates) && lift.alternates.length > 0 ? { alternates: [...lift.alternates] } : {}),
            ...(lift.cue ? { cue: String(lift.cue) } : {}),
          };
        }),
      }))
    : base.days;

  const rawBlock = rawProgram.block && typeof rawProgram.block === 'object' ? rawProgram.block : {};
  const normalized = {
    id: rawProgram.id || FULL_BODY_3DAY_PROGRAM_ID,
    name: rawProgram.name || 'Full Body 3-Day',
    version: Number(rawProgram.version) || 1,
    weekSchedule,
    days,
    block: {
      startDate: /^\d{4}-\d{2}-\d{2}$/.test(String(rawBlock.startDate || ''))
        ? rawBlock.startDate
        : base.block.startDate,
      lengthWeeks: Math.max(1, Math.min(52, Number(rawBlock.lengthWeeks) || base.block.lengthWeeks)),
      deload: {
        enabled: Boolean(rawBlock.deload?.enabled),
        week: Math.max(1, Number(rawBlock.deload?.week) || 4),
        setMultiplier: Math.max(0.25, Math.min(1, Number(rawBlock.deload?.setMultiplier) || 0.6)),
      },
    },
    targets: {},
  };
  normalized.targets = deriveProgramTargets(normalized, customExercises);
  return normalized;
}

export function getProgramTrainingDaysCount(program) {
  if (!program?.weekSchedule) return 0;
  let count = 0;
  for (const wd of WEEKDAY_LABELS) {
    const slot = program.weekSchedule[wd.day] ?? program.weekSchedule[String(wd.day)];
    if (slot && !slot.rest && slot.dayId) count++;
  }
  return count;
}

export function getBlockWeekInfo(block, dateKey) {
  const startDate = block?.startDate || '2026-12-04';
  const lengthWeeks = Math.max(1, Number(block?.lengthWeeks) || 8);
  const deloadCfg = block?.deload || { enabled: false, week: 4, setMultiplier: 0.6 };

  const startMs = Date.parse(`${startDate}T12:00:00`);
  const refMs = dateKey ? Date.parse(`${dateKey}T12:00:00`) : Date.now();
  if (!Number.isFinite(startMs) || !Number.isFinite(refMs)) {
    return {
      started: true,
      weekNumber: 1,
      lengthWeeks,
      isDeload: false,
      label: `Week 1 of ${lengthWeeks}`,
    };
  }

  const diffDays = Math.round((refMs - startMs) / 86400000);
  if (diffDays < 0) {
    return {
      started: false,
      daysUntilStart: Math.abs(diffDays),
      weekNumber: 1,
      lengthWeeks,
      isDeload: false,
      label: `Week 1 of ${lengthWeeks}`,
    };
  }

  const rawWeek = Math.floor(diffDays / 7) + 1;
  const weekNumber = Math.min(lengthWeeks, Math.max(1, rawWeek));
  const isDeload = Boolean(deloadCfg.enabled && rawWeek === deloadCfg.week);
  return {
    started: true,
    daysUntilStart: 0,
    weekNumber,
    rawWeek,
    lengthWeeks,
    isDeload,
    label: `Week ${weekNumber} of ${lengthWeeks}`,
  };
}

export function hydrateProgramLift(lift, customExercises = [], setMultiplier = 1) {
  const cat = getExerciseById(lift.exerciseId, customExercises);
  const reps = `${lift.repMin}-${lift.repMax}`;
  const baseSets = Math.max(1, Number(lift.sets) || cat?.sets || 2);
  const scaledSets = setMultiplier < 1 ? Math.max(1, Math.round(baseSets * setMultiplier)) : baseSets;
  const restSec = Math.max(15, Number(lift.restSec ?? cat?.rest) || 90);
  return {
    id: cat?.id || lift.exerciseId,
    exerciseId: cat?.id || lift.exerciseId,
    name: cat?.name || lift.name || 'Exercise',
    muscle: lift.primaryMuscle || cat?.primaryMuscle || 'other',
    primaryMuscle: lift.primaryMuscle || cat?.primaryMuscle || 'other',
    secondaryMuscle: cat?.secondaryMuscle || undefined,
    equipment: cat?.equipment || 'machine',
    bilateralDumbbell: Boolean(cat?.bilateralDumbbell),
    bodyweight: Boolean(cat?.bodyweight),
    sets: scaledSets,
    repMin: Number(lift.repMin) || 8,
    repMax: Number(lift.repMax) || 12,
    reps,
    rest: restSec,
    restSeconds: restSec,
    increment: Number(lift.increment) > 0 ? Number(lift.increment) : undefined,
    alternates: Array.isArray(lift.alternates) ? [...lift.alternates] : undefined,
    cue: lift.cue || cat?.cue || '',
  };
}

export function resolveProgramDay(program, dateOrDow, customExercises = []) {
  if (!program) return null;
  const dow = toDayOfWeek(dateOrDow);
  const dateKey = typeof dateOrDow === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrDow.trim())
    ? dateOrDow.trim()
    : null;
  const slot = program.weekSchedule?.[dow] ?? program.weekSchedule?.[String(dow)];
  const blockInfo = getBlockWeekInfo(program.block, dateKey);

  if (!slot || slot.rest || !slot.dayId) {
    return {
      isRest: true,
      dayId: null,
      dow,
      name: 'Rest Day',
      title: 'Rest Day',
      weekNumber: blockInfo.weekNumber,
      lengthWeeks: blockInfo.lengthWeeks,
      isDeload: blockInfo.isDeload,
      programId: program.id,
      exercises: [],
    };
  }

  const dayObj = (program.days || []).find(d => d.id === slot.dayId);
  if (!dayObj) {
    return {
      isRest: true,
      dayId: null,
      dow,
      name: 'Rest Day',
      title: 'Rest Day',
      weekNumber: blockInfo.weekNumber,
      lengthWeeks: blockInfo.lengthWeeks,
      isDeload: false,
      programId: program.id,
      exercises: [],
    };
  }

  const mult = blockInfo.isDeload ? (program.block?.deload?.setMultiplier || 0.6) : 1;
  return {
    isRest: false,
    dayId: dayObj.id,
    dow,
    name: dayObj.title,
    title: dayObj.title,
    weekNumber: blockInfo.weekNumber,
    lengthWeeks: blockInfo.lengthWeeks,
    isDeload: blockInfo.isDeload,
    programId: program.id,
    exercises: (dayObj.lifts || []).map(l => hydrateProgramLift(l, customExercises, mult)),
  };
}

export function programToSplitShape(program, customExercises = []) {
  if (!program) return null;
  const days = {};
  for (const wd of WEEKDAY_LABELS) {
    const resolved = resolveProgramDay(program, wd.day, customExercises);
    days[wd.day] = {
      name: resolved.title,
      title: resolved.title,
      dayId: resolved.dayId,
      isRest: resolved.isRest,
      exercises: resolved.exercises,
    };
  }
  return {
    id: program.id,
    name: program.name,
    description: `${getProgramTrainingDaysCount(program)}-day block · ${program.block?.lengthWeeks || 8} weeks`,
    isProgram: true,
    programId: program.id,
    days,
  };
}

export function syncSplitEditIntoProgram(program, dayOfWeek, dayConfig, customExercises = []) {
  const next = normalizeProgram(program, customExercises);
  const dow = toDayOfWeek(dayOfWeek);
  const isRest = Boolean(dayConfig?.isRest);

  if (isRest) {
    next.weekSchedule[dow] = { rest: true };
  } else {
    const existingSlot = next.weekSchedule[dow];
    let dayId = existingSlot && !existingSlot.rest && existingSlot.dayId ? existingSlot.dayId : null;
    if (!dayId) {
      // Assign next available day id (e.g. 'D', 'E', or first unscheduled day, or custom day id)
      const usedDayIds = new Set(
        Object.values(next.weekSchedule).filter(s => s && !s.rest && s.dayId).map(s => s.dayId)
      );
      const unscheduled = next.days.find(d => !usedDayIds.has(d.id));
      if (unscheduled) {
        dayId = unscheduled.id;
      } else {
        const candidates = ['D', 'E', 'F', 'G', 'A', 'B', 'C'];
        dayId = candidates.find(id => !next.days.some(d => d.id === id)) || `D${dow}`;
        next.days.push({
          id: dayId,
          title: dayConfig.name || `Day ${dayId}`,
          lifts: [],
        });
      }
    }

    next.weekSchedule[dow] = { dayId };
    const dayObj = next.days.find(d => d.id === dayId);
    if (dayObj) {
      if (dayConfig.name && dayConfig.name !== 'Rest Day') {
        dayObj.title = String(dayConfig.name);
      } else if (!dayObj.title || dayObj.title === 'Rest Day') {
        dayObj.title = `Training Day ${dayId}`;
      }
      if (Array.isArray(dayConfig.exercises)) {
        dayObj.lifts = dayConfig.exercises.map(ex => {
          const cat = getExerciseById(ex.exerciseId || ex.id || ex.name, customExercises);
          const repParsed = parseRepRange(ex.reps || ex.repRange || `${ex.repMin || 8}-${ex.repMax || 12}`);
          const repMin = Number(ex.repMin) || repParsed.repMin;
          const repMax = Number(ex.repMax) || repParsed.repMax;
          return {
            exerciseId: cat?.id || ex.exerciseId || ex.id,
            name: cat?.name || ex.name || 'Exercise',
            primaryMuscle: ex.primaryMuscle || ex.muscle || cat?.primaryMuscle,
            sets: Math.max(1, Number(ex.sets) || 2),
            repMin,
            repMax: Math.max(repMin, repMax),
            restSec: Math.max(15, Number(ex.restSec ?? ex.restSeconds ?? ex.rest ?? cat?.rest) || 90),
            ...(Number(ex.increment) > 0 ? { increment: Number(ex.increment) } : {}),
            ...(Array.isArray(ex.alternates) && ex.alternates.length > 0 ? { alternates: [...ex.alternates] } : {}),
            ...(ex.cue ? { cue: String(ex.cue) } : {}),
          };
        });
      }
    }
  }

  next.targets = deriveProgramTargets(next, customExercises);
  return next;
}

export function computePlannedWeeklyVolume(programOrSplit, customExercises = []) {
  if (programOrSplit && programOrSplit.weekSchedule && Array.isArray(programOrSplit.days)) {
    return deriveProgramTargets(programOrSplit, customExercises);
  }
  const counts = {};
  for (const m of ANALYTICS_MUSCLES) counts[m.id] = 0;
  for (const wd of WEEKDAY_LABELS) {
    const cfg = programOrSplit?.days?.[wd.day] ?? programOrSplit?.days?.[String(wd.day)];
    if (!cfg || cfg.isRest) continue;
    for (const ex of cfg.exercises || []) {
      const cat = getExerciseById(ex.exerciseId || ex.id || ex.name, customExercises);
      const m = ex.primaryMuscle || ex.muscle || cat?.primaryMuscle;
      if (counts[m] !== undefined) counts[m] += Math.max(1, Number(ex.sets) || 1);
    }
  }
  return counts;
}
