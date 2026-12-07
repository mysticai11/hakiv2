/**
 * HAKI Exercise Catalog — Single Source of Truth
 * Preserves canonical IDs & legacy aliases so imported backups map seamlessly.
 * Includes secondary muscles, bodyweight flags, and bilateral dumbbell indicators.
 */

export const MUSCLE_META = {
  chest: { label: 'Chest', color: '#FF552E' },
  back: { label: 'Back', color: '#38BDF8' },
  shoulders: { label: 'Shoulders', color: '#F59E0B' },
  biceps: { label: 'Biceps', color: '#A855F7' },
  triceps: { label: 'Triceps', color: '#EC4899' },
  quads: { label: 'Quads', color: '#22C55E' },
  hamstrings: { label: 'Hamstrings', color: '#14B8A6' },
  glutes: { label: 'Glutes', color: '#F97316' },
  calves: { label: 'Calves', color: '#6366F1' },
  core: { label: 'Core', color: '#EAB308' },
  other: { label: 'Other', color: '#71717A' },
};

export const EXERCISE_CATALOG = [
  // Back & Lats
  { id: 'lat_pulldown', legacyIds: ['lib_lat_pulldown', 'ex_lat_pulldown'], name: 'Lat Pulldown (Wide Grip)', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Wide overhand grip, drive elbows down toward hips' },
  { id: 'close_grip_lat_pulldown', legacyIds: [], name: 'Close-Grip Lat Pulldown', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '8-12', rest: 90, cue: 'V-bar grip, tuck elbows tight to ribs' },
  { id: 'supinated_lat_pulldown', legacyIds: [], name: 'Underhand Lat Pulldown', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Supinated grip, drive elbows down smoothly' },
  { id: 'neutral_lat_pulldown', legacyIds: [], name: 'Neutral-Grip Lat Pulldown', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Palms facing each other, shoulder friendly' },
  { id: 'single_arm_lat_pulldown', legacyIds: [], name: 'Single-Arm Cable Pulldown', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '10-12', rest: 60, cue: 'Unilateral lat focus with full stretch' },
  { id: 'straight_arm_pulldown', legacyIds: [], name: 'Straight-Arm Cable Pushdown', primaryMuscle: 'back', movementPattern: 'pull_vertical', equipment: 'cable', swapGroup: 'vertical_pull', sets: 3, reps: '12-15', rest: 60, cue: 'Arms straight, sweep bar down to thighs' },
  { id: 'machine_row', legacyIds: ['machine_row_b'], name: 'Chest-Supported Machine Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'machine', swapGroup: 'horizontal_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Drive elbows back, squeeze upper and mid back' },
  { id: 'cable_row', legacyIds: ['lib_cable_row'], name: 'Seated Cable Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'cable', swapGroup: 'horizontal_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Pull handle to lower abdomen, control the stretch' },
  { id: 'wide_grip_cable_row', legacyIds: [], name: 'Wide-Grip Cable Row', primaryMuscle: 'back', secondaryMuscle: 'shoulders', movementPattern: 'pull_horizontal', equipment: 'cable', swapGroup: 'horizontal_pull', sets: 3, reps: '10-12', rest: 90, cue: 'Wide grip to upper abdomen for upper back' },
  { id: 'tbar_row', legacyIds: [], name: 'Chest-Supported T-Bar Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'barbell', swapGroup: 'horizontal_pull', sets: 3, reps: '8-10', rest: 120, cue: 'Brace chest on pad, pull elbows high' },
  { id: 'barbell_row', legacyIds: ['lib_bb_row', 'ex_barbell_row'], name: 'Barbell Bent-Over Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'barbell', swapGroup: 'horizontal_pull', sets: 3, reps: '8-10', rest: 120, cue: 'Hinge 45 degrees, pull bar to navel' },
  { id: 'pendlay_row', legacyIds: [], name: 'Pendlay Barbell Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'barbell', swapGroup: 'horizontal_pull', sets: 3, reps: '6-8', rest: 120, cue: 'Dead-stop off the floor each rep' },
  { id: 'db_row', legacyIds: [], name: 'Single-Arm Dumbbell Row', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_horizontal', equipment: 'dumbbell', swapGroup: 'horizontal_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Brace on bench, row dumbbell toward hip' },
  { id: 'pull_ups', legacyIds: ['lib_pullup'], name: 'Pull-Ups', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'bodyweight', swapGroup: 'vertical_pull', sets: 3, reps: '6-12', rest: 120, cue: 'Full hang to chin above bar', bodyweight: true },
  { id: 'chin_ups', legacyIds: [], name: 'Chin-Ups', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'bodyweight', swapGroup: 'vertical_pull', sets: 3, reps: '6-12', rest: 120, cue: 'Underhand grip, strong lat & bicep pull', bodyweight: true },
  { id: 'assisted_pullup', legacyIds: [], name: 'Assisted Pull-Up Machine', primaryMuscle: 'back', secondaryMuscle: 'biceps', movementPattern: 'pull_vertical', equipment: 'machine', swapGroup: 'vertical_pull', sets: 3, reps: '8-12', rest: 90, cue: 'Smooth controlled full range of motion' },

  // Chest
  { id: 'bench', legacyIds: ['lib_bench', 'ex_bench'], name: 'Flat Barbell Bench Press', primaryMuscle: 'chest', secondaryMuscle: 'triceps', movementPattern: 'push_horizontal', equipment: 'barbell', swapGroup: 'horizontal_push', sets: 3, reps: '6-10', rest: 150, cue: 'Upper back tight, bar to lower chest' },
  { id: 'incline_bench', legacyIds: ['alt_incline_bb'], name: 'Incline Barbell Bench Press', primaryMuscle: 'chest', secondaryMuscle: 'shoulders', movementPattern: 'push_horizontal', equipment: 'barbell', swapGroup: 'upper_chest_push', sets: 3, reps: '6-10', rest: 150, cue: '30-degree incline for upper chest' },
  { id: 'flat_db_press', legacyIds: ['alt_db_bench'], name: 'Flat Dumbbell Press', primaryMuscle: 'chest', secondaryMuscle: 'triceps', movementPattern: 'push_horizontal', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'horizontal_push', sets: 3, reps: '8-12', rest: 120, cue: 'Deep bottom stretch, controlled press' },
  { id: 'incline_db_press', legacyIds: ['lib_incline_db', 'ex_db_incline'], name: 'Incline Dumbbell Press', primaryMuscle: 'chest', secondaryMuscle: 'shoulders', movementPattern: 'push_horizontal', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'upper_chest_push', sets: 3, reps: '8-12', rest: 120, cue: '30-degree bench, press smoothly' },
  { id: 'machine_chest_press', legacyIds: ['alt_machine_press', 'chest_press_machine'], name: 'Seated Chest Press Machine', primaryMuscle: 'chest', secondaryMuscle: 'triceps', movementPattern: 'push_horizontal', equipment: 'machine', swapGroup: 'horizontal_push', sets: 3, reps: '8-12', rest: 90, cue: 'Seat height aligned with mid-chest' },
  { id: 'incline_smith_press', legacyIds: ['alt_smith_incline'], name: 'Incline Smith Machine Press', primaryMuscle: 'chest', secondaryMuscle: 'shoulders', movementPattern: 'push_horizontal', equipment: 'machine', swapGroup: 'upper_chest_push', sets: 3, reps: '8-12', rest: 120, cue: 'Fixed path upper chest press' },
  { id: 'pec_deck', legacyIds: ['pec_deck_b'], name: 'Pec Deck / Machine Fly', primaryMuscle: 'chest', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'chest_fly', sets: 3, reps: '10-15', rest: 75, cue: 'Soft elbow bend, deep stretch' },
  { id: 'high_to_low_cable_fly', legacyIds: ['lib_cable_fly'], name: 'High-to-Low Cable Fly', primaryMuscle: 'chest', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'chest_fly', sets: 3, reps: '10-15', rest: 75, cue: 'Sweep handles down and across' },
  { id: 'low_to_high_cable_fly', legacyIds: ['alt_cable_press'], name: 'Low-to-High Cable Fly', primaryMuscle: 'chest', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'chest_fly', sets: 3, reps: '10-15', rest: 75, cue: 'Scoop up toward upper chest' },
  { id: 'flat_cable_fly', legacyIds: [], name: 'Seated / Standing Cable Fly', primaryMuscle: 'chest', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'chest_fly', sets: 3, reps: '10-15', rest: 75, cue: 'Constant horizontal tension' },
  { id: 'dips', legacyIds: ['lib_dips', 'alt_weighted_dips'], name: 'Chest Dips', primaryMuscle: 'chest', secondaryMuscle: 'triceps', movementPattern: 'push_horizontal', equipment: 'bodyweight', swapGroup: 'horizontal_push', sets: 3, reps: '8-12', rest: 120, cue: 'Slight forward torso lean', bodyweight: true },
  { id: 'pushups', legacyIds: [], name: 'Push-Ups', primaryMuscle: 'chest', secondaryMuscle: 'triceps', movementPattern: 'push_horizontal', equipment: 'bodyweight', swapGroup: 'horizontal_push', sets: 3, reps: '12-20', rest: 60, cue: 'Full depth to lockout', bodyweight: true },

  // Shoulders
  { id: 'ohp', legacyIds: ['lib_ohp'], name: 'Barbell Overhead Press', primaryMuscle: 'shoulders', secondaryMuscle: 'triceps', movementPattern: 'push_vertical', equipment: 'barbell', swapGroup: 'overhead_press', sets: 3, reps: '6-10', rest: 150, cue: 'Brace core & glutes, press straight up' },
  { id: 'seated_db_press', legacyIds: [], name: 'Seated Dumbbell Shoulder Press', primaryMuscle: 'shoulders', secondaryMuscle: 'triceps', movementPattern: 'push_vertical', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'overhead_press', sets: 3, reps: '8-12', rest: 120, cue: 'Press smoothly in scapular plane' },
  { id: 'shoulder_press_machine', legacyIds: ['shoulder_press_b'], name: 'Machine Shoulder Press', primaryMuscle: 'shoulders', secondaryMuscle: 'triceps', movementPattern: 'push_vertical', equipment: 'machine', swapGroup: 'overhead_press', sets: 3, reps: '8-12', rest: 90, cue: 'Keep elbows stacked under wrists' },
  { id: 'smith_ohp', legacyIds: [], name: 'Smith Machine Overhead Press', primaryMuscle: 'shoulders', secondaryMuscle: 'triceps', movementPattern: 'push_vertical', equipment: 'machine', swapGroup: 'overhead_press', sets: 3, reps: '8-12', rest: 120, cue: 'Press cleanly past chin' },
  { id: 'lateral_raise_db', legacyIds: ['lib_lat_raise', 'lib_lateral_raise', 'ex_lateral_raise', 'lateral_raise'], name: 'Dumbbell Lateral Raise', primaryMuscle: 'shoulders', movementPattern: 'isolation', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'lateral_raise', sets: 3, reps: '12-15', rest: 60, cue: 'Raise in scapular plane, control descent' },
  { id: 'cable_lateral', legacyIds: ['alt_cable_lateral'], name: 'Cable Lateral Raise', primaryMuscle: 'shoulders', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'lateral_raise', sets: 3, reps: '12-15', rest: 60, cue: 'Continuous tension from wrist-height pulley' },
  { id: 'lateral_raise_machine', legacyIds: ['alt_machine_lateral', 'lateral_raise_b'], name: 'Machine Lateral Raise', primaryMuscle: 'shoulders', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'lateral_raise', sets: 3, reps: '12-15', rest: 60, cue: 'Drive outward through elbows' },
  { id: 'face_pull', legacyIds: ['lib_rear_delt'], name: 'Face Pull (Rope)', primaryMuscle: 'shoulders', secondaryMuscle: 'back', movementPattern: 'pull_horizontal', equipment: 'cable', swapGroup: 'rear_delt', sets: 3, reps: '12-15', rest: 60, cue: 'Pull rope toward forehead and rotate out' },
  { id: 'rear_delt_fly', legacyIds: [], name: 'Reverse Pec Deck / Rear Delt Fly', primaryMuscle: 'shoulders', secondaryMuscle: 'back', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'rear_delt', sets: 3, reps: '12-15', rest: 60, cue: 'Chest on pad, sweep arms straight back' },
  { id: 'db_rear_delt', legacyIds: [], name: 'Dumbbell Rear Delt Fly', primaryMuscle: 'shoulders', movementPattern: 'isolation', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'rear_delt', sets: 3, reps: '12-15', rest: 60, cue: 'Hinge forward, sweep pinkies wide' },

  // Biceps
  { id: 'ez_bar_curl', legacyIds: [], name: 'EZ-Bar Bicep Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'barbell', swapGroup: 'bicep_curl', sets: 3, reps: '8-12', rest: 75, cue: 'Elbows pinned at sides, strict curl' },
  { id: 'barbell_curl', legacyIds: ['lib_bicep_curl', 'ex_bicep_curl', 'bicep_curl'], name: 'Barbell Bicep Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'barbell', swapGroup: 'bicep_curl', sets: 3, reps: '8-10', rest: 90, cue: 'Strict form, avoid torso swing' },
  { id: 'incline_db_curl', legacyIds: [], name: 'Incline Dumbbell Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'bicep_curl', sets: 3, reps: '8-12', rest: 75, cue: 'Deep stretch on biceps at 45° incline' },
  { id: 'preacher_curl', legacyIds: [], name: 'Preacher Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'barbell', swapGroup: 'bicep_curl', sets: 3, reps: '8-12', rest: 75, cue: 'Upper arms braced on pad' },
  { id: 'machine_preacher_curl', legacyIds: [], name: 'Machine Preacher Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'bicep_curl', sets: 3, reps: '10-12', rest: 75, cue: 'Smooth tension throughout rep' },
  { id: 'bayesian_cable_curl', legacyIds: [], name: 'Bayesian Cable Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'bicep_curl', sets: 3, reps: '10-12', rest: 60, cue: 'Step forward of low pulley for stretch' },
  { id: 'cable_curl', legacyIds: [], name: 'Standing Cable Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'bicep_curl', sets: 3, reps: '10-12', rest: 60, cue: 'Constant cable tension' },
  { id: 'hammer_curl', legacyIds: ['lib_hammer_curl'], name: 'Dumbbell Hammer Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'hammer_curl', sets: 3, reps: '8-12', rest: 75, cue: 'Neutral palms, targets brachialis' },
  { id: 'rope_hammer_curl', legacyIds: [], name: 'Cable Rope Hammer Curl', primaryMuscle: 'biceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'hammer_curl', sets: 3, reps: '10-15', rest: 60, cue: 'Neutral grip rope pull' },

  // Triceps
  { id: 'triceps_pushdown', legacyIds: ['lib_tricep_pushdown', 'tricep_push'], name: 'Triceps Pushdown (Bar)', primaryMuscle: 'triceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'tricep_pushdown', sets: 3, reps: '10-12', rest: 60, cue: 'Elbows tucked, full lockout' },
  { id: 'rope_pushdown', legacyIds: [], name: 'Triceps Rope Pushdown', primaryMuscle: 'triceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'tricep_pushdown', sets: 3, reps: '10-15', rest: 60, cue: 'Flare rope ends apart at bottom' },
  { id: 'overhead_triceps_ext', legacyIds: [], name: 'Overhead Cable Triceps Extension', primaryMuscle: 'triceps', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'tricep_overhead', sets: 3, reps: '10-15', rest: 75, cue: 'Full overhead long-head stretch' },
  { id: 'overhead_db_ext', legacyIds: [], name: 'Overhead Dumbbell Extension', primaryMuscle: 'triceps', movementPattern: 'isolation', equipment: 'dumbbell', swapGroup: 'tricep_overhead', sets: 3, reps: '8-12', rest: 75, cue: 'Cup grip, stretch behind head' },
  { id: 'skull_crushers', legacyIds: ['lib_skull_crusher'], name: 'EZ-Bar Skull Crushers', primaryMuscle: 'triceps', movementPattern: 'isolation', equipment: 'barbell', swapGroup: 'tricep_overhead', sets: 3, reps: '8-12', rest: 90, cue: 'Lower behind forehead, elbows steady' },
  { id: 'close_grip_bench', legacyIds: [], name: 'Close-Grip Bench Press', primaryMuscle: 'triceps', secondaryMuscle: 'chest', movementPattern: 'push_horizontal', equipment: 'barbell', swapGroup: 'horizontal_push', sets: 3, reps: '8-10', rest: 120, cue: 'Shoulder-width grip, elbows tucked' },

  // Legs
  { id: 'back_squat', legacyIds: ['lib_squat', 'lib_back_squat', 'ex_back_squat', 'squat'], name: 'Barbell Back Squat', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'barbell', swapGroup: 'squat', sets: 3, reps: '6-10', rest: 180, cue: 'Brace core, hit parallel depth' },
  { id: 'front_squat', legacyIds: ['lib_front_squat'], name: 'Barbell Front Squat', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'barbell', swapGroup: 'squat', sets: 3, reps: '6-8', rest: 180, cue: 'Elbows high, upright torso' },
  { id: 'hack_squat', legacyIds: [], name: 'Hack Squat Machine', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'machine', swapGroup: 'squat', sets: 3, reps: '8-12', rest: 150, cue: 'Deep knee flexion, back flat on pad' },
  { id: 'leg_press', legacyIds: ['lib_leg_press'], legacyNames: ['45° Leg Press'], name: 'Leg Press', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'machine', swapGroup: 'squat', sets: 3, reps: '10-15', rest: 120, cue: 'Full depth without lower back rounding' },
  { id: 'leg_extension', legacyIds: ['lib_leg_extension', 'leg_ext', 'leg_extension_b'], name: 'Leg Extension Machine', primaryMuscle: 'quads', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'quad_isolation', sets: 3, reps: '12-15', rest: 75, cue: 'Squeeze quads at top lockout' },
  { id: 'rdl', legacyIds: ['lib_rdl', 'ex_rdl', 'romanian_deadlift'], name: 'Romanian Deadlift', primaryMuscle: 'hamstrings', secondaryMuscle: 'glutes', movementPattern: 'hinge', equipment: 'barbell', swapGroup: 'hinge', sets: 3, reps: '8-12', rest: 150, cue: 'Push hips back, feel hamstring stretch' },
  { id: 'leg_curl', legacyIds: ['lib_leg_curl', 'hamstring_curl', 'hamstring_curl_b'], name: 'Seated / Lying Leg Curl', primaryMuscle: 'hamstrings', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'hamstring_isolation', sets: 3, reps: '10-15', rest: 90, cue: 'Slow controlled eccentric' },
  { id: 'deadlift', legacyIds: [], name: 'Barbell Deadlift', primaryMuscle: 'back', secondaryMuscle: 'hamstrings', movementPattern: 'hinge', equipment: 'barbell', swapGroup: 'hinge', sets: 2, reps: '4-6', rest: 240, cue: 'Brace hard, push floor away' },
  { id: 'hip_thrust', legacyIds: [], name: 'Barbell Hip Thrust', primaryMuscle: 'glutes', secondaryMuscle: 'hamstrings', movementPattern: 'hinge', equipment: 'barbell', swapGroup: 'glute_drive', sets: 3, reps: '8-12', rest: 120, cue: 'Drive hips to lockout, pause at top' },
  { id: 'bulgarian_split_squat', legacyIds: [], name: 'Bulgarian Split Squat', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'squat', sets: 3, reps: '8-12', rest: 120, cue: 'Rear foot elevated, drop hips deep' },
  { id: 'walking_lunges', legacyIds: [], name: 'Walking Lunges', primaryMuscle: 'quads', secondaryMuscle: 'glutes', movementPattern: 'squat', equipment: 'dumbbell', bilateralDumbbell: true, swapGroup: 'squat', sets: 3, reps: '10-16', rest: 90, cue: 'Long controlled strides' },
  { id: 'calf_raise', legacyIds: ['lib_calf_raise', 'ex_calf_raise', 'calf_stand'], name: 'Standing Calf Raise', primaryMuscle: 'calves', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'calf_raise', sets: 4, reps: '12-20', rest: 60, cue: 'Deep pause at bottom stretch' },
  { id: 'seated_calf_raise', legacyIds: [], name: 'Seated Calf Raise', primaryMuscle: 'calves', movementPattern: 'isolation', equipment: 'machine', swapGroup: 'calf_raise', sets: 3, reps: '12-20', rest: 60, cue: 'Full ankle range of motion' },

  // Core
  { id: 'cable_crunch', legacyIds: [], name: 'Cable Crunch', primaryMuscle: 'core', movementPattern: 'isolation', equipment: 'cable', swapGroup: 'core_flexion', sets: 3, reps: '12-15', rest: 60, cue: 'Flex spine toward pelvis, hips stationary' },
  { id: 'hanging_leg_raise', legacyIds: [], name: 'Hanging Leg Raise', primaryMuscle: 'core', movementPattern: 'isolation', equipment: 'bodyweight', swapGroup: 'core_flexion', sets: 3, reps: '10-15', rest: 60, cue: 'Curl pelvis up, control descent', bodyweight: true },
  { id: 'ab_wheel', legacyIds: [], name: 'Ab Wheel Rollout', primaryMuscle: 'core', movementPattern: 'carry', equipment: 'bodyweight', swapGroup: 'core_anti_extension', sets: 3, reps: '8-12', rest: 60, cue: 'Keep core braced, avoid lower back sag', bodyweight: true },
  { id: 'plank', legacyIds: [], name: 'Plank', primaryMuscle: 'core', movementPattern: 'carry', equipment: 'bodyweight', swapGroup: 'core_anti_extension', sets: 3, reps: '45-60s', rest: 60, cue: 'Squeeze glutes and abs', bodyweight: true },
];

export const MUSCLE_FILTERS = [
  { id: '', label: 'All' },
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'quads', label: 'Quads' },
  { id: 'hamstrings', label: 'Hamstrings' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'calves', label: 'Calves' },
  { id: 'core', label: 'Core' },
];

export const EXERCISE_MAP = new Map();
const EXERCISE_NAME_ALIAS_MAP = new Map();
for (const ex of EXERCISE_CATALOG) {
  EXERCISE_MAP.set(ex.id, ex);
  EXERCISE_NAME_ALIAS_MAP.set(ex.name.toLowerCase(), ex);
  for (const lid of (ex.legacyIds || [])) {
    EXERCISE_MAP.set(lid, ex);
  }
  for (const lname of (ex.legacyNames || [])) {
    EXERCISE_NAME_ALIAS_MAP.set(lname.toLowerCase(), ex);
  }
}

export function normalizeExerciseName(idOrName, fallbackName = '') {
  const cat = getExerciseById(idOrName) || (fallbackName ? EXERCISE_NAME_ALIAS_MAP.get(String(fallbackName).trim().toLowerCase()) : null);
  if (cat) return cat.name;
  return fallbackName === '45° Leg Press' ? 'Leg Press' : fallbackName;
}

export function getExerciseById(id, customExercises = []) {
  if (!id) return undefined;
  if (Array.isArray(customExercises)) {
    const custom = customExercises.find(c => c.id === id);
    if (custom) return custom;
  }
  return EXERCISE_MAP.get(id) || EXERCISE_NAME_ALIAS_MAP.get(String(id).trim().toLowerCase());
}

export function getAllExercises(customExercises = []) {
  const custom = Array.isArray(customExercises) ? customExercises : [];
  return [...custom, ...EXERCISE_CATALOG];
}

export function searchExercises({ query = '', muscle = '', equipment = '', customExercises = [], primaryOnly = false } = {}) {
  const q = query.trim().toLowerCase();
  const all = getAllExercises(customExercises);
  return all.filter(ex => {
    if (muscle) {
      if (primaryOnly) {
        if (ex.primaryMuscle !== muscle) return false;
      } else if (ex.primaryMuscle !== muscle && ex.secondaryMuscle !== muscle) {
        return false;
      }
    }
    if (equipment && ex.equipment !== equipment) return false;
    if (!q) return true;
    return (
      ex.name.toLowerCase().includes(q) ||
      (ex.legacyNames || []).some(n => n.toLowerCase().includes(q)) ||
      (ex.primaryMuscle || '').toLowerCase().includes(q) ||
      (ex.secondaryMuscle || '').toLowerCase().includes(q) ||
      (ex.equipment || '').toLowerCase().includes(q)
    );
  });
}

export function getSwapAlternatives(exerciseId, customExercises = []) {
  const source = getExerciseById(exerciseId, customExercises);
  const all = getAllExercises(customExercises);
  if (!source) return all.slice(0, 8);
  const sameGroup = source.swapGroup
    ? all.filter(ex => ex.id !== source.id && ex.swapGroup === source.swapGroup)
    : [];
  const sameMuscle = all.filter(
    ex => ex.id !== source.id && ex.primaryMuscle === source.primaryMuscle && ex.swapGroup !== source.swapGroup
  );
  return [...sameGroup, ...sameMuscle];
}
