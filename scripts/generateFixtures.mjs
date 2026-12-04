import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { encryptVaultPayload } from '../legacy-reference/src/data/backupCrypto.js';
import { createFullBody3DayProgram, programToSplitShape } from '../legacy-reference/src/data/program.js';

const ROOT = process.cwd();
const FIXTURES_DIR = path.join(ROOT, 'fixtures');
mkdirSync(FIXTURES_DIR, { recursive: true });

export const GOLDEN_V1_PASSPHRASE = 'haki-golden-v1-pass';

function makeBaseProfile(overrides = {}) {
  const program = createFullBody3DayProgram();
  program.block = { startDate: '2026-01-05', lengthWeeks: 8, deload: false };
  return {
    id: 'default',
    name: 'Arjun Mehta',
    tagline: 'Lean hypertrophy block',
    unit: 'kg',
    defaultRestSeconds: 90,
    autoStartRest: true,
    hapticsEnabled: true,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    hasCompletedSetup: true,
    hasDismissedEffortTip: false,
    lastBackupAt: '2026-12-01T12:00:00.000Z',
    createdAt: '2026-01-01T08:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: program.id,
    program,
    split: programToSplitShape(program),
    weightGoal: { targetWeightKg: 74, direction: 'gain', weeklyRateKg: 0.25 },
    muscleTargets: program.targets,
    customExercises: [],
    workouts: [],
    weights: [],
    measurements: [],
    ...overrides,
  };
}

function wrapBundle(profile, exportedAt = '2026-12-04T12:00:00.000Z') {
  return {
    app: 'haki',
    version: '3.0.0',
    schemaVersion: 3,
    exportedAt,
    theme: 'dark',
    activeProfileId: profile.id,
    profiles: [profile],
  };
}

// 1. empty.json — clean new vault
const emptyProfile = makeBaseProfile({
  name: 'New Lifter',
  hasCompletedSetup: false,
  lastBackupAt: null,
  weightGoal: null,
});
const emptyBundle = wrapBundle(emptyProfile, '2026-12-04T00:00:00.000Z');

