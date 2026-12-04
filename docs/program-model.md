# HAKI Program Model & Full Body 3-Day Architecture

## Overview

HAKI now treats the active training block as a single structured `Program` object stored on the profile (`schemaVersion: 3`) rather than duplicating schedules, rep ranges, and muscle targets across screens.

All program definitions and resolution helpers live in [`src/data/program.js`](../src/data/program.js).

## Program Schema (`fullbody-3day-v1`)

```js
{
  id: 'fullbody-3day-v1',
  name: 'Full Body 3-Day',
  version: 1,
  weekSchedule: {
    0: { rest: true },        // Sun
    1: { dayId: 'A' },        // Mon
    2: { rest: true },        // Tue
    3: { dayId: 'B' },        // Wed
    4: { rest: true },        // Thu
    5: { dayId: 'C' },        // Fri
    6: { rest: true },        // Sat
  },
  days: [ /* ProgramDay ("A" | "B" | "C") */ ],
  block: {
    startDate: '2026-12-04',
    lengthWeeks: 8,
    deload: { enabled: false, week: 4, setMultiplier: 0.5 },
  },
  targets: {
    chest: 8,
    back: 10,
    shoulders: 11,
    quads: 6,
    hamstrings: 4,
    glutes: 0,
    biceps: 4,
    triceps: 4,
    calves: 0,
    core: 0,
  },
}
```

### Design Note on Weekday Keys

HAKI uses JavaScript `Date.getDay()` numbering everywhere (`0 = Sun, 1 = Mon ... 6 = Sat`) so `weekSchedule` follows the same `0..6` convention as `WEEKDAY_LABELS` and `split.days`.

## Seeded Program Summary

| Day | Schedule | Exercises | Planned Hard Sets |
|---|---|---|---|
| **Full Body A** | Mon | 7 | 16 |
| **Full Body B** | Wed | 7 | 15 |
| **Full Body C** | Fri | 7 | 16 |

- `"45° Leg Press"` (`leg_press`) is renamed to `"Leg Press"`, while keeping `"45° Leg Press"` in `legacyNames` inside [`src/data/exercises.js`](../src/data/exercises.js) and normalizing legacy workout records via `normalizeExerciseName()` so all historical volume and PRs stay linked.
- Isolation lifts (`Machine Lateral Raise`, `Dumbbell Lateral Raise`, `Pec Deck / Machine Fly`, `Leg Extension Machine`) specify `increment: 1.25` kg, overriding the global `2.5` kg step in double-progression calculations and keypad steps.
- `alternates` (`Incline Barbell Bench Press` <-> `Incline Dumbbell Press`, `Flat Barbell Bench Press` <-> `Seated Chest Press Machine`, `Machine Lateral Raise` <-> `Dumbbell Lateral Raise`) surface at the top of the Swap sheet as **Program Alternates**.

## Target & Analytics Rules

- **Derived targets (`deriveProgramTargets`)**: Sums planned working sets by **primary muscle** across `days`.
- **Zero-target handling (`isTargeted` / `inPlan`)**: Muscles with target `0` (`Glutes`, `Calves`, `Core`) display `"Not in plan"` (or `"Bonus"` if trained manually), never trigger divide-by-zero errors or false `"under target"` alerts, and are skipped by `handleFillGaps`.
- **Manual overrides**: Any user customization in `profile.muscleTargets` overrides `program.targets` cleanly.

## Progression & Body Weight Engine

- **`suggestNext(lift, lastSession, opts)`**: Pure evaluator implementing the 4 double-progression branches (increase load by lift/global increment when top of rep range met with >= 1 RIR, add 1 rep above weakest set when inside range, hold at bottom of range after single miss, reset `-5%` after two consecutive misses), safe on `null` or `0` weights and both `kg` / `lb` units.
- **`computeBodyWeightProgress(weights, weightGoal, anchorDate)`**: Computes 7-day daily rolling average and trailing ~14-day OLS weekly rate (`%/wk` and `kg/wk`), enforces a `>= 4` weigh-ins over `>= 10` days data guard, triggers rate-limited nudges (`150-200 kcal` suggestion on flat `< 0.15%/wk` over two consecutive checks; rapid gain warning above `0.75%/wk`), and remembers dismissals for 14 days.

## Idempotent Schema v2 -> v3 Migration

- `_migrateProfileData(profile, rootVersion)` archives any existing split (such as `5-Day Hypertrophy`) into `profile.routines` with `kind: 'split'` and `sourceSplitId`, activates `fullbody-3day-v1`, keeps all workouts, PRs, custom exercises, and body-weight logs intact, and sets `schemaVersion: 3`.
- Re-running migration or importing an older v1/v2 backup never duplicates saved splits. Users can switch between `Full Body 3-Day` and any archived split in **Split -> Switch Split** or **Saved routines -> Activate Split**.

## Offline & Cache Versioning

- [`public/sw.js`](../public/sw.js) uses `CACHE_NAME = 'haki-app-cache-v6'`. All program resolution, analytics, progression, share posters, and AES-GCM encrypted backups run 100% locally offline.
