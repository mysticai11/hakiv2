# HAKIV2 — Native Mobile Migration & Implementation Plan

**Architecture:** React Native (New Architecture / Fabric + JSI) + Expo CNG (Development Builds) + TypeScript (Strict) + Hermes V1 + Targeted Kotlin Expo Modules  
**Primary Target:** Android (60 Hz mid-range & 120 Hz flagship)  
**Secondary Future Target:** iOS  
**Mode:** Full Native UI Rebuild + Pure TS Domain Preservation + SQLite WAL Persistence

---

## 1. Non-Negotiable Product & Engineering Guardrails

1. **Zero WebView / Zero Hybrid UI:** Never embed Capacitor, WebView screens, or DOM/CSS components inside the new app. All legacy prototype files live read-only under `/legacy-reference` (excluded from Metro and TypeScript).
2. **Product Philosophy Locked:**
   - **Strength training only.** Do not add nutrition, calories/macros, meal planning, automatic step tracking, Health Connect, or gamification (XP, badges, avatars).
   - **Dark-ember hardware-instrument aesthetic:** Near-black canvas (`#09090B`), dark charcoal cards (`#141416`, `1 px` `#222226` border), black inset wells (`#0B0B0D`), restrained ember-orange accent (`#F97316` / `#EA580C`), tactile orange-LED switches, and full Light-theme parity.
   - **Unwrapped two-line exercise names:** Never truncate exercise names with ellipses mid-workout or in analytics.
   - **Custom lifting numpad:** Dedicated plate-step (`±step`) + `RIR` + single-tap `Log set` drawer.
3. **Zero Legacy Defect Carry-Over:** Every P0 and P1 issue from the HAKI Combined Master Audit (frozen resumed timer, `1.25 -> 1.3` display rounding, `December` monthly rollup bug, conflicting muscle tags, white-pill control hierarchy collapse, share-sheet footer clipping, active-row/keypad duplication, `Edit Sets` Gboard overlap, single-point chart dot collisions) must be solved structurally at the layer where it belongs—never patched ad hoc per screen.
4. **Strict Build Sequence:** `Stage 0 (Quarantine & Verify)` → `Stage 1 (Native Shell)` → `Stage 2 (Pure Domain, SQLite & Tests)` → `Stage 3 (Tokens & Core Primitives)` → `Stage 4 (Core Gym Loop)` → `Stage 5 (History, Body, Skia & Backup)` → `Stage 6 (Share Posters, Management & Light Theme)` → `Stage 7 (Hardware Profiling & Release Gate)` → `Stage 8 (Post-Gate Enhancements)`.
5. **Banned / Deprecated Packages:** Never install or use **Expo Go**, **Legacy Architecture**, `expo-background-fetch` (use `expo-background-task`), `expo-av` (use `expo-audio`), `react-native-sqlite-storage`, or `AsyncStorage` on hot paths.

---

## 2. Target Technology Stack & Repository Structure

### Approved Stack

| Layer | Technology | Role / Constraints |
|---|---|---|
| **Core Runtime** | React Native `0.88+`, Expo SDK `58+` (CNG), TypeScript (`strict: true`), Hermes V1 | Development Builds via `npx expo prebuild`; never Expo Go |
| **Navigation & Insets** | `expo-router`, `react-native-screens`, `react-native-safe-area-context`, `react-native-keyboard-controller` | Native stack + native tabs, edge-to-edge system bars, Android predictive back |
| **Motion & Gestures** | `react-native-reanimated` (v4 / `react-native-worklets`), `react-native-gesture-handler`, `@gorhom/bottom-sheet` | UI-thread `transform`/`opacity` animations, rigid swipe rows, drag-to-dismiss sheets |
| **Lists & Graphics** | `@shopify/flash-list` (v2), `@shopify/react-native-skia`, `expo-image` | Virtualised 60/120 Hz lists; Skia for charts, anatomical heatmaps & offscreen 1080 px posters |
| **Persistence & State** | `expo-sqlite` (WAL + SQLCipher prebuild), `expo-sqlite/kv-store`, `zustand` | SQLite behind `DatabasePort` (optional `op-sqlite` swap); Zustand strictly for active session & UI state |
| **Device & Background** | `expo-haptics`, `expo-audio`, `expo-notifications`, `expo-background-task` | Centralised haptics/sound respecting Settings toggles |
| **Custom Kotlin Modules** | `modules/haki-rest-timer`, `modules/haki-vault-backup` | Android Foreground Service lock-screen rest timer (`+15s/-15s/Skip`) & SAF folder auto-backup |
| **Testing & Guardrails** | `vitest`, `maestro`, ESLint/Biome custom rules | Unit + golden-parity tests, on-device Android E2E, CI token/formatter lint |

