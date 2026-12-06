/**
 * HAKIV2 Write-Through SQLite WAL Vault Repository
 *
 * Key Architectural Guarantees:
 * - Zero 500ms draft debounce: `saveActiveSession` and `saveRestTimerState` write through
 *   immediately in an atomic SQLite WAL transaction so Android force-stop never loses sets/timers.
 * - Transactional backup restore: `previewRestore` returns a dry-run summary first (defaulting to
 *   `'merge'`); `commitRestore` writes the full normalized bundle inside a single SQLite transaction
 *   with automatic rollback on failure.
 */

import {
  decryptHakiVault,
  encryptHakiVault,
  inspectBackupHeader,
  planVaultRestore,
} from '../domain';
import type { CryptoPort } from '../domain/backup/cryptoPort';
import type { HakiEncryptedContainer } from '../domain/backup/hakiCodec';
import type { RestorePlan } from '../domain/backup/importer';
import { createFullBody3DayProgram, programToSplitShape } from '../domain/program';
import { createIdleRestTimerState } from '../domain/timers';
import type {
  ActiveSession,
  BackupDryRunSummary,
  ExerciseDefinition,
  MeasurementEntry,
  RestTimerState,
  RestoreMode,
  ThemeMode,
  UserProfile,
  VaultBundle,
  WeightEntry,
  WorkoutExercise,
  WorkoutRecord,
  WorkoutSet,
} from '../domain/types';
import type { DatabasePort } from './databasePort';

interface ProfileRow extends Record<string, unknown> {
  id: string;
  name: string;
  tagline: string | null;
  unit: string;
  default_rest_seconds: number;
  auto_start_rest: number;
  haptics_enabled: number;
  sound_enabled: number;
  weight_increment_kg: number;
  weight_increment_lb: number;
  has_completed_setup: number;
  has_dismissed_effort_tip: number;
  last_backup_at: string | null;
  created_at: string;
  schema_version: number;
  active_program_id: string | null;
  program_json: string | null;
  split_json: string | null;
  weight_goal_json: string | null;
  muscle_targets_json: string;
}

interface WorkoutRow extends Record<string, unknown> {
  id: string;
  profile_id: string;
  date_key: string;
  name: string;
  program_id: string | null;
  program_day_id: string | null;
  start_time: string | null;
  end_time: string | null;
  duration_minutes: number;
  notes: string | null;
}

interface WorkoutExerciseRow extends Record<string, unknown> {
  id: string;
  workout_id: string;
  position: number;
  exercise_id: string;
  name: string;
  primary_muscle: string | null;
  secondary_muscle: string | null;
  equipment: string | null;
  bodyweight: number;
  target_sets: number | null;
  target_reps: string | null;
  rest_seconds: number | null;
  increment_kg: number | null;
  cue: string | null;
  notes: string | null;
}

interface WorkoutSetRow extends Record<string, unknown> {
  id: string;
  workout_exercise_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number;
  set_type: string;
  is_completed: number;
  rir: number | null;
  effort_selected: number;
  is_pr: number;
  completed_at_ms: number | null;
}

interface ActiveSessionRow extends Record<string, unknown> {
  session_id: string;
  profile_id: string;
  name: string;
  date_key: string;
  program_id: string | null;
  program_day_id: string | null;
  is_extra: number;
  started_at_ms: number;
  is_paused: number;
  paused_at_ms: number | null;
  accumulated_paused_ms: number;
  notes: string | null;
  exercises_json: string;
}

interface RestTimerRow extends Record<string, unknown> {
  ends_at_ms: number | null;
  total_seconds: number;
  started_at_ms: number | null;
  exercise_name: string | null;
  acknowledged: number;
}

interface WeightRow extends Record<string, unknown> {
  id: string;
  profile_id: string;
  date_key: string;
  weight_kg: number;
  note: string | null;
  created_at: string | null;
}

