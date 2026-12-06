# HAKI — Backend, Domain Math & Persistence Rules

**Scope:** Presentation-agnostic invariants for `src/domain/`, `src/data/`, and `src/state/`.  
**UI Independence:** This document contains zero UI, styling, layout, or visual design prescriptions.

---

## Mandatory Invariants (B1–B10)

### B1 — Canonical Internal Storage & Unit-Exact Increments (`kg` vs `lb`)
- Persist weights internally in exact IEEE-754 `kg` (never pre-rounded on write).
- Steppers and double-progression recommendations MUST snap increments in the user's active display unit (`2.5 lb` / `5 lb` when `unit === 'lb'`, or `0.25 / 1.25 / 2.5 kg` when `unit === 'kg'`) before converting back via `unitToKg`.
- Switching `unit` mid-program (`kg <-> lb`) preserves displayed accuracy and never mutates stored historical sets.

### B2 — Exercise Load Semantics, Warm-Up Isolation & E1RM Guardrails
- Sets with `!s.isCompleted` OR `s.setType === 'warmup'` contribute strictly `0` to working sets, session tonnage, E1RM, PRs, muscle heatmaps, fatigue, and `hasCompletedWorkingSets`.
- Epley E1RM (`w * (1 + r / 30)`) is strictly defined only for `1 <= r <= 10` (`MAX_E1RM_REPS = 10`). Sets above 10 reps return `null` so high-rep work never triggers false 1RM PRs.
- Bodyweight-only lifts (`weightKg === null || weightKg === 0`) compete solely on `bestRepsBW` and never mix into weighted E1RM PRs; first-ever weighted sets establish a visible `Baseline` rather than a false PR.

### B3 — Physiological Recovery Curve & Timezone-Safe Timestamps
- Combine overlapping stimulus fatigue using asymptotic multiplicative decay retention rather than linear clamping to `0%`.
- When `completedAtMs`, `endTime`, and `startTime` are missing, resolve `dateKey` to local noon (`new Date(y, m - 1, d, 12, 0, 0).getTime()`) clamped to `Math.min(nowMs, localNoonMs)` so today's workouts are never treated as future timestamps.

### B4 — Pure Local-Calendar Date Arithmetic (Zero Timezone / DST Drift)
- All `dateKey` (`YYYY-MM-DD`) arithmetic MUST use `parseDateKeyParts`, `addDaysToDateKey`, `getIsoWeekStartKey`, and `getLocalDateKey` anchored at UTC `12:00:00`.
- Never call `new Date("YYYY-MM-DD")` or `date.toISOString().slice(0, 10)` for training-day calendar keys. Leap day (`2028-02-29`), year rollover (`2026-12-31 -> 2027-01-01`), and DST transitions must remain exact.

### B5 — Single-Pass Complexity Budget (`O(total_sets)`)
- UI selectors MUST avoid `O(E * W * S)` nested scans over exercises and history.
- Use single-pass `buildExerciseSummaryIndex(workouts, customExercises)` (`O(total_sets)`) for `O(1)` lookup per exercise, meeting `< 25 ms` on 1,500-workout / 30,000-set benchmarks.

### B6 — Chronological PR Determinism
- Whenever a workout is added, backdated, edited, deleted, or merged via `.haki` restore, `recomputePRsForWorkouts` MUST re-evaluate affected exercises in chronological order `(dateKey ASC, startTime ASC, id ASC)` and write updated `is_pr` flags inside the same SQLite transaction.

### B7 — Snapshot Referential Integrity for Exercises
- Logged `workout_exercises` rows snapshot `name`, `primary_muscle`, `secondary_muscle`, `equipment`, and `bodyweight` at write time so later custom-exercise edits or deletions never orphan historical logs.

### B8 — SQLite WAL Atomicity & Safe Migrations
- Execute multi-table mutations inside serialized transactions (`BEGIN IMMEDIATE ... COMMIT / ROLLBACK`).
- Any future `SCHEMA_VERSION` bump MUST run `preMigrationSnapshot` before DDL, remain strictly idempotent, preserve query indexes, and pass forward migration tests.

### B9 — Crash-Safe Active Session & Monotonic Rest Timers
- Active session coalesced writes force-flush on `AppState` background transitions.
- Rest timers store absolute `ends_at_ms` epoch timestamps in SQLite so background kills or Doze preserve accurate remaining time.

### B10 — Versioned `.haki` AES-256-GCM Backup & Dry-Run Restore
- Keep `APP_VERSION`, `BUNDLE_FORMAT_VERSION`, and `SCHEMA_VERSION` decoupled.
- Preview backup integrity via dry-run (`previewRestore`) before atomic transactional commit (`commitRestore`).

---

## Automated Verification Matrix for Backend Changes

Every change to `src/domain/`, `src/data/`, or `src/state/` MUST pass `npm.cmd run verify` and cover:
1. **Empty (`0`) & Single-Point (`1`) stability:** Zero `NaN`, `Infinity`, `-0`, or divide-by-zero errors.
2. **Boundary Dates:** Cross-midnight (`23:55 -> 00:35`), leap day, year rollover, and DST transitions.
3. **Dual-Unit Parity:** `kg` and `lb` precision.
4. **Historical Determinism:** Backdated workout insert, edit, delete, and `.haki` restore PR cascade.
5. **Scale Benchmark:** `< 25 ms` execution on synthetic 1,500-workout / 30,000-set data.
