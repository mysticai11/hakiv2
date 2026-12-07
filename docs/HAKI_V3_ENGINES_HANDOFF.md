# HAKI v3 Engines — Backend Delivery & Frontend Integration Guide

**Audience:** the frontend agent. **Status:** backend complete, typechecked, linted and tested (75 new tests).
**Rule zero:** the frontend never re-implements a formula. If a number is on screen, an engine below produced it.

Canonical design reference: `docs/DESIGN_SYSTEM_2026.md` (Pure OLED Obsidian). `docs/FRONTEND_STRATEGY.md` describes an older XP / avatar / nutrition concept and **contradicts the current product rules. Ignore it.**

---

## 0. What shipped

All new engines are pure TypeScript under `src/domain/`, synchronous, deterministic and free of React / RN / DOM. They are available two ways:

```ts
// Namespaced (recommended; never collides with v2 flat exports)
import { notesParser, csvTransfer, scheduler, swap, dossier, splitSimulator, bodyTrend,
         programStudio, strategies, readiness, loadModes, passport, tapeReview,
         freshGenerator, matching } from '../domain';
// Or deep import: import { parseNotes } from '../domain/notesParser';
```

| Feature | Module | Frontend surface it powers |
|---|---|---|
| Notes → Workout | `notesParser`, `matching` | Library / History "Import notes" sheet |
| CSV import / export | `csvTransfer` | Settings → Data → Import / Export |
| Program Studio + Mesocycle | `programStudio` | Train tab, Split screen |
| Catch-up + Rolling cycles | `scheduler` | Today hero card, Train tab |
| Smart Swap + Load Converter | `swap` | Logger exercise menu |
| Lift Dossier + Standards | `dossier` | `ExerciseAnalyticsSheet` (replace internals) |
| Split Radar / Volume Simulator | `splitSimulator` | `app/program/split.tsx` |
| Bodyweight Cone | `bodyTrend` | `app/body/index.tsx` |
| Load modes + readiness deltas | `loadModes`, `readiness` | Logger set rows, prescription card |
| Progression strategies | `strategies` | Exercise settings, prescription card |
| Tape Review | `tapeReview` | `FinishWorkoutChainSheet`, workout detail |
| Iron Passport | `passport` | Profile |
| Train What's Fresh | `freshGenerator` | Train tab quick action |

### Existing files that were modified (all additive and backwards compatible)

| File | Change |
|---|---|
| `src/domain/types.ts` | `WorkoutSet` gains optional `loadMode`, `bodyweightKgSnapshot`, `contextTags`. `ExerciseDefinition` gains optional `aliases`, `unilateral`, `bodyweightFactor`, `loadMode`. |
| `src/domain/exercises/catalog.ts` | Appends 12 exercises from `extendedPack.ts` (bodyweight legs / posterior chain, dumbbell hamstrings / glutes / calves) so the Hotel and Dumbbell profiles work. |
| `src/data/migrations.ts` | **Migration v3**: 3 nullable columns on `workout_sets` (`load_mode`, `bodyweight_kg_snapshot`, `context_tags`). |
| `src/data/vaultRepository.ts` | Persists and reads the three new set fields. |
| `src/domain/backup/importer.ts` | Preserves and sanitizes the new fields on restore. Old backups still restore. |
| `src/domain/index.ts` | Namespaced exports for every engine. |

### Verify before building UI

```
npx vitest run tests/domain/v3     # 75 tests
npx eslint src/domain src/data tests/domain/v3
npm run verify                     # full gate from DESIGN_SYSTEM_2026 §6
```

---

## 1. Ground rules (enforced by your lint config + product rules)

1. **Colors only from `src/theme/tokens.ts`.** No hex literals, no `rgba(` in UI code. Ember is for live telemetry, active state, RIR, recovery / volume data and chart focal points only. Never a full-row wash.
2. **Units:** every user-visible weight goes through `formatLoadWithUnit`, `formatLoadDelta`, `formatTonnage`, `formatE1RM`, `formatBodyweight`, `formatBodyweightDelta` (`src/domain/formatters`; also `formatDateShort`, `formatChartDate`, `formatDuration` for dates and times). No `toFixed`, no inline "kg"/"lb" template strings. All engines return **kilograms**; convert at the edge only.
3. **No native packages, no manifest / Expo config changes** for UI work. Charts use existing Skia (`src/graphics/charts/*`) with explicit resource disposal.
4. **No gamification** (DESIGN_SYSTEM_2026 scope line: "no streak rewards, gamification"). See §6, decision D1 about Passport and adherence streaks.
5. Cards are flat `bg.surface1` + 1 dp `border.hairline`. Concentric radii: 22 hero → 14 nested → 12 strips → 8–10 controls. Press scale 0.97 / 90 ms (0.93 for compact steppers). Honor reduced motion. Icon-only controls ≥ 48×48 dp.
6. Typography: `HakiSans-*` for text, `JetBrainsMono-*` for kickers and numbers, **tabular numerals everywhere numeric**. Kickers are 10–10.5 sp uppercase +0.9 tracking.
7. Bottom sheets use `SheetScaffold` (`visible`, `title`, `subtitle?`, `onClose`, `footer?`, `compactHeader?`). Segmented switches use `SegmentedControl` (`options`, `value`, `onChange`, `compact?`). Low-data charts use `ChartLowData`.
8. 360 dp is the design width. Values never ellipsize: fit-to-width single line.
9. **Performance:** every function here is O(workouts × sets) and synchronous. `useMemo` on `[workouts, ...inputs]`. For one-shot heavy calls (CSV of 5k+ rows, notes of 2k+ lines) wrap in `InteractionManager.runAfterInteractions` and show a skeleton. Never call these in render without memoization.
10. **Every screen needs all states:** loading, empty, low-data, error, and (for imports) partial / needs-review. Copy must be factual and calm.
11. Report on-device behaviour only if it was actually run on a device.

