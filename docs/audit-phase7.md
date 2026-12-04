# HAKI Phase 7 Verification & Before/After Audit (`docs/audit-phase7.md`)

**Branch:** `polish/premium` (branched from `polish/device-shell` at `eec1139`)  
**Commits:** `31b9cb4` (7.1), `ab5e8c8` (7.2), `89011c6` (7.3), `acf0399` (7.4), Step 7.5 verification & docs  
**Date:** 2026-12-03

---

## 1. Before / After Metrics Comparison

*(Measured against the production `dist/` bundle via `scripts/perf-audit.mjs` and `scripts/qa-phase7.mjs` in Chromium mobile emulation at `390×844`.)*

| Metric / Check | Before (`polish/device-shell` / Phase 5) | After (`polish/premium`) | Delta / Status |
|---|---|---|---|
| Production `dist/` total size | `1,576.1 KB` | **`1,543.6 KB`** | **-32.5 KB** (`archivo-latin-var.woff2` removed) |
| Loaded webfont families | 3 (`Archivo`, `Instrument Sans`, `JetBrains Mono`) | **2 (`Instrument Sans`, `JetBrains Mono`)** | Single variable sans + single variable mono |
| Rendered CSS font weights | Mixed (`400`..`900`) | **Strict 2 weights (`400`, `500`)** + `font-synthesis-weight: none` | Locked |
| Type scale | 7 steps (`12/14/16/18/22/30/52`) | **Strict 6 steps (`12/14/16/20/28/44`)** | Locked (`44px` hero numeral `500`, `-0.02em`, `tabular-nums`) |
| Tab switch (`Train -> History`) | `135.1 ms` (4× CPU, 0 long tasks) | **`145.6 ms` (0 long tasks)** | Smooth, `0` CLS |
| Tab switch (`History -> Today`) | `128.9 ms` (4× CPU, 0 long tasks) | **`107.4 ms` (0 long tasks)** | **-21.5 ms**, `0` CLS |
| Cumulative Layout Shift (`CLS`) | `0` | **`0`** across all 15 audited screens | Zero layout shift |
| Rendered DOM `<linearGradient>` SVGs | Present on charts & anatomy shell | **`0`** across all 15 screens | Removed gradients in DOM SVGs |
| Infinite / looping CSS animations | Present on boot indicator & live nav dot | **`0`** across all 15 screens | Zero idle looping animations |
| `npm run ui:check` | `0 errors` | **`0 errors` (`impeccable detect`: 0 anti-patterns)** | Pass |
| `npm run lint` (`oxlint src`) | `0 errors` | **`0 errors`** | Pass |
| `npm test` (unit/data tests) | `38 / 38 pass` | **`38 / 38 pass`** | Pass (backup export/import round-trip verified) |
| `npm run test:e2e` (Playwright E2E) | `5 / 5 suites pass` | **`5 / 5 suites pass`** | Pass |
| Multi-viewport shell check (`qa-device-shell.mjs`) | `5 / 5 profiles pass` | **`5 / 5 profiles pass`** | `390×844`, `360×740`, `430×932`, `notch 47/34`, `844×390` |
| Capacitor Android sync (`cap sync android`) | Passing | **Clean sync (`0.19s`)** | All 11 Android plugins synced |

---

## 2. WCAG AA Contrast Verification (Computed Rendered Colors)

Verified programmatically in both Dark and Light themes from computed CSS custom properties (`--s1`, `--s2`, `--text-primary`, `--text-secondary`, `--text-tertiary`, `--primary`, `--primary-ink`, `--ember`) in `scripts/qa-phase7.mjs`. All pairs clear the WCAG AA `4.5:1` threshold for normal text:

| Color Pair | Dark Mode (`oklch` Graphite) | Light Mode (`oklch` Cool Paper) | Requirement |
|---|---|---|---|
| `--text-primary` on `--s1` | **16.37:1** (`#ECECEF` on `#0D0E11`) | **17.26:1** (`#141418` on `#F6F8FA`) | `>= 4.5:1` PASS |
| `--text-primary` on `--s2` | **15.07:1** (`#ECECEF` on `#16181C`) | **15.67:1** (`#141418` on `#EBEDF1`) | `>= 4.5:1` PASS |
| `--text-secondary` on `--s1` | **9.55:1** (`#B4B6C0`) | **8.28:1** (`#484A54`) | `>= 4.5:1` PASS |
| `--text-secondary` on `--s2` | **8.80:1** (`#B4B6C0`) | **7.52:1** (`#484A54`) | `>= 4.5:1` PASS |
| `--text-tertiary` on `--s1` | **6.73:1** (`#9698A4`) | **6.07:1** (`#5B5E69`) | `>= 4.5:1` PASS |
| `--text-tertiary` on `--s2` | **6.20:1** (`#9698A4`) | **5.51:1** (`#5B5E69`) | `>= 4.5:1` PASS |
| `--primary-ink` on `--primary` | **16.87:1** | **15.58:1** | `>= 4.5:1` PASS |
| `--ember` on `--s1` | **6.07:1** (`#FF5533`) | **5.27:1** (`#C42E10`) | `>= 4.5:1` PASS |
| `--ember` on `--s2` | **5.59:1** (`#FF5533`) | **4.78:1** (`#C42E10`) | `>= 4.5:1` PASS |

