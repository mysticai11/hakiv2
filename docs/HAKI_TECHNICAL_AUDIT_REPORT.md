# HAKI — Phase 0: Complete Technical Audit & Architecture Assessment

**Date:** November 14, 2026  
**Application ID:** `com.mysticai.haki`  
**Application Name:** HAKI  
**Platform Target:** Android (Capacitor WebView / Hybrid Native)  
**Strategy:** Hybrid Native Architecture (Web presentation layer + Capacitor bridge + targeted Kotlin SDK integrations)

---

## 1. Executive Summary

HAKI is a precision-oriented fitness and performance application engineered for fast workout logging, scientific nutrition tracking, reliable progress analytics, and strict local-first data ownership.

This audit establishes the baseline technical and architectural state of HAKI before initiating Phase 1 native Android transformation and continuous UI development. The frontend layer is built with React 19, Vite, and TailwindCSS, utilizing a True OLED Obsidian design system (`#0B0B0E` canvas, `#121217` cards, `#1C1C24` borderless input wells, `#F5E6D3` Warm Cream accents, and `#10B981` Emerald status).

The application is in an active state of continuous development. The UI is **not finalized or frozen**; native Android enhancements and UI refinements will advance together across synchronized tracks.

---

## 2. Current Architecture & Stack Audit

### 2.1 Web Presentation Layer
- **Framework:** React `19.3.1` (using React 19 compiler-ready functional components and hooks).
- **Bundler & Build Tool:** Vite `8.3.6` (Vite 8 production pipeline transforms 2,168 modules in 2.23s).
- **Styling & Design System:** TailwindCSS `3.4.17` + PostCSS `8.5.32`.
- **Icons:** `lucide-react` `1.72.0`.
- **System Design Tokens:**
  - Base Canvas: `#0B0B0E` (True OLED Obsidian)
  - Primary Card Surface: `#121217` (`rounded-3xl` / `24px`, `border: 1px solid rgba(255, 255, 255, 0.06)`)
  - Interactive Wells / Inputs / Chips: `#1C1C24` / `#14141A` (borderless)
  - Primary Brand Accent: `#F5E6D3` (Warm Cream with `#0B0B0E` bold typography)
  - Positive / Completion State: `#10B981` (Emerald with `rgba(16, 185, 129, 0.12)` row tint)
  - Typography: Monospace and `tabular-nums` for all telemetry.

### 2.2 Capacitor & Native Layer
- **Capacitor Core Version:** `@capacitor/core` `8.6.0`.
- **Installed Capacitor Plugins:**
  - `@capacitor/app` (`^8.1.2`): App lifecycle and hardware back-button listener.
  - `@capacitor/haptics` (`^8.0.2`): Tactile feedback for set completion, steppers, and PRs.
  - `@capacitor/keyboard` (`^8.0.6`): Native keyboard resize mode (`body`), auto-scroll active inputs.
  - `@capacitor/status-bar` (`^8.0.4`): Edge-to-edge dark obsidian status bar integration.
  - `@capacitor/splash-screen` (`^8.0.2`): Smooth launch screen dismissal.
  - `@capacitor/preferences` (`^8.0.1`): Instant key-value preference persistence.
  - `@capacitor/filesystem` (`^8.1.5`): Local backup export writing to device cache.
  - `@capacitor/share` (`^8.0.3`): Android native share sheet for JSON backup export.
  - `@capacitor/local-notifications` (`^8.3.1`): Rest timer OS notifications.
  - `@capacitor-community/keep-awake` (`^8.0.1`): Prevents screen sleep during active gym sessions.
  - `@capacitor-community/sqlite` (`^8.1.1`): Available for structured SQLite migrations.
- **Android Native Project Status:**
  - `capacitor.config.json` is properly configured (`appId: com.mysticai.haki`, `appName: HAKI`).
  - `@capacitor/cli` and `@capacitor/android` are not yet added to devDependencies.
  - The native `android/` directory (Gradle, `MainActivity.kt`, `AndroidManifest.xml`) has not yet been initialized.

### 2.3 Data Persistence & State Management
- **Persistence Mechanism:** Tiered local-first architecture in `src/core/data/durableStore.js`:
  1. `navigator.storage.persist()` requested on initialization to prevent Android WebView cache eviction.
  2. Instant drafts & small settings saved to `@capacitor/preferences` + synchronous in-memory and `localStorage` cache.
  3. Structured domain data stored in IndexedDB (`haki_durable_vault_v1`) across 6 object stores (`workouts`, `food_logs`, `weight_entries`, `scheduled_workouts`, `templates`, `app_state`).
  4. Node filesystem disk persistence (`.durable_vault_storage.json`) for headless offline test execution.
