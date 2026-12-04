# HAKI Phase 0 Baseline Audit (`docs/audit-before.md`)

**Branch:** `polish/perf-cleanup` (forked from `feat/mobile-overhaul` at `e2fe188`)  
**Date:** 2026-12-03  
**Scope:** Baseline stack inventory, production bundle breakdown, dependency audit, test/lint baseline, and throttled mobile Chrome performance trace (`390×844`, `4×` CPU throttle) prior to code edits.

---

## 1. Architecture & Stack Inventory

| Layer | Implementation |
|---|---|
| Framework | React `19.3.1` + React DOM `19.3.1` |
| Bundler | Vite `8.3.6` (Rolldown-based production bundler) |
| Router / Navigation | Custom keep-alive tab stack + hardware-style push/cover stack in `src/App.jsx` + `src/data/backStack.js` |
| State / Persistence | Custom singleton `HakiStore` (`src/data/store.js`) in-memory store synced via debounced writes to IndexedDB + Capacitor Preferences + `localStorage` fallback |
| Styling / UI System | Tailwind CSS `3.4.17` + CSS custom properties in `src/tokens.css` & `src/index.css` + primitives in `src/ui/` (`instrument` skin) |
| Animations | `motion` (`14.14.0`, `LazyMotion strict`) + CSS keyframes (`src/index.css`) |
| Icons | `lucide-react` (`1.72.0`) — single icon library |
| Native Wrapper | Capacitor `8.6.3` (`Android`, `Haptics`, `StatusBar`, `SplashScreen`, `Keyboard`, `KeepAwake`, `SQLite`, `Preferences`, `Filesystem`, `Share`, `LocalNotifications`, `App`) |
| Fonts | Local OFL-1.1 WOFF2 variable subsets in `public/fonts/` (`archivo-latin-var.woff2`, `instrument-sans-latin-var.woff2`, `jetbrains-mono-latin-var.woff2`) |
| Service Worker | Hand-authored `public/sw.js` (`CACHE_NAME = 'haki-app-cache-v10'`) registered in `src/main.jsx` (prod only) |
| Web App Manifest | `public/manifest.json` (`display: standalone`, `#050507`) |

---

## 2. Production Bundle & Dependencies Baseline

### Dependencies (`package.json`)
- **Production dependencies:** 20 (`@capacitor*` ×12, `react`, `react-dom`, `motion`, `lucide-react`, `tailwindcss`, `postcss`, `autoprefixer` — note Tailwind/PostCSS/Autoprefixer live in `dependencies` rather than `devDependencies`)
- **Dev dependencies:** 9 (`@vitejs/plugin-react`, `vite`, `@capacitor/cli`, `@types/react`, `@types/react-dom`, `oxlint`, `playwright`, plus **2 unused font packages**: `@fontsource/archivo`, `@fontsource-variable/instrument-sans`)
- **Total packages:** 29

### Production Build (`npm run build` — `vite v8.3.8`, `1.72s`)
- **Total `dist/` footprint:** `1,996.2 KB` across 37 files (including fonts/icons)
- **JS total (`dist/assets/*.js`):** `873.7 KB` across 23 JS chunks
- **CSS total (`dist/assets/*.css`):** `39.4 KB` (`index-mF2n0Woo.css`: `40.38 kB` / gzip `9.41 kB`)

| Key Chunks | Raw Size | Gzipped |
|---|---|---|
| `vendor-react` | `210.54 kB` | `65.70 kB` |
| `index` (main entry) | `181.12 kB` | `48.98 kB` |
| `vendor-motion` | `170.87 kB` | `58.32 kB` |
| `WorkoutScreen` | `60.94 kB` | `16.35 kB` |
| `ShareCardModal` | `55.80 kB` | `16.90 kB` |
| `HistoryScreen` | `40.85 kB` | `10.31 kB` |
| `vendor-capacitor` | `29.08 kB` | `9.29 kB` |
| `SplitScreen` | `28.88 kB` | `7.12 kB` |
| `vendor-icons` | `22.90 kB` | `8.47 kB` |
| `BodyScreen` | `19.18 kB` | `5.94 kB` |
| `ExercisePickerModal` | `17.17 kB` | `4.14 kB` |
| `SettingsScreen` | `11.70 kB` | `3.67 kB` |
| `TrendChart` | `7.75 kB` | `2.78 kB` |
| `ProfileModal` | `6.76 kB` | `2.36 kB` |
| `anatomyPaths` | `5.70 kB` | `2.14 kB` |

---

## 3. Code Quality, Checks & Unit Tests Baseline

