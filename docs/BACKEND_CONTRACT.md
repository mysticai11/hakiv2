# PEAK / HAKI — Backend Contract Specification

**Document Version:** 1.0 (Phase F0b Contract Freeze)  
**Date:** 12 Nov 2026  
**Scope:** Definitive interface contract between Frontend Presentation/Service layer and Backend Engines/Storage.  

---

## 1. Storage Initialization & Environment Lifecycle

### 1.1 Web Environment (Browser Dev / PWA)
- **Primary Driver:** `localStorage` (Key-value store) with fallback memory cache.
- **Initialization Call:**
  ```javascript
  import { SQLiteStorage, migrateData } from '../backend/index.js'; // or from storage.js
  SQLiteStorage.init(() => {
    migrateData();
  });
  ```
- **Storage Keys Written:**
  - `rg_profile`: User profile JSON (`name`, `experience`, `calorieTarget`, `proteinTarget`, etc.)
  - `rg_day_YYYY-MM-DD`: Legacy aggregated daily record
  - `haki_table_raw_weight_logs`: Serialized JSON array of weigh-in records
  - `haki_table_raw_food_logs`: Serialized JSON array of nutrition logs
  - `haki_table_raw_workout_sets`: Serialized JSON array of logged exercise sets
  - `haki_table_audit_logs`: Serialized JSON array of engine decisions and review recommendations
  - `haki_domain_state`: Serialized JSON map of domain state variables
  - `rg_backup_pre_haki_v1`: Safety pre-migration snapshot of all keys

### 1.2 Native Mobile Environment (Capacitor iOS & Android)
- **Primary Driver:** `@capacitor-community/sqlite` (Database: `regain_storage`).
- **Initialization Sequence:**
  1. Checks `window.Capacitor.isPluginAvailable('CapacitorSQLite')`.
  2. Executes `createConnection({ database: 'regain_storage', version: 1, encrypted: false, mode: 'no-encryption' })`.
  3. Executes `sqlite.open({ database: 'regain_storage' })`.
  4. Creates tables:
     - `rg_storage (key TEXT PRIMARY KEY, value TEXT)`
     - `raw_weight_logs (id TEXT PRIMARY KEY, date TEXT, weight_kg REAL, created_at TEXT, supersedes_uuid TEXT, synced INTEGER DEFAULT 0)`
     - `raw_food_logs (id TEXT PRIMARY KEY, date TEXT, food_id TEXT, calories REAL, protein REAL, carbohydrates REAL, fat REAL, grams REAL, created_at TEXT, supersedes_uuid TEXT, synced INTEGER DEFAULT 0)`
     - `raw_workout_sets (id TEXT PRIMARY KEY, session_id TEXT, exercise_id TEXT, set_number INTEGER, weight_kg REAL, reps INTEGER, rir INTEGER, pain_flag INTEGER DEFAULT 0, created_at TEXT, supersedes_uuid TEXT, synced INTEGER DEFAULT 0)`
     - `domain_state (key TEXT PRIMARY KEY, value TEXT)`
     - `audit_logs (id TEXT PRIMARY KEY, date TEXT, rule_id TEXT, recommendation TEXT, user_action TEXT)`
  5. Preloads cache into memory; syncs to `localStorage` for synchronous reads.

---

## 2. Service Boundary API (`peakService.js`) & Direct Backend Calls

### 2.1 `peakService.init()`
- **Signature:** `async init(): Promise<Object>`
- **Parameters:** None.
- **Return Shape (Captured Real Execution):**
  ```json
  {
    "profile": {
      "name": "",
      "experience": "beginner",
      "xp": 0,
      "xpMax": 1000,
      "level": 1,
      "calorieTarget": 3000,
      "proteinTarget": 160,
      "carbsTarget": 320,
      "fatTarget": 65,
      "startWeight": 80,
      "targetWeight": 75,
      "gender": "male",
      "height": 178,
      "theme": "dark",
      "mealPlan": { ... }
    },
    "activeTab": "train",
    "theme": "dark"
  }
  ```
- **Side Effects:** Writes default profile if empty to `rg_profile`, creates pre-migration backup, checks week rollover.
- **Errors Thrown:** Catches internally and logs warning `[PEAK Service] Migration warning:`.

---

### 2.2 `calculateMacros(tdee_eff, profile, knowledgePackOrTargetKcal)`
- **Module:** `src/backend/engines/nutrition.js`
- **Signature:** `calculateMacros(tdee_eff: number, profile?: Object, knowledgePackOrTargetKcal?: Object|number): MacroResult`
- **Parameter Types:**
  - `tdee_eff`: `number` (e.g. `2400`)
  - `profile`: `{ weight?: number, bodyweight?: number, goal?: string, protein_target_gkg?: number }`
  - `knowledgePackOrTargetKcal`: Optional override `number` or object `{ target_kcal?: number, "protein.gPerKg.default"?: number }`
