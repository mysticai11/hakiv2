# HAKI Function & Sub-Function Index

Exhaustive reference index of all mathematical functions, telemetry engines, and data selectors.

---

## 1. Goal Profiles & Macronutrient Mathematics (`src/core/data/goalProfiles.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `getGoalProfile` | `(goal: string) => GoalProfile` | Resolves goal profile for `fat_loss`, `muscle_gain`, or `maintenance` with default card order, default progress tab, protein g/kg, and pace bounds. |
| `deriveMacroTargets` | `(input: number \| Object, maybeProfile?: Object) => MacroResult` | Derives exact macros from target calories. Derives carbs via $C = \max(0, \text{round}((T - P \times 4 - F \times 9) / 4))$, guaranteeing $|P \times 4 + C \times 4 + F \times 9 - T| \le 5\text{ kcal}$. |

---

## 2. Weekly Muscle Volume & Analytics (`src/core/analytics/muscleVolume.js` & `analyticsAdapter.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `computeWeeklyMuscleVolume` | `(input: VolumeInput) => VolumeOutput` | Pure derived-on-read engine. Counts completed non-warmup sets (RIR < 5, working=1, drop=0.5, secondary=0.5). Emits weeks, sessions count, muscle totals, bands, and symmetry balance. |
| `getWeeklyMuscleVolumeViewModel` | `(input: AdapterInput) => VolumeViewModel` | Single source feeding the week header ("N workouts"), rows, and 8-axis spider radar. Adjusts landmarks according to user's workout plan so low-volume programs reach "Productive". |
| `computePlannedSetsPerMuscle` | `(program: Array, library: Object) => Object` | Scans athlete's active routine/split and sums scheduled weekly sets for all 10 muscle groups. |
| `bandFor` | `(sets: number, lm: Landmark) => string` | Maps sets to `none`, `low`, `productive`, `high`, or `very_high`. |
| `selectCurrentWeight` | `(todayService: Object) => Object` | Single canonical selector returning `{ currentWeightKg, trendWeightKg, currentWeightDisplay, trendWeightDisplay, unit }`. |

---

## 3. Progression Hints Engine (`src/core/analytics/progressionHints.js` & `analyticsAdapter.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `suggestNextSets` | `(input: HintInput) => HintResult` | Double-progression with effort awareness. Returns next load, reps, target RIR, confidence, and reason code (`start`, `top_of_range`, `felt_easy`, `add_reps`, `repeat_below_range`, `repeat_pushed_hard`, `reduce_weight`, `ease_back`). |
| `formatProgressionReason` | `(hintResult: Object, unit: string) => string` | Formats unit-aware plain-English explanations. First-time movements return `'start'` ("Start at a comfortable load and build up."). |

---

## 4. Workout Logger & Chronometers (`src/core/data/workoutLoggerEngine.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `calculateRestDurationSeconds` | `(options: Object) => number` | Compound $\ge 6$ reps $\to$ 180s, 1-5 reps $\to$ 240s; isolation $\to$ 75s; RIR 0/1 adds +30s; warmup $\to$ 45s; drop set $\to$ 15s. |
| `pauseSessionTimer` | `() => boolean` | Pauses workout session chronometer with `pausedAt` and `pausedAtMs`. |
| `resumeSessionTimer` | `(reason?: string) => boolean` | Resumes session chronometer, tracks `totalPausedMs`, and logs resume reason. |
| `completeSet` | `(exerciseIndex: number, setIndex: number) => boolean` | Marks set completed, logs volume, starts rest timer, and auto-resumes session timer if paused. |
| `reorderExercises` | `(fromIndex: number, toIndex: number) => boolean` | Swaps exercise sequence in active workout with haptic feedback and draft persistence. |

---

## 5. Situation-Aware Recovery Engine (`src/core/data/recoveryEngine.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `classifySituation` | `(options: Object) => RecoveryRecommendation` | Analyzes missed sessions and returns strategy: `restart` (7+ days / 3+ misses), `condense` (2 misses), `slide` (1 miss early), `spread` (1 miss late below MEV), `skip` (volume met). |
| `calculateScheduleRecovery` | `(strategy: string, options: Object) => Schedule` | Executes non-destructive schedule adjustments with pre-recovery backups. |

---

## 6. Calorie Intelligence & Rebalancing (`src/core/analytics/calorieRebalancer.js`)

| Function | Signature | Description |
| :--- | :--- | :--- |
| `rebalanceWeeklyCalories` | `(options: Object) => RebalanceResult` | Spreads caloric surplus over 3-4 days at max -10%/day, respecting physiological floor ($BMR$). In surplus/bulk mode, spreads under-eating up to +250 kcal/day. Ignores partial days (<800 kcal). |
