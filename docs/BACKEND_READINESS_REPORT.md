# PEAK / HAKI — Backend Engineering Readiness Report

**Audience:** Software engineer responsible for backend, integration, and platform readiness  
**Audit date:** 2026-11-13  
**Scope:** Current repository source, test suite, app build, backend import boundary, and existing backend gap audit.

## 1. Executive verdict

**The backend is not 100% ready to integrate or ship.** The current test command passes, but:

1. **The backend barrel import is broken.** `src/backend/index.js` exports names that the source modules do not provide. A direct Node import fails immediately with:
   `SyntaxError: The requested module './state.js' does not provide an export named 'emit'`.
   Importing `src/services/peakService.js` fails for the same reason before the service can run.
2. **The React app does not load the backend.** The production build passes because the current Vite starter `App.jsx` does not import the service or backend. `PeakProvider` is not mounted in `main.jsx`.
3. **Some reported progression test coverage does not test production code.** `tests/test-progression-engine.js` contains its own inline comparison/progression implementations and assertions; it does not import the backend progression modules.
4. **There is a likely correctness defect in the production progression path.** `handleWorkoutCompleted()` queries every historical raw set for an exercise and passes the flat list to `evaluateProgression()`, which expects one session’s sets or an array of sessions. It does not group sets by `session_id`. In addition, the pure engine’s RIR qualification comparison conflicts with the documented “stay at/above target RIR” safety behavior.
5. **Native SQLite, service integration, migrations, data export/restore, energy, nutrition, and personalisation do not have sufficient direct automated coverage to call them production-ready.**

The right status is: **selected algorithms have passing tests; end-to-end backend readiness is blocked.** A passing unit suite is not equivalent to a fully validated app/backend.

## 2. Validation performed

| Command/check | Result | What it proves—and does not prove |
|---|---|---|
| `npm test` | **Pass** | Current configured suite runs 40 reported assertions/tests across multiple scripts. Some are useful source tests; the 12 progression/comparison checks are inline duplicates and do not exercise production modules. |
| `npm run build` | **Pass** | Vite can build the current React starter. It does not bundle `peakService` or `src/backend/index.js`, so it does not validate their imports or runtime integration. |
| `node --input-type=module -e "await import('./src/backend/index.js')"` | **Fail** | Backend barrel cannot be imported. Fails at missing named export `emit` from `state.js`. |
| `node --input-type=module -e "await import('./src/services/peakService.js')"` | **Fail** | The service adapter cannot be imported because its backend barrel import fails. |

`npm test`’s observed composition:

- 10 Node test cases across `test-orchestrator.js` and `test-dynamic-plan-generator.js`.
- 12 assertions in `test-progression-engine.js` (self-contained implementation, not production module coverage).
- 12 catch-up/schedule scenarios.
- 5 grouped checks for e1RM, PRs, targets, and backup metadata.
- 1 compound-volume deduplication check.

No native-device test was run. No UI integration test exists in the configured suite.

## 3. Readiness by capability

“Verified” below means that a specific path is exercised by current tests. It does **not** certify the entire feature, every input, the database implementation, or mobile runtime.