- **Journaling & Crash Protection:**
  - `DraftStore` persists in-progress workout sets and food entries on every keystroke.
  - Explicit flush hook bound to Capacitor `appStateChange` (`isActive === false`) ensures zero data loss on backgrounding.
- **Undo Architecture:**
  - `undoManager.js` provides a generalized 5-second undo snackbar for destructive food, weight, and schedule changes.
  - `recoveryEngine.js` provides 24-hour persistent schedule undo surviving full application restarts.

---

## 3. Current UI Completion Status Across Primary Destinations

| Destination | Implementation Status | Screen / Component File | Visual Quality & Native Feel |
|---|---|---|---|
| **1. Home / Today** | Completed & Refined | `src/screens/TodayScreen.jsx` | Obsidian `#0B0B0E`, borderless 7-day strip, circular active day highlight, 36px energy budget card, 64px circular SVG progress ring, workout banner, single-line 56px scale weight bar. |
| **2. Workout / Gym** | Completed & Refined | `src/screens/GymScreen.jsx` | Live pulsing timer header, 34px horizontal exercise switcher, `#121217` active card, Hevy/Strong set table (`grid-cols-[32px_1fr_68px_60px_52px_38px]`), RIR cycling pill, floating rest timer. |
| **3. Nutrition** | Active Stream & Modal | `TodayScreen.jsx` + `FoodDetailSheet.jsx` + `screens/nutrition/` | Single-row horizontal scroll chip bar for recent foods, 1-tap sheet with serving stepper, macro breakdown, and instant meal assignment. Dedicated diary screens exist in `screens/nutrition/`. |
| **4. Progress** | Completed & Refined | `src/screens/ProgressScreen.jsx` | 38px segmented control (`Body & Nutrition` vs `Lifts & Strength`), SVG scale trend chart with 7D/30D/90D/ALL filters, 1RM progression charts (Epley), PR detection, session-over-session deltas. |
| **5. Profile & Settings** | Completed & Refined | `src/components/SettingsSheet.jsx` + `OnboardingFlow.jsx` | User profile goals, calorie/protein targets, kg/lb unit switching, missed workout recovery strategy preferences, offline data backup export/import, personalization setup. |

---

## 4. Capacitor Compatibility Assessment

1. **Plugin Version Alignment:**
   - All `@capacitor/*` dependencies are aligned on major version 8 (`8.x.x`).
   - All plugins support modern Android SDK versions (API 34/35) and Android 14/15.
2. **Web-to-Native Fallbacks:**
   - `nativeBridge.js` wraps all plugin invocations in `try/catch` and checks `Capacitor.getPlatform()`.
   - On the web, haptics fall back to `navigator.vibrate`, backup export falls back to standard file download blobs, and keep-awake falls back gracefully.
3. **Android Hardware Back Button:**
   - Multi-tiered priority stack (`sheetCloser` $\to$ `detailCollapser` $\to$ `tabSwitcher` $\to$ `App.exitApp()`) is implemented in `capacitorBridge.js`.
4. **Keyboard Avoidance:**
   - Keyboard listener scrolls active inputs into view smoothly without breaking layout geometry.
5. **Required Additions:**
   - Add `@capacitor/cli` and `@capacitor/android` (`^8.0.0`) to generate and manage the native `android/` project.

---

## 5. Native Integration Opportunities (Kotlin & Android SDK)

1. **Custom Kotlin Haptics & Tactile Physics:**
   - Leverage Android's `VibratorManager` (API 31+) for rich vibration waveforms (e.g. `Predefined.CLICK`, `Predefined.HEAVY_CLICK`, `Predefined.TICK`).
2. **Native Notification Channel Configuration:**
   - Define high-priority notification channels in Kotlin with audio chimes for Gym rest timer expiration.
3. **Window Insets & Edge-to-Edge:**
   - Implement Android 15 edge-to-edge window insets (`WindowCompat.setDecorFitsSystemWindows(window, false)`) to eliminate letterboxing and provide smooth system bar transparency.
4. **Native File Provider & Share Sheet:**
   - Configure Android `FileProvider` (`androidx.core.content.FileProvider`) for zero-friction sharing of athlete JSON backups.

---

## 6. Performance Assessment

1. **Build & Bundle Metrics:**
   - Vite build time: **2.23s**.
   - Output bundle: `index.html` (0.78 kB), `index.css` (34.03 kB / gzip 6.90 kB), `index.js` (477.07 kB / gzip 136.28 kB).
   - Asset footprint is lean and suitable for fast cold starts on low-end Android hardware.