*(Drizzle ORM is optional—adopt only if clean for append-only audit schemas; otherwise use typed parameterised SQL repositories.)*

### Target Folder Structure

```text
hakiv2/
├── legacy-reference/             # Read-only copy of old React+Capacitor prototype (excluded from builds)
├── docs/
│   ├── IMPLEMENTATION_PLAN.md    # This document (canonical spec)
│   ├── PROGRESS.md               # Live milestone status ledger updated after every milestone
│   └── PHASE0_AUDIT_REPORT.md    # Stage 0 extraction, precision & .haki crypto findings
├── app/                          # Expo Router file-based navigation
│   ├── (tabs)/
│   │   ├── _layout.tsx           # Native bottom tabs + isolated live elapsed timer badge
│   │   ├── today.tsx
│   │   ├── train.tsx
│   │   └── history.tsx
│   ├── workout/[id].tsx          # Active workout logger
│   ├── body/                     # Weight & Measure routes
│   ├── settings/                 # Preferences, Split Manager, Exercise Library, Vault Backup
│   ├── dev/gallery.tsx           # Dev-only Component Gallery (guarded by __DEV__)
│   └── _layout.tsx               # Root stack, splash hold, SQLiteProvider, GestureRoot, BackArbiter
├── src/
│   ├── domain/                   # 100% pure TS (ZERO React, RN, DOM, or Expo imports)
│   │   ├── engines/              # Migrated training, progression & analytics engines
│   │   ├── selectors/            # getTopMuscles, getMonthlyTotals, getRecentPRs, est1RM, timerMath
│   │   ├── formatters/           # formatWeight, formatVolume, formatSetCount, formatLoadReps, pluralize
│   │   ├── backup/               # .haki v1/v2 schema parser, crypto interface, Merge ID deduplication
│   │   └── __tests__/            # Fast Vitest unit + golden-parity tests
│   ├── data/
│   │   ├── db/                   # DatabasePort, expo-sqlite WAL setup, versioned migrations
│   │   ├── repositories/         # WorkoutRepo, BodyMetricRepo, ExerciseRepo, SplitRepo, ProfileRepo
│   │   └── importers/            # Legacy .json & encrypted .haki transactional importer
│   ├── state/                    # Scoped Zustand stores (activeSession, clockLeaf, keypad, preferences)
│   ├── theme/                    # Design tokens (5 button tiers, colours, type scale, motion, haptics)
│   ├── ui/
│   │   ├── primitives/           # SheetScaffold, Button, SegmentedControl, ChartLowData, HardwareToggle
│   │   ├── keypad/               # Custom plate-step + RIR lifting numpad
│   │   └── workout/              # Unwrapped ExerciseCard, fixed-height SetRow, SwipeRow
│   ├── graphics/
│   │   ├── charts/               # Skia trend/bar charts with locked horizontal scrubber
│   │   ├── anatomy/              # Skia front/back interactive muscle heatmap
│   │   └── posters/              # Offscreen Skia 4:5, 9:16 Selfie, Weekly & Monthly PNG renderers
│   └── native/                   # Typed TS bridges to Kotlin Expo modules, crypto & haptics
├── modules/
│   ├── haki-rest-timer/          # Kotlin Foreground Service ongoing timer
│   └── haki-vault-backup/        # Kotlin SAF persistent auto-backup writer
├── fixtures/                     # empty.json, light.json, heavy.json
└── tests/maestro/                # Android E2E & force-stop durability flows
```

---

## 3. Architectural Contracts (Enforced Everywhere)

### A. 5-Tier Control Hierarchy (Eliminating White-Pill Collisions)
1. **Primary CTA (max 1 per viewport):** Solid white fill (`#F4F4F5`), dark text (`#09090B`), pill radius — or solid ember-orange (`#F97316` / `#EA580C`) *exclusively* for in-workout commit (`Log set`).
2. **Selected Tab / Filter / Calendar Cell:** Elevated charcoal fill (`#27272A`) + crisp `1 px` border (`#52525B`) + bright white text (`#FAFAFA`). Never solid white.
3. **Secondary Action:** Dark surface (`#18181B`) + `1 px` border (`#27272A`) + white text.
4. **Tertiary / Inline Link:** Text-only (`#A1A1AA` or `#E4E4E7`), `14 px` medium — never visually heavier than its neighbouring section header.
5. **Destructive Action:** Semantic crimson text (`#EF4444`) or dark crimson-tinted surface (`rgba(239,68,68,0.12)` + `1 px` crimson border), always paired with confirmation or an undo toast. Never muted grey.