### Data-flow pattern (use everywhere)

```
SQLite (vaultRepository) → workouts / weights / program (existing stores)
   → useMemo(() => engine(...)) → view-model → presentational component
```
Do not put engine output in Zustand unless it is expensive and shared. Persist only the small user decisions listed per feature.

---

## 2. Cross-cutting: load modes in the logger (do this first)

**Why first:** BW / BW+ / per-side / assisted change what "weight" means everywhere: tonnage, e1RM, PRs, Dossier, Passport, Tape Review.

```ts
import { loadModes } from '../domain';
loadModes.getAllowedLoadModes(exerciseDef)        // modes the user may pick
loadModes.resolveSetLoadMode(set, workoutExercise, custom)
loadModes.getSetEffectiveLoad(set, workoutExercise, { fallbackBodyweightKg, weights, dateKey })
//  → { comparableKg, totalKg, perSideKg, needsBodyweight, ... }
loadModes.getSetTonnageWithModes(...) / getWorkoutTonnageWithModes(...) / getSetE1rmWithModes(...)
loadModes.getLoadModeLabel(mode)                  // 'Total' | 'Per side' | 'Bodyweight' | 'BW +' | 'Assisted'
loadModes.inferModeFromEntry('bw', 10)            // → 'bw_plus' once weight is typed
```

**Wiring**
- On set creation/log, store `loadMode` (only when it differs from the exercise default) and `bodyweightKgSnapshot` (latest weigh-in) on `WorkoutSet`. `activeSessionStore` actions that create or complete sets must pass them through. Fields are optional so nothing else breaks.
- Replace direct `weightKg * reps` tonnage in UI with `getWorkoutTonnageWithModes` wherever bodyweight lifts can appear (history rows, finish sheet, share poster).

**UI spec (set row, 360 dp)**
- A compact **mode chip** to the start of the load pill, shown only when the exercise supports >1 mode: `TOTAL`, `PER SIDE`, `BW`, `BW +`, `ASSIST` (mono kicker size). Tapping cycles allowed modes with a 0.93 press and a light haptic.
- `per_side`: load pill label becomes "per hand"; the previous-value text stays per hand. Show total in the set summary only ("2 × 30").
- `bw`: load pill shows `BW` and is not editable until the user taps `+` (switches to `bw_plus`).
- `assisted`: input is **assistance**; show derived effective load as a muted subtitle.
- If `needsBodyweight` is true, show an inline calm prompt "Add your bodyweight to track this lift" opening the weigh-in sheet. Never block logging.
- Accessibility label example: "Load, 20 kilograms added to bodyweight".

---

## 3. Feature specs

Each section: **API → wiring → 2026-grade UX → states → tests to add.**

### 3.1 Notes-to-Workout Import

```ts
import { notesParser } from '../domain';
const parsed = notesParser.parseNotes(text, {
  defaultUnit: prefs.unit, dateOrder: 'dmy' /* India/EU default; expose a toggle */,
  todayKey: getLocalDateKey(), customExercises, existingDateKeys: workouts.map(w => w.dateKey),
});
// parsed.sessions[].exercises[] → { rawName, match{status,best,candidates[]}, exerciseId|null, needsReview, sets[], issues[] }
// parsed.issues / session.issues / exercise.issues → DomainIssue { code, message, severity, line }
const { workouts, skipped } = notesParser.parsedNotesToWorkouts(parsed, {
  profileId, idFactory, resolutions /* rawName → exerciseId chosen by the user */, customExercises, bodyweightKg,
});
```
Grammar supported (show it in a collapsible "How to write notes" card): `Bench 80x8, 82.5x6 @1` · `65kg 3x10` · `3x10 @65kg` · `40kg - 12, 10, 8` · `2x F` · `(warmup) 60x5` · `BW x 10` · `BW+10 x 8` · `-20kg x 8` (assisted) · `@8` / `RPE 8` / `RIR 2` (RPE converts to RIR; bare `@N` ≤ 5 is RIR, ≥ 6 is RPE). Dates: `2026-12-06`, `06/12/2026`, `6 Dec`, `Mon 12/6 - Push`.

