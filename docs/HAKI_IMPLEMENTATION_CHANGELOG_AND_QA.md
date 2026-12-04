# HAKI Implementation Changelog and QA Handoff

This document records the implementation delivered for the HAKI reliability, data-trust, and UI task, and gives a future agent the validation status and remaining platform checks.

## Application and data architecture

HAKI is a local-first React application built with Capacitor. `src/App.jsx` owns screen routing and the bottom navigation; screens use `todayService`, `workoutLogger`, `durableStorage`, and `vaultManager` for persisted application data. The user-facing app does not require an account or cloud service.

For the earlier system map and detailed descriptions of existing features, see [AGENT_HANDOFF_IMPLEMENTATION_AND_QA.md](./AGENT_HANDOFF_IMPLEMENTATION_AND_QA.md) and [FUNCTION_INDEX.md](./FUNCTION_INDEX.md).

## Changes delivered

### Food logging recovery

- Fixed the verified Nutrition food-search crash. `DEFAULT_FOODS` is keyed by food ID rather than an array; spreading it as an iterable raised `TypeError: (DEFAULT_FOODS || []) is not iterable`.
- Added `getDefaultFoodCatalog()` in `src/backend/data/foods.js` and used it in both food-search views so the object catalog is converted to an iterable list at the boundary.
- Added `tests/test-food-search-catalog.js` to ensure the catalog is iterable, populated, and contains usable named foods.

### Weight and body measurement history

- Added per-entry delete controls to the Scale Weight history. Deletions use `todayService.deleteWeight`, which persists the removal and supplies the existing Undo toast. Restoring a deleted weight now refreshes its rollup as well as storage and subscribers.
- Removed fabricated measurement drafts, September–November sample history, and the guessed body-fat result from `BodyMeasurementsScreen`.
- New measurement fields start blank unless the profile already has saved measurements. Fields support direct decimal entry; saving is disabled until all six measurements are positive.
- Body-fat estimates are shown only when the required measured values and profile height/sex are available. An empty history shows a real no-data state.
- Added per-entry measurement deletion and Undo. Saving/deleting updates the profile’s latest measurement and the local history ledger, with visible error messages if persistence fails. Replaced the invalid `globalUndo.push` call with the supported `globalUndo.register` API.

### Training effort and schedule clarity

- The set-matrix RIR control now cycles on each tap through Failure, 1 RIR, 2 RIR, and 3+ RIR without opening another screen. RIR remains canonical in workout data; RPE display uses `RPE = 10 - RIR`.
- Train Hub no longer describes an unscheduled built-in template as a scheduled workout. A real scheduled session is identified as such; an unscheduled template is labeled optional; rest days are presented without a false start-workout action. Starter templates remain available in the routine list.

### Targets, navigation, and diagnostics

- Added `hasConfiguredNutritionTargets()` so default schema values are not mistaken for personalized targets.
- Nutrition now withholds calorie/macro targets and remaining amounts until setup is complete or custom targets are explicitly selected. The food coach uses the same gate and does not invent fallback targets when configured values are missing.
- Calendar no longer computes calorie adherence from a default target. It reports `TARGET NOT SET` or `NO LOGGED DATA`, and calculates percentages only for logged days with a configured target.
- Weight and Measurements now retain their original parent route across nested navigation, including hardware-back navigation.
- Added a visible Athlete Diagnostics entry in Progress Strength.
- Added `tests/test-nutrition-target-availability.js` for default, completed-setup, and explicitly custom target states.

### Other implementation included in this branch

The same worktree also contains the preceding requested additions:

- A deferrable onboarding flow with blank/validated body statistics and a plan summary.
- Local-first data cleanup and v2 vault import/merge/replace and snapshot restoration work.
- Optional Android Health Connect read-only step aggregation and web fallback status.
- Raised Android minSdk to API 26 to satisfy Health Connect client 1.1.0; Android 7.x (API 24-25) is no longer supported.
- Completed-workout share-card rendering and native/web sharing paths.
- Related UI and regression-test updates in Today, Progress, Calendar, History, Settings, onboarding, and the data services.

