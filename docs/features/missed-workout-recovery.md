# Feature: Missed Workout Recovery Engine

## Overview
HAKI handles missed workouts with intelligent, non-punitive adaptation. Rather than showing alarming red alerts or guilt-tripping the athlete, the recovery engine analyzes schedule geometry and volume needs to recommend the optimal path forward.

---

## Strategy Classifier

Source of truth: [`src/core/data/recoveryEngine.js`](file:///src/core/data/recoveryEngine.js)

```javascript
export function classifySituation({
  plannedWorkoutsThisWeek = [],
  missedWorkouts = [],
  daysLeftInWeek = 3,
  restDays = [0, 6],
  weeklyMuscleVolume = [],
  goal = 'muscle_gain',
  experience = 'intermediate',
  daysSinceLastSession = 1,
  missedWorkout = null
})
```

### Classification Rules:
1. **`restart` (7+ Days Inactive or 3+ Misses):**
   - *Plain Reason:* Resuming after extended time off. Recommends restarting with ease-back weights (-30% sets, +1 RIR) to re-sensitize muscle receptors and protect tendons.
2. **`condense` (2 Misses):**
   - *Plain Reason:* Merges essential compound movements into a single efficient session that hits MEV volume without recovery debt.
3. **`slide` (1 Miss, $\ge 2$ Training Days Left):**
   - *Plain Reason:* Shifts the workout schedule forward by 1 day, keeping weekly workout order intact.
4. **`spread` (1 Miss, $< 2$ Days Left, Volume Below MEV):**
   - *Plain Reason:* Distributes missed sets across remaining workouts to preserve weekly muscle stimulus (capped at +20% sets).
5. **`skip` (Volume Already at/above MEV or Low Recovery Reserve):**
   - *Plain Reason:* Archives the missed session. Rest is part of progress, and weekly targets are already secure.

---

## Frontend Integration (`MissedWorkoutRecoverySheet.jsx`)

- Opens from the Today screen banner (`Missed [Workout Name] • RECOVER ->`).
- Highlights the engine's recommended strategy with an "Optimal" / "Recommended" tag.
- Displays plain-language explanation of why this path protects long-term gains.
- Confirmation is atomic with 5-second undo toast support.