### B. Typography, Monospace & Export Poster Floors
- **Font Role Discipline:** Use **Monospace strictly for numerals, timers, and unit tokens** (`54.0 kg`, `00:11`, `3,440 kg`, `50 × 14`). Use **Sans-Serif for all prose, labels, and buttons**. Enforce sentence case everywhere (retire legacy `ALL CAPS` headers and `01` zero-padding).
- **App Type Scale:** Display Hero (`40–52 px`), Screen Title (`28 px`), Sheet Title (`24–26 px`), Card Heading (`18–20 px`), Body (`15–16 px`), Secondary Label (`13 px`), Minimum App Micro (`>= 11–12 px` at `>= 4.5:1` contrast).
- **Export Poster Floor (`1080 px` Canvas):** Metadata labels `>= 22 px`; session rows and headlines `>= 28 px`.

### C. Canonical Data, Precision & Formatter Rules (`src/domain/`)
- **Precision Policy:** Locked in Stage 0 after inspecting legacy storage. Fractional loads such as `1.25 kg` display `"1.25"` (never `"1.3"`); clean integers display without trailing decimals (`"5"`). Volume aggregation follows an explicit policy so rounding never silently discards meaningful fractional totals.
- **Zero Ambiguous Shorthand:** `"10 sets"` / `"1 set"` (never `"10s"` or `"1 sets"`), `"1 weigh-in"` (never `"1 weigh-ins"`), `"66 cm"` (always spaced), `load × reps` everywhere (`50 kg × 14` or `3 × 6 @ 2.5 kg`).
- **Deterministic Selectors:**
  - `getMonthlyTotals(month, workouts)` always includes every session in that calendar month (including `Latest`).
  - `getTopMuscles(workout, 3)` uses one deterministic tie-break (working sets desc → effective tonnage desc → canonical muscle order) across History, `4:5`, `9:16`, `Full`, `Framed`, and Recaps.
  - `est1RM()` applies only to working sets with `<= 10` reps; warm-ups are strictly excluded from working sets, volume, PRs, and `Est. 1RM`.
  - `getRecentPRs()` compares each exercise *only* against its own history (first logged session sets the baseline and is never flagged as a PR).
- **Timestamp-Derived Timers:** Session elapsed time (`Date.now() - startedAt - pausedMs`) and rest countdown (`restEndsAt - Date.now()`) compute strictly from persisted timestamps—never a raw incrementing `setInterval`.

### D. Motion, Haptics & Android Back Arbiter
- **Motion Tokens:** `120 ms` (press/micro), `200 ms` (standard/scrim), `320 ms` (sheets/screen pushes); animate `transform` and `opacity` only; zero backdrop blur on moving sheets; fade-only fallback under `prefers-reduced-motion`.
- **Android Back Arbiter Priority:** Hardware/predictive back resolves strictly in order:
  1. Dismiss open `CustomKeypad`
  2. Dismiss open bottom sheet / modal
  3. Pop navigation stack
  4. Switch to `Today` tab
  5. Exit app
- **Centralised Haptics Map (obeys Settings toggle):** Light tick (tabs/chips/toggles/steppers), Medium tap (`Log set`), Distinct double pulse (rest timer end), Success pattern (`Finish` saved), Success + single ember flash (new PR), Warning pattern (destructive confirm).

---

## 4. Pending Owner Decisions (Confirm Before Flagged Milestones)

| ID | Decision | Default If Unchanged | Blocks |
|---|---|---|---|
| **DEC-1** | `Today` Streak: Daily (`1d`) vs. Weekly split-target streak (`3/3/wk`) | **Weekly target streak** | `M4.2` |
| **DEC-2** | `"This Month"` Recap Window: Strict calendar month vs. rolling last 30 days | **Strict calendar month** | `M6.2` |
| **DEC-3** | Auto-backup: Android SAF folder (last 7 `.haki`) vs. post-workout share prompt | **SAF folder auto-save** | `M5.4` |
| **DEC-4** | Primary DB: Native `expo-sqlite` (WAL + SQLCipher) vs. web storage | **Native `expo-sqlite`** | `M2.2` |
| **DEC-5** | Post-gate Phase 5 release split | **Wave 1:** Rest notif, 1-tap start, Plate calc, Set types, PR moment | `Stage 8` |

