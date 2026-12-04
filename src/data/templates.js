/**
 * HAKI Split Presets (2 to 6 days/week)
 * Day indices follow JS getDay(): 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
 */

export const WEEKDAY_LABELS = [
  { day: 1, short: 'Mon', full: 'Monday' },
  { day: 2, short: 'Tue', full: 'Tuesday' },
  { day: 3, short: 'Wed', full: 'Wednesday' },
  { day: 4, short: 'Thu', full: 'Thursday' },
  { day: 5, short: 'Fri', full: 'Friday' },
  { day: 6, short: 'Sat', full: 'Saturday' },
  { day: 0, short: 'Sun', full: 'Sunday' },
];

function ex(id, name, muscle, sets = 3, reps = '8-12', rest = 90) {
  return { id, name, muscle, sets, reps, rest };
}

export const SPLIT_PRESETS = [
  {
    id: 'full_body_3',
    name: 'Full Body (3 Days)',
    description: 'Mon / Wed / Fri compound lift focus with 4 recovery days.',
    days: {
      1: {
        name: 'Full Body A',
        isRest: false,
        exercises: [
          ex('back_squat', 'Barbell Back Squat', 'quads', 3, '6-8', 150),
          ex('bench', 'Flat Barbell Bench Press', 'chest', 3, '6-10', 150),
          ex('barbell_row', 'Barbell Bent-Over Row', 'back', 3, '8-10', 120),
          ex('lateral_raise_db', 'Dumbbell Lateral Raise', 'shoulders', 3, '12-15', 60),
        ]
      },
      2: { name: 'Rest Day', isRest: true, exercises: [] },
      3: {
        name: 'Full Body B',
        isRest: false,
        exercises: [
          ex('rdl', 'Romanian Deadlift', 'hamstrings', 3, '8-10', 150),
          ex('ohp', 'Barbell Overhead Press', 'shoulders', 3, '6-10', 120),
          ex('lat_pulldown', 'Lat Pulldown (Wide Grip)', 'back', 3, '8-12', 90),
          ex('ez_bar_curl', 'EZ-Bar Bicep Curl', 'biceps', 2, '10-12', 75),
        ]
      },
      4: { name: 'Rest Day', isRest: true, exercises: [] },
      5: {
        name: 'Full Body C',
        isRest: false,
        exercises: [
          ex('leg_press', 'Leg Press', 'quads', 3, '10-12', 120),
          ex('incline_db_press', 'Incline Dumbbell Press', 'chest', 3, '8-12', 120),
          ex('cable_row', 'Seated Cable Row', 'back', 3, '8-12', 90),
          ex('triceps_pushdown', 'Triceps Pushdown (Bar)', 'triceps', 2, '10-12', 75),
        ]
      },
      6: { name: 'Rest Day', isRest: true, exercises: [] },
      0: { name: 'Rest Day', isRest: true, exercises: [] },
    }
  },
  {
    id: 'upper_lower_4',
    name: 'Upper / Lower (4 Days)',
    description: 'Balanced 4-day hypertrophy & strength split (Mon, Tue, Thu, Fri).',
    days: {
      1: {
        name: 'Upper A',
        isRest: false,
        exercises: [
          ex('bench', 'Flat Barbell Bench Press', 'chest', 3, '6-10', 150),
          ex('barbell_row', 'Barbell Bent-Over Row', 'back', 3, '8-10', 120),
          ex('seated_db_press', 'Seated Dumbbell Shoulder Press', 'shoulders', 3, '8-12', 120),
          ex('lat_pulldown', 'Lat Pulldown (Wide Grip)', 'back', 3, '8-12', 90),
          ex('triceps_pushdown', 'Triceps Pushdown (Bar)', 'triceps', 2, '10-12', 60),
        ]
      },
      2: {
        name: 'Lower A',
        isRest: false,
        exercises: [
          ex('back_squat', 'Barbell Back Squat', 'quads', 3, '6-8', 180),
          ex('rdl', 'Romanian Deadlift', 'hamstrings', 3, '8-10', 150),
          ex('leg_extension', 'Leg Extension Machine', 'quads', 3, '12-15', 75),
          ex('calf_raise', 'Standing Calf Raise', 'calves', 4, '12-20', 60),
        ]
      },
      3: { name: 'Rest Day', isRest: true, exercises: [] },
      4: {
        name: 'Upper B',
        isRest: false,
        exercises: [
          ex('incline_db_press', 'Incline Dumbbell Press', 'chest', 3, '8-12', 120),
          ex('cable_row', 'Seated Cable Row', 'back', 3, '8-12', 90),
          ex('lateral_raise_db', 'Dumbbell Lateral Raise', 'shoulders', 3, '12-15', 60),
          ex('ez_bar_curl', 'EZ-Bar Bicep Curl', 'biceps', 3, '8-12', 75),
          ex('face_pull', 'Face Pull (Rope)', 'shoulders', 3, '12-15', 60),
        ]
      },
      5: {
        name: 'Lower B',
        isRest: false,
        exercises: [
          ex('leg_press', 'Leg Press', 'quads', 3, '10-12', 120),
          ex('leg_curl', 'Seated / Lying Leg Curl', 'hamstrings', 3, '10-15', 90),
          ex('bulgarian_split_squat', 'Bulgarian Split Squat', 'quads', 3, '8-12', 120),
          ex('cable_crunch', 'Cable Crunch', 'core', 3, '12-15', 60),
        ]
      },
      6: { name: 'Rest Day', isRest: true, exercises: [] },
      0: { name: 'Rest Day', isRest: true, exercises: [] },
    }
  },
  {
    id: 'science_5day',
    name: '5-Day Hypertrophy',
    description: 'Chest & Back, Legs & Delts, Arms focus with Wednesday & Sunday rest.',
    days: {
      1: {
        name: 'Chest & Back A',
        isRest: false,
        exercises: [
          ex('incline_bench', 'Incline Barbell Bench Press', 'chest', 2, '6-10', 150),
          ex('machine_row', 'Chest-Supported Machine Row', 'back', 2, '8-12', 120),
          ex('machine_chest_press', 'Seated Chest Press Machine', 'chest', 2, '8-12', 120),
          ex('lat_pulldown', 'Lat Pulldown (Wide Grip)', 'back', 2, '8-12', 90),
          ex('pec_deck', 'Pec Deck / Machine Fly', 'chest', 2, '10-15', 75),
        ]
      },
      2: {
        name: 'Legs & Shoulders A',
        isRest: false,
        exercises: [
          ex('leg_press', 'Leg Press', 'quads', 2, '8-12', 150),
          ex('rdl', 'Romanian Deadlift', 'hamstrings', 2, '8-12', 150),
          ex('leg_extension', 'Leg Extension Machine', 'quads', 2, '10-15', 90),
          ex('leg_curl', 'Seated / Lying Leg Curl', 'hamstrings', 2, '10-15', 90),
          ex('shoulder_press_machine', 'Machine Shoulder Press', 'shoulders', 2, '6-10', 120),
          ex('lateral_raise_machine', 'Machine Lateral Raise', 'shoulders', 3, '12-15', 60),
        ]
      },
      3: { name: 'Rest Day', isRest: true, exercises: [] },
      4: {
        name: 'Chest & Back B',
        isRest: false,
        exercises: [
          ex('bench', 'Flat Barbell Bench Press', 'chest', 2, '6-10', 150),
          ex('cable_row', 'Seated Cable Row', 'back', 2, '8-12', 120),
          ex('incline_db_press', 'Incline Dumbbell Press', 'chest', 2, '8-12', 120),
          ex('close_grip_lat_pulldown', 'Close-Grip Lat Pulldown', 'back', 2, '8-12', 90),
          ex('pec_deck', 'Pec Deck / Machine Fly', 'chest', 2, '10-15', 75),
        ]
      },
      5: {
        name: 'Arms',
        isRest: false,
        exercises: [
          ex('ez_bar_curl', 'EZ-Bar Bicep Curl', 'biceps', 2, '8-12', 90),
          ex('overhead_triceps_ext', 'Overhead Cable Triceps Extension', 'triceps', 2, '10-15', 90),
          ex('hammer_curl', 'Dumbbell Hammer Curl', 'biceps', 2, '8-12', 90),
          ex('triceps_pushdown', 'Triceps Pushdown (Bar)', 'triceps', 2, '10-15', 90),
          ex('incline_db_curl', 'Incline Dumbbell Curl', 'biceps', 2, '8-12', 75),
        ]
      },
      6: {
        name: 'Legs & Shoulders B',
        isRest: false,
        exercises: [
          ex('leg_curl', 'Seated / Lying Leg Curl', 'hamstrings', 2, '10-15', 90),
          ex('leg_extension', 'Leg Extension Machine', 'quads', 2, '10-15', 90),
          ex('hack_squat', 'Hack Squat Machine', 'quads', 2, '8-12', 150),
          ex('shoulder_press_machine', 'Machine Shoulder Press', 'shoulders', 2, '6-10', 120),
          ex('lateral_raise_db', 'Dumbbell Lateral Raise', 'shoulders', 3, '12-15', 60),
        ]
      },
      0: { name: 'Rest Day', isRest: true, exercises: [] },
    }
  },
  {
    id: 'ppl_6day',
    name: 'Push / Pull / Legs (6 Days)',
    description: 'High-frequency 6-day split with Sunday rest.',
    days: {
      1: {
        name: 'Push A',
        isRest: false,
        exercises: [
          ex('bench', 'Flat Barbell Bench Press', 'chest', 3, '6-10', 150),
          ex('ohp', 'Barbell Overhead Press', 'shoulders', 3, '8-10', 120),
          ex('incline_db_press', 'Incline Dumbbell Press', 'chest', 3, '8-12', 120),
          ex('lateral_raise_db', 'Dumbbell Lateral Raise', 'shoulders', 3, '12-15', 60),
          ex('triceps_pushdown', 'Triceps Pushdown (Bar)', 'triceps', 3, '10-12', 60),
        ]
      },
      2: {
        name: 'Pull A',
        isRest: false,
        exercises: [
          ex('barbell_row', 'Barbell Bent-Over Row', 'back', 3, '8-10', 120),
          ex('lat_pulldown', 'Lat Pulldown (Wide Grip)', 'back', 3, '8-12', 90),
          ex('face_pull', 'Face Pull (Rope)', 'shoulders', 3, '12-15', 60),
          ex('ez_bar_curl', 'EZ-Bar Bicep Curl', 'biceps', 3, '8-12', 75),
        ]
      },
      3: {
        name: 'Legs A',
        isRest: false,
        exercises: [
          ex('back_squat', 'Barbell Back Squat', 'quads', 3, '6-8', 180),
          ex('rdl', 'Romanian Deadlift', 'hamstrings', 3, '8-10', 150),
          ex('leg_extension', 'Leg Extension Machine', 'quads', 3, '12-15', 75),
          ex('calf_raise', 'Standing Calf Raise', 'calves', 4, '12-20', 60),
        ]
      },
      4: {
        name: 'Push B',
        isRest: false,
        exercises: [
          ex('incline_bench', 'Incline Barbell Bench Press', 'chest', 3, '6-10', 150),
          ex('seated_db_press', 'Seated Dumbbell Shoulder Press', 'shoulders', 3, '8-12', 120),
          ex('pec_deck', 'Pec Deck / Machine Fly', 'chest', 3, '10-15', 75),
          ex('cable_lateral', 'Cable Lateral Raise', 'shoulders', 3, '12-15', 60),
          ex('overhead_triceps_ext', 'Overhead Cable Triceps Extension', 'triceps', 3, '10-15', 75),
        ]
      },
      5: {
        name: 'Pull B',
        isRest: false,
        exercises: [
          ex('pull_ups', 'Pull-Ups', 'back', 3, '6-12', 120),
          ex('cable_row', 'Seated Cable Row', 'back', 3, '8-12', 90),
          ex('rear_delt_fly', 'Reverse Pec Deck / Rear Delt Fly', 'shoulders', 3, '12-15', 60),
          ex('hammer_curl', 'Dumbbell Hammer Curl', 'biceps', 3, '8-12', 75),
        ]
      },
      6: {
        name: 'Legs B',
        isRest: false,
        exercises: [
          ex('leg_press', 'Leg Press', 'quads', 3, '10-12', 120),
          ex('leg_curl', 'Seated / Lying Leg Curl', 'hamstrings', 3, '10-15', 90),
          ex('bulgarian_split_squat', 'Bulgarian Split Squat', 'quads', 3, '8-12', 120),
          ex('cable_crunch', 'Cable Crunch', 'core', 3, '12-15', 60),
        ]
      },
      0: { name: 'Rest Day', isRest: true, exercises: [] },
    }
  },
];

export function cloneSplit(split) {
  return JSON.parse(JSON.stringify(split));
}

export function getDefaultSplit() {
  return cloneSplit(SPLIT_PRESETS[2]); // 5-Day Hypertrophy
}
