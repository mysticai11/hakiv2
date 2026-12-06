# HAKIV2 — Live Milestone Progress Ledger

Canonical Specification: `docs/IMPLEMENTATION_PLAN.md`  
Last Updated: 2026-12-04

---

## Locked Owner Decisions (`DEC-1` – `DEC-5`)

| ID | Decision | Confirmed Choice | Status |
|---|---|---|---|
| **DEC-1** | `Today` Streak | Weekly split-target streak (`3/3/wk`) | LOCKED |
| **DEC-2** | `"This Month"` Recap Window | Strict calendar month | LOCKED |
| **DEC-3** | Auto-backup | Android SAF folder auto-save (retains last 7 `.haki` files) | LOCKED |
| **DEC-4** | Primary DB | Native `expo-sqlite` (WAL + SQLCipher) | LOCKED |
| **DEC-5** | Post-gate Phase 5 release split | Wave 1: Rest notif, 1-tap start, Plate calc, Set types, PR moment | LOCKED |

---

## Milestone Status Tracker

### Stage 0 — Repo Quarantine, Legacy Inspection & Fixtures

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M0.1** | Repo Quarantine & Tracking Setup | **DONE** | Verbatim Stages 0–8 master spec copied to `docs/IMPLEMENTATION_PLAN.md` (`cmp -s` verified byte-identical). Moved 11 legacy directories (`.agents`, `.github`, `_deprecated`, `android`, `demo`, `fixtures`, `public`, `reports`, `scripts`, `src`, `tests`) and 18 legacy root files into `/legacy-reference/`. Excluded and removed `node_modules/`; verified zero `dist/` or Android build artifacts moved. Retained `.gitignore`, `docs/`, and `.aistudio/` at root. Created `docs/PROGRESS.md`. |
| **M0.2** | Read-Only Legacy Inspection (`docs/PHASE0_AUDIT_REPORT.md`) | **DONE** | Completed read-only inspection of `/legacy-reference/` (zero packages installed, zero new app code written) and wrote `docs/PHASE0_AUDIT_REPORT.md` citing exact file paths, line numbers, and functions for all pure/coupled engines, `.haki` v1 crypto/AAD/gzip wire format, destructive legacy Restore flow, `1.25 -> 1.3` precision corruption, frozen resumed session timer root causes (`TodayScreen.jsx:315`, `WorkoutScreen.jsx:68-85`, `App.jsx:78-90`, `store.js:500-506`), monthly rollup `slice(1)` omission (`HistoryScreen.jsx:330`), Top-3 muscle tie-break divergence, warm-up/E1RM/5RM-8RM audit, and dual program schema bugs. |
| **M0.3** | Fixtures & Decisions Lock (`empty.json`, `light.json`, `heavy.json`) | **DONE** | Generated `fixtures/empty.json` (0 workouts), `fixtures/light.json` (6 workouts incl. `1.25`/`11.25 kg`, warm-up-only, tied muscles, `>10r`), `fixtures/heavy.json` (156 workouts / 12 months), and real legacy-WebCrypto-encrypted `fixtures/golden-v1.haki` (`compressed=true`) via `scripts/generateFixtures.mjs`. |

### Stage 1 — Expo CNG Native Shell & Engineering Guardrails

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M1.1** | Scaffold Expo CNG App | **DONE** | Scaffolded Expo SDK 58 (`58.1.1`) + RN `0.88.1` + React Compiler + strict TypeScript (`5.9.3`), `app.config.ts`, `babel.config.js` (`react-native-worklets/plugin`), `metro.config.js` (quarantining `/legacy-reference`), W3C `src/theme/tokens.ts`, and minimal `src/App.tsx`. |
| **M1.2** | Install Core Dependencies & CI Lint Guardrails | **DONE** | Installed lean native stack (Skia 2.14, Reanimated 4.8, Worklets 0.14, Gesture Handler 3.5, FlashList 2.3, Keyboard Controller 1.25, `expo-sqlite` 58, `zustand`, `expo-haptics`, `expo-audio`, `expo-notifications`, `expo-background-task`). Configured `eslint.config.mjs` banning raw hex/rgb, raw ms durations, inline `.toFixed`/`kg`/`lb` outside formatters, `/legacy-reference/` imports, deprecated `runOnJS`, and RN/Expo/DOM imports inside `src/domain/`. |
| **M1.3** | Physical Android Build Verification | **DONE (Prebuild)** | `npx expo prebuild --platform android --no-install --clean` exited 0; verified `newArchEnabled=true`, `hermesEnabled=true`, `edgeToEdgeEnabled=true`, `expo.sqlite.useSQLCipher=true`, and `android:enableOnBackInvokedCallback="true"`. Physical APK compile/install (`npx expo run:android`) deferred to owner machine (no Java/Android SDK in container). |