**Wiring:** new route `app/library/import-notes.tsx` or a `SheetScaffold` launched from Library and History. Save with the existing repository `saveWorkout` path; no new tables.

**UX (two-pane review, not a form)**
1. **Paste step:** large monospace well (`bg.well`), live parse (debounce 250 ms) showing a one-line summary strip: `3 SESSIONS · 14 EXERCISES · 52 SETS`. Primary action `Review` appears once ≥ 1 session parses.
2. **Review step:** one flat card per session (date chip, title, set count). Inside, exercise rows with a **confidence dot** (ember = confident, neutral = needs review). Rows needing review show the top candidate and a `Change` pill opening an exercise picker pre-filtered to `match.candidates`. Never auto-accept `needsReview`.
3. Inline issues render under the offending row with the **source line number** (`LINE 12`), severity-styled (info muted, warning neutral-strong, error with an icon, not color alone).
4. Duplicate / existing dates: banner "You already logged 1 Dec. Import anyway?" with per-session toggles (default off for `date_exists_in_history`).
5. Footer: `Import N sessions` (the only strong CTA). Haptic success on completion, then an undo toast (reuse the vault undo pattern).

**States:** empty (grammar card), parsing (inline spinner < 150 ms, none), nothing parsed (calm "No sets found" + grammar link), partial (counts of skipped), error (never thrown; show `skipped[]`).
**Tests to add:** 360 dp snapshot of review rows; undo restores; unit toggle lb ↔ kg conversion.

### 3.2 CSV Import / Export (Strong, Hevy, FitNotes, HAKI)

```ts
import { csvTransfer } from '../domain';
const { parsed, preview, error } = csvTransfer.previewCsvImport(text, {
  weightUnit: prefs.unit,           // Strong/FitNotes lb exports do not say their unit: ASK THE USER
  existingWorkouts: workouts, customExercises, savedMappings, /* format? */
});
// preview.counts {workouts,newWorkouts,duplicateWorkouts,exercises,sets,unmatchedExercises,needsReview}
// preview.mappings[] {sourceName,setCount,match,autoAccepted,exerciseId}, preview.dateRange, preview.issues
const result = csvTransfer.buildCsvImport(parsed!, {
  profileId, idFactory, existingWorkouts: workouts, customExercises,
  resolutions, createCustomForUnmatched: true, bodyweightKg,
});
// result.workouts (new) · duplicateWorkouts (skipped) · newCustomExercises (persist these FIRST) · skippedSets
const csv = csvTransfer.exportWorkoutsToCsv(workouts, { weightUnit: prefs.unit });  // string
```
Imports are **idempotent**: ids are deterministic and signatures are compared with history, so importing the same file twice adds nothing.

**Wiring:** file picking uses the existing app file-picker path (JS only; if none exists, accept pasted text first and flag it). Persist `savedMappings` (sourceName → exerciseId) in preferences so repeat imports are one tap. Export writes via the existing share/backup service.

**UX (a 3-step sheet with a persistent progress rail)**
1. **Source:** app-detected format chip ("Strong export detected"), unit question (segmented `KG / LB`, required for Strong & FitNotes), date range.
2. **Preview:** big tabular numbers (`312 workouts · 4,880 sets`), `New / Already in HAKI` split bar, then exercise mapping list sorted by set count. Auto-matched rows are collapsed; **only unmatched / low-confidence rows are expanded**, each with `Map to…`, `Create custom` and `Skip`. A bulk action `Create custom for all unmatched`.
3. **Done:** summary + `View history`. Offer Undo (single batch).
Export: `Export CSV` in Settings → Data with a unit choice; success toast with share sheet.

**States:** unrecognized file (`error` string, calm copy + supported formats), 0 new workouts ("Everything in this file is already here"), large file (skeleton + `InteractionManager`).
**Caveat:** the Strong/Hevy/FitNotes layouts were implemented from their known export shapes and are **not yet validated against real exports**. Add real sample files to `fixtures/csv/` and extend `tests/domain/v3/csvTransfer.test.ts` before announcing support. Parsers are versioned (`CSV_PARSER_VERSIONS`).

### 3.3 Program Studio + Mesocycle

