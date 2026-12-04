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
| **M3.1** | Theme, Motion & Haptics | **PENDING** | — |
| **M3.2** | Core UI Primitives (`SheetScaffold`, `SegmentedControl`, etc.) | **PENDING** | — |
| **M3.3** | Custom Lifting Keypad | **PENDING** | — |
| **M3.4** | Back Arbiter & Component Gallery | **PENDING** | — |

### Stage 4 — Vertical Slice #1: Core Gym Loop

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M4.1** | Native Tabs & Isolated Clock | **PENDING** | — |
| **M4.2** | `Today` & `Train` Screens | **PENDING** | — |
| **M4.3** | `Active Workout Logger` | **PENDING** | — |
| **M4.4** | `Finish Workout` -> `Session Complete` Chain | **PENDING** | — |
| **M4.5** | Kotlin Expo Module #1 (`modules/haki-rest-timer`) | **PENDING** | — |

### Stage 5 — Vertical Slice #2: History, Body, Skia Analytics & Native Auto-Backup

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M5.1** | `History -> Workouts` & `Calendar` | **PENDING** | — |
| **M5.2** | `History -> Stats` & `Exercise Analytics` (Skia) | **PENDING** | — |
| **M5.3** | `Workout Detail` & `Body (Weight & Measure)` | **PENDING** | — |
| **M5.4** | Kotlin Expo Module #2 (`modules/haki-vault-backup`) | **PENDING** | — |

### Stage 6 — Vertical Slice #3: Offscreen Skia Posters, Management & Light Theme

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M6.1** | Offscreen Skia Share Engine (`4:5` & `9:16`) | **PENDING** | — |
| **M6.2** | Adaptive `Weekly Recap` & Aggregate `Monthly Recap` | **PENDING** | — |
| **M6.3** | Secondary Surfaces & Onboarding | **PENDING** | — |
| **M6.4** | Light Theme Full Parity Pass | **PENDING** | — |

### Stage 7 — Hardware Profiling, E2E & Release QA Gate

| Milestone | Description | Status | Verification Evidence |
|---|---|---|---|
| **M7.1** | Release APK Hardware Benchmarks, Maestro E2E & Accessibility Gate | **PENDING** | — |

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