### Stage 2 — Pure Domain Layer, SQLite WAL & Mandatory Unit Tests

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M2.1** | Extract Pure Domain (`src/domain/`) | **DONE** | Built 100% pure TS `src/domain/` (types, 63-lift catalog + legacy aliases, exact 2dp load / 1dp BW formatters, timestamp-derived session & rest timers with `expired` cold-restart status, program engine fixing `targets` & removing hardcoded `2026-12-04`, analytics fixing `computeE1RM <= 10r`, warm-up exclusion, canonical `getTopMuscles`, `getMonthlyTotals`, `DEC-1` weekly streak, `DEC-2` calendar month recap, and stripping all calorie/kcal text). |
| **M2.2** | SQLite WAL Persistence (`src/data/`) | **DONE** | Built `DatabasePort`, normalized SQLite WAL schema & versioned migrations (`src/data/migrations.ts`), `expo-sqlite` WAL + SQLCipher adapter, `node:sqlite` WAL test adapter, and immediate write-through `VaultRepository` (zero 500ms draft debounce). |
| **M2.3** | `.haki` / `.json` Backup & Legacy Importer | **DONE** | Built `CryptoPort`, byte-compatible v1 `.haki` codec (`AES-256-GCM`, 12B IV, 16B appended tag, PBKDF2-HMAC-SHA-256 100k iter, gzip, exact key-ordered AAD), Node `crypto`+`zlib` adapter, Kotlin `HakiVaultCrypto.kt` scaffold, and `merge`-default two-phase restore (`previewRestore` dry-run + atomic transactional `commitRestore` with rollback). |
| **M2.4** | Mandatory Unit & Golden-Parity Test Suite | **DONE** | `npm run verify` 100% green: `tsc --noEmit` (0 errors), `eslint` (0 errors, 0 warnings), `vitest run` (4 suites, 24/24 tests passing including bidirectional `.haki` v1 parity against `/legacy-reference/src/data/backupCrypto.js`, real file-backed SQLite WAL cold-restart survival, and 156-workout heavy fixture parity). |

### Stage 3 — Design System, Motion/Haptics & Core Primitives

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M3.1** | Theme, Motion & Haptics | **DONE** | Built OKLCH-verified Dark & Light tokens (`src/theme/tokens.ts`), locked Reanimated 4 springs (`SPRING_SNAP`, `SPRING_SETTLE`, `SPRING_SHEET`, `SPRING_EFFECTS`) & cubic curves (`src/theme/motion.ts`), bundled `HakiSans` & `JetBrainsMono` `.ttf` fonts (`assets/fonts/`), `ThemeProvider`, and tactile `expo-haptics` + `expo-audio` feedback (`src/native/haptics.ts`). |
| **M3.2** | Core UI Primitives (`SheetScaffold`, `SegmentedControl`, etc.) | **DONE** | Built 5-Tier `Button`, `SegmentedControl`, `HardwareToggle`, `SwipeRow`, `StatStrip`, `ChartLowData`, and native `@lodev09/react-native-true-sheet` `SheetScaffold` synced with the Back Arbiter via `src/navigation/sheetRegistry.ts`. |
| **M3.3** | Custom Lifting Keypad | **DONE** | Built pure `keypadLogic.ts` + Reanimated `CustomKeypad.tsx` enforcing blank weighted focus (`—`), overwrite-on-first-key, exact 2dp `±step`, `0 kg` save guard, RIR 0–4 selector, and zero native keyboard flash. |
| **M3.4** | Back Arbiter & Component Gallery | **DONE** | Built 5-level `backArbiter.ts` synced with `sheetRegistry` and Android `OnBackInvokedCallback`, plus `__DEV__`-guarded `app/dev/gallery.tsx` and Vitest suite `tests/ui/keypadAndBackArbiter.test.ts` (6/6 passing). |

