# HAKI Phase 1 UX, Performance & Native Audit (`docs/ux-audit.md`)

**Branch:** `feat/mobile-overhaul`  
**Audit Method:** Static codebase inspection + Vite 8/Rolldown sourcemap bundle analysis + Playwright live DOM probe (`360×640` and `390×844` touch profiles) + `npx impeccable detect` (static + live `http://localhost:5173`) + `--mode perf` `FrameMonitor` run (`127.0.0.1:4174`).

---

## Executive Summary & Ranked Priorities

| Priority | Finding Category | Measured Impact / Evidence | Target Phase |
|---|---|---|---|
| **P0** | Root-level timer/clock state (`setMiniClock`, `setTimerState` in `App.jsx`) + unmounting tabs on switch | Re-renders entire `<App>` + active screen at 1–2 Hz during workouts; loses scroll/expanded state on every tab switch; `workout` mount spiked to **97ms** (>50ms) and `today` cold mount hit **497ms** | Phase 2.2, 2.8 |
| **P0** | Monolithic JS bundle (`dist/assets/index-*.js` = **837.76 kB**, **234.94 kB** gzip) | `vite.config.js` sets `rolldownOptions.external` which overrides `rollupOptions.output.manualChunks` in Vite 8, while `App.jsx` eagerly imports all 6 screens + `shareCard.js` (67.1 KB source) + full `motion` (691.6 KB source) | Phase 2.2, 2.8 |
| **P1** | Sub-48px tap targets on narrow screens (`360×640` & `390×844`) | Measured in Playwright: Dismiss effort tip (`32×32`), Form cue toggle (`71×17`), Split block `-`/`+` (`36×36`), Deload toggle (`46×36`), Profile inputs (`44px`), Weight goal pills (`40px`), Weight nudge dismiss (`32×32`), Today 7-day strip on `360px` (`45×58`), History Calendar day cells (`37×48` / `42×48`) | Phase 2.5, Phase 3 |
| **P1** | Navigation edge-swipe vs Android OS Back gesture clash + Back order | `gestures.js` sets `edgeZonePx = 36`, intercepting horizontal drags inside `0..36px` left screen edge (system back gesture zone `<24px`). Back handler also exits tab history without an active-workout leave guard if modal stack misses | Phase 2.3 |
| **P1** | Non-composited animations & GPU blur cost | `WorkoutScreen.jsx` animates `height: 0 <-> auto` on Effort picker (`effortExpanded`); `SwipeableSetRow.jsx` runs `setOffsetX()` React state on every `pointermove`; `.haki-glass` / bottom dock run `backdrop-filter: blur(26px) saturate(180%)` over live scrollable feeds | Phase 2.5, 2.8, Phase 3 |
| **P2** | `impeccable detect` `[nested-cards]` + accessibility meta/viewport flags | Live `npx impeccable detect http://localhost:5173` flagged `[nested-cards]` (Exit code `2`); `main.jsx` sets `user-scalable=no, maximum-scale=1.0` even though `touch-action: manipulation` + `setSupportZoom(false)` already guard double-tap zoom | Phase 2.5, Phase 3 |
| **P2** | Missing unified `src/lib/feedback.js`, reduced-motion check on native haptics, per-screen error boundaries & `src/copy/glossary.js` | Only root `<ErrorBoundary>` wraps `App`; haptics don't check `prefers-reduced-motion`; cryptic abbreviations (`RIR`, `Est. 1RM`) remain in secondary screens | Phase 2.6, Phase 3 |

---