| Capability | Status | Evidence / limitation |
|---|---|---|
| Dynamic plan generation (legacy `lib/plan-generator.js`) | **Partially verified** | Tests exercise equipment filtering, supported 2–6 day splits, experience-based volume, active-plan rebuild, and catch-up integration. This does not verify `engines/training.js`, every profile combination, or the React/service path. |
| Catch-up and schedule overrides | **Verified for tested scenarios** | 12 scenarios cover spreading missed volume, full-body fallback, protected Sunday, week rollover, override reset, session limits, redistributed-set cap, and determinism. Native persistence and all calendar edge cases remain untested. |
| Workout comparison / progression (`lib/progression.js`) | **Not verified by the 12 named checks** | `tests/test-progression-engine.js` defines its own functions inline. It does not import `src/backend/lib/progression.js`, `progression-compare.js`, or `engines/progression.js`. |
| Production progression engine (`engines/progression.js`) | **Partial, needs correction and direct tests** | Indirectly reached by one orchestrator test. No focused test file imports it. Flat all-time set input and RIR semantics need fixing/verification (see §5). |
| Orchestrator weekly review / events | **Partially verified** | Tests cover an eligible weight-triggered review, macro-conflict state preventing target update, XP tier event, safety clamp, and one progression flow. Does not verify service dispatch, every event/payload, review data boundaries, persistence on SQLite, or failure behavior. |
| e1RM, PR rules, target selection | **Verified for listed cases** | `test-part-c-e1rm-targets-timer.js` imports `lib/calc.js` and checks Epley values through 12 reps, PR examples, target selection, and backup metadata. Does not validate all exercises/units or frontend mapping. |
| Compound set-volume deduplication | **Verified for one regression case** | One test verifies 3 leg-press sets do not double count as 6 for the combined muscle label. Broader muscle mapping and aggregation are not covered. |
| Energy / effective TDEE engine | **Implemented, insufficiently verified** | Weekly-review integration reaches energy calculation, but there is no dedicated test suite for filter math, sparse/missing data, confidence windows, invalid logs, or convergence. |
| Nutrition macro engine | **Implemented, insufficiently verified** | Orchestrator test covers a macro conflict path. There is no direct table-driven test for goal targets, protein bounds, fat floors, rounding, edge weights, or non-conflict outputs. |
| Personalisation engine | **Implemented, unverified** | `estimateUserTraits()` exists but is not covered by the configured tests. Its confidence and bias estimates need defined validation cases before presenting them to users. |
| `engines/training.js` programme builder | **Implemented, unverified and separate from plan generator** | There are two programme-generation paths. Existing generator tests target `lib/plan-generator.js`, not this engine. Confirm which is canonical and remove or reconcile divergence. |
| Browser persistence and migrations | **Partial / unverified** | Tests mock `localStorage` for selected flows. There are no dedicated migration, malformed-data, quota, restart, backup-restore, or cross-version tests. |
| Capacitor SQLite persistence | **Not verified** | No automated native runtime test. SQLite is configured with `encrypted: false`; do not advertise encrypted-at-rest storage. |
| Backup/export/import | **Partial / unverified** | Tests inspect backup metadata; there are no end-to-end export, validation, replace/merge, interrupted restore, or rollback tests. |
| Frontend service adapter and React context | **Blocked** | Adapter import fails at backend barrel; `PeakProvider` is not mounted; no adapter/context integration tests. |
| Missing planned features | **Not ready** | Plan-edit CRUD, dashboard aggregator, full exercise instructions/substitution ranking, body measurements, volume analytics, avatar catalog, CSV export, native notifications, and secure local authentication are documented gaps. |

## 4. Blocking integration defects

### 4.1 Broken backend barrel and service facade

`src/backend/index.js` must be reconciled with actual module exports before using it. The first observed failure is `emit` requested from `state.js`; the actual state notifier is `notifySubscribers`.

Source inspection also shows other barrel/service names that do not match current exports. Reconcile this list against the desired service contract (do not blindly add compatibility aliases without deciding behavior):

- State: `emit` is not exported by `state.js`.
- Storage: `rm`, `exportAllData`, and `importAllData` are not the current storage API names. Backup module exports `exportData` / `importData`; storage exports `ls` / `sv` and selected backup names.
- Orchestrator: current code has `emitEvent()` and `handleEvent()`, not the imported `notifyOrchestrator()` API. Current event is `EVENT_FOOD_LOGGED`, not the service’s `EVENT_NUTRITION_LOGGED`. `EVENT_PROFILE_UPDATED` is not currently defined/handled.
- Calculations: current source exports `calcE1RM()` and `calculateSetVolume()` rather than the barrel’s `calculateE1RM`, `calculateVolumeLoad`, `calculateMacroGrams`, and `calculateTDEE` names.
- Plan/catch-up: current source exposes `generateSplit()` / `rebuildActivePlan()` and catch-up functions such as `planSlide()` / `planSpreadAcrossWeek()`, rather than the barrel’s `generatePersonalizedPlan()` and `computeMissedWorkoutAdjustments()` names.