- **Return Shape (Status OK — Real Output):**
  ```json
  {
    "target_kcal": 2650,
    "protein": 126,
    "fat": 49,
    "carbs": 426,
    "status": "OK",
    "conflict_details": null
  }
  ```
- **Return Shape (Status MACRO_CONFLICT — Real Output):**
  ```json
  {
    "target_kcal": 1000,
    "protein": 162,
    "fat": 63,
    "carbs": 0,
    "status": "MACRO_CONFLICT",
    "conflict_details": {
      "deficit": 215,
      "options": [
        "Increase Calories",
        "Lower Protein",
        "Lower Fat",
        "Adjust Calorie Target"
      ]
    }
  }
  ```
- **Side Effects:** Pure function. Zero DOM, zero storage writes.
- **Events Emitted:** None directly; Orchestrator listens to result and emits `MACRO_CONFLICT`.

---

### 2.3 `evaluateProgression(recentSets, target, currentCounter, knowledgePack)`
- **Module:** `src/backend/engines/progression.js`
- **Signature:** `evaluateProgression(recentSets: Array<Object>, target?: Object, currentCounter?: number, knowledgePack?: Object): ProgressionResult`
- **Parameter Types:**
  - `recentSets`: `Array<{ weight: number, reps: number, rir?: number }>`
  - `target`: `{ repRange: [number, number], targetRIR: number, equipmentIncrement: number, currentLoad: number }`
  - `currentCounter`: `0` (baseline) or `1` (one qualifying session pending)
- **Return Shape (Session 1 Qualifies — Real Output):**
  ```json
  {
    "recommendation": "HOLD",
    "nextCounter": 1,
    "newLoad": 80
  }
  ```
- **Return Shape (Session 2 Qualifies $\to$ Load Bump — Real Output):**
  ```json
  {
    "recommendation": "INCREASE_LOAD",
    "nextCounter": 0,
    "newLoad": 82.5
  }
  ```
- **Return Shape (Severe Fatigue Drop > 30% — Real Output):**
  ```json
  {
    "recommendation": "DELOAD",
    "nextCounter": 0,
    "newLoad": 77.5
  }
  ```
- **Side Effects:** Pure mathematical evaluation.

---

### 2.4 `evaluateEnergy(weights, foods, priors, lastState)`
- **Module:** `src/backend/engines/energy.js`
- **Signature:** `evaluateEnergy(weights: Array<Object>, foods: Array<Object>, priors?: Object, lastState?: Object): EnergyResult`
- **Parameter Types:**
  - `weights`: `Array<{ date: string, weight_kg: number }>`
  - `foods`: `Array<{ date: string, calories: number }>`
  - `priors`: `{ tdee_prior: number, weight_prior: number, k_density: number }`
  - `lastState`: Null or `{ X: number[], P: number[][] }`
- **Return Shape (Captured Real Output):**
  ```json
  {
    "tdee_eff": 2512,
    "trend_weight": 79.88,
    "velocity": -0.0428,
    "confidence": "Low",
    "newFilterState": {
      "X": [79.87696, -0.04279, 2512.3548],
      "P": [
        [0.3387, 0.1137, -32.369],
        [0.1137, 0.0717, -56.384],
        [-32.369, -56.384, 154826.21]
      ]
    }
  }
  ```
- **Side Effects:** Pure mathematical state-space filter.

---

### 2.5 `generateSplit(trainingDaysCount, options)`
- **Module:** `src/backend/lib/plan-generator.js`
- **Signature:** `generateSplit(trainingDaysCount: number, options?: Object): Array<DaySchedule>`
- **Parameter Types:**
  - `trainingDaysCount`: `2` to `6`
  - `options`: `{ equipment?: 'full'|'dumbbell'|'barbell'|'bodyweight', experience?: 'novice'|'intermediate'|'advanced' }`
- **Return Shape (Captured Real Output for 4-day split):**
  ```json
  [
    {
      "label": "Day 1 (Lower)",
      "name": "Day 1 (Lower)",
      "exercises": [
        {
          "id": "squat",
          "name": "Squat",
          "muscle": "quads,glutes",
          "sets": 3,
          "reps": "8",
          "rir": "1–2",
          "rest": 150,
          "cue": "2.5 min rest · squat patterns",
          "type": "compound"
        },
        {
          "id": "leg_press",
          "name": "Leg Press",
          "muscle": "quads,glutes",
          "sets": 3,
          "reps": "10",
          "rir": "1–2",
          "rest": 120,
          "cue": "2 min rest · leg press volume",
          "type": "machine"
        }
      ]
    },
    { "label": "Day 2 (Upper)", "name": "Day 2 (Upper)", "exercises": [ ... ] },
    { "label": "Day 3 (Lower)", "name": "Day 3 (Lower)", "exercises": [ ... ] },
    { "label": "Day 4 (Upper)", "name": "Day 4 (Upper)", "exercises": [ ... ] }
  ]
  ```