### Stage 4 — Vertical Slice #1: Core Gym Loop

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M4.1** | Native Tabs & Isolated Clock | **DONE** | Built 3-tab shell (`Today`, `Train`, `History`), isolated 1 Hz `LiveSessionClock` & `LiveRestTimerPill`, and immediate SQLite WAL write-through `activeSessionStore.ts`. |
| **M4.2** | `Today` & `Train` Screens | **DONE** | Built `app/(tabs)/today.tsx` (weekly split-target streak `DEC-1`, resume banner, next scheduled workout, 7d volume/sets, weekly muscle targets, bodyweight summary, Profile trigger) and `app/(tabs)/train.tsx` (scheduled split days, custom quick-start, Manage Split & Library shortcuts). |
| **M4.3** | `Active Workout Logger` | **DONE** | Built `app/workout/[id].tsx` (`FlashList v2`, never-truncated exercise headers, `PREV` column, warm-up/working/drop/failure set types, `CustomKeypad` + `SwipeRow` delete with Undo banner, live rest timer pill, and inline exercise add/replace). |
| **M4.4** | `Finish Workout` -> `Session Complete` Chain | **DONE** | Built `FinishWorkoutChainSheet.tsx` keeping `Finish -> Session Complete -> Share` inside a single mounted `TrueSheet` instance (0 frames of `Today` flash between steps) with 5-minute duration snap, short-session warning, PR count, and automatic SAF encrypted auto-backup trigger. |
| **M4.5** | Kotlin Expo Module #1 (`modules/haki-rest-timer`) | **DONE** | Implemented `HakiRestTimerModule.kt`, `RestTimerForegroundService.kt` (`specialUse` FGS), and `RestTimerActionReceiver.kt` (+15s / -15s / Skip actions); verified autolinking in `npx expo prebuild --platform android --no-install --clean`. |

### Stage 5 — Vertical Slice #2: History, Body, Skia Analytics & Native Auto-Backup

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M5.1** | `History -> Workouts` & `Calendar` | **DONE** | Built `app/(tabs)/history.tsx` with `FlashList v2` Workouts feed + canonical `getMonthlyTotals()` (always including featured Latest), search filter, Calendar markers (session/PR/weigh-in) with `+ Log session` backfill, and Recap header trigger. |
| **M5.2** | `History -> Stats` & `Exercise Analytics` (Skia) | **DONE** | Built `WeeklyVolumeChart.tsx`, `MuscleHeatmap.tsx` (interactive anterior/posterior Skia anatomy + low-data/web fallback via `skiaGuard.ts`), `RecentPRsCard.tsx`, and `ExerciseAnalyticsSheet.tsx` (E1RM <= 10r trend, top weight, and per-lift history). |
| **M5.3** | `Workout Detail` & `Body (Weight & Measure)` | **DONE** | Built `app/workout/detail.tsx` (read-only default, Edit mode with `CustomKeypad`, hide empty `INFO` column, isolated Delete vs Repeat, Share poster) and `app/body/index.tsx` (pure Weight & Measure tabs + `Muscles ›` link, `scrollTop = 0` on tab switch, fixed validation slot, `Today | Yesterday | Pick`, single site selector, nested per-site `SwipeRow` + Undo). |
| **M5.4** | Kotlin Expo Module #2 (`modules/haki-vault-backup`) | **DONE** | Implemented `HakiVaultBackupModule.kt` & `HakiVaultCrypto.kt` (byte-compatible v1 `.haki` PBKDF2 100k + AES-256-GCM + GZIP + SAF write on `Dispatchers.IO`, pruning ONLY `^haki-auto-.+\.haki$` beyond 7 newest), `vaultBackupService.ts` (Keystore-only passphrase via `expo-secure-store`), and `RestoreConfirmSheet.tsx` (merge-default dry-run preview + replace confirmation). Autolinking verified via `expo prebuild`. |

