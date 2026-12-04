# HAKI Technical Audit Report (AUDIT.md)

Produced: 2026-11-14
Product Name: **HAKI** (Strictly and exclusively)
Architecture: Hybrid Native Android (Capacitor 8 + Kotlin Native Bridge + React 18 / Vite 8 frontend)

---

## 1. System Architecture & Topology

HAKI is architected around five primary top-level navigation destinations:
1. **Today** (`src/screens/TodayScreen.jsx`): Daily overview, week strip, calories/macros remaining, scheduled workout banner, quick food shortcuts, bodyweight check-in, missed-workout recovery.
2. **Gym** (`src/screens/GymScreen.jsx`): Real-time active set logging, prefilled previous performance, 56dp+ steppers, RIR cycle selector, timestamp-based rest timer, exercise swapping, set options.
3. **Nutrition** (`src/screens/NutritionScreen.jsx`): Daily food diary, live food database search, serving multiplier preview, custom food calculation (4P+4C+9F), 5-second deletion rollback.
4. **Progress** (`src/screens/ProgressScreen.jsx`): 7-day rolling weight trend, Epley e1RM analysis, deduplicated weekly muscle group volume, PR history, observed expenditure vs formula TDEE (Mifflin-St Jeor), period-over-period comparison.
5. **Profile** (`src/screens/ProfileScreen.jsx`): Personalisation settings (experience levels: novice, intermediate, advanced; equipment tier; dietary pattern; targets; unit toggle), offline Vault export/import, haptics mute, local data management.

### App Shell & Overlays (`src/App.jsx`)
- **Concurrent Mounting:** All five destination screens are mounted concurrently (`activeTab === 'xyz' ? 'block' : 'hidden'`). This completely eliminates screen unmounting, preventing state destruction, draft loss, or input reset during navigation.
- **Active Workout Mini-Bar (`src/components/ActiveWorkoutMiniBar.jsx`):** Floats above the docked bottom nav whenever a workout is in progress and the user navigates outside the Gym destination. Provides 1-tap return to the active gym session without loss of elapsed time or set drafts.
- **Universal Undo Toast (`src/components/UndoToast.jsx`):** 5-second non-blocking snackbar manager for all destructive actions (set deletions, food removals, weight log deletes).
- **Onboarding Wizard (`src/components/OnboardingFlow.jsx`):** 8-step resumable onboarding wizard with draft persistence in `haki_onboarding_draft`.

---

## 2. Complete File Map

```
Haki/
├── src/
│   ├── App.jsx                       # Main application shell & concurrent destination router
│   ├── main.jsx                      # Vite React entry point
│   ├── index.css                     # Global reset, typography, touch targets, safe area insets
│   ├── components/
│   │   ├── ActiveWorkoutMiniBar.jsx  # Global active workout bar (persists across 4 tabs)
│   │   ├── BottomNav.jsx             # Fixed edge-to-edge docked tab bar
│   │   ├── UndoToast.jsx             # 5-second generalized Undo snackbar
│   │   ├── OnboardingFlow.jsx        # 8-step calm & resumable onboarding wizard
│   │   ├── SettingsSheet.jsx         # Today screen settings & preferences sheet
│   │   ├── MissedWorkoutRecoverySheet.jsx # 2-tap missed workout recovery sheet
│   │   ├── ExerciseSwapSheet.jsx     # Active gym exercise replacement sheet
│   │   ├── SetOptionsSheet.jsx       # Set type toggle (warmup vs normal) and deletion sheet
│   │   └── FoodDetailSheet.jsx       # Nutrition serving multiplier & logging sheet
│   ├── core/
│   │   ├── data/
│   │   │   ├── models.js             # Core data factories, schemas & moving average algorithm
│   │   │   ├── durableStore.js       # Multi-tier local persistence (IndexedDB, Preferences, Disk)
│   │   │   ├── draftStore.js         # Crash-proof in-memory & durable workout draft manager
│   │   │   ├── todayService.js       # Central singleton service for today, nutrition, & split
│   │   │   ├── workoutLoggerEngine.js# Active workout logging engine, sets, timers, undo
│   │   │   ├── prefillEngine.js      # Automatic set prefill from previous performance
│   │   │   ├── recoveryEngine.js     # 4 missed-workout recovery strategies & 24h changelog
│   │   │   ├── progressEngine.js     # e1RM, PR detection, muscle volume, observed TDEE
│   │   │   ├── vaultManager.js       # Offline backup export/import with atomic safety snapshot
│   │   │   └── undoManager.js        # Universal 5-second undo dispatcher
│   │   └── native/
│   │       ├── capacitorBridge.js    # Capacitor native bridge (status bar, insets, haptics, LIFO)
│   │       └── restTimerEngine.js    # Timestamp-derived background-resilient rest timer
│   └── screens/
│       ├── TodayScreen.jsx           # Destination 1: Daily Overview & Week Strip
│       ├── GymScreen.jsx             # Destination 2: Active Workout Logger
│       ├── NutritionScreen.jsx       # Destination 3: Food Diary & Search
│       ├── ProgressScreen.jsx        # Destination 4: Analytics, Trends & Muscle Volume
│       └── ProfileScreen.jsx         # Destination 5: Personalisation, Targets & Vault
├── android/                          # Native Android Capacitor wrapper project
│   └── app/src/main/
│       ├── AndroidManifest.xml       # Target SDK 35, predictive back, WAKE_LOCK, POST_NOTIFICATIONS
│       ├── java/com/mysticai/haki/MainActivity.java # Edge-to-edge window insets
│       └── res/values/
│           ├── strings.xml           # Strictly "HAKI" app name
│           ├── styles.xml            # AppTheme.NoActionBar obsidian window theme
│           └── colors.xml            # Obsidian #0B0B0E palette
├── tests/                            # Comprehensive Node.js verification suites
├── package.json                      # HAKI package manifest
└── capacitor.config.json             # Capacitor configuration (appId: com.mysticai.haki)
```

