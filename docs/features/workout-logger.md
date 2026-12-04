# Feature: Workout Logger & Exercise Reordering

## Overview
The HAKI Workout Logger provides set-by-set execution with 1-tap logging, double-progression suggestions, auto-rest timers, and drag-and-drop / swap exercise reordering.

---

## Backend Engine & Data Structures

Source of truth: [`src/core/data/workoutLoggerEngine.js`](file:///src/core/data/workoutLoggerEngine.js)

### 1. Workout Session Structure
Each active workout session is held in memory and persisted immediately to `DraftStore` (IndexedDB / localStorage) after every interaction:

```typescript
interface WorkoutSession {
  id: string;
  templateId: string;
  name: string;
  startTime: string; // ISO timestamp
  sessionStartedAtMs: number;
  durationSeconds: number;
  accumulatedMs: number;
  totalPausedMs: number;
  isPaused: boolean;
  pausedAt: number | null;
  resumedAt: number | null;
  manualDurationSet: boolean;
  manualDurationSeconds?: number;
  exercises: Array<WorkoutExercise>;
}
```

### 2. Prefill Engine
Historical sets are mapped into the new session with weights, reps, and RIR automatically prefilled from the athlete's most recent valid performance of each exercise.

### 3. Drag and Reorder
Exercises can be swapped or shifted dynamically during a live workout without data loss:
- `workoutLogger.reorderExercises(fromIndex, toIndex)`
- Sets, completed status, and timers are preserved during the reorder.

---

## Frontend Integration (`GymScreen.jsx`)

1. **Symmetrical 7-Column Set Matrix:**
   - Columns: `SET #`, `PREV (Weight × Reps)`, `WEIGHT`, `REPS`, `RIR`, `COMPLETE (✓)`, `DELETE (×)`.
   - 48dp touch targets on mobile with high-contrast active states.
2. **Double Progression Hint Card:**
   - Shows load and rep target based on previous performance.
   - For a brand new exercise, shows `NEXT: START` and `NEXT HINT: START` (never `On target`).
   - "Use these sets" button prefills all sets in 1 tap.
3. **Session Chronometer & Rest Chronometer:**
   - Displays real-time workout elapsed time and rest countdown.
   - Session timer auto-resumes when logging a set while paused.