```ts
import { programStudio } from '../domain';
programStudio.PROGRAM_TEMPLATES           // id, name, credit, summary, level, daysPerWeek, focus, progression{strategy,rule,deloadRule}, days, weekSchedule, rolling?
programStudio.createProgramFromTemplate('gzclp', startDateKey, customExercises) // → TrainingProgram (feeds existing program storage)
const meso = programStudio.planMesocycle({ id, startDateKey, accumulationWeeks: 6, startRir: 3, endRir: 1, volumeRampSets: 2, programId });
programStudio.getMesocycleWeekForDate(meso, todayKey)     // → { label:'Week 3', targetRir, setsDelta, kind }
programStudio.getMesocycleProgress(meso, todayKey)        // → { status, week, percent, daysRemaining }
programStudio.applyMesocycleWeekToDay(programDay, week)   // adjusts sets + targetRir for the session
programStudio.archiveFinishedMesocycles(mesocycles, workouts, todayKey, chapters) // idempotent → TrainingChapter[]
```
Templates: 5×5 Linear, Greyskull-style LP, GZCLP-style, PHUL, PPL 6-Day, Upper/Lower 4-Day, Full Body 3-Day. **Always render `credit` under the title** ("Based on GZCLP by Cody Lefever."). Templates with `rolling` (A/B alternation across weeks) should use the scheduler's rolling cycle: `createRollingCycle(id, template.rolling, mondayKey)`.

**Persist:** active `mesocycles[]` and `chapters[]` in preferences (small JSON). Apply `applyMesocycleWeekToDay` when building a session from a program day so `targetRir` flows into the existing prescription display.

**UX**
- **Template gallery:** horizontally snapping cards (22 dp hero radius) with level chip, `4 DAYS / WK`, focus tags and a 7-dot week strip (filled = training day, using `accent` only for today). Tap → detail sheet: week schedule, day-by-day lift list, **progression rule in plain English**, deload rule, credit. One primary CTA `Use this program`; if one is active, ask "Replace your current program?" (neutral secondary `Keep current`).
- **Block planner** (sheet from Train): segmented `4 · 5 · 6 · 8 weeks`, deload toggle, RIR ramp preview as a **mini step chart** (Skia) showing RIR per week and set-delta labels; "Week 1 → Week 6 + Deload" as a horizontal timeline with the current week highlighted.
- **Today** shows a slim `WEEK 3 / 6 · RIR 2` kicker (mono) above the hero card, nothing more.
- **Chapters:** on block end, a calm recap sheet (workouts, sets, hours) archived into Profile → Training Chapters. No confetti.

### 3.4 Dynamic Catch-Up & Rolling Cycle Scheduler

```ts
import { scheduler } from '../domain';
const source = { kind: 'weekly', program } /* or */ { kind: 'rolling', cycle, days };
const missed = scheduler.detectMissedWorkouts({ source, overrides, resolved, workouts, todayKey });
const options = scheduler.computeCatchUpOptions({ missed: missed[0], source, overrides, todayKey, customExercises });
// options[]: { action:'shift_forward'|'run_today'|'skip', label, description, overridesToAdd, resolved, droppedDayIds, volumeImpact, streakImpact:'none', isRedundant }
const next = scheduler.applyCatchUp({ overrides, resolved }, chosenOption);   // persist next.overrides / next.resolved
scheduler.getPlannedDay(source, overrides, dateKey)       // what to show for any date
scheduler.getUpcomingSessions({ source, overrides, fromDateKey, count: 7 })
scheduler.computeAdherence({ source, overrides, resolved, workouts, todayKey })
scheduler.getRollingWindowVolume({ workouts, anchorDateKey: todayKey })   // rolling 7-day weighted volume
scheduler.ROLLING_PRESETS  // upper_lower_rest (3-day loop), ppl_rest (4-day loop)
```
Semantics (show in UI copy):
- **Shift forward** — do the missed session today; later sessions slide one day until a rest day absorbs it. Nothing is lost.
- **Run today** — do it today; today's planned session swaps into your next rest day this week. If none is free the option's description says it would be dropped (`droppedDayIds`).
- **Skip** — excused. Adherence and streaks are untouched; `volumeImpact` reports sets lost per muscle.
- If `isRedundant` is true (today is a rest day) hide `Shift forward`.

**Persist:** `scheduleOverrides: ScheduleOverride[]`, `resolvedMisses: ResolvedMiss[]`, `rollingCycle?: RollingCycle`. Call `pruneCatchUpState(state, todayKey)` on app start.

**UX**
- **Today** hero card shows a single quiet banner above the workout when `missed.length > 0`: `YOU MISSED UPPER · 2 DAYS AGO` + `Catch up` pill. Never red; never shaming. Dismiss = decide later.
- **Catch-up sheet:** three option cards, each with a **mini 7-day strip preview** of the resulting week (before → after, changed days highlighted with a hairline accent), one-line consequence, and `volumeImpact` as muscle chips for Skip. Selecting an option previews instantly (pure function, no latency). One confirm CTA. Light haptic on select, success haptic on confirm, undo toast.
- **Rolling cycle setup:** pattern editor as draggable slots (`U · L · REST`), anchor date picker, live preview of the next 14 days. Label weekly volume as "last 7 days" (rolling), not "this week".

