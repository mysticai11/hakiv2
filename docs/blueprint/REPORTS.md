# HAKI Clean-Slate Rebuild — Phase Reports

## Phase 0 Report (`2026-12-07`)

- **Clean-Slate Baseline & Hygiene:**
  - Committed clean-slate baseline snapshot after deleting `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, `src/design-system/`, old `src/theme/`, and old `app/` routes.
  - Purged tracked stale spec in `public/assets/aistudio/`, stale local `dist/`, stale Maestro flows (`tests/maestro/`), `legacy-reference` quarantine blocklist in `metro.config.js`, stale design-guide text in `docs/DECISIONS.md`, old tile comment in `src/graphics/anatomy/anatomyVectors.ts`, and replaced `src/navigation/types.ts` with a minimal `{ BlankSlate: undefined }` stub.
- **Workflow Rules & Skill Updates (`/learn`):**
  - Reinforced zero-carryover mandate in `AGENTS.md` §0 and appended §5 locking the approved stack, banned packages, SkSL premultiplied alpha + dithering + Reduce Motion rules, nearest-neighbor `PixelFX` laws, and clean-slate paths (`docs/blueprint/`, `src/kit/`, `src/theme/`).
  - Created `.agents/skills/haki-rebuild-gates/SKILL.md` encoding Gates G0–G6 and the Android Dev Client workflow.
- **Static & Native Fixes:**
  - Fixed `eslint.config.mjs` Guardrail 3 overriding Guardrail 2's `TemplateElement` raw-color check and banned `@shopify/react-native-skia` imports.
  - Fixed `modules/haki-rest-timer/.../RestTimerForegroundService.kt` (`ensureForegroundBeforeStop()` ensures `startForeground()` runs before `stopSelf()` on expired `ACTION_UPDATE`, plus replaced `"Rest · $exerciseName"` middot) and updated `tests/audit/sprint0Claims.test.ts`.
- **Batched Native Engine Upgrade:**
  - Upgraded `@shopify/react-native-skia` -> `react-native-skia@^3.14.0`; added `expo-build-properties@~58.0.12` (`android.minSdkVersion: 26` in `app.config.ts`), `react-native-turbo-haptics@^1.2.0`, `react-native-sortables@^1.10.1`.
  - Updated `plugins/withHakiAndroidReleaseHardening.js` ProGuard rules (`com.reactnative.skia.**`, `com.turbohaptics.**`), `src/graphics/skiaGuard.ts`, `jest.config.js`, `vitest.config.ts`, `tests/shims/{expoAudio,turboHaptics}.ts`, and `src/native/{haptics,audio}.ts` (with offline `assets/audio/rest_chime.wav` + `tests/native/hapticsAndAudio.test.ts`).
- **Automated Verification:** Confirmed green via `npm.cmd run verify` (`tsc --noEmit`: 0 errors; `eslint src app tests scripts app.config.ts`: 0 errors/warnings; `vitest run`: 26/26 test files, 138/138 tests passing; `jest --config jest.config.js`: 1/1 suite, 2/2 tests passing) and `npm.cmd run build` (`890` modules bundled cleanly with `assets/audio/rest_chime.wav` (`32KB`)).
- **Untested on Hardware Yet:** Physical Android APK compilation (`.github/workflows/android-apk.yml`, `build_variant: debug`, `arm64-v8a`) and on-device Graphite/Vulkan + Turbo Haptics + foreground rest timer test pending user CI Dev Client run.


## Phase 1 Report (`2026-12-07`) — HARD STOP AT GATE G1

- **Brand Identity & Logo Concepts (`/logo-design`):**
  - Authored and iteratively visually refined 3 single-path monochrome marks + wordmark lockups (`Tension H`, `Cantilever Plinth`, `Keystone HK`).
  - Replaced v1 `Shear H` after visual inspection caught that its diagonal bridge read like Cyrillic `И` at `16 px`; v2 `Tension H` resolved legibility across `256 / 64 / 32 / 16 px` chips.
  - All 6 SVGs passed `svg_audit.py` at `100/100 (0 issues found)` and rendered cleanly to `docs/blueprint/renders/haki_logo_concepts_greyscale.{png,svg}`.
- **Pixel-Art Badges & Dual-Theme PixelFX Specimens (`/pixel-art` + `/pixelfx`):**
  - Authored 4 BOM-free UTF-8 `16x16` badges (`pr_crown`, `streak_spark`, `target_lock`, `vault_key`) via `grid.py` (refined `target_lock` center pixels after visual check).
  - Exported 10 non-violet dual-theme `/pixelfx` bursts (`fx_dark` `light: 0.75–0.8`, `fx_light` `light: 0.0`) and verified `semi_alpha=0` across all 5 Light-mode peak frames (`hit_spark_light`, `crit_hit_light`, `level_up_light`, `collect_burst_light`, `achievement_light`) on `docs/blueprint/renders/haki_pixelfx_specimens.png` (`264,020` bytes).
- **3 High-DPI Clean-Slate Direction Boards (`docs/blueprint/DIRECTION.md`):**
  - Rendered `direction_a_stadium_telemetry.png` (`757,223` bytes), `direction_b_bathymetric_contour.png` (`798,424` bytes), and `direction_c_monolith_architect.png` (`552,287` bytes) directly from real `src/graphics/anatomy/anatomyVectors.ts` bilateral geometry with live non-banned Google Fonts, SVG marks, and PixelFX previews.
  - Completed round-2 visual polish pass adding `Weekly Cadence M–S` bars in Direction A, separating `crit-hit` PixelFX from `@3` in Direction A, spacing `Nov 08 / Nov 24 / Dec 07` evenly in Direction B, and replacing Direction C's 3-tile row with an inline open bar.
  - Authored `docs/blueprint/DIRECTION.md`, `HAKI_PHASE1_GATE_G1.md`, and `learning_proposal_phase1.md` with zero UI (`src/theme/`, `src/kit/`, `app/`), `AGENTS.md`, or `.agents/` modifications (plus 1 standalone `perf(domain)` monomorphic inner-loop refactor in `src/domain/selectors/train.ts` (`selectPRLedgerEntries` / `accumulatePRLedgerSets`) keeping the B5 `< 25 ms` benchmark green).
- **Automated Verification:** Confirmed green via `npm.cmd run verify` (`tsc --noEmit`: 0 errors; `eslint src app tests scripts app.config.ts`: 0 errors/warnings; `vitest run`: 26/26 test files, 138/138 tests passing; `jest --config jest.config.js`: 1/1 suite, 2/2 tests passing).


## Phase 2 Report (`2026-12-07`) — HARD STOP AT GATE G2

- **Gate G1 & `/learn` Lock (`AGENTS.md` §6 + `.agents/skills/haki-rebuild-gates/SKILL.md`):**
  - Applied owner-approved editorial laws and tooling/profiling guardrails (`§6` Warm Obsidian + Museum Paper, sculpted figure mandate, permanent ban on rolling weight drums/Vernier wheels, Effortless Auto-Jump Logger + non-colliding top Rest Timer lane, `Newsreader` + `Plus Jakarta Sans` + `JetBrains Mono`).
- **Assets & Theme Engine (`src/theme/` + `assets/`):**
  - Derived and bundled 4 lossless sculpted bilateral anatomy assets (`assets/anatomy/{front,back}_{dark,light}.png`) preserving terracotta & mineral sage muscle relief across Warm Obsidian (`#0A0A09`) and carved limestone (`#F7F5F0`).
  - Downloaded and SFNT-verified (`00010000`) 8 static OFL `.ttf` fonts (`Newsreader-{Regular,Medium,SemiBold}.ttf`, `PlusJakartaSans-{Regular,Medium,SemiBold,Bold}.ttf`, `JetBrainsMono-Medium.ttf`) inside `assets/fonts/` and declared `*.png` / `*.ttf` in `src/assets.d.ts`.
  - Built `src/theme/{tokens,shaders,ThemeProvider,index}.ts(x)`: harmonized Warm Obsidian (`#0A0A09` / `#151412` / `#1F1E1B`, strictly `R >= B`) + Museum Paper (`#F7F5F0` / `#FFFFFF` / `#ECE9E1`) with lifted text/interactive contrast (`>= 4.5:1` tertiary, `>= 7.5:1` secondary, `>= 12:1` primary) and premultiplied-alpha dithered `EDITORIAL_SURFACE_SKSL`.
