# HAKI Phase 5 Verification & Before/After Audit (`docs/audit-after.md`)

**Branch:** `polish/perf-cleanup` (`74479cf` → `3160ff3`)  
**Date:** 2026-12-03

---

## 1. Before / After Comparison Table

*(Chrome mobile perf measured via `scripts/perf-audit.mjs` on production `dist/` at `390×844`, `4×` CPU throttle.)*

| Metric / Verification | Phase 0 Before | Phase 5 After | Delta |
|---|---|---|---|
| Production `dist/` total size | `1,996.2 KB` | **`1,576.1 KB`** | **-420.1 KB (-21.0%)** |
| CSS bundle (`index.css`) | `39.4 KB` (`40.38 kB` Vite) | **`38.9 KB`** (`39.86 kB` Vite) | **-0.5 KB** |
| JS bundle total / chunks | `873.7 KB` / `23` | `879.0 KB` / `25` (`BodyHeatmapSvg` + `ShareCardModal` split cleanly) | Lazy-split heavy visuals |
| Packages in `package.json` | `29` (`20` prod + `9` dev) | **`27`** (`20` prod + `7` dev) | **-2 unused packages** |
| `npm test` (unit + integration suites) | `30 pass / 2 fail flags` (`test-insights.js:62`) | **`38 / 38 pass (0 fail)`** | **Fixed + added 5 data integrity tests** |
| `npm run test:e2e` (Playwright) | Passing (5/5) | **`ALL 5 CHARACTERIZATION E2E SUITES PASSED`** | Pass |
| `npm run ui:check` | `0 errors` | **`0 errors`** | Pass |
| `npm run lint` (`oxlint src`) | `0 errors, 61 warnings` | **`0 errors, 63 warnings`** | Pass |
| `slop_lint.py` (`src\ui`, `src\components`, `src\screens`) | `0 error(s), 0 warning(s)` | **`0 error(s), 0 warning(s)`** | Pass |
| `Train -> History` tab switch (4× CPU) | `173.9 ms` (1 long task `53 ms`) | **`135.1 ms` (0 long tasks)** | **-38.8 ms, 0 long tasks** |
| `History -> Today` tab switch (4× CPU) | `139.5 ms` (0 long tasks) | **`128.9 ms` (0 long tasks)** | **-10.6 ms** |
| Total trace long tasks (>50ms) | `8` (max `202 ms`) | **`7` (max `166 ms`)** | **-1 long task, -36 ms peak** |
| Layout Shift (`CLS`) | `0` | **`0`** | Zero layout shift |
| Console / Page errors across trace | `0` | **`0`** | Clean |

---

## 2. Files & Packages Removed or Quarantined

- **Deleted dead component files (0 external references verified across `src/` & `tests/`):**
  - `src/components/MiniBarbellBar.jsx`
  - `src/components/MiniSparkline.jsx`
  - `src/components/ProgressRing.jsx`
  - `src/components/WeightChart.jsx`
- **Quarantined unused `public/` assets to `_deprecated/`:**
  - `public/icons.svg` → `_deprecated/icons.svg`
  - `public/app-icon.png` → `_deprecated/app-icon.png`
- **Uninstalled unused npm `devDependencies`:**
  - `@fontsource/archivo`
  - `@fontsource-variable/instrument-sans` (fonts are served cleanly as self-hosted variable `.woff2` files from `public/fonts/`)
- **Removed dead CSS rules (`src/index.css`):**
  - `.haki-card-hero`, `.haki-btn-accent`, `.haki-island-in`, `@keyframes hakiIslandDown`

---

## 3. Summary of Changes by Phase

### Phase 1 — Cleanup & Lazy Splitting (`6b87bdc`)
- Bumped Service Worker cache version (`public/sw.js` → `'haki-app-cache-v11'`) with versioned cleanup in `activate`.
- Fixed Reset Data `Dialog` prop in `src/screens/SettingsScreen.jsx` (`body=` → `message=`) so the destructive confirmation copy renders reliably.
- Lazy-loaded `BodyHeatmapSvg` (with fixed-height `<Skeleton height={320} />` fallback) and `ShareCardModal` inside `src/screens/HistoryScreen.jsx` and `src/screens/BodyScreen.jsx`.

### Phase 2 — Navigation & Runtime Performance (`e648a86`)
- Added `contentVisibility: isActive ? 'visible' : 'hidden'` on inactive keep-alive root tabs in `src/App.jsx`, skipping hidden layout/paint while preserving scroll positions.
- Tightened push/cover transitions from `260ms` to `200ms` using compositor-only `transform` and `opacity`.
- Switched `--nav-bg` and `--glass-bg` in `src/tokens.css` to solid opaque tonal surfaces (`#111116` / `#14141A` dark, `#FFFFFF` light); zero `backdrop-filter`.
- Added `contain: layout paint` to `.ui-surface-1`, normalized `.ui-press:active` to `scale(0.97)`, and applied `content-visibility: auto` (`.haki-cv-row-sm`) to rows inside `ExercisePickerModal` (70+ movements).
- Memoized static anatomy shell and detail SVG layers in `src/components/BodyHeatmapSvg.jsx`.

