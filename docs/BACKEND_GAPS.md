# PEAK / HAKI — Backend Gaps Specification (Phase F0b Audit)

**Status Legend:**
- **GREEN**: Fully supported by backend engines and persistence.
- **AMBER**: Exists fundamentally, but requires adaptation/formatting or returns incomplete fields.
- **RED**: Missing from backend; requires new function/table before full production readiness.

**Severity Legend:**
- **BLOCKS-SHIP**: Critical feature cannot function without this backend logic.
- **DEGRADES**: Feature runs with reduced fidelity, static heuristic fallback, or missing secondary data.
- **COSMETIC**: Visual presentation only.

---

## 1. Screen Inventory Gap Matrix (v1 Scope)

| Screen ID | Screen Name | Backend Status | Severity | Gap Description & Requirements |
|---|---|---|---|---|
| **O1** | Launch | **GREEN** | — | Pure presentation. |
| **O2** | Basic Profile | **GREEN** | — | `checkSafety` catches under-18; profile persisted to `rg_profile`. |
| **O3** | Your Goal | **GREEN** | — | Goals stored in user profile (`muscle_gain`, `maintenance`). |
| **O4** | Experience | **GREEN** | — | Stored in profile (`beginner`, `intermediate`, `advanced`); consumed by plan generator. |
| **O5** | Equipment | **GREEN** | — | Stored in profile (`full`, `barbell`, `dumbbell`, `bodyweight`); filters exercise catalog. |
| **O6** | Daily Activity | **AMBER** | COSMETIC | Stored in profile, but activity multiplier defaults to 1.2 if missing; needs explicit prior mapping. |
| **O7** | Training Setup | **GREEN** | — | Frequency and split options filtered via `plan-generator.js`. |
| **O8** | Nutrition Setup | **GREEN** | — | `calculateMacros` computes TDEE, macros, remainder carbs, and triggers `MACRO_CONFLICT`. |
| **O9** | Health & Safety | **GREEN** | — | Medical flags clamped via `checkSafety` (`kidney_disease` $\le 2.0\text{ g/kg}$). |
| **O10** | Your Plan | **GREEN** | — | Generates preview via `generateSplit`. |
| **O11** | Customize Plan | **RED** | **BLOCKS-SHIP** | No structured CRUD API to reorder, replace, or add exercises to an active programme before saving. |
| **O12** | Plan Confirmation | **GREEN** | — | Persists active plan and domain state. |
| **H1** | Home Dashboard | **AMBER** | DEGRADES | Aggregates (today's session, calorie ring, macros, weight trend) scattered; needs single `getHomeDashboardData()` aggregator. |
| **W1** | Workout: Today / Plan | **GREEN** | — | Backed by `getActiveProgram()`, `scheduledSessionFor()`, and `plan-generator.js`. |
| **W2** | Workout: Active Set | **AMBER** | DEGRADES | Steppers and timer work; but `raw_workout_sets` schema is missing `is_warmup` column. Mid-workout drafts stored in LocalStorage only. |
| **W3** | Session Summary | **GREEN** | — | Volume, sets, duration computed via `calculateSetVolume` and session logs. |
| **W4** | Exercise Detail | **RED** | DEGRADES | `BUILTIN_EXERCISE_CATALOG` only has a single `cue` string; missing structured `instructions[4]`, `cues[4]`, `mistakes[]`, `tips[]`, and explicit `angle`. |
| **W5** | Exercise Substitutes | **RED** | DEGRADES | No ranked similarity scoring engine (`% Match` like 95% SIMILAR, 84% EASIER, 80% VARIATION). |
| **W6** | Plan Editor | **RED** | **BLOCKS-SHIP** | Same as O11; missing programme modification API (`addExercise`, `removeExercise`, `reorderExercise`). |
| **W7** | Set Options Sheet | **AMBER** | DEGRADES | Pain flag supported in SQLite; warm-up toggle missing from table schema. |
| **N1** | Nutrition Tab | **GREEN** | — | Targets and consumed macros backed by `raw_food_logs`. |
| **N2** | Log Food | **GREEN** | — | Backed by `raw_food_logs` and `DEFAULT_MEAL_PLAN`. |
| **N3** | Supplements | **AMBER** | COSMETIC | Whey logged as `SUPP_WHEY` (120 kcal, 24g P); but currently counted towards day completeness rather than excluded. |
| **N4** | Weekly Insight Sheet | **AMBER** | DEGRADES | `executeWeeklyReview()` returns `adjustment` and `newCalorieTarget`, but does NOT return the human-readable explanation string in its return payload. |
| **P1** | TDEE History | **GREEN** | — | Backed by `evaluateEnergy` (Kalman $W_t$, $\tau_t$, confidence tier). |
| **P2** | Weight History | **GREEN** | — | Backed by `raw_weight_logs` and `evaluateEnergy`. |
| **P3** | Volume Analytics | **RED** | DEGRADES | Missing multi-week muscle volume distribution aggregator (`getVolumeAnalytics`). |
| **P4** | Body Analytics | **RED** | **BLOCKS-SHIP** | No table or storage schema for body circumference measurements (Chest, Waist, Hips, etc.) or Body Fat %. |
| **F1** | Profile / System | **GREEN** | — | Backed by `rg_profile`, `domain_state`, and `getTierForXP`. |
| **F2** | Avatar Collection | **RED** | DEGRADES | 9 avatar classes and their stat perks not defined in a domain catalog. |
| **F3** | Avatar Details | **RED** | DEGRADES | Lore, rarity, and unlock conditions for avatars not seeded. |
| **S1** | Notifications | **RED** | DEGRADES | Push reminder bridge (`@capacitor/local-notifications`) is a stub. |
| **S2** | Data & Backup | **AMBER** | COSMETIC | Full JSON export/import works; CSV export is missing. |
| **S3** | Privacy & Security | **AMBER** | COSMETIC | Local PIN/biometric storage not wired to secure hardware keystore. |
| **S4** | App Status | **GREEN** | — | Displays local storage status and offline capabilities. |
| **M1** | Macro Conflict Sheet | **GREEN** | — | Fully backed by `calculateMacros` (`MACRO_CONFLICT`). |
| **M2** | Progression Sheet | **GREEN** | — | Fully backed by `evaluateProgression` (`INCREASE_LOAD`, `HOLD`, `DELOAD`). |
| **M3** | Evolution Unlocked | **GREEN** | — | Emitted by `orchestrator.js` on crossing 5,000 XP. |
| **CU1**| Catch-Up Plan | **GREEN** | — | Backed by `planSlide` and `detectMissedDay`. |
| **CU2**| Catch-Up Review | **GREEN** | — | Backed by `saveWeekOverrides`. |
| **M4** | Deload Confirm | **GREEN** | — | Recommendation produced by `progression.js`; confirmed by user. |

---

## 2. In-Depth Subsystem Audits

### 2.1 Exercise Content Fields
- **Current State:** `BUILTIN_EXERCISE_CATALOG` in `src/backend/data/exercises.js` contains 50+ exercises with schema:
  `{ id, name, muscle, sets, reps, rir, rest, type, equipment, cue }`
- **Gaps for Screen W4:**
  - `muscle`: Comma-delimited string (e.g. `'chest,triceps'`), not separated into `{ primary: ['chest'], secondary: ['shoulders', 'triceps'] }`.
  - `angle`: Embedded in name or cue, but no dedicated field (e.g. `angle: '~30°–45°'`).
  - `instructions`: Missing numbered 4-step instructions array.
  - `cues`: Only 1 single `cue` string exists; reference frame W4 shows 4 distinct bulleted cues with checkmarks.
  - `mistakes`: Missing array of common execution errors.
  - `tips`: Missing array of technique tips.

### 2.2 Programme Edit API
- **Current State:** `src/backend/data/plan.js` provides read functions: `getActiveProgram()`, `getWorkoutForDate()`.
- **Gaps for Screens O11 & W6:**
  - No mutation functions exist to:
    - Add an exercise to a specific day: `addExerciseToDay(dayIdx, exercise)`
    - Remove an exercise: `removeExerciseFromDay(dayIdx, exerciseIdx)`
    - Reorder exercises: `reorderDayExercises(dayIdx, fromIdx, toIdx)`
    - Swap/substitute an exercise: `swapExerciseInDay(dayIdx, exerciseIdx, newExerciseId)`
    - Save modified programme: `saveCustomProgramme(programme)`

### 2.3 Set Flags, Rest Defaults & Load Increments
- **Pain Flag:** Present in `raw_workout_sets` (`pain_flag INTEGER DEFAULT 0`).
- **Warm-up Flag:** **MISSING** from `raw_workout_sets` table schema in `storage.js`. Must be added so warm-ups can be logged without polluting volume load or double progression counters.
- **Rest Defaults:** Present in `exercises.js` per exercise (e.g. 150s for compound, 90s for isolation).
- **Load Increments:** Present in `progression.js`: Barbell 2.5kg, Dumbbell 2.0kg, Machine 5.0kg, Cable 2.5kg.

### 2.4 Home Aggregates
- **Current State:** The home dashboard requires 5 synchronized metrics: Today's workout preview, Target vs Consumed Calories, Protein/Carb/Fat bars, Weight Trend, and Active Split week progress.
- **Gap:** Currently requires the UI to make 5 separate read queries across `dayRecord`, `calc.js`, `storage-sessions.js`, and `state.js`. Needs a unified `getHomeDashboardView()` selector.

### 2.5 TDEE Confidence Tier
- **Current State:** `energy.js` line 209 implements `calculateConfidence()` which returns `'High'`, `'Medium'`, or `'Low'`.
- **Gap:** `orchestrator.js` writes confidence to `domain_state`, but `executeWeeklyReview()` omits it from its direct return payload, forcing the UI to perform a secondary read.

### 2.6 Supplements Flow & Completeness
- **Current State:** `raw_food_logs` records `SUPP_WHEY` (120 kcal, 24g protein).
- **Gap:** SDD Rule R-10 specifies supplement calories should **not** count towards day completeness calculations. Currently, `dayRecord` treats all logged food rows equally.

### 2.7 Session Draft & Resume
- **Current State:** `snapshotGymDrafts()` in `src/backend/state.js` snapshots uncommitted set inputs into `localStorage` under `rg_gym_draft_YYYY-MM-DD`.
- **Gap:** Not stored in SQLite or normalized `workout_sessions` table (`draft_json` column missing). If user clears web cache or switches devices, draft is lost.

### 2.8 Export Formats
- **JSON:** Fully implemented in `src/backend/storage-backup.js` (`serializeAllStores`).
- **CSV:** Missing. Screen S2 includes CSV export.

### 2.9 Barrel Export Mismatch
- **Issue:** `src/backend/index.js` line 12 attempts to export `emit` from `./state.js`, but `state.js` exports `notifySubscribers` instead. This prevents `peakService.js` from running in Node without throwing a syntax error.