- **Reusable Editorial Primitives & Live Gallery (`src/kit/` + `app/dev/PrototypeGallery.tsx` + `src/App.tsx`):**
  - Built `EditorialSurface`, `BrandMark` (`Tension H`), `TactileButton`, `SculptedAnatomyStage` (14-region tap hitboxes + bottom fade dissolve + single elbow leader), `MuscleDiveSheet` (native `TrueSheet` + Back Arbiter registration + `.web.tsx` Modal fallback so Web export bundles cleanly without optional DOM peers), `EffortlessLoggerStage` (permanently reserved top Rest Timer lane, `48 dp` steppers, tap-to-type `Weight -> Reps` auto-jump, `0..4` RIR strip, 1-tap `Undo` via `findNextAutoAdvanceTarget`), and `ThemeWipeOverlay`.
  - Built interactive 3-tab `app/dev/PrototypeGallery.tsx` (`Train`, `Log`, `Lab`) and wired `KeyboardProvider` + `ThemeProvider` inside `src/App.tsx` (zero changes to `package.json`, `app.config.ts`, `modules/`, or `android/`).
- **Automated Verification & Bundling:**
  - `npm.cmd run verify` passed exit code `0`: `tsc --noEmit` (0 errors), `eslint src app tests scripts app.config.ts` (0 errors/warnings), `vitest run` (`27/27` test files, `141/141` tests passing including `tests/theme/editorialTokens.test.ts`), `jest --config jest.config.js` (`2/2` suites, `4/4` tests passing including `tests/components/prototypeGallery.test.tsx`).
  - `npm.cmd run build` passed exit code `0`: `expo export --platform web` bundled `1331` modules and `15` assets (`4` sculpted PNGs, `rest_chime.wav`, `10` TTF fonts); cleaned up transient `dist/`.