### Stage 6 — Vertical Slice #3: Offscreen Skia Posters, Management & Light Theme

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M6.1** | Offscreen Skia Share Engine (`4:5` & `9:16`) | **DONE** | Built pure `src/domain/posters/index.ts` and offscreen Skia `skiaPosterRenderer.ts` (`1080×1350` & `1080×1920`, bundled `.ttf` typefaces, optional selfie + scrim, explicit `.dispose()` in `finally`) + `SharePosterSheet.tsx` (`expo-media-library` & `expo-sharing`). |
| **M6.2** | Adaptive `Weekly Recap` & Aggregate `Monthly Recap` | **DONE** | Built `RecapSheet.tsx` covering adaptive 7-day Weekly Recap and strict calendar-month Monthly Recap (`DEC-2`) with offscreen PNG export; verified layout math in `tests/domain/postersAndRecap.test.ts` (4/4 passing). |
| **M6.3** | Secondary Surfaces & Onboarding | **DONE** | Built `ProfileSheet.tsx`, `app/settings/index.tsx` (Keystore passphrase + SAF auto-backup setup, manual `.haki` export/restore, theme/units/rest/haptics), `app/program/split.tsx`, `app/library/index.tsx`, `ExercisePickerSheet.tsx`, `app/prs/index.tsx`, and `OnboardingFlow.tsx`. |
| **M6.4** | Light Theme Full Parity Pass | **DONE** | Verified Dark (`Obsidian & Bone`) and Light (`Editorial Stone`) token parity across all Stage 3–6 screens, Skia charts/posters, and primitives with 0 ESLint raw-color violations. `npm run verify`: `tsc` 0 errors, `eslint` 0 errors/warnings, `vitest` 8/8 suites (41/41 tests passing). |

### Stage 7 — Hardware Profiling, E2E & Release QA Gate

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M7.1** | Release APK Hardware Benchmarks, Maestro E2E & Accessibility Gate | **IN PROGRESS (Cloud CI & E2E Ready)** | Completed pre-compile Kotlin/Gradle/Manifest/R8 audit: migrated both `haki-rest-timer` & `haki-vault-backup` to Expo SDK 58 `expo-module-gradle-plugin` + `consumer-rules.pro`, verified Android 14+ `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`, hardened Android 12–16 FGS & SAF `.haki` MIME handling, added CNG plugin `plugins/withHakiAndroidReleaseHardening.js` (R8 rules, `pickFirsts`/`excludes` deduplication, CI release keystore wiring). Created `eas.json`, `.github/workflows/android-apk.yml`, `tests/maestro/01–03*.yaml`, and `docs/STAGE7_PHONE_TEST_CHECKLIST.md`. `npm run verify` (41/41 tests) and `npx expo prebuild --platform android --no-install --clean` passed. Awaiting physical phone Release APK run. |

### Stage 8 — Post-Gate Daily-Use Enhancements

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M8.1** | Wave 1 — Plate Calculator | **PENDING** | — |
| **M8.2** | Wave 1 — PR Moment | **PENDING** | — |
| **M8.3** | Wave 1 — Rest Notif Polish, 1-Tap Cold Start, Warm-up Verification | **PENDING** | — |
| **M8.4** | Wave 2 — Explicit Load Entry Modes (`BW`, `BW+`, per-side, assisted) | **PENDING** | — |
| **M8.5** | Wave 2 — Progression Cues & 3-Session Plateau Note | **PENDING** | — |
| **M8.6** | Wave 2 — Drag-to-Reorder & Sticky Notes | **PENDING** | — |
| **M8.7** | Wave 2 — Strong/Hevy CSV Importer & Full CSV Export | **PENDING** | — |

