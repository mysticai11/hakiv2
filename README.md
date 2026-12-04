# HAKI

> **Precision-Oriented Hybrid Android Performance & Fitness Platform**  
> *Track accurately. Train intelligently. Understand progress. Adapt continuously.*

[![Tests](https://img.shields.io/badge/golden%20tests-passed%20100%25-brightgreen.svg)]()
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)]()
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg)]()
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF.svg)]()
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC.svg)]()

---

## ⚡ Overview

**HAKI** is a precision mobile application engineered for athletes and serious trainees who track resistance training, progressive overload, macronutrients, bodyweight trends, and long-term athletic adaptation.

Its core philosophy: **Remember the user's work. Remove repeated effort. Make the next action easy.**

### Core Pillars
- **Zero Guilt, Pure Data:** No guilt-based streaks, shaming language, or artificial gamification tokens. Schedulable deload weeks and rest days are first-class states with 100% adherence.
- **Single-Exercise Active Workout Focus:** One exercise in focus at a time. Large 56dp+ steppers with tap-to-type fallbacks. Intelligent prefill allows logging a 3-set exercise in **3 taps**.
- **Timestamp Rest & Session Timers:** Rest timers compute remaining seconds from stored absolute end timestamps via `@capacitor/local-notifications`, surviving app backgrounding, screen locks, and process death.
- **Local-First & Non-Destructive Migrations:** Complete offline SQLite/durable persistence. 5-second universal Undo for destructive actions. Last-set reset protection prevents accidental exercise destruction.
- **Deterministic Insight Engine:** 6 rule-based physiological signals that stay strictly silent below minimum data thresholds. Zero causal or health claims. Every metric explicitly tagged `RECORDED`, `ESTIMATED`, or `RECOMMENDED`.
- **Natural-Minimalist Design System:** Built on two surface levels (`--bg` `#0F1411`, `--surface-1` `#161C18`, `--surface-2` `#1E2621`), hairline dividers (`--line`), tabular numerals, and zero box shadows, glows, or gradients. Meets WCAG AAA text contrast (14.8:1).

---

## 📋 Comprehensive Feature & Handoff Verification Checklist

This audit cross-references all features against the codebase, verifying what is implemented and confirmed working, what was intentionally redesigned/eliminated, and what requires physical on-device runtime testing.

### 1. App Shell and Navigation
- [x] **App opens to onboarding for new profile, main app for existing profile:** Implemented in `App.jsx` checking `todayService.userProfile.hasCompletedOnboarding`.
- [x] **Canonical destinations:** Fixed 5-destination architecture (**Today, Gym, Nutrition, Progress, Profile**) in `BottomNav.jsx` with 48dp+ touch targets.
- [x] **State & scroll preservation:** All 5 screens remain mounted via CSS conditional visibility (`activeTab === id ? 'block' : 'hidden'`). Input drafts and scroll positions are strictly preserved.
- [x] **Zero active-workout state loss:** `workoutLoggerEngine.js` automatically persists live sets to `DraftStore`. Tab switching or device interruptions never lose in-progress work.
- [x] **Keyboard safe-area handling:** Managed via `@capacitor/keyboard` body-resize and `ScreenScaffold.jsx` dynamic safe-area insets.
- [x] **Android Back navigation:** Hierarchical stack closes modal sheets first, switches to Today if on a secondary tab, and exits cleanly on subsequent back press.
- [ ] **Predictive Back animation:** *Requires physical on-device verification on Android 14+ devices with predictive back gesture enabled.*
- [x] **Sheet dismissal:** All bottom sheets dismiss via close button, backdrop tap, drag handle, or escape key.
- [x] **Android Capacitor sync:** Web assets synced to `android/app/src/main/assets/public` via `npx cap sync android`.