### Phase 3 — UI Hierarchy & Polish (`13d5519`)
- Added `@media (prefers-reduced-transparency: reduce)` token support in `src/index.css`.
- Refined `TodayScreen.jsx`: kept a single primary hero CTA (`Start workout`), flattened nested card wells into crisp hairline dividers inside Training Highlight and Body Weight, and added a calm dismissible backup nudge (`>= 3` workouts & `Never` or `>= 14` days since last backup, persisted via 14-day localStorage cooldown).
- Strengthened bottom navigation active tab clarity with bold text contrast + subtle ember active bar indicator (`App.jsx`) and increased scroll bottom clearance (`pb-36`).
- Updated pending non-bodyweight set weight display in `ExerciseCard.jsx` from `0` to `—` and expanded hit targets on inline micro-steppers & `RIR` chip via `.touch-48`.
- Added relative backup status (`Never` / `Today` / `X days ago`) and dismissible inline export nudge in `SettingsScreen.jsx`.
- Restrained native haptics in `src/lib/feedback.js` so routine navigation taps don't vibrate while set completions, PRs, finishes, and cautions do.

### Phase 4 — Data Integrity & Canonical Selectors (`3160ff3`)
- **Removed silent `2×` dumbbell volume inflation:** `getSetTonnageKg` in `src/data/analytics.js` now strictly computes `weightKg * reps` for completed non-warmup sets across all exercises so listed sets match displayed totals (e.g. Full Body B `2×30×12 + 2×5×6 = 780 kg`, Full Body A `= 3,240 kg`).
- **Centralized `computeWorkoutVolumeKg` & `getWorkoutMuscles`:** Wired into `store.js`, `HistoryScreen.jsx`, `shareCard.js`, and `analytics.js` so Today, History, Share Card, Recap, Stats, and import normalization (`normalizeWorkoutRecord` recomputing `totalVolumeKg`) share identical calculations and primary working muscle labels (`Chest · Back` stays `Chest · Back` everywhere, while secondary assist stays isolated to anatomy heatmap tinting).
- **Fixed `todayKey` handling in `computePeriodAnalytics`:** Fixed the pre-existing failure in `tests/test-insights.js:62`.
- **Upgraded `TrendChart.jsx`:** Enforced `fontSize="12"` minimum on axis labels and rendered 2-point charts as crisp dashed straight point-to-point segments instead of smooth cubic splines.
- Added `tests/test-data-integrity.js` covering Full Body A/B exact math, warmup/uncompleted exclusions, muscle consistency, set logging, backdated finish, weigh-in logging, stale total recomputation on JSON export/import round-trip, and legacy v1 storage compatibility.

---

## 4. Assumptions & Notes

1. **Dumbbell weight convention:** Because users expect displayed set math (`2 × 30 × 12 + 2 × 5 × 6`) to equal displayed workout volume (`780 kg`) directly, `getSetTonnageKg` uses entered `weightKg × reps` without applying a hidden `2×` multiplier behind the scenes. The `bilateralDumbbell` property remains stored cleanly in exercise records for backwards schema compatibility.
2. **Primary muscle text tags:** Workout text tags (`History` rows and `ShareCard` subtitles) rank exercises' primary working muscles so secondary muscles like `Triceps` don't inflate text tag counts, while anatomy SVG heatmaps continue weighting secondary assistance at `0.5×`.
3. **Lighthouse / Hardware device note:** Mobile performance traces were collected via headless Chromium CDP (`4×` CPU throttle, `390×844` viewport) rather than standalone Lighthouse CLI or a tethered physical Android phone.


---

## 5. Phase 6 Device-in-Screen Shell & Multi-Viewport QA (`polish/device-shell`)

### Shell Tokens & Geometry
- `--gutter`: `10px` (`6px` under `@media (max-width: 359px)`)
- `--device-r`: `44px`
- `--shell-r`: `calc(var(--device-r) - var(--gutter))` (`34px` standard, `38px` `<360px`)
- `--panel-r`: `calc(var(--shell-r) - 6px)` (`28px` concentric corner radius for floating nav, sheets, and keypad)
- `--bezel`: `#050507` (dark) / `#E5E5E0` (light), synced with `<meta name="theme-color">`, `public/manifest.json`, and Capacitor `StatusBar`
- `--shell-bg`: `#0D0D12` (dark) / `#F1F1EC` (light)
- `#app-shell`: Fixed inset by `calc(var(--safe-*) + var(--gutter))`, `border-radius: var(--shell-r)`, `1px solid var(--hairline)`, `overflow: clip`, `contain: layout paint`, subtle 7px hardware corner caliper ticks (`::before` / `::after`, zero glow/gradients).
- **Concentric Floating Layers:** Bottom Navigation, `Sheet`, `Dialog`, and `ActiveThumbDeck` keypad & status bars all portal inside `#app-shell` and inset cleanly inside `var(--gutter)`.

### Multi-Viewport Playwright QA Matrix (`scripts/qa-device-shell.mjs`)

| Viewport Profile | Dimensions | `#app-shell` Rect (`l, t, r, b`) | Horizontal Overflow | CLS | Errors |
|---|---|---|---|---|---|
| Standard Mobile | `390×844` | `10, 10, 380, 834` | None (`390`) | `0` | `0` |
| Small Android | `360×740` | `10, 10, 350, 730` | None (`360`) | `0` | `0` |
| Large Phone | `430×932` | `10, 10, 420, 922` | None (`430`) | `0` | `0` |
| Notch + Gesture Bar | `390×844` (`47/34`) | `10, 57, 380, 800` | None (`390`) | `0` | `0` |
| Landscape Graceful Frame | `844×390` | `207, 16, 637, 374` | None (`844`) | `0` | `0` |

**Screenshots captured in `docs/screenshots/`:** Today, Settings, History Stats, Profile Sheet, Workout Logger + Keypad, Finish Sheet, and Share Summary Sheet across `iphone_390x844` and `notch_390x844`, plus Today across `android_360x740`, `large_430x932`, and `landscape_844x390`.