Detailed files and rationale for this earlier work are recorded in [AGENT_HANDOFF_IMPLEMENTATION_AND_QA.md](./AGENT_HANDOFF_IMPLEMENTATION_AND_QA.md).

### Workout-history and logging follow-up

- Enlarged the Weight screen's direct-entry number and tightened spacing between the number and unit.
- Added an inline date/time and elapsed-duration editor to the workout completion summary, alongside `Edit Workout` and `Done & Finish`. Edited values are applied to the active session only when saving; manual duration is preserved in the saved timestamps.
- Added a date/time chooser in Workout History for logging a missed workout, then carried the selected local date/time into the standard Train routine and set-logging flow. The live timer still starts when logging begins; the completed backfill is saved on the selected date with a bounded estimated duration.
- Added editing of a completed session's start date/time and elapsed duration. Moving a session updates its month archive and rollups, replaces an uncompleted scheduled row on the destination date, and preserves unrelated archived data.
- Added a Share Card action to every completed workout in history, reusing the normal share-card renderer and native share/web-download bridge.
- Added an accessible label to each meal's add-food control to make logging multiple items into Breakfast or Lunch unambiguous.
- Added `tests/test-backfilled-workout.js` for backfilled timestamps/duration, historical archive persistence, and moving an archived session between month partitions.

## Verification

### Automated checks

- `npm test` — passed, including food-catalog normalization, nutrition-target availability, and backdated workout/archive-edit regression checks.
- `npm run build` — passed. Vite reports existing Node-module externalization and ineffective dynamic-import warnings.
- `npm run lint` — exited successfully with existing unused-import, React-hook, and compiler warnings.
- `git diff --check` — passed.

### Browser regression checks

The changed user flows were exercised with Playwright and Chromium at a 430 × 900 viewport:

- Logged a food to Breakfast and another to Lunch; the search sheet closed normally and no ErrorBoundary/System Recovery screen appeared.
- Confirmed Calendar’s fresh-profile target/no-data state.
- Saved and deleted a weigh-in; verified Undo restored it.
- Confirmed fresh measurement fields and body-fat estimate are blank, saved and deleted measurements, and verified Undo restored the entry.
- Verified Weight → Measurements → Weight returns to the original parent route from both Today and Progress.
- Confirmed the unscheduled Train Hub routine is explicitly optional, cycled RIR directly in the set matrix, and opened Diagnostics from Progress.
- Verified the four tap-to-cycle effort values, logged a workout dated to the previous day, edited its start time/duration into an archived month, and downloaded its share card from history.
- Edited a backdated workout's start date/time and duration in the completion summary before saving and confirmed the session appeared in its selected historical month.
- Logged two foods each to Breakfast and Lunch and confirmed they remained visible after a page reload.
- At 430 × 900, confirmed the Weight entry uses a large value with a compact value-to-unit gap.
- The exercised flows produced no page exceptions, console errors, or failed requests.
- Final browser regressions confirmed the Workout Summary share action downloads a PNG and Progress → Strength opens Exercise Details for a logged lift, with no browser errors.

The broader route walkthrough from the earlier browser pass is documented in the previous handoff. This regression pass focused on changed routes and the previously failing interactions.

## Remaining verification and publishing

- GitHub Actions run 43908205972 exposed Health Connect client 1.1.0's minSdk 26 requirement; the minimum is now raised to API 26. Run 43909582180 exposed Capacitor 8.6.2's Java 21 requirement; the workflow now uses Temurin 21. Run 43910213815 succeeded, including APK compilation and artifact upload. Device and Health Connect behavior remain **Unverified** until tested on an Android 8+ device.
- The repository’s two pre-existing untracked documents, `docs/ENGINEERING_BACKEND_READINESS.md` and `docs/FRONTEND_DESIGN_HANDOFF.md`, are user-owned and must remain unmodified and unstaged.
- The user explicitly requested a GitHub push. Publish only the intended application, test, and task-document changes; do not include the two pre-existing user documents.
