# HAKI — Program Integration Recon (Phase 0)

Generated against commit `a03ff46` prior to implementing the 3-day Full Body program.

## 1. Tech Stack & Architecture
- **Framework / Language:** React `19.3.1` with plain JavaScript (`.jsx` / `.js`, ES modules, no TypeScript).
- **Build Tool / Capacitor:** Vite `8.3.6` (`vite.config.js`), Tailwind CSS `3.4.17` (`src/tokens.css`, `src/index.css`), Motion (`motion/react` `14.14.0`), Lucide icons (`lucide-react`), and Capacitor `8.6.3` for Android native packaging.
- **Router:** State-driven screen switching inside `src/App.jsx` (`ROOT_TAB_ORDER = ['today', 'workout', 'history']` + push screens `['body', 'split', 'settings']`) backed by an in-app navigation stack (`screenHistoryRef`) and modal LIFO `backStack` (`src/data/backStack.js`).
- **State Management:** Singleton observable store `HakiStore` (`src/data/store.js`) using listener subscriptions (`store.subscribe`). No Redux or Zustand.
- **Offline / Service Worker:** `public/sw.js` (`CACHE_NAME = 'haki-app-cache-v5'`) precaches fonts, icons, manifest, and app shell with cache-first + offline navigation fallback.

## 2. Storage Engine, Schema & Migrations Today
- **Storage Engine (`src/data/store.js`):** Primary persistence in IndexedDB (`haki_personal_v2` database, `state` store), synchronously mirrored to `localStorage` and Capacitor `Preferences` (`< 400 KB`), plus an internal `Map` fallback for headless Node unit tests.
- **Persisted Keys:**
  - `haki_v2_vault` — `{ version: 2, theme, activeProfileId, profiles: [...], updatedAt }`
  - `haki_v2_active_draft` — `{ byProfile: { [profileId]: activeSessionDraft } }`
  - `haki_preferences` & `haki_theme` — theme mirror read at boot (`index.html`, `MainActivity.java`)
- **Migrations Today:** `_migrateLegacyIfPresent()` handles legacy v1 `haki_user_profile` imports when `haki_v2_vault` is empty. Individual fields normalize on load inside `HakiStore.init()` (`version: 2`, per-profile normalization). There is currently no `schemaVersion >= 3` or idempotent split/program migration hook.

## 3. Existing Data Models (`src/data/store.js`, `templates.js`, `exercises.js`)
- **Split (`profile.split`):**
  ```js
  {
    id: 'science_5day' | 'custom' | ...,
    name: '5-Day Hypertrophy',
    description: '...',
    days: {
      // JS Date.getDay() indices: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
      1: { name: 'Chest & Back A', isRest: false, exercises: [...] },
      ...
    }
  }
  ```
- **Lift-in-day (`split.days[dow].exercises[]`):**
  `{ id, name, muscle, sets, reps, rest }` (plus optional `cue`, `supersetGroup`, etc. preserved when edited).
- **Saved Routine (`profile.routines[]`):**
  `{ id, name, exercises: [{ id, exerciseId, name, muscle, primaryMuscle, secondaryMuscle, equipment, bilateralDumbbell, bodyweight, sets, reps, repRange, rest, restSeconds, cue, supersetGroup }], createdAt }`
- **Workout Session (`profile.workouts[]` & `activeSession` draft):**
  - Completed: `{ id, name, dateKey: 'YYYY-MM-DD', startTime, endTime, durationMinutes, durationSeconds, notes, isCompleted: true, hasPR, exercises: [...] }`
  - Active Draft (`_draftsByProfile[profileId]`): adds `startedAtMs`, `isPaused`, `pausedAtMs`, `totalPausedMs`, `activeExerciseIndex`, `isFreestyle`.
- **Set (`exercise.sets[]`):**
  `{ id, setNumber, setType: 'working' | 'warmup' | 'dropset' | 'failure', weightKg, reps, rir, effortSelected, note, isCompleted, isPR, isFirstRecord }`
  *(Note: `normalizeWorkoutRecord` currently coerces missing `weightKg` to `0`, and `edit` UI / analytics need safe handling for null/unweighted entries.)*