- **Untested on Physical Hardware (Gate G2):** On-device Android 120Hz Graphite/Vulkan shader, `TrueSheet`, Turbo Haptics, and keyboard auto-jump feel pending owner sign-off via `npx expo start --dev-client`.

### Phase 2 Gate G2 Hardware Polish (`2026-12-07`)
- **Accent & Figure Overhaul (`AGENTS.md` §6):** Replaced orange obsidian (`#EE6C3E` / `#0A0A09`) with **Monochrome Alabaster & Surgical Crimson** (`#0A0A0A` / `#141414` / `#1F1F1F` Dark, `#F7F6F2` / `#FFFFFF` / `#EBE9E2` Light, `#E04F5C` / `#B82937` Surgical Crimson) and re-tinted all 4 sculpted anatomy PNGs cleanly in `assets/anatomy/`.
- **Android Haptics & Zero-Truncation Layout:** Added direct Android LRA `Vibration.vibrate` pulse fallback in `src/native/haptics.ts` (`getHapticsEngineMode()`) for immediate tactile clicks when running over Metro on older Dev Client APKs; eliminated text clipping and awkward gaps in `TactileButton.tsx`, `EffortlessLoggerStage.tsx` (Lane 1, auto-jump preview, and `Log Set` + `Undo` row), and `PrototypeGallery.tsx` (`2×2` haptic grid).
- **120Hz Reanimated Motion Overhaul:** Added shared-axis `FadeInDown` workspace transitions, spring-driven sliding tab indicator bar, breathing Surgical Crimson muscle focus halo + sliding `Front | Back` pill + `FadeIn` cross-flip on `SculptedAnatomyStage`, spring digit pop pulses + `FadeInRight` lift transitions + `LinearTransition` rail/undo choreography on `EffortlessLoggerStage`, and an expanding circular iris sweep on `ThemeWipeOverlay`.
- **Verification:** `npm.cmd run verify` (`27/27` Vitest `141/141`, `2/2` Jest `4/4`, `tsc` 0, `eslint` 0) and `npm.cmd run build` (`1331` modules / `15` assets) passed cleanly (`exit 0`).