---

## 5. Step-by-Step Implementation Roadmap (Stages 0–8)

### STAGE 0: Repo Quarantine, Legacy Inspection & Fixtures *(Zero Product Code Changes)*

- **M0.1 — Repo Quarantine:** Move the existing React + Capacitor prototype cleanly into `/legacy-reference` (excluded from root builds). Create `docs/PROGRESS.md` to track milestone completion.
- **M0.2 — Read-Only Legacy Inspection (`docs/PHASE0_AUDIT_REPORT.md`):** Inspect `/legacy-reference` and document with exact file paths and function names:
  1. All pure TS calculation/progression/analytics engines and any DOM/`window`/`IndexedDB` coupling.
  2. Exact `.haki` backup wire format (cipher, KDF, iterations, salt/IV encoding, auth tag, schema version) and `.json` schema.
  3. Exact load storage precision (`1.25` vs `1.3`), volume rounding behaviour, `5RM / 8RM` calculation definition, and warm-up exclusion rules.
  4. Exercise library schema, weekly split schema, and canonical muscle taxonomy.
- **M0.3 — Fixtures & Decisions Lock:** Create `fixtures/empty.json` (Day 1), `fixtures/light.json` (2 sessions), and `fixtures/heavy.json` (200 sessions over ~18 months, one 15+ lift workout, `1.25 kg` load, `14`-rep set, `0 kg` bodyweight set, mixed `kg`/`lb`). Confirm `DEC-1`–`DEC-5`.
- **STAGE 0 EXIT GATE:** `docs/PHASE0_AUDIT_REPORT.md` reviewed and approved; zero RN UI code written yet.

---

### STAGE 1: Expo CNG Native Shell & Engineering Guardrails

- **M1.1 — Scaffold Expo CNG App:** Initialise Expo SDK `58+` + RN `0.88+` + strict TypeScript + Expo Router + Hermes V1 + New Architecture. Configure `app.config.ts` (Android edge-to-edge, Android 12+ Splash Screen, adaptive/themed icon, predictive back enabled, SQLCipher prebuild plugin).
- **M1.2 — Install Core Dependencies & CI Lint Guardrails:** Install approved stack packages and Vitest. Configure ESLint/Biome rules failing CI on raw hex/rgb colours outside `src/theme`, raw ms animation durations outside motion tokens, and inline `"kg"` / `.toFixed` formatting outside `src/domain/formatters`.
- **M1.3 — Physical Android Build Verification:** Run `npx expo prebuild`, compile an Android Development Build and Release APK, and verify clean boot (`<= 900 ms` blank shell) on physical Android hardware.
- **STAGE 1 EXIT GATE:** `tsc --noEmit`, lint, and Vitest pass; physical Android build boots cleanly with edge-to-edge insets and splash hold.

---

### STAGE 2: Pure Domain Layer, SQLite WAL & Mandatory Unit Tests

- **M2.1 — Extract Pure Domain (`src/domain/`):** Port validated calculation, progression, and analytics engines from `/legacy-reference` with **zero** React, RN, DOM, or Expo imports. Lock the **Precision Policy** and build canonical `formatters.ts` and `selectors/` (`getTopMuscles`, `getMonthlyTotals`, `getRecentPRs`, `est1RM`, `timerMath`).
- **M2.2 — SQLite WAL Persistence (`src/data/`):** Implement `DatabasePort` over `expo-sqlite` (WAL mode, foreign keys ON, indexes on `workout_id`, `started_at`, `exercise_id`), normalised schema with append-only audit fields (`supersedes_uuid`), versioned migration runner, and write-through transactional repositories (`WorkoutRepo`, `BodyMetricRepo`, `ExerciseRepo`, `SplitRepo`, `ProfileRepo`).
- **M2.3 — `.haki` / `.json` Backup & Legacy Importer:** Implement native-compatible `.haki` encrypt/decrypt verified against real v1 backup exports, dry-run preview counts, ID-based `Merge` deduplication (default), and full transactional rollback on failure.
- **M2.4 — Mandatory Unit & Golden-Parity Test Suite:** Write and pass Vitest suites covering:
  1. Golden parity against `/legacy-reference` workout payloads.
  2. Monthly totals always include the `Latest` session.
  3. `getTopMuscles()` returns identical top-3 muscles across all surfaces on tied sets.
  4. Volume precision policy and `kg <-> lb` round-trip accuracy.
  5. Formatters: `"10 sets"` (never `"10s"`), `"1 set"`, `"1 weigh-in"`, `"66 cm"`, `load × reps`, and `1.25 -> "1.25"` (never `"1.3"`).
  6. Backup `Merge` deduplication by ID and real v1 `.haki` decrypt round-trip.
  7. Timestamp-based session and rest timer math (pause intervals, 3-minute background delta, expired rest handling).
  8. Warm-up exclusion from working sets, volume, PRs, and `Est. 1RM`.