## 1. Navigation, State Survival, Scroll & Android Back
- **Tab mounting/unmounting (`src/App.jsx:434–558`):** Uses `<AnimatePresence mode="popLayout"><motion.div key={screen} ...>`. Every switch between `Today`, `Train`, and `History` **unmounts** the previous tab, wiping scroll positions (`App.jsx:216` forcibly resets `scrollTop = 0`) and local React UI state (such as expanded charts/PR lists or active workout cue toggles).
- **`React.Activity` verification:** Confirmed `React.version === '19.3.1'` and `typeof React.Activity === 'symbol'`. Switching root tabs to `<Activity mode={screen === tab ? 'visible' : 'hidden'}>` preserves DOM, scroll position, and local UI state across tab switches.
- **Timer teardown safety under `<Activity>`:** Verified `restTimer` ([src/data/restTimer.js](file:///C:/Users/singh/Downloads/python%20git/Haki/src/data/restTimer.js)) is a module singleton computing `getRemainingSeconds()` from wall-clock `endsAtMs = Date.now() + secs * 1000` persisted in `localStorage`. Verified `WorkoutScreen` `SessionClock` computes elapsed time from `store.activeSession.startedAtMs - totalPausedMs`. Therefore, `<Activity mode="hidden">` cleanly suspends visual effect intervals without drifting or tearing down either the workout clock or rest timer.
- **Android Back (`src/App.jsx:221–233`, `src/data/native.js:48–56`):** `@capacitor/app@8.1.2` `App.addListener('backButton', ...)` calls `backStack.popTop()` -> `navigateBack()` -> double-tap exit. Missing an explicit confirmation if Back would discard/leave sensitive transient edit states, and `gestures.js` (`edgeZonePx: 36`) overlaps the OS `0..24px` system edge-back zone.

## 2. Re-Render Hot Spots
- **`App.jsx:49–50, 172–212`:** Root `App` subscribes to `restTimer` (`500ms` ticks) via `setTimerState(next)` AND runs a `1000ms` `setInterval` calling `setMiniClock(...)` whenever a session exists — re-rendering the entire root tree + visible screen + modals every 0.5–1s during an active session.
- **`SwipeableSetRow.jsx:19, 76`:** Updates `useState(offsetX)` on every `pointermove` event while dragging a set row instead of updating element `transform` via `useMotionValue` or DOM ref.
- **`WorkoutScreen.jsx`:** 1,964-line file computes progression suggestions (`suggestNextProgression`) inline inside the `.map()` render loop for every exercise and again inside `GymKeypadSheet` props on every parent render.
- **Baseline `FrameMonitor` (`--mode perf`, `390×844`):**
  - `today` initial transition window: `253ms`, `497ms` (`>50ms`).
  - `workout` launch transition window: `24ms`, `36ms` (`>20ms`), and **`97ms`** (`>50ms`).

## 3. Bundle Breakdown (`dist/assets/index-CIIUCKXk.js`: 837.76 kB / 234.94 kB gzip)
Sourcemap inspection of unminified modules inside the single main chunk (`vite build --sourcemap hidden`):
1. **`[app src]` — 741.6 KB (34.3%):** All 6 screens and share/analytics modules are eagerly imported in `src/App.jsx`:
   - `WorkoutScreen.jsx`: `89.7 KB`
   - `HistoryScreen.jsx`: `67.9 KB`
   - `shareCard.js`: `67.1 KB` (used only when exporting/sharing a summary)
   - `store.js`: `64.2 KB`
   - `SplitScreen.jsx`: `56.4 KB`
   - `BodyScreen.jsx`: `37.3 KB`
   - `TodayScreen.jsx`: `36.0 KB`
   - `App.jsx`: `35.9 KB`
   - `analytics.js`: `33.7 KB`
   - `SettingsScreen.jsx`: `26.0 KB`
   - `exercises.js`: `23.6 KB`, `ExercisePickerModal.jsx`: `22.9 KB`
2. **`motion-dom` + `framer-motion` + `motion-utils` — 691.6 KB (32.0%)**
3. **`react-dom` + `react` + `scheduler` — 649.4 KB (30.1%)**
4. **`lucide-react` — 42.6 KB (2.0%)**
5. **Root config defect (`vite.config.js`):** Vite 8 uses **Rolldown**, and specifying `rolldownOptions: { external: [...] }` bypassed `rollupOptions.output.manualChunks`, collapsing vendor libraries and all screens into one `837.76 kB` eager bundle. Fixing `rolldownOptions` + `React.lazy()` screen/modal splitting will slash cold-start parse time in Phase 2.

## 4. Non-Composited Animations & Expensive Effects
- `WorkoutScreen.jsx:1246–1249`: Animates `height: 0` <-> `height: 'auto'` on `effortExpanded` (`AnimatePresence` + `motion.div`). Causes layout thrashing per frame. Replace with composited `transform` + `opacity` or CSS grid/collapse cleanly.
- `index.css:188–194`, `WorkoutScreen.jsx:1263`, `App.jsx:677`: Multiple persistent `backdrop-filter: blur(26px) saturate(180%)` / `blur-xl` surfaces sit over scrolling workout/history lists. Keep `backdrop-filter` subtle (`<= 12px`) or use crisp translucent matte fills on mid-range Android WebView.
- `index.css:134, 218, 268, 288`, `BodyHeatmapSvg.jsx:102`, `HistoryScreen.jsx`, `SplitScreen.jsx`, `TodayScreen.jsx`, `WorkoutScreen.jsx`: Numerous `transition-all` classes and `box-shadow` / `border-color` transitions; narrow explicitly to `transform, opacity` where animated.

## 5. Startup Flash, Capacitor Shell & Font Audit
- **Capacitor Versions:** Verified `@capacitor/core@8.6.3`, `@capacitor/cli@8.6.3`, `@capacitor/android@8.6.3` (exceeds `8.6.1+` edge-to-edge keyboard inset fix), `@capacitor/app@8.1.2`, `@capacitor/keyboard@8.0.6`, `@capacitor/status-bar@8.0.4`, `@capacitor/splash-screen@8.0.2`, `@capacitor/haptics@8.0.2`, `@capacitor/local-notifications@8.3.1`, `@capacitor-community/keep-awake@8.0.1`.
- **Legacy Edge-to-Edge Clash Check:** Confirmed **no** `capawesome/edge-to-edge` or conflicting third-party system-bar plugin is installed (`capacitor.build.gradle` lists only official Capacitor plugins). `MainActivity.java:42` uses `WindowCompat.setDecorFitsSystemWindows(window, true)` paired with `StatusBar.setOverlaysWebView({ overlay: false })`, `Keyboard.resize: "body"`, `Keyboard.resizeOnFullScreen: true`, and `HakiWidgetBridgePlugin.syncSystemBars`. However, `styles.xml` hardcodes `#050507` status/navigation bar colors in Light Mode startup (brief dark bars flash if the user launches directly into Light theme before `MainActivity.onCreate` finishes, mitigated mostly by `MainActivity.onCreate` `SharedPreferences` lookup).
- **Splash & Boot:** `capacitor.config.json` sets `SplashScreen.launchAutoHide: false`, hidden abruptly via `SplashScreen.hide()` in `native.js:44` (`fadeOutDuration` not passed; no minimum/crossfade polish). `index.html` renders `.haki-preboot` (`HAKI`) in `system-ui` before `tokens.css` swaps to `Archivo` -> slight font/weight flash from `.haki-preboot` -> `App.jsx` `!ready` spinner (`HAKI STRENGTH LOG` — uppercase tracked `0.14em` micro-kicker!).
- **Fonts (`src/tokens.css:6–26`, `public/fonts/`):** `archivo`, `inter`, and `jetbrains-mono` variable `.woff2` files are local and SW-cached, **not `<link rel="preload">`ed in `index.html`**, and `@font-face` uses `font-display: swap` without fallback `size-adjust` / `ascent-override` metrics, risking initial font-swap shift on slower storage reads.

## 6. Viewport, Touch, Accessibility & `ui:check` Findings
- **Viewport & `100vh` (`src/index.css:15`):** `html, body, #root` use `height: 100%` without `100dvh` (`ErrorBoundary.jsx:17` also uses `min-h-screen` (`100vh`) instead of `100dvh`).
- **Double-Tap Zoom vs `user-scalable=no` (`src/main.jsx:15`):** Playwright verified `getComputedStyle(document.body).touchAction === "manipulation"` and `touch-action: manipulation` on every interactive `<button>` across both `360×640` and `390×844`, and `MainActivity.java:62–64` explicitly disables WebView zoom (`setSupportZoom(false)`). Thus `touch-action: manipulation` prevents rapid keypad double-tap zoom without needing `user-scalable=no, maximum-scale=1.0` (which breaks browser/PWA accessibility zoom).
- **Zero Horizontal Overflow:** Playwright verified `overflowX === false` (`scrollWidth === innerWidth`) across all probed screens at both `360×640` and `390×844` (`consoleErrors: []`).
- **Measured Sub-48px Interactive Targets (`Playwright`):**
  - `WorkoutScreen`: Effort tip dismiss button (`32×32px`), `Form cue` toggles (`71×17px`), exercise header `"Set N options"` button span looks okay (`48×48` wrapper) but internal `Set` index badge visual is `36×36`.
  - `ProfileModal`: Name & Tagline inputs (`h-11` = `44px` height).
  - `SplitScreen`: Block `-`/`+` buttons (`36×36px`), Deload toggle (`46×36px`), Mon–Sun bar on `360px` (`45×54px`).
  - `BodyScreen`: Weight goal selector pills (`h-10` = `40px`), nudge dismiss (`w-8 h-8` = `32×32px`), `< 12px` labels.
  - `TodayScreen`: 7-day week strip on `360×640` (`45×58px` width).
  - `HistoryScreen -> Calendar`: Day buttons `37×48px` (`360px`) / `42×48px` (`390px`).
  - `ErrorBoundary`: `h-11` (`44px`) action buttons.
- **`ui:check` (`npx impeccable detect src/` & live `http://localhost:5173`):**
  - Exited with **code `2`** (impeccable CLI exit code for detected anti-patterns; earlier shell step returned `1` only because the trailing `.\.agents\skills\impeccable\...` check threw `CommandNotFoundException`).
  - Findings: `[overused-font] Primary font: inter (72% of text)` (accepted intentional exception locked by `DESIGN.md`) and **`[nested-cards] Card inside card`** on live DOM scan (e.g., nested cards inside `WorkoutSummaryModal` / `WorkoutScreen` finish sheet).

## 7. Lists, Timers & Feedback Audit
- **Long Lists:** `History -> Workouts`, `ExercisePickerModal` (70+ items), and multi-exercise `WorkoutScreen` render all items synchronously without `content-visibility: auto` / `contain: layout style`.
- **Feedback Gaps:** Haptics live directly in `nativeBridge` rather than a unified `src/lib/feedback.js` module; reduced-motion preference is not checked before firing haptics; several secondary buttons lack tactile `:active` scale; only root `<ErrorBoundary>` exists (no per-screen error recovery boundary).
- **Timers:** `restTimer.js` and `store.getActiveElapsedSeconds()` are **already timestamp-anchored** (`endsAtMs` & `startedAtMs - totalPausedMs`), surviving backgrounding/tab switches and scheduling `@capacitor/local-notifications`. Only UI consumers (`App.jsx`) poll/re-render too broadly.

## 8. Top 5 Plain-Language Gaps Per Screen
1. **Today:** Week strip buttons narrow to 45px wide at 360px; small 11px weekday labels; switching tabs loses scroll position and re-renders on every workout clock tick; `"Strength Log"` pre-ready screen uses tracked uppercase micro-kicker; `ActiveWorkout` resume triggers whole-root `1s` re-renders.
2. **Active Workout (`Train`):** `Form cue` (`71×17px`) and effort tip dismiss (`32×32px`) are way below 48px touch targets; Effort tray animates layout `height`; dragging a set row (`SwipeableSetRow`) triggers React re-renders per pixel moved; `backdrop-blur-xl` sits permanently over the scrollable set list.
3. **Workout Summary & Share Card:** `WorkoutSummaryModal` nests cards (`haki-card` inside `BottomSheet` + `haki-well`); needs unified feedback & OpenDesigner preflight audit on Share poster exports; `ShareCardModal` has a `w-12 h-7` (`28px` height) toggle pill below `48px`.
4. **History (`Workouts` / `Calendar` / `Stats`):** Long workout lists lack CSS `content-visibility: auto`; Calendar day buttons are `<48px` wide (`37px`/`42px`); `Stats` still renders `10px` labels inside dot matrix & ring; `Stats` and `Workouts` lose scroll position on tab switch.
5. **Body & Split (`SplitScreen`, `BodyScreen`, `SettingsScreen`, `ProfileModal`):** `SplitScreen` block length steppers (`36×36px`) and deload toggle (`46×36px`) plus `BodyScreen` weight-goal pills (`40px`) and dismiss (`32×32px`) fail the 48px touch floor; `ProfileModal` inputs are `44px` tall (`h-11`).
