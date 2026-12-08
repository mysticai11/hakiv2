# HAKI Complete Implementation Plan & Agent Handoff (v2)

> **Purpose:** Self-contained, phase-by-phase engineering blueprint covering **all Group A (`A1–A7`) regressions**, **Group B (`B1–B10`) broken flows**, **Group C verification items**, **Logger compactness & queue visibility redesign**, and **deep 120Hz physics integration from `HAKI_Motion_Kit`**. Written so **any fresh session or execution agent** can implement, verify, and ship Phase by Phase without guesswork or re-investigation.
>
> **Repository Reference Package:**
> - Active Rules: `AGENTS.md`, `.agents/rules/logger-and-ui-invariants.md`, and `.agents/skills/haki-motion-craft/SKILL.md`
> - Companion Specs: `docs/blueprint/HAKI_REMAINING_FIXES_V2.md`, `docs/blueprint/HAKI_UIUX_FIX_LIST.md`, and `docs/blueprint/motion-kit/`

---

## 0. Approved Architecture Locks (`/grill-me` Decisions)

These decisions are **locked with the user** — do not override them during execution:

1. **Deep Physics Motion Kit (`HAKI_Motion_Kit` + Reanimated 4 Adaptation):**
   - Port the entire motion layer into `src/motion/` (`tokens.ts`, `haptics.ts`, `units.ts`, `Press.tsx`, `Rail.tsx`, `RollingNumber.tsx`, `useHoldRepeat.ts`, `useRestTimer.ts`, `index.ts`), upgraded cleanly for **Reanimated 4.8.1 + `react-native-worklets@0.14.1`** (`scheduleOnRN`, NEVER `runOnJS`), **`eslint.config.mjs`** compliance, and full `testID` / `accessibility*` / `hitSlop` forwarding.
   - Upgrade **Theme Switch (`ThemeWipeOverlay`)** from a single-frame translucent fade flash to a **true GPU radial iris reveal** (masked plane expansion with soft SkSL luminance rim + `MOTION.springs` feel, honoring `useReducedMotion()`).
   - Add tactile physics sheets/transitions (`PhysicsSheet` / `EditorialSheet` rubber-band + backdrop scaling), `RollingNumber` odometers on weights, reps, set counters, rest clocks, and weekly volume stats, plus `<Press>` squash & 3D corner tilt everywhere interactive elements live.

2. **Explicit Logger Transitions, Compactness & Queue Peek (`A2` + Logger Redesign):**
   - Auto-advance within sets of the **same** exercise (`Set 1 -> Set 2`), but **NEVER** auto-jump to the next exercise on completing the last set (`Set N` completes -> stay on current exercise, display `'All N sets complete'` / inline `'Next exercise →'` CTA button).
   - Bind the Undo snackbar strictly to `{ exerciseId, setId }` (`"${exerciseName} · Set ${setNum} logged"`), and **immediately clear/dismiss** that snackbar if the user switches exercises manually.
   - **Compact Vertical Footprint (`640 dp` phone test):** Tighten Logger card padding and vertical gaps so Weight, Reps, RIR `<Rail>`, and Log Set fit cleanly above the action bar without clipping or forced scrolling.
   - **Visible Upcoming Exercises Strip:** Render a compact, single-row / horizontal-peek **Session Queue Strip** inside Logger (e.g. `1 · Bench ✓  │  2 · Lateral Raise (Active)  │  3 · Cable Fly  │  4 · Rope Pushdown…` + `Queue / Swap` trigger) so the user can grasp what comes next at a glance and tap or swap immediately when gym equipment is taken.

3. **Single-Source Weekly Volume Targets (`B8`) & Clean Light-First Consistency (`B1`, `B3`, `B7`):**
   - One pure domain selector **`deriveEffectiveWeeklyTargets`** feeds both `History Stats` and `Split Balance` so unskipped muscles always fall back to at least `getVolumeLandmarksForPreset(preset)[muscle].mev` (`>= 4` sets) — eliminating `"0 / 0 target"` showing as green/on-target while respecting `excludedMuscles` (`"Skipped (by choice)"`).
   - Light theme comes **first everywhere**: `'Daylight Paper' | 'Dark Carbon'` (Onboarding, Settings, and Poster — or stacked two-row layout / concise `'Light' | 'Dark'` where horizontal width would truncate).
   - Complete **vocabulary purge** of user-facing `"lift"` / `"lifts"` -> `"exercise"` / `"exercises"`.
   - **Heat-map Legend Swatches (`B7`):** Match the carved figure fills in `assets/anatomy/*.png` (Crimson Loaded + Sage Fresh + descriptive text).

---

## 1. System Architecture & State Flow

```mermaid
flowchart TD
    subgraph Foundation["Phase 0: Reanimated 4 Motion & ESLint Bridge"]
        Tokens["src/motion/tokens.ts + src/theme/tokens.ts"]
        Worklets["react-native-worklets (scheduleOnRN) + src/native/haptics.ts"]
        Formatters["src/domain/formatters + src/motion/units.ts"]
        Kit["<Press>  <Rail>  <RollingNumber>  useHoldRepeat  useRestTimer"]
        Gate["scripts/verify-motion.sh (scans src/ + app/)"]
        Tokens --> Kit
        Worklets --> Kit
        Formatters --> Kit
        Kit --> Gate
    end

    subgraph Logger["Phase 1: Compact Logger & Group A Fixes"]
        Domain["loggerTransitions.ts (single sets[] source, no cross-exercise auto-jump)"]
        QueuePeek["Compact Session Queue Strip (Current + Next Peeks + Swap)"]
        Header["Lane 1 Header + Fixed Rest Pill (48dp / 40dp / 8dp gap)"]
        Stage["EffortlessLoggerStage (HoldRepeat + RollingNumber + Rail 0..4)"]
        Toast["Root ToastSnackbar (anchored insets.bottom + actionBarHeight + 8)"]
        Domain --> Stage
        QueuePeek --> Stage
        Header --> Stage
        Stage --> Toast
    end

    subgraph Polish["Phase 2: Group B Fixes + Deep Physics Pass"]
        ThemeIris["ThemeWipeOverlay (GPU Circular Iris Reveal)"]
        Targets["deriveEffectiveWeeklyTargets (Stats == Split Balance)"]
        Legend["Artwork-Matched Red/Green Legend Swatches"]
        Poster["Poster Studio (12-ex overflow + typed permission/share recovery)"]
        Screens["Onboarding, Train, Programs, History, Settings wired to Press/Rail/RollingNumber"]
    end

    Foundation --> Logger
    Logger --> Polish
```