interface MeasurementRow extends Record<string, unknown> {
  id: string;
  profile_id: string;
  date_key: string;
  waist_cm: number | null;
  chest_cm: number | null;
  arms_cm: number | null;
  thighs_cm: number | null;
  shoulders_cm: number | null;
  neck_cm: number | null;
  calves_cm: number | null;
  body_fat_pct?: number | null;
  note: string | null;
  created_at: string | null;
}

export class VaultRepository {
  constructor(private readonly db: DatabasePort) {}

  async getSetting<T>(key: string, fallback: T): Promise<T> {
    const row = await this.db.getFirst<{ value_json: string }>(
      'SELECT value_json FROM app_settings WHERE key = ?',
      [key]
    );
    if (!row) return fallback;
    try {
      return JSON.parse(row.value_json) as T;
    } catch {
      return fallback;
    }
  }

  async setSetting<T>(key: string, value: T): Promise<void> {
    await this.db.run(
      `INSERT INTO app_settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
      [key, JSON.stringify(value), new Date().toISOString()]
    );
  }

  async ensureDefaultProfile(nowIso = new Date().toISOString()): Promise<UserProfile> {
    const existing = await this.db.getFirst<{ id: string }>('SELECT id FROM profiles LIMIT 1');
    if (existing) {
      const bundle = await this.exportVaultBundle(nowIso);
      const found = bundle.profiles.find((p) => p.id === bundle.activeProfileId) ?? bundle.profiles[0]!;
      return found;
    }

    const program = createFullBody3DayProgram(null);
    const defaultProfile: UserProfile = {
      id: 'default',
      name: 'Lifter',
      unit: 'kg',
      defaultRestSeconds: 90,
      autoStartRest: true,
      hapticsEnabled: true,
      soundEnabled: false,
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      hasCompletedSetup: false,
      hasDismissedEffortTip: false,
      lastBackupAt: null,
      createdAt: nowIso,
      schemaVersion: 3,
      activeProgramId: program.id,
      program,
      split: programToSplitShape(program),
      weightGoal: null,
      muscleTargets: program.targets,
      customExercises: [],
      workouts: [],
      weights: [],
      measurements: [],
    };

    await this.db.withTransaction(async () => {
      await this.upsertProfileRow(defaultProfile);
      await this.setSetting('activeProfileId', defaultProfile.id);
      await this.setSetting<ThemeMode>('theme', 'dark');
    });

    return defaultProfile;
  }

  async saveProfile(profile: UserProfile): Promise<void> {
    await this.upsertProfileRow(profile);
  }

  async saveCustomExercise(profileId: string, exercise: ExerciseDefinition): Promise<void> {
    await this.db.run(
      `INSERT INTO custom_exercises (id, profile_id, definition_json)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET definition_json = excluded.definition_json`,
      [exercise.id, profileId, JSON.stringify(exercise)]
    );
  }

  private async upsertProfileRow(profile: UserProfile): Promise<void> {
    await this.db.run(
      `INSERT INTO profiles (
        id, name, tagline, unit, default_rest_seconds, auto_start_rest, haptics_enabled,
        sound_enabled, weight_increment_kg, weight_increment_lb, has_completed_setup,
        has_dismissed_effort_tip, last_backup_at, created_at, schema_version,
        active_program_id, program_json, split_json, weight_goal_json, muscle_targets_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        tagline = excluded.tagline,
        unit = excluded.unit,
        default_rest_seconds = excluded.default_rest_seconds,
        auto_start_rest = excluded.auto_start_rest,
        haptics_enabled = excluded.haptics_enabled,
        sound_enabled = excluded.sound_enabled,
        weight_increment_kg = excluded.weight_increment_kg,
        weight_increment_lb = excluded.weight_increment_lb,
        has_completed_setup = excluded.has_completed_setup,
        has_dismissed_effort_tip = excluded.has_dismissed_effort_tip,
        last_backup_at = excluded.last_backup_at,
        schema_version = excluded.schema_version,
        active_program_id = excluded.active_program_id,
        program_json = excluded.program_json,
        split_json = excluded.split_json,
        weight_goal_json = excluded.weight_goal_json,
        muscle_targets_json = excluded.muscle_targets_json`,
      [
        profile.id,
        profile.name,
        profile.tagline ?? null,
        profile.unit,
        profile.defaultRestSeconds,
        profile.autoStartRest ? 1 : 0,
        profile.hapticsEnabled ? 1 : 0,
        profile.soundEnabled ? 1 : 0,
        profile.weightIncrementKg,
        profile.weightIncrementLb,
        profile.hasCompletedSetup ? 1 : 0,
        profile.hasDismissedEffortTip ? 1 : 0,
        profile.lastBackupAt,
        profile.createdAt,
        profile.schemaVersion,
        profile.activeProgramId,
        profile.program ? JSON.stringify(profile.program) : null,
        profile.split ? JSON.stringify(profile.split) : null,
        profile.weightGoal ? JSON.stringify(profile.weightGoal) : null,
        JSON.stringify(profile.muscleTargets ?? {}),
      ]
    );
  }

  async saveWorkout(profileId: string, workout: WorkoutRecord): Promise<void> {
    await this.db.withTransaction(async () => {
      await this.db.run('DELETE FROM workouts WHERE id = ?', [workout.id]);
      await this.db.run(
        `INSERT INTO workouts (
          id, profile_id, date_key, name, program_id, program_day_id,
          start_time, end_time, duration_minutes, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          workout.id,
          profileId,
          workout.dateKey,
          workout.name,
          workout.programId ?? null,
          workout.programDayId ?? null,
          workout.startTime ?? null,
          workout.endTime ?? null,
          workout.durationMinutes,
          workout.notes ?? null,
        ]
      );

      for (let exIdx = 0; exIdx < workout.exercises.length; exIdx++) {
        const ex = workout.exercises[exIdx]!;
        const exRowId = `${workout.id}__ex_${exIdx}__${ex.id}`;
        await this.db.run(
          `INSERT INTO workout_exercises (
            id, workout_id, position, exercise_id, name, primary_muscle, secondary_muscle,
            equipment, bodyweight, target_sets, target_reps, rest_seconds, increment_kg, cue, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            exRowId,
            workout.id,
            exIdx,
            ex.exerciseId,
            ex.name,
            ex.primaryMuscle ?? null,
            ex.secondaryMuscle ?? null,
            ex.equipment ?? null,
            ex.bodyweight ? 1 : 0,
            ex.targetSets ?? null,
            ex.targetReps ?? null,
            ex.restSeconds ?? null,
            ex.incrementKg ?? null,
            ex.cue ?? null,
            ex.notes ?? null,
          ]
        );

        for (let sIdx = 0; sIdx < ex.sets.length; sIdx++) {
          const s = ex.sets[sIdx]!;
          const setRowId = `${exRowId}__s_${sIdx}__${s.id}`;
          await this.db.run(
            `INSERT INTO workout_sets (
              id, workout_exercise_id, set_number, weight_kg, reps, set_type,
              is_completed, rir, effort_selected, is_pr, completed_at_ms
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              setRowId,
              exRowId,
              s.setNumber,
              s.weightKg,
              s.reps,
              s.setType,
              s.isCompleted ? 1 : 0,
              s.rir ?? null,
              s.effortSelected ? 1 : 0,
              s.isPR ? 1 : 0,
              s.completedAtMs ?? null,
            ]
          );
        }
      }
    });
  }

  async deleteWorkout(workoutId: string): Promise<void> {
    await this.db.run('DELETE FROM workouts WHERE id = ?', [workoutId]);
  }

  async getWorkoutsForProfile(profileId: string): Promise<WorkoutRecord[]> {
    const workoutRows = await this.db.getAll<WorkoutRow>(
      'SELECT * FROM workouts WHERE profile_id = ? ORDER BY date_key DESC, end_time DESC',
      [profileId]
    );
    if (workoutRows.length === 0) return [];

    const exRows = await this.db.getAll<WorkoutExerciseRow>(
      `SELECT we.* FROM workout_exercises we
       INNER JOIN workouts w ON w.id = we.workout_id
       WHERE w.profile_id = ?
       ORDER BY we.workout_id, we.position ASC`,
      [profileId]
    );

    const setRows = await this.db.getAll<WorkoutSetRow>(
      `SELECT ws.* FROM workout_sets ws
       INNER JOIN workout_exercises we ON we.id = ws.workout_exercise_id
       INNER JOIN workouts w ON w.id = we.workout_id
       WHERE w.profile_id = ?
       ORDER BY ws.workout_exercise_id, ws.set_number ASC`,
      [profileId]
    );

    const setsByEx = new Map<string, WorkoutSet[]>();
    for (const s of setRows) {
      const list = setsByEx.get(s.workout_exercise_id) ?? [];
      list.push({
        id: s.id.includes('__s_') ? s.id.split('__').slice(4).join('__') : s.id,
        setNumber: s.set_number,
        weightKg: s.weight_kg,
        reps: s.reps,
        setType:
          s.set_type === 'warmup' || s.set_type === 'drop' || s.set_type === 'failure'
            ? s.set_type
            : 'working',
        isCompleted: s.is_completed === 1,
        rir: s.rir,
        effortSelected: s.effort_selected === 1,
        isPR: s.is_pr === 1,
        completedAtMs: s.completed_at_ms,
      });
      setsByEx.set(s.workout_exercise_id, list);
    }

    const exByWorkout = new Map<string, WorkoutExercise[]>();
    for (const ex of exRows) {
      const list = exByWorkout.get(ex.workout_id) ?? [];
      list.push({
        id: ex.id.includes('__ex_') ? ex.id.split('__').slice(2).join('__') : ex.id,
        exerciseId: ex.exercise_id,
        name: ex.name,
        primaryMuscle: (ex.primary_muscle ?? undefined) as WorkoutExercise['primaryMuscle'],
        secondaryMuscle: (ex.secondary_muscle ?? null) as WorkoutExercise['secondaryMuscle'],
        equipment: (ex.equipment ?? undefined) as WorkoutExercise['equipment'],
        bodyweight: ex.bodyweight === 1,
        targetSets: ex.target_sets ?? undefined,
        targetReps: ex.target_reps ?? undefined,
        restSeconds: ex.rest_seconds ?? undefined,
        incrementKg: ex.increment_kg ?? undefined,
        cue: ex.cue ?? undefined,
        notes: ex.notes ?? undefined,
        sets: setsByEx.get(ex.id) ?? [],
      });
      exByWorkout.set(ex.workout_id, list);
    }

    return workoutRows.map((w) => ({
      id: w.id,
      profileId: w.profile_id,
      dateKey: w.date_key,
      name: w.name,
      programId: w.program_id,
      programDayId: w.program_day_id,
      startTime: w.start_time,
      endTime: w.end_time,
      durationMinutes: w.duration_minutes,
      notes: w.notes ?? undefined,
      exercises: exByWorkout.get(w.id) ?? [],
    }));
  }

  /**
   * Immediate write-through active session persistence (zero debounce).
   */
  async saveActiveSession(session: ActiveSession, nowMs = Date.now()): Promise<void> {
    await this.db.run(
      `INSERT INTO active_session (
        singleton_id, session_id, profile_id, name, date_key, program_id, program_day_id,
        is_extra, started_at_ms, is_paused, paused_at_ms, accumulated_paused_ms,
        notes, exercises_json, updated_at_ms
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(singleton_id) DO UPDATE SET
        session_id = excluded.session_id,
        profile_id = excluded.profile_id,
        name = excluded.name,
        date_key = excluded.date_key,
        program_id = excluded.program_id,
        program_day_id = excluded.program_day_id,
        is_extra = excluded.is_extra,
        started_at_ms = excluded.started_at_ms,
        is_paused = excluded.is_paused,
        paused_at_ms = excluded.paused_at_ms,
        accumulated_paused_ms = excluded.accumulated_paused_ms,
        notes = excluded.notes,
        exercises_json = excluded.exercises_json,
        updated_at_ms = excluded.updated_at_ms`,
      [
        session.id,
        session.profileId,
        session.name,
        session.dateKey,
        session.programId ?? null,
        session.programDayId ?? null,
        session.isExtra ? 1 : 0,
        session.startedAtMs,
        session.isPaused ? 1 : 0,
        session.pausedAtMs,
        session.accumulatedPausedMs,
        session.notes ?? null,
        JSON.stringify(session.exercises),
        nowMs,
      ]
    );
  }

  async loadActiveSession(): Promise<ActiveSession | null> {
    const row = await this.db.getFirst<ActiveSessionRow>(
      'SELECT * FROM active_session WHERE singleton_id = 1'
    );
    if (!row) return null;
    return {
      id: row.session_id,
      profileId: row.profile_id,
      name: row.name,
      dateKey: row.date_key,
      programId: row.program_id,
      programDayId: row.program_day_id,
      isExtra: row.is_extra === 1,
      startedAtMs: row.started_at_ms,
      isPaused: row.is_paused === 1,
      pausedAtMs: row.paused_at_ms,
      accumulatedPausedMs: row.accumulated_paused_ms,
      notes: row.notes ?? undefined,
      exercises: JSON.parse(row.exercises_json) as WorkoutExercise[],
    };
  }

  async clearActiveSession(): Promise<void> {
    await this.db.run('DELETE FROM active_session WHERE singleton_id = 1');
  }

  /**
   * Immediate write-through rest timer persistence (replaces legacy localStorage).
   */
  async saveRestTimerState(state: RestTimerState, nowMs = Date.now()): Promise<void> {
    await this.db.run(
      `INSERT INTO rest_timer_state (
        singleton_id, ends_at_ms, total_seconds, started_at_ms, exercise_name, acknowledged, updated_at_ms
      ) VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(singleton_id) DO UPDATE SET
        ends_at_ms = excluded.ends_at_ms,
        total_seconds = excluded.total_seconds,
        started_at_ms = excluded.started_at_ms,
        exercise_name = excluded.exercise_name,
        acknowledged = excluded.acknowledged,
        updated_at_ms = excluded.updated_at_ms`,
      [
        state.endsAtMs,
        state.totalSeconds,
        state.startedAtMs,
        state.exerciseName,
        state.acknowledged ? 1 : 0,
        nowMs,
      ]
    );
  }

  async loadRestTimerState(): Promise<RestTimerState> {
    const row = await this.db.getFirst<RestTimerRow>(
      'SELECT * FROM rest_timer_state WHERE singleton_id = 1'
    );
    if (!row) return createIdleRestTimerState();
    return {
      endsAtMs: row.ends_at_ms,
      totalSeconds: row.total_seconds,
      startedAtMs: row.started_at_ms,
      exerciseName: row.exercise_name,
      acknowledged: row.acknowledged === 1,
    };
  }

  async saveWeightEntry(profileId: string, entry: WeightEntry): Promise<void> {
    await this.db.run(
      `INSERT INTO weight_entries (id, profile_id, date_key, weight_kg, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date_key = excluded.date_key,
         weight_kg = excluded.weight_kg,
         note = excluded.note`,
      [entry.id, profileId, entry.dateKey, entry.weightKg, entry.note ?? null, entry.createdAt ?? null]
    );
  }

  async saveMeasurementEntry(profileId: string, entry: MeasurementEntry): Promise<void> {
    await this.db.run(
      `INSERT INTO measurement_entries (
        id, profile_id, date_key, waist_cm, chest_cm, arms_cm, thighs_cm,
        shoulders_cm, neck_cm, calves_cm, body_fat_pct, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        date_key = excluded.date_key,
        waist_cm = excluded.waist_cm,
        chest_cm = excluded.chest_cm,
        arms_cm = excluded.arms_cm,
        thighs_cm = excluded.thighs_cm,
        shoulders_cm = excluded.shoulders_cm,
        neck_cm = excluded.neck_cm,
        calves_cm = excluded.calves_cm,
        body_fat_pct = excluded.body_fat_pct,
        note = excluded.note`,
      [
        entry.id,
        profileId,
        entry.dateKey,
        entry.waistCm ?? null,
        entry.chestCm ?? null,
        entry.armsCm ?? null,
        entry.thighsCm ?? null,
        entry.shouldersCm ?? null,
        entry.neckCm ?? null,
        entry.calvesCm ?? null,
        entry.bodyFatPct ?? null,
        entry.note ?? null,
        entry.createdAt ?? null,
      ]
    );
  }

  async deleteWeightEntry(entryId: string): Promise<void> {
    await this.db.run('DELETE FROM weight_entries WHERE id = ?', [entryId]);
  }

  async deleteMeasurementEntry(entryId: string): Promise<void> {
    await this.db.run('DELETE FROM measurement_entries WHERE id = ?', [entryId]);
  }

  async exportVaultBundle(exportedAt = new Date().toISOString()): Promise<VaultBundle> {
    const profileRows = await this.db.getAll<ProfileRow>('SELECT * FROM profiles ORDER BY created_at ASC');
    const theme = await this.getSetting<ThemeMode>('theme', 'dark');
    const activeProfileIdSetting = await this.getSetting<string>('activeProfileId', 'default');

    const profiles: UserProfile[] = [];
    for (const row of profileRows) {
      const workouts = await this.getWorkoutsForProfile(row.id);
      const weightRows = await this.db.getAll<WeightRow>(
        'SELECT * FROM weight_entries WHERE profile_id = ? ORDER BY date_key DESC',
        [row.id]
      );
      const measurementRows = await this.db.getAll<MeasurementRow>(
        'SELECT * FROM measurement_entries WHERE profile_id = ? ORDER BY date_key DESC',
        [row.id]
      );
      const customRows = await this.db.getAll<{ definition_json: string }>(
        'SELECT definition_json FROM custom_exercises WHERE profile_id = ?',
        [row.id]
      );

      profiles.push({
        id: row.id,
        name: row.name,
        tagline: row.tagline ?? undefined,
        unit: row.unit === 'lb' ? 'lb' : 'kg',
        defaultRestSeconds: row.default_rest_seconds,
        autoStartRest: row.auto_start_rest === 1,
        hapticsEnabled: row.haptics_enabled === 1,
        soundEnabled: row.sound_enabled === 1,
        weightIncrementKg: row.weight_increment_kg,
        weightIncrementLb: row.weight_increment_lb,
        hasCompletedSetup: row.has_completed_setup === 1,
        hasDismissedEffortTip: row.has_dismissed_effort_tip === 1,
        lastBackupAt: row.last_backup_at,
        createdAt: row.created_at,
        schemaVersion: row.schema_version,
        activeProgramId: row.active_program_id,
        program: row.program_json ? (JSON.parse(row.program_json) as UserProfile['program']) : null,
        split: row.split_json ? (JSON.parse(row.split_json) as UserProfile['split']) : null,
        weightGoal: row.weight_goal_json ? (JSON.parse(row.weight_goal_json) as UserProfile['weightGoal']) : null,
        muscleTargets: JSON.parse(row.muscle_targets_json || '{}') as UserProfile['muscleTargets'],
        customExercises: customRows.map((c) => JSON.parse(c.definition_json) as ExerciseDefinition),
        workouts,
        weights: weightRows.map((w) => ({
          id: w.id,
          dateKey: w.date_key,
          weightKg: w.weight_kg,
          note: w.note ?? undefined,
          createdAt: w.created_at ?? undefined,
        })),
        measurements: measurementRows.map((m) => ({
          id: m.id,
          dateKey: m.date_key,
          waistCm: m.waist_cm,
          chestCm: m.chest_cm,
          armsCm: m.arms_cm,
          thighsCm: m.thighs_cm,
          shouldersCm: m.shoulders_cm,
          neckCm: m.neck_cm,
          calvesCm: m.calves_cm,
          bodyFatPct: m.body_fat_pct ?? null,
          note: m.note ?? undefined,
          createdAt: m.created_at ?? undefined,
        })),
      });
    }

    const activeProfileId = profiles.some((p) => p.id === activeProfileIdSetting)
      ? activeProfileIdSetting
      : (profiles[0]?.id ?? 'default');

    return {
      app: 'haki',
      version: '3.0.0',
      schemaVersion: 3,
      exportedAt,
      theme,
      activeProfileId,
      profiles,
    };
  }

  async exportEncryptedHaki(
    passphrase: string,
    cryptoPort: CryptoPort,
    exportedAt = new Date().toISOString()
  ): Promise<HakiEncryptedContainer> {
    const bundle = await this.exportVaultBundle(exportedAt);
    return encryptHakiVault(bundle as unknown as Record<string, unknown>, passphrase, cryptoPort, {
      createdAt: exportedAt,
    });
  }

  /**
   * Step 1 of mandatory two-phase restore: parse/decrypt and produce a dry-run summary
   * WITHOUT mutating any SQLite table. Defaults to `mode = 'merge'`.
   */
  async previewRestore(params: {
    readonly rawInput: string | Record<string, unknown>;
    readonly passphrase?: string;
    readonly mode?: RestoreMode;
    readonly cryptoPort?: CryptoPort;
  }): Promise<{ readonly plan: RestorePlan; readonly summary: BackupDryRunSummary }> {
    const mode: RestoreMode = params.mode ?? 'merge';
    const header = inspectBackupHeader(params.rawInput);
    if (!header.valid) {
      throw new Error(header.error ?? 'Unsupported backup file.');
    }

    let payload: Record<string, unknown>;
    if (header.isEncrypted) {
      if (!params.cryptoPort) {
        throw new Error('CryptoPort is required to decrypt a .haki backup.');
      }
      payload = await decryptHakiVault(
        params.rawInput as string | HakiEncryptedContainer,
        params.passphrase ?? '',
        params.cryptoPort
      );
    } else {
      payload =
        typeof params.rawInput === 'string'
          ? (JSON.parse(params.rawInput) as Record<string, unknown>)
          : params.rawInput;
    }

    const currentBundle = await this.exportVaultBundle();
    const plan = planVaultRestore(currentBundle, payload, mode);
    return { plan, summary: plan.summary };
  }

  /**
   * Step 2 of mandatory two-phase restore: atomically write the dry-run plan inside a single
   * SQLite WAL transaction. Any error triggers full ROLLBACK leaving existing data untouched.
   */
  async commitRestore(
    plan: RestorePlan,
    options: { readonly beforeCommitHook?: () => Promise<void> } = {}
  ): Promise<BackupDryRunSummary> {
    const bundle = plan.resultingBundle;

    await this.db.withTransaction(async () => {
      if (plan.mode === 'replace') {
        await this.db.run('DELETE FROM profiles');
      }

      for (const profile of bundle.profiles) {
        await this.upsertProfileRow(profile);

        await this.db.run('DELETE FROM custom_exercises WHERE profile_id = ?', [profile.id]);
        for (const custom of profile.customExercises) {
          await this.db.run(
            'INSERT INTO custom_exercises (id, profile_id, definition_json) VALUES (?, ?, ?)',
            [custom.id, profile.id, JSON.stringify(custom)]
          );
        }

        for (const workout of profile.workouts) {
          await this.saveWorkout(profile.id, workout);
        }

        for (const weight of profile.weights) {
          await this.saveWeightEntry(profile.id, weight);
        }

        for (const meas of profile.measurements) {
          await this.saveMeasurementEntry(profile.id, meas);
        }
      }

      await this.setSetting('activeProfileId', bundle.activeProfileId);
      await this.setSetting<ThemeMode>('theme', bundle.theme);

      if (options.beforeCommitHook) {
        await options.beforeCommitHook();
      }
    });

    return plan.summary;
  }
}
