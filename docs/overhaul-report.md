# HAKI Final Hardware-Grade Overhaul Report (`docs/overhaul-report.md`)

**Branch:** `feat/mobile-overhaul`  
**Stack:** React `19.3.1` + JSX + Vite `8.3.8` + Tailwind `3.4.17` + Capacitor `8.6.3` (Android)  
**Source of Truth:** `DESIGN.md` (Direction 2, Split-Focus Thumb Deck) & `docs/my-suggestions.md`

---

## 1. Before / After Performance & Quality Metrics

| Metric | Baseline | Final Verified | Change / Outcome |
| :--- | :--- | :--- | :--- |
| **Entry JS Bundle (`dist/assets/index-*.js`)** | `837.82 kB` (`234.95 kB` gzip) | `168.69 kB` (`44.29 kB` gzip) | **`-79.9%` raw / `-81.1%` gzip** via Rolldown chunks, `LazyMotion strict`, & `React.lazy()` screen/modal splits |
| **Lazy Chunks Split Out** | Monolithic single chunk | `vendor-react` (`210.54 kB`), `vendor-motion` (`170.88 kB`), `WorkoutScreen` (`72.19 kB`), `ShareCardModal` (`48.83 kB`), `HistoryScreen` (`45.62 kB`), `SplitScreen` (`33.59 kB`), `BodyScreen` (`22.26 kB`), `SettingsScreen` (`17.98 kB`), `ElasticSlider` (`2.99 kB`), `motionFeatures` (`0.07 kB`) | Faster cold parse + idle prefetch |
| **`--mode perf` React Profiler (`3.2s` live clock + RestTimer)** | Root tree ticked continuously | **`appBodyRenders: 0`**, **`workoutBodyRenders: 0`** | `LiveSessionClock`, `SessionClock`, & `RestTimerControlRow` wrapped in `React.memo` |
| **`--mode perf` Frame Monitor (tabs, push/pop, keypad)** | `497ms` / `253ms` cold frames | `today · 81fps · max 24ms` (`>20ms: 1`, **`>50ms: 0`** during nav/push) | GPU receding push/pop layers (`translate3d(-16%, 0, 0) scale(0.97)`) + `transform`/`opacity` only |
| **Production Perf Telemetry Leaks (`PERF_HITS`)** | N/A | **`0` matches** of `'HAKI perf'` across `dist/assets/*.js` | Strictly `--mode perf`-gated via `import.meta.env.MODE === 'perf'` |
| **Horizontal Overflow (`360×640` & `390×844`)** | Edit Sets overflow on mobile | **`0 px` across all 15 Playwright viewports** (Dark & Light) | Verified via Playwright |
| **Sub-48px Interactive Targets** | `<48px` targets across 7 screens | **`0` measured `<48px` targets (`smallTargets: []`) across all 15 viewports** | Every touch target `>= 48px` or padded with `.touch-48` |
| **OpenDesigner `review.py check`** | `1 error, 15 warn` | **`0 error, 7 warn, 8 info`** | Resolved tiny close targets, layout transitions, text clipping & radius/color variance |
| **Unit Test Suite (`npm.cmd test`)** | `22/22` tests passing | **`32/32` passed (`508ms`)** | Covers store/migrations, `RestTimer` timestamps, Web Audio/Haptics flags, & `src/insights/` |
| **`oxlint src` (`npm.cmd run lint`)** | — | **`0 errors`**, `50 warnings` across 55 files | Clean static check |
| **`ui:check` (`npx impeccable detect src/`)** | 3 anti-patterns | Exit `2` — **only the 2 intentional `Inter` exceptions** in `src/tokens.css` | `[side-tab]` resolved (`0`) |
| **OpenDesigner `preflight.py`** | — | `public dist`: **`0 error(s), 1 warning(s)`** (`app-icon.png`); `html index.html`: `1 error` (`[M9]` WOFF2 alias detection), `1 warn` | Verified |
| **Capacitor Android Sync** | Not synced | `npx.cmd cap sync android` completed in **`0.245s`** (11 plugins synced) | `./gradlew assembleDebug` requires local Android SDK |

---

## 2. Skills & Hardware Craft Applied

1. **UNSLOP & Obsidian Monochrome Tokens (`src/tokens.css`, `src/index.css`, `index.html`, Android resources):**
   - Unified OLED Obsidian Dark `#000000` ground, `.haki-surface` (`#121216` with `rgba(255,255,255,0.08)` hairline + top specular catchlight), `.haki-well` (`#09090B` inner recess), and `.haki-key` (`#1B1B21` hardware keycap with `75ms` `scale(0.965)` depression), mirrored in Titanium Light (`#F2F2F7`, `#FFFFFF`, `#E6E6ED`, `#F5F5F9`).
   - Removed decorative vertical orange `|` rails (including preboot mark), green presence dots, green progress/chart floods, red ambient glows, and side-tab left borders.