// 2. light.json — edge cases from Phase 0 audit
const lightWorkouts = [
  // Latest session in December 2026 (tests History monthly rollup never dropping Latest!)
  {
    id: 'wk_light_dec_02',
    dateKey: '2026-12-04',
    name: 'Full Body A',
    programId: 'fullbody-3day-v1',
    programDayId: 'A',
    startTime: '2026-12-04T07:00:00.000Z',
    endTime: '2026-12-04T07:52:00.000Z',
    durationMinutes: 52,
    exercises: [
      {
        id: 'ex_1',
        exerciseId: 'incline_bench',
        name: 'Incline Barbell Bench Press',
        primaryMuscle: 'chest',
        secondaryMuscle: 'shoulders',
        equipment: 'barbell',
        sets: [
          { id: 's1', setNumber: 1, weightKg: 40, reps: 10, setType: 'warmup', isCompleted: true },
          { id: 's2', setNumber: 2, weightKg: 72.5, reps: 8, setType: 'working', isCompleted: true, isPR: true },
          { id: 's3', setNumber: 3, weightKg: 72.5, reps: 8, setType: 'working', isCompleted: true },
        ],
      },
      {
        id: 'ex_2',
        exerciseId: 'lateral_raise_machine',
        name: 'Machine Lateral Raise',
        primaryMuscle: 'shoulders',
        equipment: 'machine',
        incrementKg: 1.25,
        sets: [
          { id: 's4', setNumber: 1, weightKg: 11.25, reps: 14, setType: 'working', isCompleted: true },
          { id: 's5', setNumber: 2, weightKg: 11.25, reps: 15, setType: 'working', isCompleted: true },
          { id: 's6', setNumber: 3, weightKg: 1.25, reps: 12, setType: 'working', isCompleted: true },
        ],
      },
      {
        id: 'ex_3',
        exerciseId: 'lat_pulldown',
        name: 'Lat Pulldown (Wide Grip)',
        primaryMuscle: 'back',
        secondaryMuscle: 'biceps',
        equipment: 'cable',
        sets: [
          { id: 's7', setNumber: 1, weightKg: 65, reps: 10, setType: 'working', isCompleted: true },
          { id: 's8', setNumber: 2, weightKg: 65, reps: 10, setType: 'working', isCompleted: true },
        ],
      },
    ],
  },
  // Earlier session in December 2026 with tied primary muscles (Chest 2 sets vs Back 2 sets, plus Face Pull secondary back)
  {
    id: 'wk_light_dec_01',
    dateKey: '2026-12-02',
    name: 'Full Body B',
    programId: 'fullbody-3day-v1',
    programDayId: 'B',
    startTime: '2026-12-02T07:00:00.000Z',
    endTime: '2026-12-02T07:48:00.000Z',
    durationMinutes: 48,
    exercises: [
      {
        id: 'ex_b1',
        exerciseId: 'bench',
        name: 'Flat Barbell Bench Press',
        primaryMuscle: 'chest',
        secondaryMuscle: 'triceps',
        equipment: 'barbell',
        sets: [
          { id: 'sb1', setNumber: 1, weightKg: 80, reps: 5, setType: 'working', isCompleted: true },
          { id: 'sb2', setNumber: 2, weightKg: 80, reps: 5, setType: 'working', isCompleted: true },
        ],
      },
      {
        id: 'ex_b2',
        exerciseId: 'machine_row',
        name: 'Chest-Supported Machine Row',
        primaryMuscle: 'back',
        secondaryMuscle: 'biceps',
        equipment: 'machine',
        sets: [
          { id: 'sb3', setNumber: 1, weightKg: 60, reps: 10, setType: 'working', isCompleted: true },
          { id: 'sb4', setNumber: 2, weightKg: 60, reps: 10, setType: 'working', isCompleted: true },
        ],
      },
      {
        id: 'ex_b3',
        exerciseId: 'face_pull',
        name: 'Face Pull (Rope)',
        primaryMuscle: 'shoulders',
        secondaryMuscle: 'back',
        equipment: 'cable',
        sets: [
          { id: 'sb5', setNumber: 1, weightKg: 25, reps: 15, setType: 'working', isCompleted: true },
        ],
      },
    ],
  },
  // Warm-up-only session (MUST be excluded from hasCompletedWorkingSets, streaks, and rollups!)
  {
    id: 'wk_light_warmup_only',
    dateKey: '2026-12-01',
    name: 'Mobility Warmup Only',
    startTime: '2026-12-01T07:00:00.000Z',
    endTime: '2026-12-01T07:15:00.000Z',
    durationMinutes: 15,
    exercises: [
      {
        id: 'ex_wu',
        exerciseId: 'bench',
        name: 'Flat Barbell Bench Press',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        sets: [
          { id: 'swu1', setNumber: 1, weightKg: 20, reps: 12, setType: 'warmup', isCompleted: true },
        ],
      },
    ],
  },
  // Week prior (Nov 2026 — 3 sessions meeting 3/3 weekly target)
  {
    id: 'wk_light_nov_03',
    dateKey: '2026-11-27',
    name: 'Full Body C',
    programId: 'fullbody-3day-v1',
    programDayId: 'C',
    startTime: '2026-11-27T07:00:00.000Z',
    endTime: '2026-11-27T07:45:00.000Z',
    durationMinutes: 45,
    exercises: [
      {
        id: 'ex_n3_1',
        exerciseId: 'incline_bench',
        name: 'Incline Barbell Bench Press',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        sets: [
          { id: 'sn31', setNumber: 1, weightKg: 70, reps: 8, setType: 'working', isCompleted: true },
          { id: 'sn32', setNumber: 2, weightKg: 70, reps: 8, setType: 'working', isCompleted: true },
        ],
      },
    ],
  },
  {
    id: 'wk_light_nov_02',
    dateKey: '2026-11-25',
    name: 'Full Body B',
    programId: 'fullbody-3day-v1',
    programDayId: 'B',
    startTime: '2026-11-25T07:00:00.000Z',
    endTime: '2026-11-25T07:45:00.000Z',
    durationMinutes: 45,
    exercises: [
      {
        id: 'ex_n2_1',
        exerciseId: 'rdl',
        name: 'Romanian Deadlift',
        primaryMuscle: 'hamstrings',
        equipment: 'barbell',
        sets: [
          { id: 'sn21', setNumber: 1, weightKg: 100, reps: 8, setType: 'working', isCompleted: true },
          { id: 'sn22', setNumber: 2, weightKg: 100, reps: 8, setType: 'working', isCompleted: true },
        ],
      },
    ],
  },
  {
    id: 'wk_light_nov_01',
    dateKey: '2026-11-23',
    name: 'Full Body A',
    programId: 'fullbody-3day-v1',
    programDayId: 'A',
    startTime: '2026-11-23T07:00:00.000Z',
    endTime: '2026-11-23T07:50:00.000Z',
    durationMinutes: 50,
    exercises: [
      {
        id: 'ex_n1_1',
        exerciseId: 'pull_ups',
        name: 'Pull-Ups',
        primaryMuscle: 'back',
        equipment: 'bodyweight',
        bodyweight: true,
        sets: [
          { id: 'sn11', setNumber: 1, weightKg: 0, reps: 10, setType: 'working', isCompleted: true },
          { id: 'sn12', setNumber: 2, weightKg: 5, reps: 8, setType: 'working', isCompleted: true },
        ],
      },
    ],
  },
];