---

## 3. Summary of Phase 7 Implementations

1. **Typography & Fonts (`index.html`, `public/sw.js`, `src/tokens.css`, `src/index.css`, `tailwind.config.js`):**
   - Removed `Archivo` font preload/face and quarantined `archivo-latin-var.woff2` into `_deprecated/fonts/`. Service Worker bumped to `haki-app-cache-v12`.
   - Loaded only variable `Instrument Sans` + `JetBrains Mono` (`font-display: swap`), restricted `@font-face` to `400 500` with `font-synthesis-weight: none`.
   - Applied the strict `12/14/16/20/28/44` type scale, `.haki-hero-numeral` (`44px`, `500`, `-0.02em`, `tabular-nums`), off-white `--text-primary: #ECECEF`, and sentence-case headers/labels.
2. **OKLCH Cool-Graphite Surfaces & Static Noise (`src/tokens.css`, `src/index.css`, `src/App.jsx`):**
   - Defined `--s0`, `--s1`, `--s2`, `--s3` in `oklch(...)` (hue `260`), `7%`/`12%` hairlines, `inset 0 1px 0 rgba(255,255,255,.05)` catchlight, and a single static `2.5%` SVG noise layer (`.haki-noise-overlay`) inside `#app-shell`.
   - Removed drop shadows from cards/nav dock/buttons (keeping only neutral shadow `--shadow-sheet` on floating sheets/dialogs) and removed `hakiBootPulse` / `animate-pulse` / nav dock scrim linear gradient.
3. **Single-Hero Hierarchy, Motion, Icons & Onboarding (`TodayScreen.jsx`, `WorkoutScreen.jsx`, `HistoryScreen.jsx`, `BodyScreen.jsx`, `App.jsx`, `RollingNumber.jsx`, `ExerciseCard.jsx`, `WelcomeSetupModal.jsx`):**
   - Elevated one clear hero per screen (Today: next session + `Start <Day>` CTA with nested well flattened; Train: active/next exercise hero; History: latest session hero with `.haki-hero-numeral` and older sessions flattened into a divided list; Body: `44px` current weight hero).
   - Replaced `Dumbbell` Train icon with `CirclePlay`; standardized bottom nav icons to `20px` at `1.5` stroke.
   - Added `--spring-fast`, `--spring-default`, `.haki-stagger-in`, `180ms` SVG set checkmark stroke draw (`.haki-check-stroke`), single-shot PR accent pulse (`.haki-pr-pulse`), `<= 600ms` count-up `RollingNumber`, and opacity-only `prefers-reduced-motion` rules.
   - Removed all `'Athlete'` placeholders/defaults (`WelcomeSetupModal`, `ProfileModal`, `Avatar`, `store.js`, `shareCard.js`) while preserving existing saved user profiles, and added an optional goal note + `"Skip for now"` action in first-run onboarding.
4. **Charts, Muscle Map, Share Cards, States & Strict Haptics (`TrendChart.jsx`, `BodyHeatmapSvg.jsx`, `shareCard.js`, `States.jsx`, `feedback.js`, `native.js`):**
   - Updated `TrendChart` and `WeightMiniSparkline`: `1px` lines, `1px` `6%` `--chart-grid`, markers on all plotted points, curve smoothing disabled under 4 points, zero SVG gradients.
   - Updated `BodyHeatmapSvg`: solid `--surface-2` body shell and one-shot `.haki-muscle-fill` mount reveal.
   - Updated `shareCard.js`: switched canvas typography to `Instrument Sans` + `JetBrains Mono`, enforced `>= 12px` export text, removed `'Athlete'` fallbacks, preserved PR highlights across 4:5 & 9:16 posters.
   - Kept skeletons fixed-height and non-pulsing; locked Capacitor haptics strictly to `feedback.setComplete()` (light impact), `feedback.finish()` (success notification), and `feedback.pr()` (distinct medium impact + delayed success notification), with all other UI calls silent.

---

## 4. Captured Screenshots (`docs/screenshots/`)

15 verification screenshots were captured from the production `dist/` preview server:
- `phase7-welcome-dark.png`, `phase7-settings-dark.png`
- `phase7-today-dark.png`, `phase7-today-light.png`
- `phase7-train-idle-dark.png`, `phase7-logger-active-dark.png`, `phase7-logger-keypad-dark.png`
- `phase7-history-workouts-dark.png`, `phase7-history-workouts-light.png`, `phase7-history-calendar-dark.png`, `phase7-history-stats-dark.png`
- `phase7-body-weight-dark.png`, `phase7-body-muscles-dark.png`
- `phase7-share-4x5-dark.png`, `phase7-share-9x16-dark.png`

---

## 5. Verification Scope Note

- **Hardware device check:** No physical Android phone was tethered via ADB (`adb not in PATH`) in this environment. Runtime frame timing, WCAG AA contrast, zero-overflow checks, and screenshot inspections ran against the production `dist/` build in headless Chromium (`390×844` / `360×740` / `430×932` / notch & landscape profiles), alongside `npx cap sync android` updating the native Android bundle and Capacitor plugins cleanly.
