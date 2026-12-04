# Feature: Rest & Session Timers

## Overview
HAKI features dual timestamp-based chronometers:
1. **Session Timer:** Tracks active workout duration, supports pause/resume, survives backgrounding/app kills, and auto-resumes when logging a set.
2. **Rest Timer:** Starts automatically upon completing a working set with intelligent duration based on exercise taxonomy and effort.

---

## Rest Duration Logic

Source of truth: [`src/core/data/workoutLoggerEngine.js`](file:///src/core/data/workoutLoggerEngine.js) & [`src/core/native/restTimerEngine.js`](file:///src/core/native/restTimerEngine.js)

```javascript
export function calculateRestDurationSeconds({ exercise, set, customOverrides, globalDefaultSeconds }) {
  // 1. Custom exercise or set overrides take top precedence
  if (set?.restSeconds != null) return clamp(set.restSeconds, 15, 600);
  if (exercise?.restSeconds != null) return clamp(exercise.restSeconds, 15, 600);

  // 2. Warmup & Drop Sets
  const isWarmup = set?.isWarmup || set?.setType === 'warmup';
  if (isWarmup) return 45;
  if (set?.setType === 'drop') return 15;

  // 3. Movement Taxonomy: Compound vs Isolation
  const isCompound = exercise?.type === 'compound' || isCompoundLift(exercise);
  const reps = Number(set?.reps) || 8;
  let baseSeconds = 75; // Default for isolation / accessory

  if (isCompound) {
    baseSeconds = reps <= 5 ? 240 : 180; // Heavy (1-5 reps): 4 min; Working (6+ reps): 3 min
  }

  // 4. Effort Adjustment: RIR 0 or 1 adds 30 seconds
  if (set?.rir != null && Number(set.rir) <= 1) {
    baseSeconds += 30;
  }

  return clamp(baseSeconds, 15, 600);
}
```

---

## Session Timer Auto-Resume

When the user pauses their workout to rest or take a call, the session timer records:
- `pausedAt = Date.now()`
- `isPaused = true`

When the user logs their next set:
- If `haki_autoresume_timer !== false`, `workoutLogger.completeSet()` automatically calls `resumeSessionTimer('auto_set_logged')`.
- Accumulated pause duration is added to `totalPausedMs`.
- The UI displays a non-intrusive toast banner: `"Workout Timer Auto-Resumed"`.

---

## Controls (48dp Touch Targets)

The floating rest chronometer provides accessible 48dp buttons:
- `-30s`: Reduces rest time by 30 seconds (clamped to min 5s).
- `+30s`: Extends rest time by 30 seconds.
- `PAUSE / RESUME`: Toggles countdown pause.
- `SKIP`: Immediately dismisses the rest timer and clears background notifications.