---

## UI/UX Overhaul — Pass 1 + Pass 2 (2026 Industrial Precision Instrument)
- **Canonical Design System:** Locked `docs/DESIGN_SYSTEM_2026.md` and upgraded `src/theme/tokens.ts` to Dark Obsidian & Light Anodized Stone OKLCH tokens + typed RN New Architecture `BoxShadowValue[]` elevation tokens + 5-step Ember heat ramp.
- **P0 Android Fixes:** Switched `Button` to standard RN `Pressable` (`>= 48×48 dp` hitSlop), wrapped native `TrueSheet` content/footer in `<GestureHandlerRootView style={{ flexGrow: 1 }}>`, added inline error banners to `FinishWorkoutChainSheet` and `Body` sheets, fixed `WorkoutLogger` synchronous top safe-area inset (`initialWindowMetrics`), and gated `ComponentGallery` strictly behind a `__DEV__` toggle inside Settings -> Version.
- **Pass 1 Surfaces:** Created 21-icon `src/ui/icons/HakiIcons.tsx` (`24×24 dp`, `1.75 px` monoline SVG), rebuilt Flush Hardware Bottom Dock (`16×2 dp` Ember LED bar + Recessed Live Capsule), `Today` (borderless Hero Readiness Module, borderless 3-column Telemetry Strip + weekly tick row, Notched Vernier Muscle Set Gauges, hairline Body Weight row), and `Train` (single active Resume CTA, `ACTIVE` badge, borderless `52 dp` utility list).
- **Pass 2 Active Logger & Keypad:** Built pure integer quarter-kg plate calculator (`src/domain/plates/index.ts`), deterministic auto-advance & collapse transitions (`src/domain/workout/loggerTransitions.ts`), exact `282 dp` machined `CustomKeypad` (scrubbable `2 dp` Rest Filament, Dual Context Strip with Live Barbell Plate Strip + `400 ms` changed-plate flash, direct 1-tap `RIR` bar, 4-column machined key grid with `±2.5`, `±0.25`, `Copy Prev`, double-height `✓ LOG / SET N`), and borderless 6-column `WorkoutLogger` with the `2.5 dp` Ember Datum Rail.
- **Zero Native Churn:** 100% JS/TS — zero new native packages, zero changes to `package.json`, `app.config.ts`, `modules/`, or `android/`.

## UI/UX Overhaul — COMPLETE (Passes 1–4 + Visual Fixes + Full Secondary Screen Parity)
- **Pass 1+2 Visual & Runtime Fixes Verified:** Fixed bundled native (`HakiSans-*`, `JetBrainsMono-*` with Android `fontWeight: 'normal'`) & zero-serif web font stacks in `src/theme/tokens.ts`; guarded `<KeyboardProvider>` to native only in `src/App.tsx`; removed the unsupported continuous-corner treatment from app code; wired configurable `barWeightKg` (`20/15/10`) & `availablePlatesKg` into `preferencesStore` + SQLite `app_settings` with safe `.haki` v1 defaults; rebuilt borderless `SegmentedControl` and tightened `Today`/`Train`/`WorkoutLogger`/`CustomKeypad` contrast & hit targets.
- **Pass 3 (14-Group Anatomy, Precision Charts & History):** Built mathematically mirrored (`x = 120`) 14-group medical-atlas `src/graphics/anatomy/anatomyVectors.ts` (6 front + 8 back, 5-step OKLCH Ember ramp, `12 dp` touch hit-testing) and rebuilt `MuscleHeatmap.tsx`, `WeeklyVolumeChart.tsx`, `ChartLowData.tsx`, `app/(tabs)/history.tsx` (borderless ledger + 3-marker Calendar + Stats), and `RecentPRsCard.tsx`.
- **Pass 4 (Vernier Ruler, Continuous Finish Chain, Body & 1080px Skia Posters):** Created `src/domain/vernier/index.ts` and `src/ui/controls/VernierRuler.tsx` (locked horizontal pan `activeOffsetX([-6, 6])` / `failOffsetY([-14, 14])` inside `<GestureHandlerRootView>`), rebuilt single-mounted `FinishWorkoutChainSheet.tsx` (review -> saved morph with inline `CustomKeypad` & 2-tap Discard) and `app/body/index.tsx` (hardware Vernier Weigh-In & Measurement sheets), and upgraded `src/domain/posters/index.ts`, `src/graphics/posters/skiaPosterRenderer.ts` (`4:5` Swiss Technical Spec Sheet with Front+Back anatomy & Live Plate Strip + `9:16` Leica Frame Selfie Story), `SharePosterSheet.tsx`, and `RecapSheet.tsx`.
- **Full Secondary Screen Parity:** Unified `app/settings/index.tsx` (including Bar Weight & Plate Inventory selectors), `app/program/split.tsx`, `app/library/index.tsx`, `src/ui/analytics/ExerciseAnalyticsSheet.tsx`, `app/prs/index.tsx`, and `app/workout/detail.tsx` to the borderless 2026 design system.
- **Verification:** `npm run verify` (`tsc --noEmit` 0 errors, `eslint` 0 errors/warnings, `vitest run` 12/12 suites, 68/68 tests passing) + `compile_applet` + `lint_applet` green. Zero native/Gradle/`package.json` changes.