```mermaid
stateDiagram-v2
    [*] --> FocusingSet: Exercise loaded (sets[] = [S1..Sn])
    FocusingSet --> SetLogged: Tap "Log Set" (600ms idempotency guard)
    SetLogged --> FocusingSet: Next incomplete set exists (focusSetId = S_k+1, snackbar binds exId + setId)
    SetLogged --> ExerciseComplete: Last set of exercise logged (Stay on exercise; show inline "Next exercise ->")
    ExerciseComplete --> FocusingSet: Tap Undo (5s, same exerciseId) -> revert setId
    ExerciseComplete --> NextExercise: Tap "Next exercise ->" (dismisses Undo toast immediately)
    NextExercise --> FocusingSet: Focus switches to exercise i+1
    FocusingSet --> ManualSwitch: User taps item in Queue Peek Strip
    ManualSwitch --> FocusingSet: Dismisses prior Undo toast immediately
```

---

## 2. Repo Constraints & Guardrails (Mandatory Read for Execution Agent)

Every file edited under `src/` and `app/` MUST obey `eslint.config.mjs` and `AGENTS.md`:

| Constraint | Exact Rule (`eslint.config.mjs` & `AGENTS.md`) | How This Plan Handles It |
|---|---|---|
| **Worklet Bridge** | `runOnJS` from `react-native-reanimated` is **ERROR** (`line 53-57`). | Replace every `runOnJS(fn)(args)` in `HAKI_Motion_Kit` with `scheduleOnRN(fn, ...args)` imported from `react-native-worklets`. |
| **Number Formatting** | `.toFixed()` and inline `\bkg\b` / `\blb\b` template literals are **ERROR** outside `src/domain/formatters/` (`lines 162-170`). | `src/motion/units.ts` delegates step math & display formatting directly to `src/domain/formatters/` (`snapToStepKg`, `formatLoadValue`, `plural`, `stepWeightByUnit`). Zero `.toFixed()` or inline unit strings inside `src/motion/`. |
| **Colors & Margins** | Raw `#hex`, `rgba(...)`, and `marginLeft`/`marginRight`/`paddingLeft`/`paddingRight` are **ERROR** outside `src/theme/` (`lines 109-125`). | Keep all artwork/accent swatches in `src/theme/tokens.ts`; use `marginStart`/`paddingStart`/`marginEnd`/`paddingEnd` everywhere; use `left`/`right` only for `position: 'absolute'` overlays. |
| **Animation Durations** | Raw numeric `duration: 160` literals outside `src/theme/` are **ERROR** (`line 117`). | Read durations via `dur.fast` (`src/motion/tokens.ts`) / `MOTION.durationMs.*` (and move raw ms constants or exempt `src/motion/tokens.ts`? **Best clean fix:** source `dur` directly from `MOTION.durationMs` inside `src/theme/tokens.ts`, so zero ESLint ignore changes are needed!). |
| **Accessibility** | `eslint-plugin-react-native-a11y` (`has-valid-accessibility-role`, `has-valid-accessibility-state`) + Jest `toBeVisible` / `getByTestId` assertions. | `<Press>` must explicitly accept and forward `testID`, `hitSlop`, `accessibilityRole`, `accessibilityLabel`, `accessibilityHint`, `accessibilityState`, `accessibilityValue`, `accessible`. |
| **Pure Domain** | Zero React / RN / Expo imports in `src/domain/` (`lines 69-90`). | `deriveEffectiveWeeklyTargets` and `loggerTransitions.ts` stay 100% pure TypeScript with Vitest unit tests. |
| **Legacy Ban** | Never import or recreate `legacy-ui/`, `legacy-reference/`, `docs/rebuild/`, `src/ui/`, `src/design-system/`. | All UI primitives live cleanly under `src/motion/` + `src/kit/` + `src/theme/`. |

---

## 3. Phase 0 — Adapted `HAKI_Motion_Kit` Foundation (`src/motion/*`)

**Goal:** Drop in the real physics primitives from `HAKI_Motion_Kit.zip`, cleanly bridged to Reanimated `4.8.1`, `react-native-worklets@0.14.1`, `src/theme/tokens.ts`, `src/native/haptics.ts`, and `src/domain/formatters/`, **without breaking any existing `testID` or unit test**.