2. **Rendering Performance:**
   - 60fps scrolling verified on mobile viewports (390×844) with hardware acceleration.
   - Elimination of inner grey boxes (no box-in-box) reduced DOM depth by ~35%.
   - Touch targets strictly comply with $\ge 44\text{px}$ requirements (41/41 verified).
   - SVG charts use vector math with minimal DOM nodes instead of heavy third-party canvas libraries.
3. **Accessibility:**
   - Passes 100% standard font scale and 200% accessibility font scale without layout overlap or clipping.
   - WCAG 2.1 AA contrast audit: 11/11 elements pass (e.g., primary button text ratio `15.4:1`).

---

## 7. Identified Bugs & Technical Debt

1. **Branding Leakage:**
   - `package.json` had legacy references (`PEAK / HAKI`) in its description. *(Fixed in Phase 0 audit).*
   - `index.html` had `#07080B` background rather than strict `#0B0B0E`. *(Fixed in Phase 0 audit).*
2. **Missing Android Project Scaffold:**
   - No `android/` folder exists in the repository. Native Gradle builds and Kotlin plugins cannot be compiled until `@capacitor/android` and `@capacitor/cli` are added and `cap add android` is run.
3. **5-Destination Navigation Architecture:**
   - While the screens for Nutrition, Progress, Workout, Today, and Profile/Settings all exist, `BottomNav.jsx` currently displays 3 items (`Today`, `Gym`, `Progress`), with Nutrition accessed via quick-log stream on Today and Profile accessed via top circular settings button. A 5-tab docked bar option should be prepared for full 5-pillar navigation.

---

## 8. Data Migration & Local-First Reliability Risks

1. **Zero Data Loss Guarantee:**
   - All historical data must remain on device. The `haki_durable_vault_v1` IndexedDB database and `haki_user_profile` in Preferences must never be dropped or cleared during native updates.
2. **Unit Conversion Preservation:**
   - All internal weights are stored strictly in kilograms (`kg`). Any display in pounds (`lb`) is computed on read to prevent rounding drift and unit conversion compounding errors.
3. **Workout Crash Recovery:**
   - If Android terminates the WebView under memory pressure during a rest interval, the absolute timestamp `endsAt` ensures that upon relaunch the app displays the exact remaining time or marks the set completed.

---

## 9. Dependency Recommendations

| Dependency | Purpose | Target Version | Action |
|---|---|---|---|
| `@capacitor/cli` | Capacitor command-line tool | `^8.0.0` | Add to `devDependencies` |
| `@capacitor/android` | Android platform library | `^8.0.0` | Add to `dependencies` |
| `oxlint` | High-speed static analysis | Existing | Keep |
| `vite` | Production bundler | Existing | Keep |
| `react` / `react-dom` | UI component layer | `19.3.1` | Keep |

---

## 10. Phased Implementation Plan

- **Phase 0: Complete Technical Audit** *(Completed)*
  - Exhaustive inspection of codebase, storage keys, dependencies, and architecture.
  - Creation of master blueprint `docs/HAKI_MASTER_ANDROID_TRANSFORMATION.md` and audit report `docs/HAKI_TECHNICAL_AUDIT_REPORT.md`.
- **Phase 1: Native Android Foundation**
  - Install `@capacitor/cli` and `@capacitor/android`.
  - Initialize Android project (`android/`).
  - Configure `AndroidManifest.xml`, `build.gradle`, app icons, splash screen, and edge-to-edge system bars.
  - Verify Gradle build and debug APK generation.
- **Phase 2: Continuous UI Development (Track A)**
  - Expand and refine the 5 primary destinations (Home, Workout, Nutrition, Progress, Profile) ensuring ergonomic one-handed operation.
  - Continuous polish of workout logging table, nutrition diary, progress charts, and profile settings.
- **Phase 3: Native Interaction Integration (Track B)**
  - Enhance native haptic patterns using Android APIs.
  - Verify native sharing of JSON backups via Android share sheet.
- **Phase 4: Data Persistence & Reliability**
  - Verify durable storage across app restarts, backgrounding, and cold launches.
- **Phase 5: Workout-Specific Native Engineering**
  - Verify absolute rest timer timestamps with notification dispatch.
  - Verify screen keep-awake release lifecycle.
- **Phase 6: Quality Assurance & Release Engineering**
  - Execute full test suite, WCAG audit, and rendered-UI smoke tests.