| Check | Result | Notes |
|---|---|---|
| `npm run ui:check` | **PASS** (`0 errors`) | 65 files scanned under `--strict-all` |
| `npm run lint` (`oxlint src`) | **0 errors, 61 warnings** | Warnings include pre-existing `react/purity` and `react-hooks/exhaustive-deps` |
| `npm test` | **FAIL (30 pass / 2 fail flags: 1 subtest)** | `tests/test-insights.js:62` fails (`Expected 2, actual 1`): `summarizeWeeklyMuscleBalance` passes `todayKey`, which `computePeriodAnalytics` currently ignores and uses `new Date()` instead |

---

## 4. Chrome Mobile Performance Trace (`scripts/perf-audit.mjs`)

**Environment:** Headless Chromium, `390×844` mobile viewport, `4×` CPU throttling (`Emulation.setCPUThrottlingRate: 4`), production preview server (`dist/`).  
*(Note: Offline Lighthouse audit was not run via separate Lighthouse CLI; real Chromium CDP + `PerformanceObserver` traces for `longtask`, `layout-shift`, `paint`, and step timings were captured directly.)*

| Metric / Flow | Baseline Result | Long Tasks (>50ms) | CLS |
|---|---|---|---|
| Boot First Paint / FCP | `80 ms` / `80 ms` | `2` (max `84 ms`) | `0` |
| `Tab: Today -> Train` | `92.9 ms` | `0` | `0` |
| `Tab: Train -> History` | `173.9 ms` | `1` (`53 ms`) | `0` |
| `History -> Stats subtab` | `478.1 ms` | `1` (`95 ms`) | `0` |
| `Tab: History -> Today` | `139.5 ms` | `0` | `0` |
| `Sheet: Open Profile` | `937.5 ms` | `0` | `0` |
| `Sheet: Close Profile` | `345.2 ms` | `0` | `0` |
| `Start Workout -> Keypad -> Complete Set -> Finish Sheet` | `882.4 ms` | `1` (`92 ms`) | `0` |
| `Save Workout -> Summary -> Share Card` | `1,706.6 ms` | `2` (`202 ms`, `124 ms`) | `0` |
| **Trace Totals** | `0` console/page errors | **8 total** (max **`202 ms`**) | **`0`** |

---

## 5. Key Baseline Findings Targeted for Phases 1–4

1. **Dead Code & Unused Assets/Packages:**
   - Unused components in `src/components/`: `MiniBarbellBar.jsx`, `MiniSparkline.jsx`, `ProgressRing.jsx`, `WeightChart.jsx`.
   - Unused npm devDependencies: `@fontsource/archivo`, `@fontsource-variable/instrument-sans`.
   - Settings Reset `Dialog` (`src/screens/SettingsScreen.jsx`) passes `body=...` instead of `message=...`.
2. **Navigation & Heavy Render Costs:**
   - Inactive root tabs stay `visibility: hidden` without `content-visibility: hidden`, and `BodyHeatmapSvg` is eagerly bundled into both `HistoryScreen` and `BodyScreen` without memoizing static anatomy shell/detail SVG layers.
   - Semi-transparent `--nav-bg` / `--glass-bg` (`0.96` alpha) and missing `contain: layout paint` on `.ui-surface-1` cards / missing `content-visibility: auto` on `ExercisePickerModal` 70+ rows.
3. **UI Hierarchy & Logger Polish:**
   - Nested boxes (`ui-well border`) inside `TodayScreen` cards and missing calm 14-day backup nudge when `workouts >= 3`.
   - Logger pending sets show `0` instead of `—` for unset non-bodyweight weight, and micro-steppers / `RIR` chip should enforce full 44×44px hit targets.
   - `TrendChart` uses `fontSize="11"` SVG axis text (`< 12px`) and plots 2-point data with a smooth cubic spline instead of plain point-to-point dashed connection.
4. **Confirmed Data / Logic Bugs:**
   - **Volume inflation on bilateral dumbbells:** `getSetTonnageKg` multiplies dumbbell exercises marked `bilateralDumbbell: true` by `2×`, causing displayed set values (e.g. `2×30×12 + 2×5×6 = 780 kg`, or Full Body A sets summing to `3,240 kg`) to disagree with displayed workout volume unless silently doubled/excluded. Also no single `computeWorkoutVolumeKg` helper is enforced across all screens and import normalization.
   - **Inconsistent muscle tags:** `HistoryScreen` (`getWorkoutFocusMuscles`) ranks exercises' `primaryMuscle` only, whereas `shareCard.js` (`collectSessionMuscles`) mixes in `secondaryMuscle` assist scores (so Chest+Back workouts can display `Triceps` on Share Cards while History shows `Chest · Back`).
   - **Broken `todayKey` forwarding:** `computePeriodAnalytics` accepts `anchorDate` but ignores `todayKey`, causing `summarizeWeeklyMuscleBalance` and `tests/test-insights.js:62` to fail when evaluated on non-current dates.