### 3.5 Smart Swap & Load Converter

```ts
import { swap } from '../domain';
swap.rankSwapCandidates({ exerciseId, availableEquipment: swap.EQUIPMENT_PROFILES.dumbbells_only, excludeIds, customExercises, limit: 8 })
// → [{ exerciseId, name, score, equipment, reasons[], samePrimary, samePattern, sameSwapGroup }]
swap.estimateSwapLoad({ fromExerciseId, toExerciseId, fromWorkingKg, fromReps, nowDateKey, workouts, customExercises, availablePlatesKg, bodyweightKg })
// → { startKg|null, perSide, source:'history'|'ratio'|'bodyweight'|'none', confidence:'high'|'medium'|'low', ratio, note }
```
**Wiring:** replaces the flat `getSwapAlternatives` list in the logger's exercise menu (keep the old function for fallbacks). On confirm, swap the exercise in `activeSessionStore` and pre-fill **uncompleted working sets only** with `startKg` (same rule as "Use these sets"; never mark logged).

**UX:** `Swap` opens a `SheetScaffold` listing ranked candidates. Each row: name, equipment chip, reason chips (`SAME MUSCLE`, `SAME PATTERN`), and the **suggested starting load** right-aligned in mono (`≈ 32 per hand`), with a small confidence marker (filled / half / outline dot + text label for accessibility). A footer line: "Estimates. Treat the first set as a sighter." Equipment filter as a `SegmentedControl` (`ALL · DUMBBELLS · BODYWEIGHT`) defaulting to the user's available gear. Display `perSide` loads with "per hand".

### 3.6 Lift Dossier & Strength Standards

```ts
import { dossier } from '../domain';
const d = dossier.buildLiftDossier({ workouts, exerciseId, nowDateKey, range: '3M', unit, bodyweightKg, weights, sex, customExercises });
// d.curve[] {dateKey,e1rmKg,topWeightKg,topReps,isPR} · d.rangeChange · d.currentE1rmKg · d.currentIsStale · d.peakE1rmKg
// d.repMaxMatrix[] {reps:1|3|5|8|10|12, estimateKg, actualBest|null} · d.standards · d.plateau {status,message,...}
```
Ranges: `dossier.DOSSIER_RANGES = ['1M','3M','6M','1Y','All']`. e1RM uses reps + RIR and bodyweight-aware load modes.

**Wiring:** make `ExerciseAnalyticsSheet` (or the History → Stats → Lifts detail) call `buildLiftDossier` in a single `useMemo`; every exercise name in the app opens this sheet (a shared `useLiftDossierSheet(exerciseId)` hook).

**UX (top → bottom)**
1. Sticky header: exercise name, `CURRENT e1RM` large mono number, delta chip for the selected range (`+4.2 · 3M`), and a `STALE` hint if `currentIsStale`.
2. `SegmentedControl` range selector (1M · 3M · 6M · 1Y · All). Skia line chart: e1RM curve, **PR points marked with ember dots**, scrub readout in the permanent 48 dp top strip (reuse the `ChartLowData` readout pattern). With < 3 points use `ChartLowData`.
3. **Rep-Max Matrix:** 6 tiles (1·3·5·8·10·12RM). Each shows the estimate; an `ACTUAL` sub-line shows your real best at that rep count when it exists. Tiles are labeled `EST` (12RM is always an extrapolation). Footer: "Estimated from your best recent e1RM."
4. **Strength standard:** horizontal ladder `BEGINNER · NOVICE · INTERMEDIATE · ADVANCED · ELITE` with a marker at the current level, `nextTargetKg`, and `progressToNext` as a thin bar. Label "Approximate benchmarks (v1)". Ask for sex once in Profile (`male | female | unspecified`); unspecified uses the average.
5. **Plateau alert:** neutral card with `plateau.message` when `status` is `plateau` or `regressing`, offering `Change progression style` (→ §3.9). Never alarmist.

### 3.7 Live Split Radar & Volume Simulator

```ts
import { splitSimulator } from '../domain';
const draft = splitSimulator.draftFromProgram(program, customExercises);   // or draftFromSplitSchedule / draftFromRollingPattern
const sim = splitSimulator.simulateSplit(draft, { preset: 'intermediate', customExercises, availableEquipment });
// sim.radar[12] {muscle,weeklySets,targetSets,score 0..1.5,status:'missing'|'low'|'balanced'|'high'}
// sim.bands[10] {muscle,weeklySets,mev,mav,mrv,status,frequencyPerWeek} · sim.neglected · sim.overreached · sim.suggestions
const edited = splitSimulator.applyDraftEdit(draft, { type: 'add', dayKey, exerciseId, sets: 3 });
const diff = splitSimulator.diffSimulations(sim, splitSimulator.simulateSplit(edited));
```
Recompute on **every** add / remove / swap / set-count tap (sub-millisecond). Radar axes: chest, lats, upper back, shoulders, rear delts, biceps, triceps, quads, hamstrings, glutes, calves, core.