### 2. Onboarding and Profile
- [x] **Personal parameters:** Name, measurement units, starting weight, target weight, primary goal, equipment tier, dietary pattern, and training frequency.
- [x] **Selectable split frequencies (2 to 6 Days):** *Unlike legacy prototypes that were locked to 5-day splits*, HAKI's `dynamicPlanGenerator` dynamically generates 2-day Full Body, 3-day PPL, 4-day Upper/Lower, 5-day PPL/UL, and 6-day PPL rotations based on user selection. Verified in unit tests.
- [x] **Experience levels (Beginner, Intermediate, Expert):** Controls presentation and guidance only. **Mathematically proven** that switching levels produces identical calculations and never alters saved athlete data (`tests/test-phase5-hardening.js`).
- [x] **Resumable onboarding:** Saves drafts to `haki_onboarding_draft` so users can close the app and resume without losing answers. Includes 1-tap "Skip to App".

### 3. Today Dashboard & Daily Navigation
- [x] **Visual hierarchy:** Strict order: Training Phase & Date $\rightarrow$ 7-Day Calendar Strip $\rightarrow$ Calories & Macros Remaining (Dominant 1) $\rightarrow$ Today's Workout (Dominant 2) $\rightarrow$ Quick Food Add $\rightarrow$ Bodyweight with 7-Day EWMA $\rightarrow$ Insight Slot.
- [x] **Dominant daily metrics:** Calories remaining and Today's workout dominate the screen.
- [x] **7-day date strip:** Shows activity indicators, selected day, and a 1-tap "Today" shortcut when viewing historical days.
- [x] **Workout actions:** Immediate "Start Workout", "Resume", or "Choose Routine" triggers.
- [x] **Bodyweight entry:** 1-tap weigh-in sheet with canonical storage in kg.
- [x] **Schedule catch-up & undo:** Gentle 24h schedule undo banner allows one-tap rollback of any automated schedule shift.

### 4. Food and Nutrition Logging
- [x] **Food search & recents:** Bundled food database with search filter and recent foods.
- [x] **3-tap food logging:** Logging a recent staple requires $\le 3$ taps (Meal "+" $\rightarrow$ Staple chip $\rightarrow$ Confirm). Verified in `tests/test-phase3-today-nutrition.js`.
- [x] **Dual macro encoding:** Protein (sage), Carbs (ochre), and Fat (clay) are always dual-encoded with text labels, guaranteeing 100% clarity in grayscale.
- [x] **Inline serving steppers:** Servings scalable with 0.25/0.5 increments in `FoodDetailSheet.jsx`.
- [x] **Custom foods with no dead-ends:** Users can create custom foods directly from search sheet without flow breakage.
- [x] **Hydration tracking:** Daily water intake with 1-tap `+250ml` quick-log.
- [x] **Macro math invariant:** Strict calorie equivalence ($4\text{P} + 4\text{C} + 9\text{F}$) maintained.
- *Redesigned/Omitted:* Legacy static meal checklists were replaced by flexible meal categories (Breakfast, Lunch, Dinner, Snacks).

### 5. Gym Screen & Active Workout Logging
- [x] **Single-exercise focus:** Active workout screen focuses on one exercise and active set at a time.
- [x] **Touch ergonomics:** 56dp+ steppers for weight and reps with tap-to-type fallbacks.
- [x] **Prefill speed:** Completed sets auto-prefill subsequent sets. A 3-set exercise can be logged in **3 taps**.
- [x] **Thumb-zone completion:** Prominent "Complete Set" button anchored in the ergonomic thumb zone.
- [x] **Completed sets collapse:** Completed sets collapse to single quiet lines; upcoming sets appear as quiet previews below.
- [x] **RIR plain language:** RIR selector explains effort in understandable terms ("2 reps left in reserve — recommended training target").
- [x] **Set options:** Warm-up toggle (warmups strictly excluded from working volume), set deletion with 5-second Undo, and last-set reset protection.
- [x] **Exercise swapping:** Inline swap sheet allows replacing an exercise for "Just Today" or "This & Future Weeks", preserving historical data.
- [x] **Active Workout Mini-Bar:** Floating persistent mini-bar across Today, Nutrition, Progress, and Profile destinations with 1-tap return.

