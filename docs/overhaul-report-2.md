# HAKI UI Overhaul Report (`docs/overhaul-report-2.md`)

**Branch:** `feat/mobile-overhaul`  
**Baseline Tag:** `pre-identity-reset` (`607ebb9`)  
**Design Identity:** Locked **Instrument** (`#000000` OLED Dark + `#F6F6F4` Warm Paper Light, `Archivo` + `Instrument Sans` + `JetBrains Mono`)

---

## Executive Summary
HAKI's presentation layer across all core screens, navigation shell, overlays, and workout logging workflows has been rebuilt on the unified `src/ui/` design system (`Surface`, `ListRow`, `SegmentedControl`, `Switch`, `Button`, `Sheet`, `Dialog`, `ChartFrame`, `EmptyState`, `RootHeader`, `PushHeader`). Zero workout schemas, persistence mechanisms, or calculation formulas were modified.

---

## Key Screen & System Upgrades

1. **Unified App Shell & Hardware Notch Safety (`src/App.jsx`, `src/ui/Screen.jsx`, `src/tokens.css`):**
   - Added `android:windowLayoutInDisplayCutoutMode="shortEdges"` to Android styles and unified `--safe-top/bottom`, `--screen-px`, `--header-root-h`, and `--header-sub-h`.
   - Fixed `<RootHeader>` and `<PushHeader>` geometry so titles, gutters, and avatars stay pixel-locked across `Today`, `Train`, `History`, `Body`, `Split`, and `Settings`.
   - Moved `<PushHeader>` and sub-tab `SegmentedControl` strips outside internal `.scroll-area` viewports so scrolling content never slices under headers.
   - Removed the orange underline indicator inside the bottom dock for 95% monochrome restraint.

2. **Active Workout Logger v2 (`src/screens/WorkoutScreen.jsx`, `src/components/workout/ActiveThumbDeck.jsx`):**
   - Replaced the isolated single-exercise flashcard stage + permanent bottom deck with a **continuous scrollable logbook of `Surface` Exercise Cards** matching `Today` and `History`.
   - Added 5-column aligned inline set rows (`Set` · `Prev` · tappable `kg`/`lb` cell · tappable `Reps` cell · 1-tap `✓` complete button), preserving `SwipeableSetRow`, supersets, progression hints, and `SetOptionsSheet`.
   - Made the `3×4` hardware keypad **on-demand** (slides up only when tapping a load/reps cell or hitting an empty guard, auto-scrolls the tapped row into view, integrates with `backStack`) and shows a slim bottom floating Rest / Undo bar when active.
   - Added an explicit top-right **`Finish · done/total`** pill button and 5-minute snapping `-5/+5` duration controls in the Finish sheet.

3. **Full Screen & Modal Migration (`src/screens/*.jsx`, `src/components/*.jsx`):**
   - Rebuilt `TodayScreen`, `BodyScreen` (added Weight / Measurements / tappable Muscle map tabs, unclipped `RollingNumber`, simplified `Log Weigh-In` sheet), `HistoryScreen` (Workouts / Calendar / monochrome Stats + read-only workout detail sheet with inline Edit Sets toggle), `SplitScreen` (Schedule / Routines + presets/routine editor sheets), `SettingsScreen` (grouped sections, `Switch` controls, build stamp, `Dialog` reset confirmation), `WorkoutSummaryModal`, `ShareCardModal` (`SegmentedControl` `{id}`/`{value}` fix, hi-res `2x` canvas + bundled `Instrument Sans`), `WelcomeSetupModal`, `ProfileModal`, `ExercisePickerModal`, `LiftProgressionSheet`, `PlateCalculatorSheet`, `SetOptionsSheet`, and `SessionQueueSheet`.
   - Pruned dead unreferenced legacy components (`BottomSheet.jsx`, `ElasticSlider.jsx`, `GymKeypadSheet.jsx`, `SetListSheet.jsx`, `States.jsx`).
   - Updated `npm run ui:check` to enforce `scripts/ui-consistency.mjs --strict-all`: **63/63 source files pass with 0 errors and 0 legacy files remaining**.