Because ESM validates named exports during module linking, correcting only the first `emit` mismatch will reveal further failures. Add a smoke test that imports `src/backend/index.js` and `src/services/peakService.js` after reconciling all symbols.

### 4.2 React app bypasses the backend

- `src/main.jsx` renders `<App />` directly; it does not render `<PeakProvider>`.
- `src/App.jsx` is the Vite counter page.
- `src/backend/main.js` is a separate legacy/placeholder boot path and explicitly renders a placeholder message. It is not the React app entry point.

The green Vite build therefore cannot be treated as evidence that the backend service works. Decide on one application entry/lifecycle, initialize exactly once, and provide visible loading/error states.

## 5. Production correctness issues to address

### P0 — Progression input is not session-scoped

In `src/backend/lib/orchestrator.js`, `handleWorkoutCompleted()`:

1. Appends this completed session’s set rows to `raw_workout_sets`.
2. Queries `getRawLogs('raw_workout_sets', { exercise_id: exId })`, which returns all retained sets for that exercise.
3. Passes that flat list to `evaluateProgression()`.

`src/backend/engines/progression.js` expects a session’s set array or a nested array of sessions. It does not group flat historical records by `session_id`; `isSessionQualified()` then evaluates every historical row as though it belonged to the latest session. This can cause an old successful set to affect qualification of a later session and fails the intended “two consecutive sessions” contract.

**Required change:** scope sets by the completed `session_id`, load the prior session separately (or explicitly group history), ignore warm-ups, and pass the exact data shape the engine expects. Add regressions where:

- prior session qualified but latest session fails;
- latest qualifies once and next session qualifies;
- old qualifying sets cannot make an incomplete/failed current session qualify;
- warm-up sets do not affect progression.

### P0 — Production RIR rule conflicts with the documented policy

`engines/progression.js:isSetQualified()` currently treats a set as qualified when `rir <= targetRIR`. With a target of 2 RIR, RIR 0 or 1 therefore qualifies; the docs and the self-contained test script describe progression as requiring the target effort without true failure (and the scientific backing says RIR must be at least the threshold).

**Required change:** confirm the intended RIR convention with product/science owner, make the production engine and documentation consistent, and add tests against the actual engine for RIR below/equal/above target and missing RIR. Do not rely on the current inline progression checks; they do not call production code.

### P1 — There are duplicate sources of training behavior

- `src/backend/lib/plan-generator.js` and `src/backend/engines/training.js` both define equipment filtering and plan construction, with separate templates, data, and behavior.
- `src/backend/lib/progression.js` and `src/backend/engines/progression.js` are distinct progression implementations.
- Existing plan tests target the `lib/` plan generator. Existing self-contained progression tests do not test either implementation. Orchestrator uses the `engines/` progression implementation.

**Required change:** designate canonical implementations and contracts. Move tests to import the canonical source; retire or explicitly label legacy paths to prevent UI/service code from selecting a different algorithm accidentally.

## 6. Required engineering work, ordered

### Phase 0 — Make the backend importable (blocks all integration)

1. **Reconcile `src/backend/index.js` exports with real source exports.** Choose stable names and update consumers in one pass.
2. **Define event semantics.** Decide whether the service should call `handleEvent()` directly or subscribe/emit through the event bus. Ensure weight, food/nutrition, workout completion, and profile updates have real handlers and persisted effects.
3. **Repair service facade imports and operations.** Every facade method must map to an existing implementation with typed/ documented input/output and explicit failure behavior.
4. **Add backend import smoke tests:** import barrel; import service; initialize web storage with mocked browser APIs; verify basic state read/write.
5. **Wire React lifecycle:** mount provider, replace starter app with a minimal health/readiness screen, ensure only one initialization/migration sequence runs.