---

## 3. State Management & Data Flow Architecture

- **Pattern:** Decoupled Pub/Sub Singleton services.
- **Reactivity:** Components subscribe to engine updates via `engine.subscribe(callback)` on `useEffect` mount and unregister on unmount, completely preventing memory leaks.
- **Local-First Zero Cloud:** No remote database, no tracking telemetry, no cloud sync requirements. 100% of data is stored locally on the device.

---

## 4. Persistence Keys and Storage Schema

| Storage Key / Store | Entity Type | Schema Details |
| :--- | :--- | :--- |
| `haki_user_profile` | Key-Value Object | `{ id, name, goal, experience, unitPreference, currentWeightKg, targetWeightKg, calorieTarget, proteinTargetGrams, equipmentTier, dietaryPattern, trainingDaysPerWeek, catchupPreference, restDays, schemaVersion: 1 }` |
| `collection_food_logs` | IndexedDB / Array | `[{ id, name, mealType, dateKey, calories, proteinGrams, carbsGrams, fatGrams, servingMultiplier, timestamp }]` |
| `collection_weight_entries` | IndexedDB / Array | `[{ dateKey, weightKg, unit, movingAverageKg, timestamp }]` |
| `collection_scheduled_workouts`| IndexedDB / Array | `[{ id, dateKey, templateId, name, status, isRestDay, exercises: [{ id, name, defaultSets, defaultWeightKg, defaultReps, targetRir }] }]` |
| `haki_staple_foods` | Key-Value Array | `[{ id, name, servingUnit, servingGrams, calories, proteinGrams, carbsGrams, fatGrams, isStaple }]` |
| `haki_workout_draft` | Key-Value Object | `{ id, templateId, startTime, activeExerciseIndex, activeSetIndex, exercises: [...], isCompleted: false }` |
| `haki_onboarding_draft`| Key-Value Object | `{ step, answers: { name, unitPreference, goal, experience, ... } }` |
| `haki_schedule_changelog` | Key-Value Array | `[{ id, strategy, timestamp, previousSchedule, appliedSchedule }]` (24-hour rollback life) |
| `haki_pre_import_snapshot` | Key-Value Object | Full vault snapshot captured automatically immediately before executing any vault import |

---

## 5. Mathematical Calculations & Invariant Guarantees

1. **Epley Estimated 1-Rep Max (e1RM):**
   $$\text{e1RM} = \begin{cases} 0 & \text{if } w \le 0 \text{ or } r \le 0 \\ w & \text{if } r = 1 \\ w \times (1 + \min(r, 15) / 30) & \text{if } r > 1 \end{cases}$$
   *Rule:* Warm-up sets (`isWarmup: true`) are strictly excluded from all e1RM and PR computations.

2. **Working Volume:**
   $$\text{Volume} = \sum_{s \in \text{Sets}, \neg s.\text{isWarmup}} (s.\text{weightKg} \times s.\text{reps})$$

3. **7-Day Moving Average (EWMA):**
   Two-pointer sliding window over sorted ascending date records. For each entry on day $T$, moving average is computed over all entries where $\text{Day} \ge T - 6$. Complexity: $O(n)$ time, $O(1)$ auxiliary space.

4. **Calorie Macro Equivalence:**
   $$\text{Calories} = 4 \times \text{Protein} + 4 \times \text{Carbs} + 9 \times \text{Fat}$$
   Calculated automatically when custom foods are entered without an explicit calorie count.

