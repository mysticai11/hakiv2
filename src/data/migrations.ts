/**
 * HAKIV2 SQLite WAL Normalized Schema & Versioned Migrations
 */

import type { DatabasePort } from './databasePort';

export interface SchemaMigration {
  readonly version: number;
  readonly name: string;
  readonly upSql: string;
}

export const SQLITE_WAL_PRAGMAS = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
`;

export const MIGRATIONS: readonly SchemaMigration[] = [
  {
    version: 1,
    name: 'initial_normalized_vault_schema',
    upSql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        tagline TEXT,
        unit TEXT NOT NULL DEFAULT 'kg',
        default_rest_seconds INTEGER NOT NULL DEFAULT 90,
        auto_start_rest INTEGER NOT NULL DEFAULT 1,
        haptics_enabled INTEGER NOT NULL DEFAULT 1,
        sound_enabled INTEGER NOT NULL DEFAULT 0,
        weight_increment_kg REAL NOT NULL DEFAULT 2.5,
        weight_increment_lb REAL NOT NULL DEFAULT 5,
        has_completed_setup INTEGER NOT NULL DEFAULT 1,
        has_dismissed_effort_tip INTEGER NOT NULL DEFAULT 0,
        last_backup_at TEXT,
        created_at TEXT NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 3,
        active_program_id TEXT,
        program_json TEXT,
        split_json TEXT,
        weight_goal_json TEXT,
        muscle_targets_json TEXT NOT NULL DEFAULT '{}'
      );

      CREATE TABLE IF NOT EXISTS custom_exercises (
        id TEXT PRIMARY KEY NOT NULL,
        profile_id TEXT NOT NULL,
        definition_json TEXT NOT NULL,
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS workouts (
        id TEXT PRIMARY KEY NOT NULL,
        profile_id TEXT NOT NULL,
        date_key TEXT NOT NULL,
        name TEXT NOT NULL,
        program_id TEXT,
        program_day_id TEXT,
        start_time TEXT,
        end_time TEXT,
        duration_minutes INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_workouts_profile_date
        ON workouts(profile_id, date_key DESC);

      CREATE TABLE IF NOT EXISTS workout_exercises (
        id TEXT PRIMARY KEY NOT NULL,
        workout_id TEXT NOT NULL,
        position INTEGER NOT NULL,
        exercise_id TEXT NOT NULL,
        name TEXT NOT NULL,
        primary_muscle TEXT,
        secondary_muscle TEXT,
        equipment TEXT,
        bodyweight INTEGER NOT NULL DEFAULT 0,
        target_sets INTEGER,
        target_reps TEXT,
        rest_seconds INTEGER,
        increment_kg REAL,
        cue TEXT,
        notes TEXT,
        FOREIGN KEY (workout_id) REFERENCES workouts(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout
        ON workout_exercises(workout_id, position ASC);

      CREATE TABLE IF NOT EXISTS workout_sets (
        id TEXT PRIMARY KEY NOT NULL,
        workout_exercise_id TEXT NOT NULL,
        set_number INTEGER NOT NULL,
        weight_kg REAL,
        reps INTEGER NOT NULL DEFAULT 0,
        set_type TEXT NOT NULL DEFAULT 'working',
        is_completed INTEGER NOT NULL DEFAULT 1,
        rir REAL,
        effort_selected INTEGER NOT NULL DEFAULT 0,
        is_pr INTEGER NOT NULL DEFAULT 0,
        completed_at_ms INTEGER,
        FOREIGN KEY (workout_exercise_id) REFERENCES workout_exercises(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_workout_sets_exercise
        ON workout_sets(workout_exercise_id, set_number ASC);

      CREATE TABLE IF NOT EXISTS active_session (
        singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
        session_id TEXT NOT NULL,
        profile_id TEXT NOT NULL,
        name TEXT NOT NULL,
        date_key TEXT NOT NULL,
        program_id TEXT,
        program_day_id TEXT,
        is_extra INTEGER NOT NULL DEFAULT 0,
        started_at_ms INTEGER NOT NULL,
        is_paused INTEGER NOT NULL DEFAULT 0,
        paused_at_ms INTEGER,
        accumulated_paused_ms INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        exercises_json TEXT NOT NULL,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rest_timer_state (
        singleton_id INTEGER PRIMARY KEY CHECK (singleton_id = 1),
        ends_at_ms INTEGER,
        total_seconds INTEGER NOT NULL DEFAULT 0,
        started_at_ms INTEGER,
        exercise_name TEXT,
        acknowledged INTEGER NOT NULL DEFAULT 1,
        updated_at_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS weight_entries (
        id TEXT PRIMARY KEY NOT NULL,
        profile_id TEXT NOT NULL,
        date_key TEXT NOT NULL,
        weight_kg REAL NOT NULL,
        note TEXT,
        created_at TEXT,
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_weight_entries_profile_date
        ON weight_entries(profile_id, date_key DESC);

      CREATE TABLE IF NOT EXISTS measurement_entries (
        id TEXT PRIMARY KEY NOT NULL,
        profile_id TEXT NOT NULL,
        date_key TEXT NOT NULL,
        waist_cm REAL,
        chest_cm REAL,
        arms_cm REAL,
        thighs_cm REAL,
        shoulders_cm REAL,
        neck_cm REAL,
        calves_cm REAL,
        note TEXT,
        created_at TEXT,
        FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_measurement_entries_profile_date
        ON measurement_entries(profile_id, date_key DESC);
    `,
  },
  {
    version: 2,
    name: 'add_body_fat_pct_to_measurements',
    upSql: `
      ALTER TABLE measurement_entries ADD COLUMN body_fat_pct REAL;
    `,
  },
];

export async function runMigrations(db: DatabasePort): Promise<number> {
  await db.exec(SQLITE_WAL_PRAGMAS);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAll<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC'
  );
  const applied = new Set(appliedRows.map((r) => Number(r.version)));

  let latestVersion = appliedRows.length > 0 ? Number(appliedRows[appliedRows.length - 1]!.version) : 0;

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await db.withTransaction(async () => {
      try {
        await db.exec(migration.upSql);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.toLowerCase().includes('duplicate column')) {
          throw err;
        }
      }
      await db.run(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.name, new Date().toISOString()]
      );
    });
    latestVersion = migration.version;
  }

  return latestVersion;
}