### 6. Workout Timers & Training Helpers
- [x] **Timestamp rest timer:** Computed from stored end timestamp (`restTimerEngine.js`), maintaining accurate countdown across backgrounding and app restarts.
- [x] **Rest timer controls:** Floating bar with `-15s`, `+30s`, and `Skip`.
- [x] **Live session duration:** Derived from session start timestamp, unaffected by JS interval throttling.
- [x] **Session summary:** Surfaces duration, working volume (warmups excluded), sets completed, and next progression targets.
- [ ] **Background rest notification & haptics with screen off:** *Requires physical Android device verification for notification channels and vendor battery optimization exemptions.*

### 7. Missed-Workout Recovery
- [x] **Non-punitive missed workout detection:** Surfaces gentle options: Skip, Slide, or Spread Across Week.
- [x] **Volume safety caps:** Maximum 20 sets/session and 7 exercises/session strictly enforced during redistribution.
- [x] **24-hour undo:** All schedule adaptations register rollback actions surviving restarts.

### 8. Progress, Insights & Training Phases
- [x] **Two focused areas:** Body & Energy and Lifts & Strength.
- [x] **Bodyweight dual curves:** Raw weigh-in points plotted alongside smooth 7-day EWMA trend curve.
- [x] **Period ranges:** 7D, 30D, 90D, and All-Time ranges.
- [x] **Chart coordinate safety:** Safe SVG coordinate math verified with 0, 1, 2, and 100+ data points without division-by-zero errors.
- [x] **Metric tagging:** Every metric on Progress is explicitly tagged `RECORDED`, `ESTIMATED`, or `RECOMMENDED`.
- [x] **Deterministic insight layer:** 6 physiological rules defined in `INSIGHTS.md`. Returns `null` (stays silent) below data thresholds. Zero causal claims.
- [x] **First-class training phases:** Hypertrophy, Maintenance, Deload, and Recovery. Planned rest days or deloads maintain 100% adherence and never break consistency.

### 9. Settings, Personalization & Data Vault
- [x] **Athlete preferences:** Editable personal parameters, equipment tier, and dietary pattern.
- [x] **Display unit toggles:** Switching between kg and lb updates display only; canonical storage remains strictly in metric kg and cm.
- [x] **Local vault export/import:** Full database export as JSON; import includes backup snapshot rollback and V0 $\rightarrow$ V1 schema migration.
- [x] **Haptic feedback:** Mute toggle supported via `nativeBridge.toggleMute()`.
- *Deliberately Excluded:* **Streak shields, XP purchases, and guilt streaks** were permanently rejected in accordance with HAKI's core philosophy against artificial engagement mechanics.

### 10. Platform & Small UX Details
- [x] **Zero shadows, glows, or gradients:** Flat surface hierarchy with 1px hairline dividers (`--line` `#2A332D`).
- [x] **No card-in-card:** At most one `surface-1` container per section on page background (`--bg` `#0F1411`).
- [x] **Tabular numerals:** Tabular font alignment on all weights, reps, calories, and timers (`font-tabular`).
- [x] **Reduced motion:** Animations suppressed when `prefers-reduced-motion` is detected.
- [x] **Component gallery:** Hidden developer verification screen available at `#gallery` or deep link `haki://gallery`.

---

## 🔬 Testing & Verification Commands

Run the full automated test suite covering all 5 phases:
```bash
# Run immutable golden safety net
node tests/golden-tests.js

# Run data safety, vault export/import & migration tests
node tests/test-data-safety-roundtrip.js

# Run Phase 2 Gym set-logging & timer tests
node tests/test-phase2-gym.js

# Run Phase 3 Today & Nutrition flow tests
node tests/test-phase3-today-nutrition.js

# Run Phase 4 Progress, Insight Engine & Deload tests
node tests/test-phase4-progress-insights.js

# Run Phase 5 Experience Level Invariance & Hardening tests
node tests/test-phase5-hardening.js

# Run full backend engine test suite (40 tests)
npm test

# Production build & Capacitor sync
npm run build
npx cap sync android
```

---

## 📄 License
Proprietary. All rights reserved.