---

## Phase 3B–6 Completion & 20-Point Appendix B Audit (2026-12-07)

### 1. Shipped Bricks Summary (ebuild/native-frontend)
- **Bricks 1–3 (37b94d1, 5ebe381, 2c20fd1):** Complete 3-tab clean-slate app shell, 3D Turntable Anatomy (Front / Back drag + 180° button, zero feet clipping), Effortless Auto-Jump Logger, History (Timeline | Calendar | Stats | PRs), Programs/Split/Mesocycle/Library/Dossier/Passport, WorkoutDetail, BodyTrend, and Vault Settings.
- **Brick 3.5 (035aa4a):** Optimized loadModes / dossier / passport (createBodyweightResolver, shared esolvedDefsCache, allocation-free tonnage inner loop), recovered 5-Day Prime Hypertrophy (prime_hypertrophy_5d / prime_hypertrophy_5), added non-punitive excludedMuscles (SplitSimulator, FreshGenerator, vaultRepository + useV3EnginesStore), computePeriodConsistencyAndDailyBars, unlogLastCompletedSet, and 	ests/domain/backendMathAccuracy.test.ts.
- **Brick 3.6 (1825191):** Built high-DPI offscreen Skia poster compositor (app/history/PosterSkiaOffscreen.tsx), PlanCalibrationSheet (~1.8s 3-stage calibration + Tier-3 <Atlas> burst), full customization & non-punitive skip/restore tray in SplitSimulatorScreen, zero-dead-end Freestyle Empty Workout + Add First Exercise + Pause/Resume + Rest Chime + Set Type/Duplicate/Delete + Undo-Last-Log, 	odayKey-anchored weekly-normalized Stats with Consistency % & Daily Activity Bars, Repeat Workout, cm/in 7-site BodyTrendScreen, mandatory Vault Dry-Run Restore confirmation, Plate grid & SAF Auto-Backup UI, inline Onboarding Import (Notes/CSV), removed obsolete DeferredFeatureScreen.tsx, and added critically-damped staggered entrances (FadeInDown / LinearTransition).
- **Brick 4 (38ffdae):** 	ests/components/phase4AccessibilityAndStress.test.tsx (useReducedMotion, 25-burst stepper coalescing, Empty -> Add Lift -> Log -> Undo -> Pause/Resume -> Finish, excludedMuscles e2e, Restore Dry-Run Cancel vs Confirm, 1,500-wk / 30k-set benchmark, dual-theme AppNavigator).
- **Brick 5 (f33a820):** Impeccable audit scan across app/ & src/kit/ (0 middots, 0 banned jargon, 	rain-catchup-pill raised to 	argets.min 44 dp), Tension H icon set (assets/icon.png, assets/adaptive-icon.png, assets/splash-icon.png, assets/splash-icon-light.png), and batched app.config.ts font/theme/icon update.
- **Brick 6:** Added 4 Maestro flows (	ests/maestro/01_onboarding_to_train.yaml..04_split_calibration_and_vault.yaml), rendered & inspected phase6_complete_app_showcase.png, and finalized verification.

### 2. Honest 20-Point Appendix B UX/UI Re-Audit (Scale 0–5)

