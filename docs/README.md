# HAKI Application Feature Architecture & Technical Reference

HAKI is a local-first, offline-native body recomposition and athletic telemetry system built with React, Tailwind CSS, Capacitor, and pure deterministic analytics engines.

---

## Documentation Structure

| Document | Purpose |
| :--- | :--- |
| [FUNCTION_INDEX.md](./FUNCTION_INDEX.md) | Exhaustive map of all core engines, services, functions, and state selectors |
| [HAKI_IMPLEMENTATION_CHANGELOG_AND_QA.md](./HAKI_IMPLEMENTATION_CHANGELOG_AND_QA.md) | Completed reliability/data-trust fixes, regression coverage, browser QA, and handoff status |
| [docs/features/onboarding-and-goals.md](./features/onboarding-and-goals.md) | Goal-driven profiles (`fat_loss`, `muscle_gain`, `maintenance`), onboarding wizard, personalization |
| [docs/features/workout-logger.md](./features/workout-logger.md) | Workout logging engine, 7-column matrix, drag-and-drop exercise reordering, prefill |
| [docs/features/rest-and-session-timers.md](./features/rest-and-session-timers.md) | Timestamp-based session chronometer, auto-resume, smart rest intervals, 48dp controls |
| [docs/features/missed-workout-recovery.md](./features/missed-workout-recovery.md) | Situation-aware classifier: Slide, Spread, Condense, Restart, Skip with non-punitive UI |
| [docs/features/nutrition-and-calorie-intelligence.md](./features/nutrition-and-calorie-intelligence.md) | Exact macro derivation ($P \times 4 + C \times 4 + F \times 9 = T$), 3-4 day surplus smoothing, partial-day guards |
| [docs/features/adaptive-target.md](./features/adaptive-target.md) | TDEE learning phase (0/15 days), EKF moving average, rate-of-loss safeguards, 5s undo window |
| [docs/features/muscle-volume-and-progression.md](./features/muscle-volume-and-progression.md) | Single-source weekly volume derivation, 8-axis spider radar, overflow markers, plan-adapted landmarks |
| [docs/features/vault-backup-and-undo.md](./features/vault-backup-and-undo.md) | Offline IndexedDB persistence, atomic schema migrations, export/import snapshot recovery |

---

## Core Guarantees & Philosophy

1. **Local-First & Offline-Native:** Zero cloud dependencies, zero external tracking, zero account creation. Everything persists to local IndexedDB and localStorage with pre-import backup snapshots.
2. **Derived-on-Read Analytics:** Raw workout and weigh-in records are the immutable source of truth. Analytics (e1RM, weekly volume, TDEE, moving averages) are calculated purely on read so that historical edits, deletions, and backdated sets remain 100% consistent.
3. **Canonical Metrics:** Internal computations strictly use standard units (`kg`, `cm`, `kcal`, `seconds`). External display units (`lb`, `in`) are formatted cleanly on the frontend.
4. **Calm, Non-Punitive Tone:** Missed workouts, over-eating, or training breaks never trigger red warning popups or guilt-tripping copy. Adaptive engines smoothly re-balance schedules and calorie targets.
