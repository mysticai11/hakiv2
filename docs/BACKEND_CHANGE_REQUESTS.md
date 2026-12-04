# PEAK / HAKI — Backend Change Requests (Phase F0b)

This document specifies the exact change requests (BCRs) required to resolve RED and AMBER gaps before or during frontend construction. Each request details the signature, schema changes, pre-migration safety, tests to write first, and risk rating.

---

## BCR-01: Multi-Week Volume Analytics (`getVolumeAnalytics`)
- **Target File:** `src/backend/lib/analytics.js` (or `calc.js`)
- **Severity:** DEGRADES (Screen P3 Volume Analytics)
- **Proposed Signature:**
  ```typescript
  function getVolumeAnalytics(options?: {
    weeksCount?: number; // default 4
    endDate?: string;    // default today
  }): {
    totalVolumeKg: number;
    sessionsCount: number;
    changeVsPrevPeriodPct: number;
    weeklyVolume: Array<{
      weekStartDate: string;
      label: string; // e.g. "Oct 12"
      volumeKg: number;
    }>;
    muscleVolume: Array<{
      muscle: 'chest' | 'back' | 'legs' | 'shoulders' | 'arms';
      volumeKg: number;
      percentage: number;
    }>;
  }
  ```
- **Tests to Write First:** `tests/test-volume-analytics.js`
  - Validates volume grouping over 4 distinct ISO weeks.
  - Verifies compound movement volume deduplication (e.g. Leg Press splits volume to Quads/Glutes without double counting).
  - Confirms percentage change calculation against previous 4-week window.
- **Schema Migration:** None required (queries existing `raw_workout_sets`).
- **Estimated Risk:** **LOW** (read-only aggregation).

---

## BCR-02: Exercise Substitution & Similarity Scoring (`getSubstitutes`)
- **Target File:** `src/backend/lib/similarity.js`
- **Severity:** DEGRADES (Screen W5 Exercise Substitutes)
- **Policy Constants:**
  ```javascript
  export const SIMILARITY_WEIGHTS = {
    SAME_PRIMARY: 0.40,
    SAME_PATTERN: 0.25,
    EQUIPMENT_AVAILABLE: 0.15,
    SECONDARY_OVERLAP: 0.10,
    DIFFICULTY_DELTA: 0.10
  }; // Heuristic model per SDD §5.7
  ```
- **Proposed Signature:**
  ```typescript
  function getSubstitutes(
    exerciseId: string,
    filters?: {
      category?: 'all' | 'similar' | 'easier' | 'harder' | 'variation';
      equipment?: string;
      focus?: string;
      movement?: string;
    }
  ): Array<{
    id: string;
    name: string;
    muscle: string;
    type: string;
    equipment: string;
    matchScorePct: number; // 0 to 100
    tag: 'SIMILAR' | 'EASIER' | 'HARDER' | 'VARIATION';
  }>
  ```
- **Tests to Write First:** `tests/test-exercise-substitutes.js`
  - Score ranking: Incline Barbell Press returns $\ge 90\%$ for Incline DB Press.
  - Filter obedience: Requesting dumbbell equipment never returns barbell/cable exercises.
  - Difficulty tags: Identifies easier (machine/bodyweight) vs harder (weighted/unilateral) movements.
- **Schema Migration:** None (operates on exercise database).
- **Estimated Risk:** **LOW** (pure calculation).

---

## BCR-03: Body Circumference & Composition Storage (`raw_body_measurements`)
- **Target File:** `src/backend/storage.js` & `src/backend/db.js`
- **Severity:** BLOCKS-SHIP (Screen P4 Body Analytics)
- **Schema Addition:**
  ```sql
  CREATE TABLE IF NOT EXISTS raw_body_measurements (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    chest_cm REAL,
    waist_cm REAL,
    hips_cm REAL,
    arm_cm REAL,
    thigh_cm REAL,
    shoulder_cm REAL,
    body_fat_pct REAL,
    created_at TEXT NOT NULL,
    supersedes_uuid TEXT
  );
  ```
- **Proposed Functions:**
  ```typescript
  function logBodyMeasurements(data: {
    date?: string;
    chest_cm?: number;
    waist_cm?: number;
    hips_cm?: number;
    arm_cm?: number;
    thigh_cm?: number;
    shoulder_cm?: number;
    body_fat_pct?: number;
  }): Promise<string>;

  function getLatestBodyMeasurements(): Promise<{
    current: MeasurementRecord;
    delta30d: MeasurementRecord;
  }>;
  ```
- **Pre-Migration Safety:**
  - Execute pre-migration snapshot: `localStorage.setItem('rg_backup_pre_measurements', ...)` before table creation.