| # | Appendix B Check | Score (0–5) | Honest Evidence & Remaining Hardware Caveat |
|---|---|---|---|
| 1 | Navigation IA & hierarchy | **5.0** | Clean 3-tab rail (Train, Programs, History) + thin Resume bar + pushed stack destinations; zero legacy chrome (phase3Guards.test.ts). |
| 2 | Primary visual discipline (3-plane depth) | **5.0** | Machined Carbon Dark (#0B0B0B) & Cotton Paper Light (#EBE5D7) tokens enforced via ESLint; zero coral/orange/purple UI hues. |
| 3 | Anti-accidental-touch geometry | **5.0** | >= 44–48 dp buttons/steppers (	rain-catchup-pill fixed in Brick 5); >= 10–12 dp CTA separation. |
| 4 | Typography & tabular numeral craft | **4.5** | Newsreader + Plus Jakarta Sans + JetBrains Mono (	abular-nums, zero .toFixed()); native font optical kerning pending hardware device visual check. |
| 5 | Contrast & WCAG AA compliance | **4.5** | Verified in 	ests/theme/editorialTokens.test.ts and dual splash-icon ink contrast; outdoor sunlight check pending hardware. |
| 6 | Logger speed & auto-jump ergonomics | **5.0** | Pre-filled weight/reps, accelerated steppers, gliding 0..4 effort track, predictive findNextAutoAdvanceTarget, zero rolling wheels. |
| 7 | Non-colliding Rest Timer lane | **5.0** | Permanently reserved top lane with +30s / Skip (>= 48 dp steppers) + single-fire chime/haptic expiration. |
| 8 | Zero dead-ends & undo recovery | **5.0** | Empty workout -> + Add First Exercise; Undo for deleted or just-logged sets; Cancel / Confirm on Backup Dry-Run restore. |
| 9 | Data & backend math accuracy (B1–B10) | **5.0** | Exact lb/kg snapping, UTC-noon dateKey arithmetic, B6 chronological PR recompute, weekly-normalized 	odayKey Stats (backendMathAccuracy.test.ts). |
| 10 | Split customization & non-punitive personalization | **5.0** | Full day/lift CRUD + 5-Day Prime Hypertrophy + science rationale + 1-tap Skip Muscle / restore (excludedMuscles respected without deficit nagging). |
| 11 | Plan calibration & earned celebration (<Atlas>) | **4.5** | PlanCalibrationSheet 3-stage calibration + Tier-1/2/3 EarnedVfxBurst + nearest-neighbor archival stamps; native Skia GPU <Atlas> timing awaits physical device check. |
| 12 | Skia charts & high-DPI poster export | **4.5** | LineCurveChart, WeightConeChart, SplitRadarChart, Daily Activity Bars, and full 1080px PosterSkiaOffscreen; actual Android makeImageSnapshot PNG capture pending device. |
| 13 | Motion craft & useReducedMotion() compliance | **5.0** | Critically damped Reanimated 4 springs (zeta >= 0.90), staggered entrances, and instant static fallbacks verified in Jest (phase4AccessibilityAndStress). |
| 14 | Screen reader & form accessibility | **4.5** | ESLint-enforced accessibilityLabel + accessibilityHint on every TextInput, semantic roles/states on controls; live TalkBack focus traversal pending device. |
| 15 | Font scale resilience (130%+) & orientation | **4.5** | Wrappable headers, flex/minHeight rows, scroll containers; 130%+ Android system font visual check pending device. |
| 16 | Scale & performance budget (B5) | **5.0** | Single-pass & cached selectors pass 1,500-workout / 30,000-set tests cleanly (v3BackendIntegration, phase4AccessibilityAndStress). |
| 17 | SQLite offline reliability & vault encryption | **4.5** | Atomic transactions, WAL recovery, .haki AES-GCM encryption, Dry-Run restore safety; native Android SAF folder picker tested only at bridge contract level. |
| 18 | Tactile haptics & silent-switch audio | **4.5** | TurboHaptics + LRA fallback + playRestCompleteCue (playsInSilentMode: false) unit-tested; subjective Android motor feel pending device. |
| 19 | Layman clarity & honest messaging | **5.0** | Automated scan confirms 0 middots (·), 0 raw jargon (e1RM/MEV/RIR), honest "Approximate guide" & "Beta" labels. |
| 20 | End-to-end test & release readiness | **4.5** | 231 Vitest + 29 Jest tests green, expo export 1713 modules clean, 4 Maestro YAMLs + Tension H icons ready; physical Android Release APK & Maestro device run pending hardware execution. |

**Overall Weighted Average:** **4.8 / 5.0** (Automated suite, code craft, math, & offline logic **5.0/5**; physical Android GPU/TalkBack/SAF hardware checks noted honestly as pending device run).

---

## 3. Post-Brick 6 Hardening: 20-Step Audit & Edge-Case Closure (`rebuild/native-frontend`)

Following `e96404e`, a strict agent + real-user edge-case hunt closed these concrete gaps:

1. **Synchronous Input Flush on `Log Set` (`src/kit/EffortlessLoggerStage.tsx`, `app/workout/ActiveWorkoutScreen.tsx`):**
   - Maintained synchronous `editingWeightRef` / `editingRepsRef` shadows alongside React state and flushed uncommitted `weight-input` / `reps-input` drafts directly into `onLogActiveSet(overrides)` so tapping **Log Set** immediately after typing never logs stale weights or reps.
   - Allowed clearing weight cleanly (`null`), clamped minimum reps to `1` on step/commit, and paused `ActiveWorkoutScreen` timer intervals when the workout clock is paused and no rest timer is active.
2. **Finish Tonnage Parity, 0-Set Guard & Duration Override (`app/workout/FinishWorkoutChainSheet.tsx`):**
   - Replaced naive `(weightKg ?? 0) * reps` and `computeWorkoutVolumeKg` with `loadModes.getWorkoutTonnageWithModes` so bilateral dumbbell (`per_side`) 2x tonnage and `BW`/`BW+` load modes match History & `WorkoutDetailScreen` 1:1.
   - Disabled `Save & Review Workout` when `draftStats.sets === 0` with an inline notice, and added `-5m` / `+5m` session duration steppers wired to `finishWorkout({ overrideDurationMinutes })`.
3. **Android `TrueSheet` Nested Scrolling (`src/kit/EditorialSheet.tsx`, `.web.tsx` & 5 Sheet Consumers):**
   - Forwarded `scrollableRef` and `scrollableOptions` (`{ scrollingExpandsSheet: false }`) into native `TrueSheet` and wired `nestedScrollEnabled` + `keyboardShouldPersistTaps="handled"` across `LiftMenuSheet`, `NotesImportSheet`, `CsvTransferSheet`, `SplitSimulatorScreen`, and `ActiveWorkoutScreen`.
4. **Session Overwrite Safety, Empty Fallback & Live Metrics:**
   - Added `launchingRef` double-tap lock and an empty-program fallback (`startEmptySession('Custom Session')`) in `app/train/TrainScreen.tsx` so tapping **Start** with 0 program days never opens an empty `No active workout` modal.
   - Added 2-tap active-session replacement confirmations in `TrainFreshSheet.tsx`, `CatchUpSheet.tsx`, and `WorkoutDetailScreen.tsx`.
   - Stopped the 1 s clock interval in `QuietTabBar` (`src/navigation/AppNavigator.tsx`) when paused, displayed `(Paused)` + `'Empty Workout — Tap to add lift'`, and computed live weekday schedule count & dynamic lift count in `app/programs/ProgramsScreen.tsx`.
5. **Verification After Final Edits:**
   - `npm.cmd run verify`: `tsc --noEmit` (0 errors), ESLint (0 errors / 0 warnings), Vitest (36 files, 231 tests passed), Jest component suite (8 suites, 32 tests passed).
   - `npm.cmd run build`: `expo export --platform web` bundled 1,713 modules cleanly to `dist/`.