- **Exercise Library Entry (`src/data/exercises.js` `EXERCISE_CATALOG` + `profile.customExercises`):**
  `{ id, legacyIds, name, primaryMuscle, secondaryMuscle, movementPattern, equipment, swapGroup, sets, reps, rest, cue, bodyweight?, bilateralDumbbell?, isCustom? }`
  - Verified against all 21 lifts in the 3-day Full Body program: **all 15 distinct exercise IDs already exist verbatim in `EXERCISE_CATALOG`**, except `'45° Leg Press'` (`id: 'leg_press'`) needs to be renamed to `'Leg Press'` with `'45° Leg Press'` kept as a search/lookup alias (`legacyNames`).
- **Body Weight & Measurements (`profile.weights[]`, `profile.measurements[]`):**
  - Weight: `{ id, dateKey, weightKg, note, createdAt }` sorted newest-first.
  - Measurement: `{ id, dateKey, waistCm, chestCm, armsCm, thighsCm, hipsCm, neckCm, bodyFatPct, note, createdAt }` (body-fat UI is intentionally omitted).
- **Muscle Targets (`profile.muscleTargets`):** Map `{ [muscleId]: number }` overriding hardcoded `ANALYTICS_MUSCLES` defaults (`Chest: 10, Back: 12, Shoulders: 10, Quads: 10, Hamstrings: 8, Glutes: 6, Biceps: 8, Triceps: 8, Calves: 8, Core: 6`).
- **User Settings (`profile`):** `unit` (`'kg' | 'lb'`), `defaultRestSeconds` (`90`), `autoStartRest` (`true`), `hapticsEnabled` (`true`), `soundEnabled` (`true`), `weightIncrementKg` (`2.5`), `weightIncrementLb` (`5`), `preferKeypad`, `showAvatarOnShareCards`.

## 4. Planned Weekly Volume & Muscle Balance Math
- **Planned Weekly Volume (`src/screens/SplitScreen.jsx:211-233`):** Sums `Number(ex.sets) || 3` across non-rest days in `split.days` by **primary muscle only** (`ex.muscle || ex.primaryMuscle`). Target defaults come from hardcoded `ANALYTICS_MUSCLES[i].weeklyTarget` unless overridden in `profile.muscleTargets`. Currently `SplitScreen.jsx:230` computes `Math.max(1, target)`, which creates artificial `"under target"` deficits when a split doesn't program a muscle (e.g., `glutes`, `calves`, `core` = `0`).
- **Completed Muscle Balance (`src/data/analytics.js:353-415` `computePeriodAnalytics`):** Counts working sets (`1.0` credit; `dropset = 0.5`) to `primaryMuscle`, AND adds `0.5 * credit` to `secondaryMuscle` when defined. Target scales from `muscleTargets?.[m.id]` or `ANALYTICS_MUSCLES` using `Math.max(1, Math.round(weeklyGoal * (days / 7)))` — meaning `0` targets cannot currently be represented as "not in plan".

## 5. Train Screen Pre-fill, Previous, Rest & Effort
- **`store._buildSessionExercise` (`src/data/store.js:707-760`):** Resolves exercise metadata (`getExerciseById`), fetches last completed session working sets for the same `exerciseId` (`_getLastExercisePerformance`), creates `sets` using `prev.weightKg` & `prev.reps` (or `0` weight & `parseRepRange(repsTarget).repMin` when no history), and computes `previousSets` & `previousBest`.
- **Previous Column & Apply Target (`src/screens/WorkoutScreen.jsx:875-985, 1063-1087`):** Calls `suggestNextProgression` from `analytics.js`, shows `Last <weight×reps> · <hint>` with a one-tap `Apply` pill (does not overwrite unless tapped or unstarted), and lets tapping any `Previous` cell copy that set's `weightKg`/`reps`.
- **Rest Timer:** Auto-starts `restTimer.start(ex.restSeconds || defaultRestSeconds)` on set completion if `autoStartRest !== false`; uses `ex.restSeconds` from the routine/split day.
- **Effort (`RIR`):** Expandable segmented control (`0`, `1`, `2`, `3+`) above the bottom primary button (`effortSelected` opt-in). Currently no one-time program effort tip banner.