- **STAGE 2 EXIT GATE:** 100% of `src/domain/` and `src/data/` tests pass; `heavy.json` imports cleanly on-device and 200-session History rollup executes in `<= 25 ms`.

---

### STAGE 3: Design System, Motion/Haptics & Core Primitives

- **M3.1 — Theme, Motion & Haptics (`src/theme/`, `src/native/haptics.ts`):** Implement dark & light token tables, 5-tier button hierarchy, mono/sans typography scale, motion tokens with reduced-motion fallback, and unified haptic module.
- **M3.2 — Core UI Primitives (`src/ui/primitives/`):**
  - `SheetScaffold`: opaque animated surface (zero background text bleed-through), automatic footer-aware bottom scroll padding (`footerHeight + safeAreaBottom + 16 px`), velocity drag-dismiss, and persistent backdrop for multi-step handoffs (`Finish → Complete → Share`).
  - `SegmentedControl`: `44 px` primary tab bar / `36 px` compact toggle (`>= 48 dp` hit slop; elevated dark selected state, never solid white).
  - `HardwareToggle` (orange-LED switch), `Button` (5 tiers with `<= 33 ms` pressed state across 100% bounds), `StatStrip`, `ChartLowData` (per-chart thresholds + reserved scrub readout slot).
- **M3.3 — Custom Lifting Keypad (`src/ui/keypad/`):** Reanimated slide-up sheet with `±step` bound to Settings, `RIR (0 | 1 | 2 | 3+)`, orange `Log set`, empty `—` focus state (preserving `0 kg` save guard + overwrite-on-first-keypress), top-docked non-blocking validation banner (never covering numeric keys), and downward-chevron dismiss.
- **M3.4 — Back Arbiter & Component Gallery (`app/dev/gallery.tsx`):** Wire Android back-button priority handler; build dev gallery showcasing every primitive in Dark and Light themes.
- **STAGE 3 EXIT GATE:** Token lint reports 0 violations; Component Gallery runs at 60/120 Hz on physical Android with crisp press states and zero sheet transparency bleed.

---

### STAGE 4: Vertical Slice #1 — Core Gym Loop *(Dogfood-Ready)*

- **M4.1 — Native Tabs & Isolated Clock (`app/(tabs)/_layout.tsx`, `src/state/`):** Implement `Today`, `Train` (morphing into live `MM:SS` timer leaf component with zero parent re-renders), and `History` with uniform active indicator across all 3 tabs.
- **M4.2 — `Today` & `Train` Screens:** Hero active-session card (single set counter, single timer, clean `Continue <Workout>` CTA), 3-metric strip (`Streak` per `DEC-1`, `This week`, odometer `7d load`), `Weekly muscle targets` card (eliminating duplicate `1/3`), `Body weight` card with `Body >` link, and `<= 3`-tap cold start to first logged set.
- **M4.3 — `Active Workout Logger` (`app/workout/[id].tsx`):**
  - `FlashList v2` rendering unwrapped two-line `ExerciseCard`s.
  - Fixed single-line `SetRow`: zero inline steppers/RIR while `CustomKeypad` is open; `~55%` opacity planned values vs. `100%` bright white logged sets; single-line high-contrast `Prev` (`50×14 @0`); neutral unlogged check circles; reserved header badge for progression cues (`• Apply target`).
  - Single-line tabular sticky header (`10/16 · 2,916 kg`, zero `"kg"` wrap on `360 dp`).
  - Opaque rigid `SwipeRow` (swipe-right to log without text clipping; swipe-left to delete with undo).
  - Option sheets (`Working / Warmup / Drop / Failure`, 3-step warmup ramp, `Duplicate set`, `Swap lift`, `Log all sets`, `Pair superset`) with write-through SQLite commits on every mutation.
  - Smooth `220 ms` exercise completion collapse (or deferred until next focus).