**Acceptance:** `npm test`, `npm run build`, backend barrel import, service import, and web `peakService.init()`/profile update smoke test all pass.

### Phase 1 — Fix and test core workout correctness

1. Fix session-scoped set loading and progression history grouping.
2. Resolve RIR threshold semantics and bring docs/test assertions into agreement.
3. Test production engine outcomes: baseline, first qualification, second qualification, failed session resets, missing RIR, warm-up exclusion, fatigue/deload, equipment increment, bodyweight exercise, and malformed/incomplete sets.
4. Ensure the recommendation returned by the engine is the one persisted/displayed. Current orchestrator recalculates new load separately when writing active plan; use one authoritative result to avoid divergence.
5. Add plan generator tests for every supported frequency/equipment/experience and assert every generated exercise ID exists in the canonical exercise catalog.

**Acceptance:** tests import production modules and reproduce the product’s two-consecutive-session rule without mocked/duplicated algorithms.

### Phase 2 — Establish engine-level confidence

1. Add direct unit tests for `engines/energy.js`: empty data, sparse logs, missing days/intake, weight-only days, invalid values, filter state roundtrip, confidence boundaries, and deterministic output.
2. Add direct unit tests for `engines/nutrition.js`: goals, explicit target override, protein clamp, fat floor policy, no-negative-carbs conflict, rounding, and invalid/zero profile values.
3. Add direct tests for `engines/personalisation.js`: insufficient data, confidence thresholds, logging bias, RIR bias, ordering assumptions, and outliers.
4. Audit date-window calculations against calendar days rather than only observed-log dates. Document any estimation heuristic shown to users.
5. Add property/invariant checks where relevant (nonnegative macros; bounded calorie adjustment; finite outputs; no session-limit violation).

**Acceptance:** all primary engine rules have direct tests, boundary cases are specified, and the returned fields match the agreed service contract.

### Phase 3 — Validate persistence and recovery

1. Test LocalStorage storage primitives, day records, raw logs, migrations, corrupted JSON, unavailable storage, and quota/write failures.
2. Add tests against a Capacitor SQLite mock, then verify on iOS/Android simulator or device: creation, reopen, reads/writes, migration, and fallback behavior.
3. Add/verify warm-up field (`is_warmup`) end-to-end in schema, migrations, raw set writer, volume, and progression filters.
4. Test JSON export/import in replace and merge modes, invalid backup rejection, interruption/rollback, preserved sessions/custom data, and large payload behavior.
5. Define data-loss/recovery messaging. No “saved” success unless the write succeeded.

**Acceptance:** browser and native persistence pass independent restart/migration tests; backup restore is demonstrably recoverable. Security copy reflects actual encryption (SQLite currently configured with encryption disabled).

### Phase 4 — Add APIs required by planned screens

Prioritize by agreed release scope:

- `getHomeDashboardData()` selector aggregating today’s session, nutrition, weight trend, and weekly plan state.
- Plan mutation API: add/remove/reorder/replace exercises and save/validate custom program.
- Exercise metadata contract: structured instructions, cues, mistakes, tips, angles, and primary/secondary muscles—or defer those UI sections.
- Substitute lookup/ranking. Any “match %” must be labeled heuristic and have deterministic, tested criteria; otherwise remove the percentage.
- Multi-week volume analytics aggregator and stable muscle mapping.
- Body measurement/body-fat data model, validation, storage, and migration—or defer Body Analytics.
- Weekly review explanation/decision payload, including confidence and actual data window.
- Avatar catalog/state/unlock rules—or defer collection/detail UI.
- CSV export, local notification bridge, and secure local authentication only if in v1 scope.