**UX:** at the top of `app/program/split.tsx`, a pinned 12-axis radar (Skia polygon over 3 concentric guide rings at 0.5 / 1.0 / 1.5; stroke `border.control`, fill `accent.emberTint`, outline `accent.ember`). Under it, a horizontally scrolling **balance rail** of MEV / MAV / MRV bars per muscle (status text + icon, not color alone). On each edit: the polygon animates over 180 ms (`EASE_OUT`), and a transient `diff` chip row appears ("QUADS +6 sets · now OPTIMAL"). A `NEGLECTED` banner lists `sim.neglected` with a one-tap `Add` that opens the picker pre-filtered to `suggestion.exerciseIds`. Radar targets are a heuristic share of each muscle's MAV (documented in `AXIS_SHARE`); keep the copy "Balance guide", not "ideal".

### 3.8 Bodyweight Goal Projection Cone

```ts
import { bodyTrend } from '../domain';
const t = bodyTrend.computeBodyTrend({ entries: weights, goalKg: goal?.targetKg ?? null, todayKey });
// t.status: 'insufficient_data'|'reached'|'on_track'|'slow'|'off_track'|'too_slow'
// t.points[] {dateKey,rawKg,trendKg} · t.weeklyRateKg · t.noiseKg · t.remainingKg · t.stale
// t.arrival {earliestDateKey, latestDateKey|null, medianDateKey} · t.cone[] {dateKey,centerKg,lowKg,highKg}
// t.rateWarning 'too_fast_loss'|'fast_gain'|null · t.suggestedWeeklyRangeKg · t.message
```
**Wiring:** swap `computeSmoothedWeightSeries` / `arrivalDays` in `app/body/index.tsx` for this one call. The trend is gap-aware, so it replaces the current per-entry EMA.

**UX:** chart = raw weigh-ins as small dots, trend line (primary text color), the **cone as a shaded wedge** (`accent.emberTint`) projecting forward, goal as a dashed hairline. The headline is a **window**, e.g. `JAN 27 – FEB 24`, with `latestDateKey === null` rendered as `JAN 27 – LATER`. Never show a single date. Status copy comes from `t.message`; `off_track` and `too_slow` show **no date**, only the message. `rateWarning` renders a calm advisory with `suggestedWeeklyRangeKg` (formatted via `formatLoadWithUnit`). `stale` shows "Last weigh-in was over a week ago." `insufficient_data` → `ChartLowData` ("5 weigh-ins over 2 weeks"). Keep the Vernier ruler in the weigh-in sheet.

### 3.9 Progression strategies per lift + readiness deltas

```ts
import { strategies, readiness } from '../domain';
const ctx = strategies.buildStrategyContext({ workouts, exerciseId, repMin, repMax, targetSets, unit, availablePlatesKg });
const rx = strategies.evaluateWithStrategy(assignments[exerciseId] ?? 'standard_double', ctx);
// rx: { strategyId, status, sets[{setNumber,weightKg,reps,kind:'top'|'working'|'backoff'}], summary, reason, totalRepGoal? }
// Strategy ids: standard_double | dynamic_double | total_rep_goal | top_set_backoff
const adjusted = readiness.applyReadinessLoadDelta({
  prescription: v2LiftPrescription,                    // from existing progression engine (LiftPrescription)
  band: readiness.readinessModeToBand(useReadinessStore.getState().mode),
  stepKg, unit, isBodyweight,
});
// adjusted: LiftPrescription + { readinessApplied, readinessDeltaPct (-5 | 2.5), baseTargetKg, readinessNote }
```
**Precedence (do not change):** progression decides the base; readiness adjusts that base **once**; never on baseline, deload or bodyweight; PUSH never on plateau or when the load already steps up; RECOVER also adds +1 target RIR.

**Wiring:** the existing exercise prescription card calls the v2 engine, then `applyReadinessLoadDelta`. For lifts with a custom strategy, render `rx.summary` and `Use these sets` fills **uncompleted** sets from `rx.sets` (top set / back-offs map to set rows in order). Persist `strategyAssignments: Record<exerciseId, StrategyId>` in preferences.