---

### 2.6 `planSlide(todayDateInput, missedDateInput, options)`
- **Module:** `src/backend/lib/catchup.js`
- **Signature:** `planSlide(todayDateInput: string, missedDateInput: string, options?: Object): CatchupPlanResult`
- **Return Shape (Captured Real Output):**
  ```json
  {
    "valid": true,
    "absorbedRestDate": "2026-10-14",
    "assignments": {
      "2026-10-13": 0,
      "2026-10-14": 1,
      "2026-10-15": 2,
      "2026-10-16": 3,
      "2026-10-17": 4,
      "2026-10-18": "rest",
      "2026-10-12": "rest"
    },
    "newWeekOverrides": {
      "2026-10-13": 0,
      "2026-10-14": 1,
      "2026-10-15": 2,
      "2026-10-16": 3,
      "2026-10-17": 4,
      "2026-10-18": "rest",
      "2026-10-12": "rest"
    }
  }
  ```

---

### 2.7 `checkSafety(profile, macros)`
- **Module:** `src/backend/lib/orchestrator.js`
- **Signature:** `checkSafety(profile: Object, macros: Object): { allowed: boolean, reason?: string, macros?: Object }`
- **Return Shape (Under 18 Block):**
  ```json
  {
    "allowed": false,
    "reason": "Age under 18 restricted by safety gate."
  }
  ```
- **Return Shape (Kidney Disease Clamp):**
  ```json
  {
    "allowed": true,
    "macros": {
      "protein": 160,
      "safety_clamped": true,
      "safety_reason": "Protein clamped to 2.0 g/kg maximum for kidney disease."
    }
  }
  ```

---

### 2.8 `calcE1RM(w, r)`
- **Module:** `src/backend/lib/calc.js`
- **Signature:** `calcE1RM(w: number, r: number): number`
- **Formula:** Epley: $w \cdot (1 + r / 30)$. Note: Excludes $r > 12$ reps (returns 0 or fallback).
- **Return Shape:**
  ```json
  {
    "weight": 100,
    "reps": 5,
    "e1rm": 116.67
  }
  ```

---

### 2.9 `executeWeeklyReview()`
- **Module:** `src/backend/lib/orchestrator.js`
- **Signature:** `async executeWeeklyReview(): Promise<ReviewResult>`
- **Return Shape (Real Output):**
  ```json
  {
    "status": "OK",
    "tdee_eff": 2512,
    "trend_weight": 79.88,
    "adjustment": 0,
    "newCalorieTarget": 2500
  }
  ```
- **Side Effects:**
  - Persists to `domain_state`: `last_review_timestamp`, `last_filter_state`, `tdee_eff`, `trend_weight`, `velocity`, `confidence`.
  - Writes to `audit_logs`:
    ```json
    {
      "id": "c841e21b-...",
      "date": "2026-11-12",
      "rule_id": "WEEKLY_REVIEW",
      "recommendation": "Deadband hold: 2500 kcal",
      "user_action": "HOLD"
    }
    ```
- **Events Emitted:**
  - If carbs $< 0 \implies$ emits `MACRO_CONFLICT`.

---

## 3. Events Bus Specification

Central event names defined in `src/backend/lib/orchestrator.js`:
- `EVENT_WEIGHT_LOGGED`: `{ weight: number, date: string }`
- `EVENT_FOOD_LOGGED`: `{ date: string, food: Object }`
- `EVENT_WORKOUT_STARTED`: `{ sessionId: string, date: string }`
- `EVENT_WORKOUT_COMPLETED`: `{ session: Object, id: string }`
- `EVENT_WEEKLY_REVIEW_CHECK`: `{ date: string }`
- `MACRO_CONFLICT`: `{ deficit: number, options: string[] }`
- `EVOLUTION_UNLOCKED`: `{ tier: number, xp: number }`

---

## 4. Exact Test Command & Verification
Command:
```powershell
npm test
```
Script defined in `package.json`:
`node --test tests/test-orchestrator.js tests/test-dynamic-plan-generator.js && node tests/test-progression-engine.js && node tests/test-catchup.js && node tests/test-part-c-e1rm-targets-timer.js && node tests/test-volume-compound-dedupe.js`

**Actual Test Output:**
- `test-orchestrator.js`: 5/5 subtests passed (18.3ms)
- `test-dynamic-plan-generator.js`: 5/5 subtests passed (1.2ms)
- `test-progression-engine.js`: 12/12 test assertions passed (100%)
- `test-catchup.js`: 12/12 scenario tests passed (100%)
- `test-part-c-e1rm-targets-timer.js`: 5/5 unit tests passed (100%)
- `test-volume-compound-dedupe.js`: 1/1 compound deduplication test passed (100%)
**Total: 40 tests passed, 0 failed.**