- **Tests to Write First:** `tests/test-body-measurements.js`
  - Insertion and retrieval across date ranges.
  - 30-day delta calculation ($Current - Past_{30d}$).
  - Handling missing or partial circumference measurements gracefully.
- **Estimated Risk:** **MEDIUM** (Requires schema extension, safe append-only pattern).

---

## BCR-04: Avatar Catalog & XP Perks System (`getAvatarCatalog`)
- **Target File:** `src/backend/data/avatars.js` & `src/backend/lib/orchestrator.js`
- **Severity:** DEGRADES (Screens F2 Avatar Collection & F3 Avatar Details)
- **Domain Constraint:** **Perks may modify XP gain rates only (+10% Training XP, etc.); perks may NEVER alter training volume, load progression, or calorie/macro prescriptions.**
- **Proposed Schema / Catalog:**
  ```javascript
  export const AVATAR_CATALOG = [
    {
      id: 'swordsman',
      name: 'SWORDSMAN',
      class: 'Swordsman',
      rarity: 'COMMON',
      default: true,
      perks: { trainingXpMultiplier: 1.10, streakXpMultiplier: 1.05, consistencyBonus: 1.05 },
      description: 'A disciplined warrior who grows stronger through consistent training.'
    },
    { id: 'berserker', name: 'BERSERKER', class: 'Berserker', rarity: 'RARE', default: false, ... },
    { id: 'monk', name: 'MONK', class: 'Monk', rarity: 'RARE', default: false, ... },
    { id: 'ranger', name: 'RANGER', class: 'Ranger', rarity: 'RARE', default: false, ... },
    { id: 'assassin', name: 'ASSASSIN', class: 'Assassin', rarity: 'EPIC', default: false, ... },
    { id: 'paladin', name: 'PALADIN', class: 'Paladin', rarity: 'EPIC', default: false, ... },
    { id: 'samurai', name: 'SAMURAI', class: 'Samurai', rarity: 'LEGENDARY', default: false, ... },
    { id: 'warden', name: 'WARDEN', class: 'Warden', rarity: 'LEGENDARY', default: false, ... },
    { id: 'druid', name: 'DRUID', class: 'Druid', rarity: 'LEGENDARY', default: false, ... }
  ];
  ```
- **Proposed Functions:**
  ```typescript
  function getAvatarCollection(): {
    ownedCount: number;
    totalCount: number;
    equippedId: string;
    avatars: Array<AvatarEntry>;
  };
  function equipAvatar(avatarId: string): boolean;
  ```
- **Tests to Write First:** `tests/test-avatars.js`
  - Validates all 9 avatars exist with correct classes.
  - Verifies XP bonus calculation applies multiplier to XP events without touching volume.
- **Estimated Risk:** **LOW**.

---

## BCR-05: Local Notification Reminder Bridge
- **Target File:** `src/backend/lib/notifications.js`
- **Severity:** DEGRADES (Screen S1 Notifications & Supplement reminders)
- **Proposed Signature:**
  ```typescript
  function scheduleLocalReminder(options: {
    id: number;
    title: string;
    body: string;
    hour: number;
    minute: number;
    repeatDays?: number[]; // e.g. [1, 2, 4, 5, 6]
  }): Promise<boolean>;
  ```
- **Implementation:**
  - On Capacitor: Call `@capacitor/local-notifications` `schedule()`.
  - On Web: Store schedule in `settings` domain state and trigger in-app banner toast if active during scheduled window.
- **Tests to Write First:** `tests/test-notifications.js`
- **Estimated Risk:** **LOW**.

---

## BCR-06: Schema Column Additions (`is_warmup`, `draft_json`)
- **Target File:** `src/backend/storage.js`
- **Severity:** DEGRADES (Screen W2 Set Logging)
- **Modifications:**
  1. Add `is_warmup INTEGER DEFAULT 0` to `raw_workout_sets` table.
  2. Add `draft_json TEXT` to `workout_sessions` table.
- **Pre-Migration Safety:**
  - Automated SQLite `ALTER TABLE ADD COLUMN IF NOT EXISTS` migration script.
- **Tests to Write First:** `tests/test-warmup-persistence.js`
- **Estimated Risk:** **LOW**.

---

## BCR-07: Barrel Export Fix
- **Target File:** `src/backend/index.js`
- **Severity:** BLOCKS-SHIP (Node execution of service adapter)
- **Modification:** Replace `export { emit } from './state.js'` with `export { notifySubscribers as emit } from './state.js'` or remove unused `emit`.
- **Estimated Risk:** **ZERO**.