**UX:** the prescription card shows the plain-English `summary` as the headline and, when `readinessApplied`, a quiet chip `−5% · RECOVER` / `+2.5% · PUSH` with `readinessNote` on expand. Exercise settings → `Progression style` as a radio list: each option has a name, a 1-line description (from `PROGRESSION_STRATEGIES[id].description`) and a **tiny example** ("80 × 8, 8, 7 → 80 × 9, 9, 9"). Changing style never rewrites history; it only changes the next prescription.

### 3.10 Tape Review (post-workout)

```ts
import { tapeReview } from '../domain';
const tape = tapeReview.buildTapeReview({ current: finishedWorkout, history: workouts, unit, ctx: { fallbackBodyweightKg, weights } });
// tape.previous {workoutId,dateKey,matchedBy} | null · tape.headline ("+185 kg · 4 min faster · avg RIR −0.4")
// tape.tonnageDeltaKg · durationDeltaMinutes · avgRirDelta · setsDelta
// tape.exercises[] { name, tonnageDeltaKg, e1rmDeltaKg, sets[{setNumber,current,ghost,weightDeltaKg,repsDelta}], rirDropoff }
// tape.pacing { avgRestSeconds, restIntervalsSeconds, firstThirdAvgRir, lastThirdAvgRir, rirDropoff, label:'steady'|'building'|'grinder'|'unknown' }
tapeReview.toggleSetContextTag(set, 'belt')   // 'belt'|'straps'|'paused'|'grinder'
```
**Wiring:** add a step to `FinishWorkoutChainSheet` after the summary and on workout detail. Context tags are stored in `WorkoutSet.contextTags` (already persisted by migration v3). Add a long-press (or an overflow) on a set row to toggle tags; show small mono tag chips under the set.

**UX:** a **"Ghost diff" card**: headline from `tape.headline` in large mono; below, per-exercise rows with each set rendered as `82.5 × 8` over a muted ghost `80 × 8` and a delta chip (`+2.5`, `=`, `−1`). Pacing strip: a thin timeline of rest intervals (Skia bars) with the RIR first-third → last-third arrow. First run: "First run of this session. Next time you will see a head-to-head." Use neutral colors for regressions; ember only for the focal metric.

### 3.11 Iron Passport (see decision D1 first)

```ts
import { passport } from '../domain';
const p = passport.computePassport({ workouts, weights, chapters, customExercises, fallbackBodyweightKg });
// p.lifetime {workouts,activeDays,sets,reps,tonnageKg,hours,firstWorkoutDateKey,lastWorkoutDateKey}
// p.stamps[] {id,kind:'plate'|'bw_multiple'|'club',exerciseId,label,thresholdKg,multiple,achievedDateKey|null,bestKg,progress}
// p.achievedStamps (chronological) · p.chapters · p.clubTotalKg · p.clubBasis:'e1rm'
```
Definitions to show in an info sheet: plates = bar + n×20 kg per side (60 / 100 / 140 / 180 kg), measured on your **heaviest logged working set**; BW multiples use bodyweight on that day; Clubs use the **sum of best e1RMs** (squat + bench + deadlift): "1,000 lb" is 453.6 kg and "500 kg" is separate.

**UX (factual career log, not a reward wall):** Profile → `Iron Passport`. Header: lifetime tonnage, hours, years training, first-workout date as large mono stats (`StatStrip`). Then a vertical **timeline of achieved milestones** with dates (`BENCH 2-PLATE · 14 MAR 2026`), unachieved ones shown as hairline outlines with a thin progress bar and the remaining kg. Chapters list below. No badges that animate, no XP, no unlock fanfare.

### 3.12 Train What's Fresh

```ts
import { freshGenerator } from '../domain';
const s = freshGenerator.generateFreshSession({ workouts, nowMs: Date.now(), profile: 'full_gym' /* 'dumbbells_only' | 'hotel_bodyweight' */, durationMinutes: 45, customExercises, availablePlatesKg, bodyweightKg, excludeIds });
// s.exercises[] {exerciseId,name,primaryMuscle,sets,repMin,repMax,restSec,startingKg|null,perSide,loadSource,reason}
// s.freshMuscles / s.restingMuscles [{muscle,freshnessPct}] · s.estimatedMinutes · s.warnings
const day = freshGenerator.freshSessionToProgramDay(s);   // feed the existing session creator → ActiveSession
```
(`Date.now()` belongs in the caller; the engine takes `nowMs`.)

**UX:** Train tab quick action `Train what's fresh`. A sheet with a profile `SegmentedControl` (`FULL GYM · DUMBBELLS · HOTEL`) and duration chips (30 / 45 / 60). Show the **live recovery body map** (existing anatomy component) with fresh regions lit by the five anatomy levels and resting regions dimmed, then the generated exercise list (muscle chip, `3 × 8–12`, starting load or `Find your weight` when `startingKg` is null, `per hand` where relevant, a reason caption such as "92% fresh"). Rows are swappable via §3.5. Single CTA `Start session`. If `warnings` is non-empty show it as a calm advisory above the list. If every muscle is fatigued, the empty state suggests rest or mobility.