## Option 02 "Iron Ledger" Visual Identity — SUPERSEDED
- The earlier warm graphite/materiality pass was replaced by the Pure OLED Obsidian and Editorial Paper design system below; its brown-taupe palette, surface gradients, and grain are no longer active.
- **Primary & Secondary Surfaces:** Rebuilt `Today` (sentence-case date + `32 sp` title, local-calendar `M–S` cadence well, showcase Hero card with lift preview & `7 dp` progress bar, zero-division-safe 7-day tonnage delta, 2×2 top-4 priority muscle grid deep-linking `focusMuscle` to `History → Stats`), Flush Warm Dock (`20×2.5 dp` Ember bar), `WorkoutLogger` (`19.5 sp` Bold exercise headers with equipment/muscle/target micro-subtitles, `3 dp` Datum Rail, `PREV` load delta `+N↑`, `30 dp` Ember log circles, `LOG` column), exact 4-column machined `CustomKeypad`, and `History` (underlined text tabs, sculpted 14-group Anatomy Atlas showcase card with corner `Front ⇄` flip + `focusedMuscle` auto-flip, `28 sp` precision Volume Chart with set-count badges).
- **Web Preview & Runtime Cleanliness:** Eliminated all deprecated `pointerEvents` JSX props across `src/` and `app/`, guarded `react-native-keyboard-controller` behind platform `KeyboardShell` (`Provider`, `StickyView`, `AwareScrollView`), and serialized RN Web `boxShadow` strings centrally. Zero native/Gradle/`package.json` changes.
- **Verification:** `npm run verify` (`tsc --noEmit` 0 errors, `eslint` 0 errors/warnings, `vitest run` 12/12 suites, 69/69 tests passing) + `compile_applet` + `lint_applet` green.