**Acceptance:** every shipped screen consumes a declared API; deferred features are not represented as working features.

### Phase 5 — Contract, integration, and maintainability

1. Update `BACKEND_CONTRACT.md` to the actual, tested API after phases above; its current “definitive” labels and captured examples conflict with source exports.
2. Remove/label legacy engine paths and deprecated data shapes.
3. Add integration tests for complete user journeys: onboarding → plan save → workout log → progression review; food/weight log → weekly review; backup export → restore.
4. Add CI gates for tests, build, backend import smoke tests, and lint.
5. Ensure data writes and event flows have explicit failure handling. Avoid broad catches that convert failed persistence/migration into successful initialization.

## 7. Exact test coverage map

| Test file | Source exercised | Current coverage |
|---|---|---|
| `tests/test-orchestrator.js` | `lib/orchestrator.js`, storage functions, indirectly `engines/energy.js`, `engines/nutrition.js`, `engines/progression.js` | Review eligibility/adjustment path, macro conflict handling, gamification tier event, kidney clamp, one two-session progression example. |
| `tests/test-dynamic-plan-generator.js` | `lib/plan-generator.js`, `lib/catchup.js`, data catalog | Equipment filtering, 2–6 day split, experience volume, plan rebuild, catch-up integration. |
| `tests/test-progression-engine.js` | **Inline functions in the test file only** | Comparison and progression cases are not production backend coverage. Replace with imports. |
| `tests/test-catchup.js` | `lib/catchup.js`, `lib/schedule.js`, `storage-catchup.js` | 12 catch-up/schedule scenarios including limits and rollover. |
| `tests/test-part-c-e1rm-targets-timer.js` | `lib/calc.js`, `state.js`, `storage.js`, `storage-backup.js` | e1RM, PR policy examples, day-specific calorie/protein targets, backup app metadata. |
| `tests/test-volume-compound-dedupe.js` | calculation/volume code and exercise data | One compound muscle deduplication scenario. |

There are no configured direct suites for `engines/energy.js`, `engines/nutrition.js`, `engines/personalisation.js`, `engines/training.js`, `peakService`, `PeakContext`, or the backend barrel.

## 8. Existing feature gaps to keep visible

The current gap register in [BACKEND_GAPS.md](./BACKEND_GAPS.md) lists these product/API gaps. They remain open until source code and tests show otherwise:

- Plan editing mutation API.
- Dashboard aggregate selector.
- Full exercise technique content and substitute ranking.
- Durable workout drafts and warm-up persistence.
- Weekly insight explanation/confidence payload.
- Multi-week volume analytics.
- Body measurements/body-fat persistence.
- Avatar catalog, unlock conditions, and perks.
- Native reminders, secure PIN/biometric support, and CSV export.

## 9. Definition of “ready”

Do not label the full backend “100% ready” until all of these are true:

- All application modules import through the chosen public boundary.
- Frontend service and context run against real browser storage and native persistence.
- Production engines—not duplicated tests—have direct coverage of normal and boundary cases.
- Progression is session-scoped and follows approved RIR semantics.
- Migrations, restore, and write failures are tested and recoverable.
- Every v1 screen has an implemented API or is explicitly removed/deferred.
- CI validates test suite, build, import smoke tests, and relevant native behavior.
- Product-facing claims (offline, encryption, estimates, sync, analytics) match actual behavior.

## 10. Related references

- [Backend contract](./BACKEND_CONTRACT.md) — provisional until reconciled with imports and source.
- [Backend gaps](./BACKEND_GAPS.md) — screen-by-screen gap audit.
- [Scientific backing](./SCIENTIFIC_BACKING.md) — intended mathematical and safety policy.
- [Frontend handoff](./FRONTEND_DESIGN_HANDOFF.md) — screen and UI integration brief.
- [Architecture](./ARCHITECTURE.md) — intended service/state/persistence layers.