const lightWeights = [
  { id: 'wt_01', dateKey: '2026-11-23', weightKg: 71.2 },
  { id: 'wt_02', dateKey: '2026-11-27', weightKg: 71.5 },
  { id: 'wt_03', dateKey: '2026-12-01', weightKg: 71.8 },
  { id: 'wt_04', dateKey: '2026-12-04', weightKg: 72.0 },
];

const lightMeasurements = [
  { id: 'ms_01', dateKey: '2026-11-24', waistCm: 79.5, chestCm: 102.0, armsCm: 36.2 },
  { id: 'ms_02', dateKey: '2026-12-04', waistCm: 79.2, chestCm: 102.6, armsCm: 36.5 },
];

const lightProfile = makeBaseProfile({
  workouts: lightWorkouts,
  weights: lightWeights,
  measurements: lightMeasurements,
});
const lightBundle = wrapBundle(lightProfile);

// 3. heavy.json — 52 weeks x 3 sessions/week = 156 workouts across 12 calendar months
const heavyWorkouts = [];
const heavyWeights = [];
const heavyMeasurements = [];
const startDateUtc = Date.UTC(2025, 11, 8, 12, 0, 0); // Mon Dec 8, 2025
const dayOffsets = [0, 2, 4]; // Mon, Wed, Fri
const dayTemplates = [
  {
    dayId: 'A',
    name: 'Full Body A',
    exercises: [
      { exerciseId: 'incline_bench', name: 'Incline Barbell Bench Press', primaryMuscle: 'chest', equipment: 'barbell', baseKg: 60, inc: 0.5, reps: 8, sets: 3 },
      { exerciseId: 'lat_pulldown', name: 'Lat Pulldown (Wide Grip)', primaryMuscle: 'back', equipment: 'cable', baseKg: 55, inc: 0.5, reps: 10, sets: 3 },
      { exerciseId: 'lateral_raise_machine', name: 'Machine Lateral Raise', primaryMuscle: 'shoulders', equipment: 'machine', baseKg: 10, inc: 0.25, reps: 14, sets: 3 },
      { exerciseId: 'leg_press', name: 'Leg Press', primaryMuscle: 'quads', equipment: 'machine', baseKg: 140, inc: 1.25, reps: 10, sets: 3 },
    ],
  },
  {
    dayId: 'B',
    name: 'Full Body B',
    exercises: [
      { exerciseId: 'bench', name: 'Flat Barbell Bench Press', primaryMuscle: 'chest', equipment: 'barbell', baseKg: 70, inc: 0.5, reps: 6, sets: 3 },
      { exerciseId: 'rdl', name: 'Romanian Deadlift', primaryMuscle: 'hamstrings', equipment: 'barbell', baseKg: 90, inc: 1, reps: 8, sets: 3 },
      { exerciseId: 'machine_row', name: 'Chest-Supported Machine Row', primaryMuscle: 'back', equipment: 'machine', baseKg: 52.5, inc: 0.5, reps: 10, sets: 3 },
      { exerciseId: 'overhead_triceps_ext', name: 'Overhead Cable Triceps Extension', primaryMuscle: 'triceps', equipment: 'cable', baseKg: 25, inc: 0.25, reps: 12, sets: 2 },
    ],
  },
  {
    dayId: 'C',
    name: 'Full Body C',
    exercises: [
      { exerciseId: 'incline_db_press', name: 'Incline Dumbbell Press', primaryMuscle: 'chest', equipment: 'dumbbell', baseKg: 24, inc: 0.25, reps: 10, sets: 3 },
      { exerciseId: 'back_squat', name: 'Barbell Back Squat', primaryMuscle: 'quads', equipment: 'barbell', baseKg: 95, inc: 1, reps: 6, sets: 3 },
      { exerciseId: 'leg_curl', name: 'Seated / Lying Leg Curl', primaryMuscle: 'hamstrings', equipment: 'machine', baseKg: 45, inc: 0.5, reps: 12, sets: 2 },
      { exerciseId: 'ez_bar_curl', name: 'EZ-Bar Bicep Curl', primaryMuscle: 'biceps', equipment: 'barbell', baseKg: 27.5, inc: 0.25, reps: 10, sets: 2 },
    ],
  },
];