- **M4.4 — `Finish Workout` → `Session Complete` Chain:** Chained inside persistent `SheetScaffold` (zero `Today` flashes), working `+5` duration snapping + clamped `-5` (`min 1`), tappable direct numeric duration input, actionable `Short session` copy, and crimson `Discard workout` with confirm.
- **M4.5 — Kotlin Expo Module #1 (`modules/haki-rest-timer`):** Android Foreground Service displaying exercise name, live lock-screen countdown, `+15s / -15s / Skip` PendingIntents, synced to persisted `restEndsAt` with double-pulse haptic/sound on expiry.
- **STAGE 4 EXIT GATE (Kill-the-App Gym Test):** Start workout, log 5 sets, trigger rest timer, run `adb shell am force-stop <pkg>`, background 3 minutes, reopen → all 5 sets, exact wall-clock elapsed time (`±1 s`), and expired/running rest state survive intact. Begin daily gym dogfooding.

---

### STAGE 5: Vertical Slice #2 — History, Body, Skia Analytics & Native Auto-Backup

- **M5.1 — `History → Workouts` & `Calendar`:**
  - `Workouts`: full-width search bar, header Recap icon, accurate monthly rollup headers *above* `Latest`, `"10 sets · 35 min"`, zero orphan middots, dynamic tab-aware header subtitle.
  - `Calendar`: planned split underlines, clearly distinct `Workout` (solid dot) / `PR` (orange dot) / `Weigh-in` (hollow ring) markers on selected cells, day drilldown + `+ Log session` backfill.
- **M5.2 — `History → Stats` & `Exercise Analytics` (Skia):**
  - Skia `Weekly Volume` (or per-template) chart with bright Y-axis ticks, `<ChartLowData />` (`< 3` comparable sessions), and horizontal gesture-locked scrub with reserved readout height.
  - **Single canonical Skia Front/Back Anatomical Muscle Heatmap** + 2-column progress grid (target-linked ramp *only* where targets are configurable/justified; quick-access entry from `Body` and `Today`).
  - **`Recent PRs`** (per-exercise self-comparison, unwrapped 1–2 line names).
  - `Exercise Analytics`: verified `5RM / 8RM` label (`load × reps`), rounded Y-axis ticks, `<= 10`-rep `Est. 1RM` guardrail, `<ChartLowData />`.
- **M5.3 — `Workout Detail` & `Body (Weight & Measure)`:**
  - `Workout Detail`: unified sentence-case tokens (retiring `HARD SETS`/`01`/all-caps), read-only by default behind `Edit`, `Delete` isolated from `Repeat`, conditional `INFO` column, and shared `CustomKeypad` in `Edit Sets` (no Gboard covering `Save Changes`).
  - `Body`: `Weight` & `Measure` tabs (with quick shortcut to `Stats → Muscles`), `scrollTop = 0` reset on sub-tab switch, fixed validation slot in `Log Weigh-In` (zero keypad bounce), `Today | Yesterday | Pick` backfill, single selector on `Measure`, fixed dot alignment slot, nested per-site logs with swipe-delete + undo, optional Left/Right tape note.
- **M5.4 — Kotlin Expo Module #2 (`modules/haki-vault-backup`):** Android SAF persistent backup folder picker + automatic encrypted `.haki` write after each finished workout (retains last 7), prominent `Last backup: <date>` status in Settings (reminder after 5 workouts or 14 days if unset), and `Merge`-default Restore confirmation modal explaining ID deduplication.
- **STAGE 5 EXIT GATE:** Export `.haki` on `heavy.json` → wipe app data → fresh install → restore via `Merge` and `Replace` → normalised DB export matches 100%; Skia charts scrub at 60/120 Hz without scrolling the page or dismissing sheets.

---

### STAGE 6: Vertical Slice #3 — Offscreen Skia Posters, Management & Light Theme

- **M6.1 — Offscreen Skia Share Engine (`src/graphics/posters/`):**
  - `4:5` Dark/Light Summary Card: editorial `| HAKI` layout, canonical `getTopMuscles()`, `>= 22 px` metadata & `>= 28 px` row/headline floors (`1080 px` width), `+N more` overflow badge.
  - `9:16` Selfie Story Overlay: dedicated high-contrast Story layout (top black gradient scrim behind `| HAKI`, `>= 75%` opaque bottom card, single-line `Photo` button, clear toast positioning).
  - Explicitly dispose offscreen Skia surfaces/bitmaps immediately after PNG encode to prevent native heap growth.