### Step 0.1 — Unify Timing, Spring & Artwork Swatch Tokens (`src/theme/tokens.ts` + `src/motion/tokens.ts`)
- **Action:**
  1. In `src/theme/tokens.ts`:
     - Ensure `MOTION.durationMs` exposes crisp constants matching the Motion Kit cadence: `tap: 90`, `fast: 160`, `base: 240`, `slow: 380` (keeping existing aliases like `enter`, `exit`, `prPulse` intact so existing screens don't break).
     - Ensure `MOTION.springs` includes critically-damped / calibrated entries:
       - `press: { damping: 24, stiffness: 420, mass: 0.7 }`
       - `thumb: { damping: 20, stiffness: 360, mass: 0.8 }`
       - `drum: { damping: 22, stiffness: 380, mass: 0.75 }`
       - `settle: { damping: 22, stiffness: 280, mass: 0.9 }`
     - Add explicit heat-map artwork legend tokens to `ThemePalette`:
       - `muscleLoaded`: `#E44A52` (crimson fill matching `assets/anatomy/{front,back}_{dark,light}.png` active region saturation)
       - `muscleFresh`: `#668773` (muted sage fill matching `assets/anatomy/*.png` recovered baseline)
  2. Create `src/motion/tokens.ts`:
     - Re-export `spring` (wrapping `MOTION.springs` + `ReduceMotion.System`), `dur` (`MOTION.durationMs`), `ease` (`Easing.out(Easing.cubic)`, `Easing.inOut(Easing.cubic)`), `press` (`{ button: 0.05, card: 0.03, tiltCard: 3.5 }`), and `stagger` helper from `src/theme/tokens.ts`. This avoids triggering ESLint's `Property[key.name="duration"] > Literal` rule anywhere in `src/`.

### Step 0.2 — Unified Worklet-Safe Haptics (`src/motion/haptics.ts` + `src/native/haptics.ts`)
- **Action:**
  - Create `src/motion/haptics.ts` exposing `{ tick, light, medium, success, setHaptics, isHapticsEnabled }` (for clean ergonomic usage across UI components matching `HAKI_Motion_Kit` Task 0), **delegating directly** to `src/native/haptics.ts` (`triggerWorkletHaptic` / `setHapticsEnabled` + TurboHaptics + `expo-haptics` fallback) with the `70 ms` tick rate-limiter so:
    1. Toggling **"Tactile Haptics"** in `SettingsVaultScreen` updates **both** `src/native/haptics.ts` (`setHapticsEnabled(v)`) **and** `haptics.setHaptics(v)` immediately (closing the disconnect noted in `B10`).
    2. Worklets can fire detents at 120Hz via `triggerWorkletHaptic` while JS callbacks use `haptic.tick()` / `light()` / `medium()` / `success()`.

### Step 0.3 — Formatter-Backed Units (`src/motion/units.ts`)
- **Action:**
  - Create `src/motion/units.ts` exporting `{ stepLoad, formatLoad, plural, formatClockDisplay }`.
  - **Crucial Guard:** Do NOT hardcode `0.45359237` or `.toFixed(1)` inside `src/motion/units.ts`. Wrap `stepWeightByUnit` / `snapToStepKg` / `formatLoadValue` / `plural` from `src/domain/formatters/`.
  - Verify dual-unit stepping invariant (`B15`): `220 lb` + `+5 lb` produces `225 lb` (no `226` rounding drift), because stepping increments in the active display domain before snapping back to canonical `kg`.

### Step 0.4 — Core Physics Components (`src/motion/Press.tsx`, `Rail.tsx`, `RollingNumber.tsx`, `useHoldRepeat.ts`, `useRestTimer.ts`, `index.ts`)
- **`src/motion/Press.tsx`:**
  - Port `HAKI_Motion_Kit/src/motion/Press.tsx` with:
    - `scheduleOnRN` from `react-native-worklets` (NOT `runOnJS`).
    - Volume-preserving squash (`sy = 1 - depth * d`, `sx = 1 + (1 - sy) * 0.45`) + corner 3D tilt (`perspective: 800`, `rotateX`/`rotateY` up to `tilt = 3.5` when card/surface mode enabled) + subtle shadow/elevation compression during press.
    - **Required Extensions:** Add optional `testID`, `hitSlop`, `accessibilityRole`, `accessibilityLabel`, `accessibilityHint`, `accessibilityState`, `accessibilityValue`, `accessible`, and `scaleOnTap` (`'none' | 'button' | 'card'`), ensuring every screen & Jest test preserves `minHeight: 44/48` and exact screen-reader semantics.
- **`src/motion/Rail.tsx`:**
  - Port `HAKI_Motion_Kit/src/motion/Rail.tsx` eliminating `A7` label ghosting:
    - Single `Animated.Text` per segment using `interpolateColor(pos.value, [i - 0.6, i, i + 0.6], [inactiveColor, activeColor, inactiveColor])` — **zero** stacked inactive + active label duplicates!
    - Velocity-driven capsule smear (`scaleX = 1 + min(0.08, |v|/3200)`, `scaleY = 1 - stretch * 0.42`) + logarithmic wall rubber-banding (`over / (1 + |over| * 4.2)`) + velocity-projected snap (`pos + v * 0.085`).
    - Edge-swipe safety (`T11`): configure `Gesture.Pan().activeOffsetX([-6, 6]).failOffsetY([-12, 12])` so vertical ScrollViews never fight horizontal scrubs, and enforce `minimumTrackHeight >= 48` + non-truncating single-line layout.
    - Support `onSwipeDetent` haptic tick (`haptic.tick()`) via `scheduleOnRN` whenever the active rounded index changes mid-drag.
- **`src/motion/RollingNumber.tsx`:**
  - Port `HAKI_Motion_Kit/src/motion/RollingNumber.tsx` using `scheduleOnRN` (no `runOnJS`), right-aligned positional keys (`chars.length - i`) so shifting from `9` to `10` stabilizes the tens/ones columns, directional vertical glyph slide (`dir * lineHeight` using `spring.drum`), and `ReduceMotion.System` support (instant swap under Reduce Motion).
- **`src/motion/useHoldRepeat.ts` & `src/motion/useRestTimer.ts`:**
  - Port both hooks verbatim (pure TypeScript + React refs), adapting timer cleanup on unmount cleanly and adding `onBoundaryHit` haptic callback to `useHoldRepeat` (`400 ms -> 120 ms -> 60 ms` acceleration, hard-stopping on `min`/`max` via `!canStep()` so steppers never overshoot `T10`).

### Step 0.5 — Motion Lint Script (`scripts/verify-motion.sh` + Node/PS Parity)
- **Action:**
  - Port `HAKI_Motion_Kit/scripts/verify-motion.sh` into `scripts/verify-motion.sh`, expanding its target scan directories from `"src"` to `"src app"` so screen files in `app/` are verified too!
  - Fix check 9 (`lb` literal scan) and check 10 (`setInterval`) exclusions so legitimate non-UI files (`src/domain/formatters/`, `src/motion/useHoldRepeat.ts`) are allowlisted cleanly, and add a `npm.cmd run verify:motion` script in `package.json` (executed via bash/git-bash or equivalent Node check on Windows).

---

## 4. Phase 1 — Group A Regression Fixes (`A1`–`A7`) & Logger Redesign

**Goal:** Eliminate every single regression visible in the build recording AND refine the active Logger so it feels tight, clear, predictable, and gym-ready even on a `640 dp` phone.

### Step 1.1 — `A1`: Root `ToastSnackbar` Anchoring (`src/kit/ToastSnackbar.tsx`, `app/navigation/AppNavigator.tsx`, `app/workout/ActiveWorkoutScreen.tsx`)
- **Root Cause:** `ToastSnackbar` computes `bottomOffset = Math.max(insets.bottom, spacing.md) + (hasActiveSession ? 132 : 84)` globally, which leaves a `132 dp` gap on `ActiveWorkoutScreen` (modal route with no bottom tab bar) and covers the `"Reps left in tank"` RIR rail (`A1`).
- **Fix:**
  1. Add `anchorContext: 'tabs' | 'logger'` (and optional `loggerActionBarHeight?: number`) in `ToastSnackbar` / toast store (`src/state/store.ts` or local navigation context `useCurrentRouteName`).
  2. When inside `ActiveWorkoutModal`, anchor at `bottom = Math.max(insets.bottom, spacing.sm) + actionBarHeight + 8` (`~88–96 dp` above screen edge, directly kissing `8 dp` above `lane3` Log Set action bar and **completely clear of the RIR rail**!).
  3. On `MainTabs`, keep `insets.bottom + tabBarHeight + (hasActiveSession ? resumeStripHeight : 0) + 8`.

### Step 1.2 — `A2` & `A4` & Compact Logger Queue Strip (`src/domain/workout/loggerTransitions.ts`, `app/workout/ActiveWorkoutScreen.tsx`, `src/kit/EffortlessLoggerStage.tsx`)
- **Root Cause (`A2`):** `findNextAutoAdvanceTarget` immediately skips `offset >= 1` into the next exercise when the last set of the current exercise logs, leaving `"Set 2 logged · Undo"` visible on a different exercise.
- **Root Cause (`A4`):** UI pill badge, CTA `"Log Set K"`, and `"Up next"` hint could momentarily disagree with `exercise.sets[]` if transient optimistic UI indices drifted.
- **Fix (Domain & State):**
  1. Update `findNextAutoAdvanceTarget` in `src/domain/workout/loggerTransitions.ts`:
     - Within the **same** exercise: advance to the next incomplete set (`idx > loggedSetIndex`, wrapping within the **same** exercise if earlier warmup/unlogged sets remain).
     - When all working sets of the current exercise are completed (`allCurrentCompleted === true`): return `{ action: 'exercise_complete', nextExerciseId: ..., nextExerciseName: ... }` instead of auto-jumping `focusSet` across exercises (even if `autoAdvanceExercise` setting exists, default to explicit confirmation or honor explicit `'Next exercise'` button per Q2 lock!).
  2. Update `LogSetToast` payload (`src/state/store.ts` / `ActiveWorkoutScreen.tsx`):
     - Store `{ toastId, exerciseId, setId, setNumber, exerciseName, message: "${exerciseName} · Set ${setNumber} logged" }`.
     - Add an effect / selector guard: whenever `focusedExercise.id !== toast.exerciseId` (e.g. user manually picks another exercise via Queue Strip), immediately dismiss the Undo toast (`clearToast()`), and ensure Undo verifies `setId` belongs to `toast.exerciseId`.
  3. Derive active target set, pill completion badge (`isCompleted`), primary CTA `"Log Set ${activeOrdinal}"` (or `"All ${n} sets done"`), and next-set guidance strictly from ONE memoized selector reading `focusedExercise.sets[]` (`A4`).
  4. **600 ms Idempotent Double-Tap Lock (`T2`):** Track `lastLoggedAtRef` + `inFlightSetIdsRef` keyed by `setId` so rapid double-taps on `"Log Set"` record exactly **one** set.
- **Fix (Logger Compactness + Queue Peek UI — `src/kit/EffortlessLoggerStage.tsx`):**
  1. **Tighten Vertical Height for `640 dp` Screens:**
     - Trim excessive card inner gaps (`paddingVertical: spacing.md -> spacing.sm`, tighten step-row height, keep touch targets `>= 48 dp`) so `Exercise Title` + `Set Pills` + `Weight Stepper (RollingNumber)` + `Reps Stepper (RollingNumber)` + `RIR Rail (0..4)` fit comfortably on a `360 × 640 dp` viewport with zero cramped overlap.
  2. **Add Minimal "Session Queue Strip" inside Logger (just under the header or subtle collapsible pill bar):**
     - Render a sleek horizontal strip of compact exercise pills (`Done ✓` -> `Current (accent)` -> `Next 1..k` preview + `[Swap / Queue]` icon button).
     - Tapping an upcoming pill jumps cleanly to that exercise (closing any active Undo toast per `A2`), letting users handle occupied gym machines smoothly.
  3. **Inline `"Next exercise →"` Button (`A2`):**
     - When `allCurrentCompleted === true` (and a next incomplete exercise exists), reveal a crisp animated `"Next: ${nextExerciseName} →"` CTA card (`FadeInDown` + `<Press>`) right above the action bar (or dual morphing action) so transitioning to Romanian Deadlift / next lift is a deliberate, satisfying 1-tap moment!

### Step 1.3 — `A3`: Prevent Logger Scroll Jump / Title Clipping (`src/kit/EffortlessLoggerStage.tsx`)
- **Fix:**
  - Remove any automatic `scrollViewRef.current?.scrollTo(...)` triggered on set log.
  - Ensure `lane1` header bottom hairline matches screen background (`L4` no white bar flash) and ScrollView `contentInsetAdjustmentBehavior="never"` + `paddingTop: spacing.md` guarantees the 2-line exercise title never clips under `lane1` when set completion state updates.

### Step 1.4 — `A5`: Rest Timer Bar Internal Geometry (`src/kit/EffortlessLoggerStage.tsx`)
- **Fix (`lines ~440-553`):**
  - Replace fluid pill sizing with deterministic slot geometry:
    - Outer pill container: `height: 48`, `borderRadius: 24`, `padding: 4`, `flexDirection: 'row'`, `alignItems: 'center'`, `gap: 8` (`overflow: 'hidden'`).
    - Countdown clock: `<RollingNumber>` ticking smoothly via `useRestTimer` (throttled screen-reader announcement `A7`, not announcing every second).
    - Action buttons (`+30s` and `×` skip): strictly `height: 40`, `minWidth: 40`, `borderRadius: 20` inside the `48 dp` pill with `hitSlop: 6` so touchable region stays `>= 48 dp` without visual overflow on borders!

### Step 1.5 — `A6` & `A7`: Zero Truncation & Single-Layer `<Rail>` Segmented Control (`src/kit/SlidingTrackSelector.tsx`, `app/history/PosterStudioScreen.tsx`, `src/kit/EffortlessLoggerStage.tsx`)
- **Fix (`A7`):** Replace `SlidingTrackSelector`'s underlying gesture/label rendering (or swap call sites cleanly) with `src/motion/Rail.tsx`:
  - Uses ONE `Animated.Text` per option driven by `interpolateColor`, eliminating the double-vision ghosting visible at 12 fps while the thumb crosses mid-gap.
  - Retain `testID`, `accessibilityRole="radiogroup"` / `"radio"`, `accessibilityState={{ selected }}`, and dynamic width measurement via `onLayout`.
- **Fix (`A6`):** In `PosterStudioScreen.tsx`:
  - Use explicit stacked two-row layout or full-width `<Rail>` rows for Appearance (`'Daylight Paper' | 'Dark Carbon'`, **light first per `B1`**) vs Aspect Ratio (`'4:5 Feed' | '9:16 Story'`) vs Style (`'Full' | 'Framed'`), guaranteeing **0 ellipsis truncation** even at `320 dp` width and `130%–200%` font scale.

---

## 5. Phase 2 — Group B Fixes (`B1–B10`) & Deep GPU Motion Pass

### Step 2.1 — `B1`: Theme Names & Light-First Ordering Everywhere
- **Audit & Update:**
  - `app/onboarding/OnboardingScreen.tsx` -> confirm `'Daylight Paper'` (left) | `'Dark Carbon'` (right) uses `<Rail>`.
  - `app/settings/SettingsVaultScreen.tsx` -> change options from `['Carbon Dark', 'Cotton Paper']` to `['Daylight Paper', 'Dark Carbon']` (light first) using `<Rail>`.
  - `app/history/PosterStudioScreen.tsx` -> order Light (`Daylight Paper`) left / Dark (`Dark Carbon`) right consistently, zero truncation.

### Step 2.2 — `B2`: Onboarding Step 2 Plan Cards Empty Radio Rings (`app/onboarding/OnboardingScreen.tsx`)
- **Fix:** Always render a `20 × 20 dp` circular radio ring on the right side of every plan card (`borderWidth: 1.5`, `borderColor: selected ? palette.inkPrimary : palette.wellBorder`), filling with a `10 × 10 dp` inner dot (scaled cleanly via Reanimated spring) only when selected (`C5`).

### Step 2.3 — `B3`: Strict `"exercise"` Vocabulary Sweep (`app/**` & `src/**`)
- **Action:** Replace every user-facing `"lift"` / `"lifts"` occurrence:
  - `app/workout/EffortlessLoggerStage.tsx`: `"Lift 3 of 7"` -> `"Exercise 3 of 7"`
  - `app/programs/ProgramsScreen.tsx`: `"Explore 82 lifts..."` -> `"Explore 82 exercises..."`
  - `app/programs/SplitSimulatorScreen.tsx`: `"7 planned lifts"` -> `"7 planned exercises"`
  - `app/history/HistoryScreen.tsx`: `"Search workouts or lifts…"` -> `"Search workouts or exercises…"`, `"BEST LIFTS"` -> `"BEST EXERCISES"`
  - `app/history/PosterStudioScreen.tsx`: `"5 LIFTS LOGGED"` -> `"5 EXERCISES LOGGED"`
  - `app/workout/LiftMenuSheet.tsx` & `app/import/NotesImportSheet.tsx`: replace `"Rename lift"`, `"Remove Lift"`, `"N lifts"` with `"exercise"` phrasing.
  - **Verification:** `rg -i "\blifts?\b" app/ src/` excluding internal type identifiers (`ProgramLift`, `lifts: ProgramLift[]`, domain progression keys).

### Step 2.4 — `B4`: Horizontal Chip Scroll Edge Fade & Snap (`app/programs/SplitSimulatorScreen.tsx`)
- **Fix:** Wrap preset selector & day-selector horizontal `ScrollView`s with:
  - `snapToAlignment="start"`, `decelerationRate="fast"`, partial peek padding (`paddingEnd: spacing.xl`), plus subtle left/right `LinearGradient` (from `palette.ground` transparent -> `ground`) edge fades so cropped chips clearly signal horizontal scrollability without hard mid-character cuts.

### Step 2.5 — `B5` & `B7`: Sculpted Anatomy Callout Clamping & True Red/Green Legend (`src/kit/SculptedAnatomyStage.tsx`)
- **Fix (`B5`):** Clamp both the elbow callout horizontal connector `lineEndX` and the floating callout badge container inside `stageSize.width - spacing.xl` (`24 dp` right margin clearance). Dynamically flip leader lines left when a region sits in the right half (`x > stageSize.width * 0.52`) so `"0 sets / Fresh today"` never exits the right edge on `320 dp` or `390 dp` phones.
- **Fix (`B7`):** Update both `SculptedAnatomyStage` (`Train`) and `HistoryScreen` (`Stats`) heat-map legends to render filled swatches using `palette.muscleLoaded` (`#E44A52` crimson red + `"Loaded"` label/icon) and `palette.muscleFresh` (`#668773` sage green + `"Fresh"` label/icon) matching `assets/anatomy/{front,back}_{dark,light}.png` pixel fills (`R10`).

### Step 2.6 — `B6`: Poster Studio Typed Export Error + Recovery Actions (`app/history/PosterStudioScreen.tsx`)
- **Fix:**
  - Before `MediaLibrary.saveToLibraryAsync`, explicitly check `MediaLibrary.getPermissionsAsync()` -> `requestPermissionsAsync()`.
  - Map failure states cleanly to an inline status banner with actionable recovery buttons:
    1. **Permission Denied:** `"Photo library permission was denied. Allow photo access in Settings, or share directly."` + `<Press>` `"Allow photo access"` (`Linking.openSettings()`) + `<Press>` `"Share instead"` (`Sharing.shareAsync`).
    2. **Storage / Capture Error:** `"Could not write poster image to storage."` + retry & `"Share instead"`.
    3. **Web / Unsupported Target:** `"Direct library saving isn't supported here — download or share below."` + web PNG download / share trigger.

### Step 2.7 — `B8`: Single-Source Weekly Volume Targets (`src/domain/program/`, `src/domain/splitSimulator/`, `app/history/HistoryScreen.tsx`)
- **Fix:**
  1. Export a pure function `deriveEffectiveWeeklyTargets({ program, preset, excludedMuscles, customExercises })` in `src/domain/fatigue/index.ts` (or `src/domain/program/index.ts`):
     - For each canonical muscle `m`:
       - If `excludedMuscles.includes(m)`, mark target `0` with `isExcluded: true` (`"Skipped (by choice)"` badge, NEVER `"on target"`).
       - Else compute `planned = deriveProgramTargets(program, customExercises)[m]` and `mev = getVolumeLandmarksForPreset(preset)[m].mev`.
       - Set `effectiveTarget = Math.max(planned, mev)` (`>= 4` sets minimum even if a program temporarily skips that muscle).
  2. Consume `deriveEffectiveWeeklyTargets` identically in **`HistoryScreen` (Stats tab)** and **`SplitSimulatorScreen` (Split Balance)** (`B8` unit test asserting `Glutes`, `Calves`, and `Core` never show `0 / 0 target` or green when `0` sets were done unless explicitly skipped).

### Step 2.8 — `B9`: Quiet Text-Link Destructive `"Discard Workout"` (`app/workout/FinishWorkoutChainSheet.tsx`)
- **Fix:** Remove the full-width 54 dp pill outline styling around `"Discard Workout"`. Replace it with a quiet, centered destructive text link (`palette.danger`, `48 dp` tap hitbox via padding, `marginTop: spacing.xl` = `24 dp` clear gap below `"Save & Review Workout"`), preserving the `"Discard ${loggedSetsCount} sets? This cannot be undone."` confirmation dialog whenever `loggedSetsCount > 0`.

### Step 2.9 — `B10`: Complete Physics Motion Upgrade + Radial GPU `ThemeWipeOverlay`
- **Authentic Radial GPU Theme Wipe (`src/kit/ThemeWipeOverlay.tsx` + `src/theme/ThemeProvider.tsx`):**
  - Upgrade `ThemeWipeOverlay` from a translucent `surfaceSubtle` fade into an unmistakable GPU **Circular Iris Reveal**:
    1. Keep a Skia `<Canvas>` (with Reanimated shared `radius`, `originX`, `originY`) drawing the expanding circular aperture/curtain between the outgoing theme ground/tint & incoming surface gradient + soft glowing chromatic border ring (`1.5 dp` rim using `RuntimeEffect` iris gradient shader + `triNoise` dither), synchronized cleanly so the flip feels like physical daylight washing over carbon (or obsidian ink flooding across paper) over `MOTION.durationMs.slow` (`380 ms`, eased cubic, reduced to instant fade under `useReducedMotion()`).
    2. Anchor `originX, originY` dynamically to the **tap coordinates** of the user's Onboarding/Settings/Poster theme pill (`measureInWindow` or gesture `absoluteX, absoluteY`) so the wipe literally radiates out from the user's thumb!
- **App-Wide Motion Integration Matrix (`HAKI_Motion_Kit` Tasks 1–5 + Phase 2):**

| Surface / File | Motion Primitives Applied | Visual & Tactile Result |
|---|---|---|
| **Global Buttons & Cards** (`TactileButton.tsx`, `TrainScreen.tsx`, `ProgramsScreen.tsx`, `SettingsVaultScreen.tsx`, `OnboardingScreen.tsx`) | `<Press depth={...} tilt>` + `haptic.light()` / `medium()` | Volume-preserving squash + 3D perspective corner tilt on every button & card. |
| **Segmented Switches & RIR** (`SlidingTrackSelector.tsx`, `EffortlessLoggerStage.tsx`, `OnboardingScreen.tsx`, `SettingsVaultScreen.tsx`, `PosterStudioScreen.tsx`, `HistoryScreen.tsx`) | `<Rail>` (single-label `interpolateColor`, smear stretch, edge rubber-band, projected snap) | Zero double-text ghosting (`A7`), smooth liquid capsule slide, haptic detent mid-drag. |
| **Numbers & Clocks** (`EffortlessLoggerStage.tsx`, `TrainScreen.tsx`, `HistoryScreen.tsx`, `WorkoutDetailScreen.tsx`, `BodyTrendScreen.tsx`, `SplitSimulatorScreen.tsx`) | `<RollingNumber>` + `useRestTimer` | Directional rolling digits for Weight, Reps, Set number, Rest `MM:SS`, Streak, and Load totals. |
| **Weight, Reps & Body Weight Steppers** (`EffortlessLoggerStage.tsx`, `WeighInSheet.tsx`) | `<Press>` + `useHoldRepeat` (`400 -> 120 -> 60 ms`) + `units.stepLoad` | Smooth thumb-held acceleration that halts cleanly at `min`/`max` with boundary tick (`T10`). |
| **Onboarding Step Flow** (`OnboardingScreen.tsx`) | Spring-driven horizontal step translation + staggered `FadeInDown` cards | Replaces plain step fade (`B10`) with physical lateral step momentum + empty-to-filled radio dot spring (`B2`). |
| **Editorial Sheets** (`EditorialSheet.tsx`) | Gesture pan drag + rubber-band resistance above top stop + underlying screen subtle `0.97` depth recess | Tactile modal drawer physics across all sheets (`LiftMenu`, `Queue`, `WeighIn`, `Finish`, `Adjust`). |

---

## 6. Phase 3 — Group C Verification & Edge-Case Closure

Do NOT assume any item from `docs/blueprint/HAKI_UIUX_FIX_LIST.md` not shown in the short recording already passed. Verify and patch every item below explicitly:

| Ref | Item & File(s) to Inspect | Exact Check & Concrete Fix if Failing |
|---|---|---|
| **B2** | Calendar blank leading cells (`app/history/HistoryScreen.tsx`) | Verify blank prefix cells (before Dec 1) render plain `<View>` spacers with zero `borderWidth` / `borderColor` / focus ring (non-pressable). |
| **B3** | History Timeline Week `"Share Week"` overlap (`app/history/HistoryScreen.tsx`) | Ensure Row 1 holds `[Week Title + Share Week]` and Row 2 holds `[Sessions · Load · PRs]`, tested cleanly at `200%` font scale. |
| **B4** | Mini-player / Resume bar bottom clearance (`src/kit/useBottomOverlayHeight.ts`, `TrainScreen.tsx`, `HistoryScreen.tsx`) | Confirm `useBottomOverlayHeight()` includes tab bar + active Resume strip height and is wired into **every** scrollable screen's `contentContainerStyle.paddingBottom` (verify Train `+ Empty Workout` and Stats bottom heatmap). |
| **B5** | Logger coaching vs target line parity (`src/domain/progression/`, `EffortlessLoggerStage.tsx`) | Assert one progression prescription object drives both coaching hint (`"Aim for X reps"`) and target badge (`"Target: W × X"`), covered by Vitest test. |
| **B7** | Pluralization (`src/domain/formatters/`, `app/**`) | Search `\d+\s+(sessions|sets|exercises|workouts|days)` and replace raw `'sessions'` strings with `plural(n, 'session')` / `plural(n, 'set')`. |
| **B9** | Logger bottom strip background (`app/workout/ActiveWorkoutScreen.tsx`) | Verify `lane3` (`Log Set` action bar) background extends cleanly all the way down through `insets.bottom` (no exposed beige/ground strip under action bar). |
| **B10** | Poster Studio 12-exercise Story overflow (`app/history/PosterStudioScreen.tsx`) | Enforce fixed slot layout on `4:5` and `9:16` posters: clamp rendered exercise list to max `N` rows (e.g. `6` on `4:5`, `8` on `9:16`) + `"+K more exercises"` summary footer; lock `ArchivalPixelSeal` strictly inside footer slot with `0` row overlap. |
| **B11** | Progression style truncation (`app/workout/LiftMenuSheet.tsx`) | Ensure segmented options use short non-truncating copy (`"Top set"`, `"Double"`, etc.) or 2×2 `<Rail>`/`<Press>` grid, tested at `130%` font scale. |
| **N1** | Onboarding `"Building your plan"` timeout & back behavior (`app/onboarding/OnboardingScreen.tsx`) | Verify `15 s` timeout transitions cleanly into an error state with `"Retry"` and `"Choose a different plan"` actions; Android hardware back disabled during active calibration build. |
| **N5** | Exercise Menu sheet-in-sheet (`app/workout/LiftMenuSheet.tsx`) | Ensure Actions / Plates / History / Queue live as tabs inside ONE single `EditorialSheet` (no stacked modal inside modal); tapping an exercise in `Queue` focuses it and dismisses the sheet. |
| **N6/N7** | Onboarding back-stack & import return (`app/onboarding/OnboardingScreen.tsx`, `app/navigation/AppNavigator.tsx`) | Completion must execute `navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] })` so hardware back exits/stays at root instead of returning to Onboarding/Loader. Step 2 back preserves Step 1 selections; Notes/CSV import returns cleanly to Step 2 with summary. |
| **N8** | Split Balance unsaved-changes prompt (`app/programs/SplitSimulatorScreen.tsx`) | Disable `"Save Plan"` until `isDirty === true`; intercept header Back and Android `BackHandler` when dirty with `"Save / Discard / Keep Editing"`; show consistent `ToastSnackbar` on Save. |
| **T2** | Log Set double-tap guard (`app/workout/ActiveWorkoutScreen.tsx`) | Enforce idempotency by `setId` + `600 ms` debounce lock (`test` firing two rapid taps logs 1 set). |
| **T9** | Dirty sheet accidental dismissal (`WeighInSheet.tsx`, `FinishWorkoutChainSheet.tsx`, `SettingsVaultScreen.tsx`, `EditorialSheet.tsx`) | Pass `dismissBlocked={isDirty}` / `onAttemptDismiss` prompt (`"Discard unsaved changes?"`) whenever user altered weight/notes/passphrase before dismissing sheet. |
| **T15** | Keyboard handling (`FinishWorkoutChainSheet.tsx`, `SettingsVaultScreen.tsx`, `NotesImportSheet.tsx`, `ActiveWorkoutScreen.tsx`) | Ensure `keyboardShouldPersistTaps="handled"`, `keyboardDismissMode="on-drag"`, `KeyboardAvoidingView` / `react-native-keyboard-controller` keeping primary Save CTA visible above open IME. |

---

## 7. Phase 4 — Verification Gates & Device Acceptance Matrix

Every phase must pass **all static, unit, integration, motion, and device checks** before marking done:

### 7.1 Automated Verification Commands (Windows PowerShell)
```powershell
# 1. TypeScript + ESLint + Full Vitest (with CI CPU-safe flags) + Jest UI Tests
$env:CI="true"; npm.cmd run verify

# 2. Targeted Logger, Domain Targets & Toast Anchor Tests
npx.cmd vitest run tests/domain/loggerTransitions.test.ts tests/domain/weeklyTargetsParity.test.ts
npx.cmd jest tests/ui/ActiveWorkoutLogger.test.tsx tests/ui/ThemeAndTypography.test.tsx

# 3. Motion Kit Static Gate (via Git Bash / WSL running scripts/verify-motion.sh on src/ + app/)
bash scripts/verify-motion.sh

# 4. Vocabulary Gate (zero user-facing "lift/lifts" regressions)
rg -n -i "\blifts?\b" app/ src/kit/ src/motion/

# 5. Bundle & Android Release Verification
npx.cmd expo export --platform android --clear
```

### 7.2 Real-Device Visual & Interaction QA Checklist
Confirm via fresh APK (`gh workflow run android-release-apk.yml` -> download artifact) tested on **320 dp & 390 dp** widths, **Daylight Paper & Dark Carbon**, **130% font scale**, with a **5–10 s screen recording**:
1. **Logger (`A1–A5`, `T2`, `Queue Peek`):**
   - Log a set -> Toast `"Leg Press · Set 2 logged · Undo"` sits cleanly above the Log Set bar (`A1`), RIR rail stays 100% visible, title does not jump/clip (`A3`), Set pills & CTA stay in lockstep (`A4`).
   - Rest timer pill (`A5`) keeps `+30s` and `×` neatly inset inside the `48 dp` rounded pill.
   - Logging final set stays on current exercise with inline `"Next exercise →"` button (`A2`); switching exercises via Queue Peek Strip immediately hides prior Undo toast.
2. **Physics Motion (`B10`, `A7`):**
   - Pressing `<Press>` shows squash + 3D tilt; `<Rail>` thumb stretches softly with velocity, color-interpolates text cleanly with zero ghosting (`A7`), and rubber-bands at ends.
   - Steppers roll cleanly with `RollingNumber` + accelerate smoothly on press-and-hold without overshooting min/max.
   - Toggling `'Daylight Paper' | 'Dark Carbon'` plays a continuous GPU circular iris reveal radiating from the tap point rather than a 1-frame snap.
3. **Consistency (`B1–B9` + Group C):**
   - Light first theme ordering everywhere, zero truncation in Poster (`B1`, `A6`) or Exercise Menu (`B11`).
   - History Stats matches Split Balance weekly targets (`B8`, no `0 / 0 target` green), anatomy legend uses matching red/green swatches (`B7`), Train callout stays inside `24 dp` right margin (`B5`), Finish sheet Discard is a small red text link `24 dp` below Save (`B9`).
   - Poster export handles denied photo permission gracefully (`Allow photo access` + `Share instead`) (`B6`) and `12`-exercise posters show zero overlap (`C: B10`).

---

## 8. Fresh-Agent Execution Note

Execute **Phase 0 -> Phase 1 -> Phase 2 -> Phase 3 -> Phase 4** strictly in order using `AGENTS.md`, `.agents/rules/logger-and-ui-invariants.md`, `.agents/skills/haki-motion-craft/SKILL.md`, `docs/blueprint/HAKI_IMPLEMENTATION_PLAN_V2.md`, `docs/blueprint/HAKI_REMAINING_FIXES_V2.md`, `docs/blueprint/HAKI_UIUX_FIX_LIST.md`, and `docs/blueprint/motion-kit/`. Do not start Phase 1 until `src/motion/*` compiles cleanly against `eslint.config.mjs` (Reanimated 4 `scheduleOnRN`, zero `.toFixed()`/inline units outside formatters, full `testID`/a11y forwarding). Run `CI=true npm.cmd run verify` and `bash scripts/verify-motion.sh` after each Phase.
