# HAKI Offline Coach V2 — Reconnaissance and Module Map

**Date:** Nov 20, 2026  
**Branch:** `feat/coach-v2-1-foundation`  

---

## 1. Canonical Module Map & Exports

| Canonical Name | Exact File Path | Primary Exports / Shape |
|---|---|---|
| `todayService` | `src/core/data/todayService.js` | Singleton `todayService` (manages reactive daily state, logs, nutrition, workouts, water, weight) |
| `analyticsAdapter` | `src/core/analytics/analyticsAdapter.js` | `getAnalyticsAdapter()` returning unified athlete state snapshot |
| `coachAdapter` | `src/core/analytics/coachAdapter.js` | `buildCoachAdapter(todaySnapshot)`, `formatCoachLabel(raw)` |
| `athleteTrainingProfile` | `src/core/analytics/athleteTrainingProfile.js` | `resolveAthleteTrainingProfile()`, `resolveSessionTrainingProfile()` |
| `historySummaryEngine` | `src/core/analytics/historySummaryEngine.js` | `computePeriodSummary(records, options)`, `compareSummaries(curr, prev)` |
| `workoutLogger` | `src/core/data/workoutLoggerEngine.js` | Singleton `workoutLogger` (`session`, `sessionHistory`, `startFreestyleSession`, `finishSession`) |
| `FOOD_CATALOG` | `src/backend/data/foods.js` | `getDefaultFoodCatalog(filter)`, `INDIAN_FOODS`, `INTERNATIONAL_FOODS`, `DEFAULT_STAPLES` |
| `muscleVolume.js` | `src/core/analytics/muscleVolume.js` | `computeMuscleVolume(completedWorkouts, activeSplit, preferences, profile)` |
| `energy.js` | `src/backend/lib/energy.js` | `calculateMaintenanceKcal(weightKg, heightCm, ageYears, isFemale, steps)` |
| `projectionEngine.js` | `src/core/analytics/projectionEngine.js` | `simulateCalorieProjection()`, `solveWeightGoalDate()` |
| `cycleAnalytics.js` | `src/core/analytics/cycleAnalytics.js` | `computeCyclePhase(dayOfCycle, cycleLength)` |
| `EXERCISE_METADATA` | `src/backend/engines/coach/exerciseMetadata.js` | `EXERCISE_METADATA`, `resolveExerciseMeta(id)`, `EMPHASIS_MUSCLES`, `MUSCLE_GROUPS` |
| `coachEngine` | `src/backend/engines/coach/coachEngine.js` & `coachRules.js` | `evaluateCoach(snapshot)` with stable rule IDs: `mev_deficit`, `mrv_exceeded`, `push_pull_imbalance`, `ham_quad_imbalance`, `high_vol_low_effort`, `effort_at_ceiling`, `weight_stall_cut`, `weight_stall_bulk`, `rapid_weight_loss`, `returning_suppression`, `recomp_detected`, `cut_safety_gate` |

---

## 2. Adaptation & Flag Verification

| Flag Name in Spec | Real Path & State Representation | Notes / Renames |
|---|---|---|
| `returning` | `flags.returning` in `coachEngine.js` / `coachRules.js`, `userProfile.returning` in `models.js` | Fully exposed. Suppresses stall alarms when resuming from layoff. |
| `plannedDeload` | `userProfile.plannedDeloadWeekKey` in `src/core/data/models.js` | Key of the deload week; compared against active week. |
| `lowSleep` | `userProfile.lowSleep` in `smartCoachEngine.js`, `trainingContextEngine.js` | Boolean flag on athlete profile/context. |
| `creatineTransient` | `flags.creatineTransient` / `snapshot.todayHabits?.creatineTaken` in `chatDiagnostics.js` | Accounts for 1–2 kg water retention surge during saturation. |
| `partialFoodDay` | `isPartialDay` in `todayService.js`, `calorieRebalancer.js`, `historySummaryEngine.js` | Stored on meal / daily records as `isPartialDay: boolean`. Excluded from average energy rollups. |

---

## 3. Keyboard & Viewport Configuration

- **`android/app/src/main/AndroidManifest.xml`**:
  ```xml
  android:windowSoftInputMode="adjustResize"
  ```
- **`capacitor.config.json`**:
  ```json
  "Keyboard": {
    "resize": "body",
    "style": "DARK",
    "resizeOnFullScreen": true
  }
  ```
- **Strategy Selection:**
  - **Option 1 (`adjustResize` + `100dvh` flex shell)** is native Android default for HAKI.
  - Paired with `src/hooks/useVisualViewportHeight.js` to dynamically bind `height` and `--keyboard-inset` across Chrome / WebView / Safari when `window.visualViewport` emits resize events, ensuring zero composer occlusion and zero dead bottom bands.