2. **Emil Kowalski Suite & Hardware Primitives (`src/App.jsx`, `src/lib/feedback.js`, `RollingNumber.jsx`, `ElasticSlider.jsx`, `StackedToast.jsx`):**
   - Migrated all animations to `<LazyMotion features={loadMotionFeatures} strict>` (`m` components), GPU `scaleX` progress fills, receding root layer push/pop (`translate3d(-16%, 0, 0) scale(0.97)`), `StackedToast` queue (up to 3 pills with Undo), GPU `RollingNumber` odometers, detent `ElasticSlider` (Settings rest timer + Body weigh-in sheet), and 100% offline Web Audio tactile synthesizer in `src/lib/feedback.js`.
3. **Logger & 1-Hand Native Keypad (`WorkoutScreen.jsx`, `SwipeableSetRow.jsx`, `GymKeypadSheet.jsx`):**
   - Upgraded set rows to a 3-tier hardware hierarchy (focused `.haki-surface` row with recessed `.haki-well` cells vs settled completed vs quiet upcoming), `>= 24px` edge guard in `SwipeableSetRow.jsx`, calm first-time baseline copy, and `GymKeypadSheet.jsx` with recessed dual readout bay (`6px` ember active dot), hold-to-clear `⌫`, hold-to-repeat detent steppers, `.haki-key` 3×4 bed, tap-to-explain `Reps left`, and pinned CTA footer.
4. **Share Card Privacy & Data Fix (`ShareCardModal.jsx`, `shareCard.js`, `store.js`):**
   - Kept `Name & streak` (`showAvatarOnShareCards: false`) and `Body weight` toggles OFF by default, consistent across preview & PNG export; verified Editorial, Gym Photo (Framed/Full/Multi), and Sticker PNG exports render complete workout titles, muscles heatmap, and untruncated lifts.

---

## 3. Traceability Matrix (`docs/my-suggestions.md`)

| Item | Requirement | Implementation & Files |
| :--- | :--- | :--- |
| **1** | Personal-First & Offline | Zero-network IndexedDB + localStorage architecture preserved; `public/sw.js` bumped to `haki-app-cache-v8`. |
| **2** | 2 Polished Themes | OLED Obsidian Dark (`#000000`) & Titanium Light (`#F2F2F7`) in `src/tokens.css`, Android `colors.xml` / `styles.xml` / `values-v31` / `values-night`, and `capacitor.config.json`. |
| **3** | 95% Monochrome + Strict Accents | Green (`#22C55E`/`#15803D`) micro-confirmations only; `#FF5533` sparse structural indicators; single-hue red ramp strictly inside Share Card & Muscle Balance SVGs. |
| **4** | Native Android Ergonomics | Unified `#000000` splash/window background, `100dvh`, safe areas, `>= 24px` bezel guard (`gestures.js`, `SwipeableSetRow.jsx`), LIFO hardware Back handler, Web Audio + `@capacitor/haptics`. |
| **5** | Anti-Slop Restraint | Deleted radial washes, `|` rail bars, nested boxes, avatar dots, and uppercase telemetry jargon; sentence case applied cleanly. |
| **6** | Bundled Typography | `Archivo`, `Inter` (locked `DESIGN.md` exception), and `JetBrains Mono` bundled locally in `public/fonts/` and preloaded in `index.html`. |
| **7** | Streamlined Bottom Dock | `Today / Train / History` kept alive via React 19 `<Activity>` with scroll restoration; pushed `Body / Split / Settings` slide over receding root layer. |
| **8–9** | Today, Active Logger & Keypad | `TodayScreen.jsx`, `WorkoutScreen.jsx`, `GymKeypadSheet.jsx`, `SwipeableSetRow.jsx` — 3-tier set hierarchy, `0`-load guard, 1-hand `.haki-key` keypad + `Reps left` rocker, `PlateCalculator` tucked in `···` menu only. |
| **10–12** | Body, Lean-Gain & History | Smooth cubic-Bezier `TrendChart.jsx`, `ElasticSlider` weigh-in scrubber, sequential session plot, 4-stop Muscle Balance SVG, `role="switch"` in Split/Settings. |
| **13** | Share Summary Poster | Fixed `musclesLine`, multi-lift framing, Name/Streak & Body Weight default OFF, verified PNG exports (`Editorial`, `Gym Photo`, `Sticker`). |
| **14–15** | Read-Only Insights & Motion | Pure `src/insights/engine.js` & `visibility.js` excluding warm-ups; `LazyMotion strict`, `RollingNumber`, `StackedToast`, `FrameMonitor` (`--mode perf`), and `React.memo` timer isolation. |