## Flagship Upgrade — Phase A + Phase B COMPLETE (Sculpted Forged Decks + Live Strength Intelligence Engines)
- **Phase B Pure Engines (`src/domain/`):** Built `src/domain/progression/index.ts` (exact quarter-kg double-progression engine with equipment-aware increments, RIR autoregulation, 3-session plateau detection, rep-max table `1RM/3RM/5RM/8RM/10RM`, and recent history) and `src/domain/fatigue/index.ts` (weighted 7-day volume `1.0×` primary + `0.5×` secondary, MEV/MAV/MRV landmarks across `Beginner | Intermediate | Advanced` presets, 14-region 24–72 h muscular recovery decay curve, and systemic deload detector). Added unit-safe formatters in `src/domain/formatters/index.ts` and WCAG AA-verified Dark + Light recovery tokens in `src/theme/tokens.ts`.
- **Phase A Sculpted Forged Logger & Lift Peek:** Upgraded `app/workout/[id].tsx` into Sculpted Forged Exercise Decks (`bg.surface1`, `20 dp` radius, `shadow.surface`, 3 dp copper-ember superset brackets, 56 dp collapsed summary bars with PR badges, tinted `W/D/F` micro-badges, Live Intelligence Strip with 1-tap `Apply` pre-filling unlogged working sets unchecked, and sticky technique note preview) + created `src/ui/workout/QuickLiftHistorySheet.tsx` (`TrueSheet` via `SheetScaffold` with sticky Save footer, global per-lift technique note persisted to SQLite `app_settings`, 1RM–10RM chips, e1RM trend, and last 4 sessions).
- **Live Today & Dual-Mode Anatomy Atlas:** Upgraded `app/(tabs)/today.tsx` with conditional dismissible Deload Advisory, compact horizontal Muscle Readiness Strip deep-linking into `History → Stats` Recovery mode, and MEV/MAV/MRV captions on the 2×2 priority tiles; upgraded `src/graphics/anatomy/MuscleHeatmap.tsx` to dual-mode `Vol | Rec` Atlas (Skia + SVG fallback) and wired **Systemic Readiness & Fatigue Insights** (tappable 3-session plateau lifts) into `app/(tabs)/history.tsx`.
- **Secondary Screens & Legacy Web-UI Eradication Sweep:** Added Weekly Volume Landmarks preset selector (`Beginner | Intermediate | Advanced`) in `app/settings/index.tsx`; upgraded `app/program/split.tsx` into an interactive Program Builder (inline set stepper & rep-range cycler), `app/library/index.tsx` (equipment filter chips + logged e1RM badges), `app/prs/index.tsx` (`1RM–10RM` rep-max chips), `src/ui/analytics/ExerciseAnalyticsSheet.tsx` (sticky technique note + rep-max strip), and eradicated remaining bordered web-form inputs across `ExercisePickerSheet`, `ProfileSheet`, `RestoreConfirmSheet`, and `OnboardingFlow`.
- **Verification:** `npm run verify` (`tsc --noEmit` 0 errors, `eslint` 0 errors/warnings, `vitest run` 14/14 suites, 83/83 tests passing) + `compile_applet` + `lint_applet` green. Zero native/Gradle/`package.json` changes — Metro live-reloads directly onto the running Android Dev Client.

## HAKI Pure OLED Flagship Frontend Lock-In — IMPLEMENTATION COMPLETE
- Replaced the active dark/light palettes with Pure OLED Obsidian and Editorial Paper tokens; flattened shared surfaces and updated sheet, dock, poster, and scroll-surface styling.
- Reworked the Today bento dashboard, active workout logger and compact exercise rows, unit-aware plate math/keypad, History stats (weekly hard sets and precision volume), muscle anatomy/radar, Bodyweight projection, and finish/share presentation.
- Preserved SQLite tables, `.haki` v1 compatibility, and the progression/fatigue domain engines. No changes were made to `package.json`, `app.config.ts`, `modules/`, or `android/`.
- Structural craft pass added shared systemic-readiness and weekly muscle-target selectors; made History volume trends plottable at two completed sessions and recovery-mode atlas rows freshness-bound. Refined the 360 dp logger header, volume labels, set controls, coach CTA, and collapsed exercise rows. Replaced Today placeholders with SVG goal/readiness graphics, recovery anatomy, and a weight sparkline; expanded and repositioned History radar labels.
- Added regression coverage for shared readiness, positive weekly targets, two-session trends, and unit-safe logger volume formatting.
- **Verification:** `npm run verify` passed: TypeScript and ESLint passed; Vitest passed 15/15 files and 85/85 tests. `npm run build` successfully exported the web app. Existing Vite config and Node SQLite experimental warnings remain.
- **Remaining validation limit:** this repo has no `compile_applet` or `lint_applet` npm scripts, so those gates were not run. `npm run verify` emits existing Vite config and Node SQLite experimental warnings; a physical-device layout/interaction pass remains unverified.