---

## 4. Persistence summary (what the app must store)

| Key | Type | Source |
|---|---|---|
| `strategyAssignments` | `Record<exerciseId, StrategyId>` | §3.9 |
| `scheduleOverrides`, `resolvedMisses`, `rollingCycle?` | arrays / object | §3.4 |
| `mesocycles[]`, `chapters[]` | arrays | §3.3 |
| `csvSavedMappings` | `Record<sourceName, exerciseId>` | §3.2 |
| `profile.sex` (`male|female|unspecified`) | string | §3.6 |
| `notesDateOrder` (`dmy|mdy`) | string | §3.1 |
| set fields `loadMode`, `bodyweightKgSnapshot`, `contextTags` | on `WorkoutSet` | migration v3 |

All of the above are small JSON blobs; store them next to existing preferences. Run `pruneCatchUpState` on launch.

---

## 5. Suggested implementation order for the frontend

1. Load-mode plumbing in the logger (§2) + migration v3 on-device smoke test.
2. Dossier (§3.6), since `ExerciseAnalyticsSheet` already exists and everything links to it.
3. Readiness deltas + strategies on the prescription card (§3.9).
4. Body cone (§3.8) and Split simulator (§3.7), which are screen upgrades with existing hosts.
5. Notes import (§3.1) then CSV import / export (§3.2).
6. Swap (§3.5) then Fresh (§3.12).
7. Scheduler catch-up (§3.4) then Program Studio / Mesocycle (§3.3).
8. Tape Review (§3.10), then Passport (§3.11) if approved.

### Definition of done (each feature)

- Engine called through `useMemo`; no formula in UI code.
- Loading / empty / low-data / error states present; copy reviewed for calm tone.
- 360 dp layout verified; numbers never ellipsize; tabular numerals.
- Tokens only (no color literals), formatters for all units, reduced-motion honored, ≥ 48 dp targets, accessible labels (status never conveyed by color alone).
- lb mode verified (plates, loads, deltas).
- `npm run verify` green. Device behaviour reported only if actually run.

---

## 6. Open decisions for the product owner

| # | Decision | Notes |
|---|---|---|
| **D1** | **Passport stamps and "streak" vs the no-gamification rule.** DESIGN_SYSTEM_2026 forbids streak rewards and gamification. The Passport is built as a factual log (dates + progress). If you want it, present it as a record, not rewards. The scheduler's `streak` is an *adherence* count. Show it as "N sessions on plan", not a flame. Passport is optional; skipping it removes nothing else. | Needs a yes / no |
| D2 | **Strength standards are my own approximate v1 ratios** (`dossier/standards.ts`, versioned). Review or replace with a source you trust before presenting them as anything but guidance. | Tune before release |
| D3 | **CSV formats unverified against real exports** (Strong, Hevy, FitNotes). Add sample files as fixtures. Strong / FitNotes lb exports require asking the user for the unit. | Needs real samples |
| D4 | **Radar targets** are a heuristic share of each muscle's MAV (`AXIS_SHARE`). Label as a "balance guide". | Copy decision |
| D5 | **12RM** is always an extrapolation (e1RM formulas degrade beyond ~10 reps); the UI labels it `EST`. | Fixed in UI spec |
| D6 | **Notes dates default to day-first (`dmy`).** Expose the toggle. | Locale |
| D7 | **Active-session persistence:** verified in code. `active_session` stores `exercises_json`, so the new set fields persist for an in-progress session with no extra migration. Smoke-test kill-and-resume on a device. | Device check |
| D8 | Program templates are community methods written in HAKI's own words; always show the credit line. | Legal hygiene |

---

## 7. Quick reference: where things live

```
src/domain/core/           types, dateKey, stats, e1rm, load, bodyweight
src/domain/exercises/      meta.ts (aliases, 12-axis muscle weights, load modes), extendedPack.ts
src/domain/matching/       exerciseMatcher (shared fuzzy matcher)
src/domain/notesParser/    dates.ts, setLexer.ts, parser.ts
src/domain/csvTransfer/    csv.ts, formats.ts, importer.ts
src/domain/programs/       library.ts, mesocycle.ts
src/domain/scheduler/      index.ts
src/domain/swap/           index.ts
src/domain/dossier/        index.ts, standards.ts
src/domain/splitSimulator/ index.ts
src/domain/bodyTrend/      index.ts
src/domain/progression/    loadModes.ts, readiness.ts, strategies.ts   (v2 index.ts untouched)
src/domain/passport/ tapeReview/ freshGenerator/
tests/domain/v3/           75 tests (matcher, parser, csv, analytics engines, engines2, persistence)
```