- **M6.2 — Adaptive `Weekly Recap` & Aggregate `Monthly Recap`:** Adaptive 1–3 session Weekly poster (no dead black void); fixed-grid Monthly Aggregate Poster (4 totals + 30-day dot matrix + muscle heatmap + top PRs) aligned to `DEC-2`.
- **M6.3 — Secondary Surfaces & Onboarding:** `Profile` (slim identity hub, `Edit profile`, avatar tap sheet for `Remove photo`, no circular Settings loop), `Settings` (instant zero-skeleton load, single-line `Export JSON / .haki`, `Training insights` under `Training`, clean `Version` footer), `Weekly Split Manager`, `Exercise Library`, `Exercise Picker`, `PRs List`, empty/error states, and concise first-run onboarding.
- **M6.4 — Light Theme Full Parity Pass:** Audit every screen, chart, and poster in Light mode after Dark layouts are locked.
- **STAGE 6 EXIT GATE:** 20 consecutive offscreen 1080 px poster exports maintain flat native memory (`<= 220 MB` PSS peak); zero clipped controls or toast overlaps across all 4 share sheets.

---

### STAGE 7: Hardware Profiling, E2E & Release QA Gate

Benchmark **Release APKs (`--variant release`, R8 + Hermes V1)** across Device Matrix:
- **Row A:** Mid-range Android, 60 Hz, gesture navigation
- **Row B:** Small phone, `360 dp` wide
- **Row C:** Flagship, 120 Hz, 3-button navigation
- **Row D:** Row A at `130%` and `200%` OS font scale
- **Row E:** Android 14+ predictive back

| Gate Metric | Engineering Target | Verification Method |
|---|---|---|
| **Cold Startup (TTID)** | `<= 900 ms` (Row A) / `<= 550 ms` (Row C) | `adb shell am start-activity -W` + `reportFullyDrawn()` |
| **Warm Startup** | `<= 350 ms` (Row A) / `<= 200 ms` (Row C) | `adb shell am start-activity -W` |
| **Frame Pacing (Heavy Fixture)** | `>= 97%` frames `<= 16.6 ms` (Row A); `0` frames `> 50 ms` | `adb shell dumpsys gfxinfo <pkg> framestats` + Perfetto |
| **Memory (PSS)** | `<= 160 MB` active workout; `<= 220 MB` poster peak | `adb shell dumpsys meminfo <pkg>` |
| **Battery Drain** | `< 2.5%` per 60-minute active workout | `adb shell dumpsys batterystats` / Battery Historian |
| **SQLite Latency** | Set write `<= 5 ms`; 200-session rollup `<= 25 ms` | Release-build `performance.now()` benchmark on `heavy.json` |
| **E2E & Accessibility** | Full lifecycle + `force-stop` + 3-min background + `48×48 dp` targets + TalkBack + WCAG AA | Maestro E2E suite + manual device pass |

- **STAGE 7 RELEASE GATE:** Zero open P0s, zero open P1s on daily screens, all unit tests + token lint + Maestro flows green on release build.

---

### STAGE 8: Post-Gate Daily-Use Enhancements *(Only After Stage 7 Passes)*

Execute in priority order per `DEC-5`:
- **Wave 1 (First Release):**
  - `M8.1` — Plate calculator (`P5-3`, configurable bar/plates per side, `kg` & `lb` unit-tested).
  - `M8.2` — PR moment (`P5-7`, self-history PR detection, single haptic + ember flash + PR tag, reduced-motion safe).
  - `M8.3` — Rest notification polish (`P5-1`), one-tap cold start (`P5-2`), warm-up generator verification (`P5-4`).
- **Wave 2 (Follow-Up):**
  - `M8.4` — Explicit load entry modes (`BW`, `BW+`, per-side, assisted — `P5-5`).
  - `M8.5` — Refined progression cues & 3-session plateau note (`P5-6`).
  - `M8.6` — Drag-to-reorder exercises & sticky per-exercise notes (`P5-8`).
  - `M8.7` — Strong / Hevy CSV importer (preview, mapping, dedupe) & full CSV export (`P5-9`).