5. **Mifflin-St Jeor Energy Balance:**
   $$\text{BMR} = 10 \times \text{wt(kg)} + 6.25 \times \text{ht(cm)} - 5 \times \text{age} + (s == \text{'female'} ? -161 : 5)$$
   $$\text{TDEE}_{\text{formula}} = \text{BMR} \times 1.45$$
   $$\text{TDEE}_{\text{observed}} = \text{Avg Intake} - \left(\frac{\Delta \text{TrendWeightKg} \times 7700}{\text{daysElapsed}}\right) \quad (\text{min } 7\text{ days weight} + 3\text{ days food})$$

6. **Canonical Storage:**
   All weights stored strictly as **kilograms**, heights as **centimetres**, energies as **kilocalories**. Imperial conversions ($1\text{ lb} \approx 0.453592\text{ kg}$) are applied on read for presentation only.

7. **2-Session Double Progression Rule:**
   Progression counter advances from 0 to 1 when a session hits top of rep range within target RIR. Second consecutive qualifying session triggers `INCREASE_LOAD` ($+2.5\text{ kg}$) and resets counter.

---

## 6. Native Android Capabilities & Plugins

- **Platform:** Capacitor 8.1.x
- **11 Installed Plugins:**
  1. `@capacitor/app`: Lifecycle events (`appStateChange`), back-button dispatch.
  2. `@capacitor/status-bar`: Obsidian edge-to-edge status bar styling.
  3. `@capacitor/splash-screen`: Instant obsidian splash screen fade.
  4. `@capacitor/keyboard`: IME virtual keyboard awareness and layout adjusting.
  5. `@capacitor/haptics`: System haptic feedback suite (`hapticLight`, `hapticMedium`, `hapticSuccess`, `hapticError`).
  6. `@capacitor/local-notifications`: High-importance background rest timer & reminder channels.
  7. `@capacitor/share`: Native Android share dialog for vault backups.
  8. `@capacitor/preferences`: Fast key-value persistence.
  9. `@capacitor-community/keep-awake`: Screen wake-lock during active gym sessions.
  10. `@capacitor-community/sqlite`: Direct native SQLite bridge.
  11. `@capacitor/filesystem`: File export and import bridge.

---

## 7. Features Not Visible in Basic Screenshots

1. **Active Workout Crash Recovery:** If the device loses power or the OS terminates the app during set 3 of an exercise, reopening the app immediately rehydrates the exact set, weight, reps, and elapsed duration.
2. **24-Hour Missed Workout Undo:** Recovering missed workouts via `slide` or `spread` logs the mutation to `ScheduleChangeLog`. Users have 24 hours to rollback their calendar split.
3. **5-Second Universal Undo:** Instant rollback for accidental deletions of sets, foods, or bodyweight entries.
4. **Fractional Compound Volume Deduplication:** Compound exercises attribute 1.0 sets to primary muscles (e.g., Chest on Bench Press) and 0.5 sets to secondary muscles (e.g., Triceps), avoiding double-counting without keyword substring collisions.
5. **Background-Safe Timestamp Rest Timer:** Rest timer records target end time ($T_{\text{target}} = \text{now} + \Delta t$) rather than ticking setInterval, remaining 100% accurate across lock screens and backgrounding.
6. **Pre-Import Safety Snapshot:** Before restoring a backup JSON, the entire local database is snapshotted to `haki_pre_import_snapshot` for instantaneous rollback if the import is canceled or fails.
7. **Hardware Predictive Back Gesture LIFO Stack:** Dismisses sheets and dialogs in exact reverse order of opening before falling back to tab navigation.

---

## 8. Current UI State vs New Foundation Design System

The app's existing UI is functional and obsidian-themed (`#0B0B0E`), but requires rigorous alignment with the new **Shared Foundation** minimalist specification:
- **Colour Tokens:** Must migrate from hardcoded hex strings to CSS variables:
  - `--bg`: `#0F1411` (forest charcoal)
  - `--surface-1`: `#161C18`
  - `--surface-2`: `#1E2621`
  - `--line`: `#2A332D`
  - `--text-1`: `#ECE9E1` (warm stone)
  - `--text-2`: `#A9ADA3`
  - `--text-3`: `#7A8077`
  - `--accent`: `#5E7A4F` (deep moss)
  - `--accent-soft`: `#9DB38C` (muted sage)
  - `--earth`: `#B07A4F` (clay)
  - `--ochre`: `#C9A04E`
  - `--terracotta`: `#C0634A`
- **Card Hierarchy:** Eliminate all nested cards ("a card inside a card is a bug"). At most one grouped `surface-1` panel per section on the `--bg` canvas.
- **Depth:** Strictly remove all box-shadows, glow filters, and multi-color gradients.
- **Typography:** Tabular numerals on every number, 40–56 weight 600 for hero statistics, sentence-case labels (500 weight, no all-caps tracking).
- **Shapes & Touch:** Radii 8 for controls, 14 for surfaces. Minimum 48dp touch targets (56dp+ for steppers).