for (let wk = 0; wk < 52; wk++) {
  for (let dIdx = 0; dIdx < 3; dIdx++) {
    const dayUtc = new Date(startDateUtc + (wk * 7 + dayOffsets[dIdx]) * 86400000);
    const dateKey = dayUtc.toISOString().slice(0, 10);
    const tpl = dayTemplates[dIdx];
    const id = `wk_heavy_${String(wk).padStart(2, '0')}_${tpl.dayId}`;
    heavyWorkouts.push({
      id,
      dateKey,
      name: tpl.name,
      programId: 'fullbody-3day-v1',
      programDayId: tpl.dayId,
      startTime: `${dateKey}T07:00:00.000Z`,
      endTime: `${dateKey}T07:50:00.000Z`,
      durationMinutes: 46 + ((wk + dIdx) % 12),
      exercises: tpl.exercises.map((ex, eIdx) => {
        const progressedKg = Math.round((ex.baseKg + Math.floor(wk / 2) * ex.inc) * 100) / 100;
        return {
          id: `${id}_e${eIdx}`,
          exerciseId: ex.exerciseId,
          name: ex.name,
          primaryMuscle: ex.primaryMuscle,
          equipment: ex.equipment,
          sets: Array.from({ length: ex.sets }, (_, sIdx) => ({
            id: `${id}_e${eIdx}_s${sIdx + 1}`,
            setNumber: sIdx + 1,
            weightKg: progressedKg,
            reps: ex.reps,
            setType: 'working',
            isCompleted: true,
            isPR: wk === 51 && sIdx === 0 && eIdx === 0,
          })),
        };
      }),
    });
  }

  // Weekly weigh-in
  const wtUtc = new Date(startDateUtc + wk * 7 * 86400000);
  const wtDateKey = wtUtc.toISOString().slice(0, 10);
  heavyWeights.push({
    id: `wt_heavy_${String(wk).padStart(2, '0')}`,
    dateKey: wtDateKey,
    weightKg: Math.round((68 + wk * 0.1) * 10) / 10,
  });

  if (wk % 4 === 0) {
    heavyMeasurements.push({
      id: `ms_heavy_${String(wk).padStart(2, '0')}`,
      dateKey: wtDateKey,
      waistCm: Math.round((80 - wk * 0.02) * 10) / 10,
      chestCm: Math.round((100 + wk * 0.06) * 10) / 10,
      armsCm: Math.round((35 + wk * 0.04) * 10) / 10,
    });
  }
}

const heavyProfile = makeBaseProfile({
  workouts: heavyWorkouts.reverse(),
  weights: heavyWeights.reverse(),
  measurements: heavyMeasurements.reverse(),
});
const heavyBundle = wrapBundle(heavyProfile);

writeFileSync(path.join(FIXTURES_DIR, 'empty.json'), JSON.stringify(emptyBundle, null, 2) + '\n');
writeFileSync(path.join(FIXTURES_DIR, 'light.json'), JSON.stringify(lightBundle, null, 2) + '\n');
writeFileSync(path.join(FIXTURES_DIR, 'heavy.json'), JSON.stringify(heavyBundle, null, 2) + '\n');

// 4. golden-v1.haki — encrypted by the REAL legacy-reference Web Crypto implementation!
const goldenV1Encrypted = await encryptVaultPayload(lightBundle, GOLDEN_V1_PASSPHRASE);
writeFileSync(
  path.join(FIXTURES_DIR, 'golden-v1.haki'),
  JSON.stringify(goldenV1Encrypted, null, 2) + '\n'
);

console.log(
  `Generated fixtures: empty.json (0 workouts), light.json (${lightWorkouts.length} workouts), heavy.json (${heavyWorkouts.length} workouts), golden-v1.haki (compressed=${goldenV1Encrypted.compressed})`
);