## 6. Backup Export (.json / .haki) & Restore (Replace / Merge)
- **Export (`store.exportVaultBundle`, `exportEncryptedVault`):** Serializes `{ app: 'haki', version: '2.0.0', schemaVersion: 2, theme, activeProfileId, profiles, profile, customExercises, routines, muscleTargets, workouts, weights, measurements }`.
- **Encrypted `.haki` (`src/data/backupCrypto.js`):** AES-256-GCM + PBKDF2 (`100,000` iterations) + optional gzip compression.
- **Restore (`store.importBackup`):** Accepts `.json` or `.haki`, supports `mode: 'replace' | 'merge'`, deduplicates records by `id`, preserves/normalizes workouts and recalculates all PRs (`_recalculateAllPRs`). Currently `replace` restores `profiles` (with `split`), while `merge` merges `customExercises`, `routines`, `workouts`, `weights`, `measurements` and ignores `program` / `activeProgramId` / block metadata.

## 7. Share Summary Title & Content (`src/data/shareCard.js` & `ShareCardModal.jsx`)
- **Title & Metadata:** Uses `session?.name || 'Workout'`, formats date from `session.dateKey`, renders **Editorial**, **Gym Photo** (`Framed + Stats` & `Full Bleed`), and transparent **Sticker** modes in `4:5 Post` and `9:16 Story`, drawing Volume, Sets, Duration, sculpted Front/Back anatomy, and full `SESSION LOG` rows (`drawFullSessionLedger`). Does not currently include block/week subtitle (`Week X`) when the session comes from an active training program.

## 8. File Map per Screen
- **Today:** `src/screens/TodayScreen.jsx`
- **Train (Workout):** `src/screens/WorkoutScreen.jsx` + `src/components/workout/SessionQueueSheet.jsx`, `SetListSheet.jsx`, `GymKeypadSheet.jsx`, `SetOptionsSheet.jsx`, `PlateCalculatorSheet.jsx`
- **History (Workouts / Calendar / Stats):** `src/screens/HistoryScreen.jsx` + `src/components/DotMatrixCalendar.jsx`, `BodyHeatmapSvg.jsx`, `TrendChart.jsx`, `LiftProgressionSheet.jsx`
- **Settings:** `src/screens/SettingsScreen.jsx` (linked from `src/components/ProfileModal.jsx`)
- **Split (Weekly schedule + Saved routines):** `src/screens/SplitScreen.jsx` + `src/data/templates.js`
- **Body (Weight + Measurements):** `src/screens/BodyScreen.jsx` + `src/components/WeightChart.jsx`
- **Share summary:** `src/components/ShareCardModal.jsx` + `src/data/shareCard.js`

## 9. Prompt-to-Codebase Convention Alignment Notes
1. **Weekday numbering:** HAKI indexes weekdays using JS `Date.getDay()` (`0 = Sun, 1 = Mon ... 6 = Sat`) across `WEEKDAY_LABELS`, `split.days`, `TodayScreen`, and `SplitScreen`. The program's `weekSchedule` will support HAKI's JS `0..6` weekday keys (`1: A, 3: B, 5: C`, rest on `0, 2, 4, 6`) while helpers also accept date keys / `Date` objects so callers remain unified without off-by-one weekday bugs.
2. **Primary-muscle target math:** Matches Section 3.4's exact counts (`Chest 8, Back 10, Shoulders 11, Quads 6, Hamstrings 4, Biceps 4, Triceps 4, Glutes 0, Calves 0, Core 0`) because planned weekly volume sums `sets` by `primaryMuscle` only. Targets set to `0` (`>= 0`, never rounded up to `1`) represent "not in plan".
3. **Exercise library coverage:** All 15 unique lifts from Section 2.1 already exist in `EXERCISE_CATALOG`; `'45° Leg Press'` (`leg_press`) will be renamed to `'Leg Press'` with `'45° Leg Press'` preserved as a `legacyNames` alias. No phantom lifts needed.
4. **No data-loss risk identified:** Storage preserves existing `v2` profiles, workouts, weights, custom exercises, and active split; proceeding cleanly to Phase 1.
