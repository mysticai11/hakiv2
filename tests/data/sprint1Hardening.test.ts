import { DatabaseSync } from 'node:sqlite';
import { Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DatabasePort, SqlValue } from '../../src/data/databasePort';
import {
  LATEST_SCHEMA_VERSION,
  MIGRATIONS,
  runMigrations,
} from '../../src/data/migrations';
import { nodeCryptoAdapter } from '../../src/data/nodeCryptoAdapter';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { createSafeSqlitePort } from '../../src/data/sqliteTransactionHelper';
import {
  EXPORTED_APP_SETTING_KEYS,
  VaultRepository,
} from '../../src/data/vaultRepository';
import {
  decryptHakiVault,
  encryptHakiVault,
  HAKI_MIN_PASSPHRASE_LENGTH,
} from '../../src/domain/backup/hakiCodec';
import type { ActiveSession, WorkoutRecord } from '../../src/domain/types';
import { triggerWebBlobDownload } from '../../src/native/exportResult';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';

function openRawNodePort(db: DatabaseSync): DatabasePort {
  return createSafeSqlitePort({
    exec: async (sql) => {
      db.exec(sql);
    },
    run: async (sql, params: readonly SqlValue[] = []) => {
      const res = db.prepare(sql).run(...(params as []));
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowId: Number(res.lastInsertRowid ?? 0),
      };
    },
    getAll: async <T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ) => db.prepare(sql).all(...(params as [])) as T[],
    getFirst: async <T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ) => ((db.prepare(sql).get(...(params as [])) as T | undefined) ?? null),
    close: async () => {
      db.close();
    },
  });
}

describe('Sprint 1 — Persistence, Migration, Transaction & Crypto Hardening', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useActiveSessionStore.setState({
      status: 'loading',
      errorMessage: null,
      profile: null,
      activeSession: null,
      lastDeletedSet: null,
      lastDeletedWeight: null,
      lastDeletedMeasurement: null,
      lastCompletedSummary: null,
      exerciseStickyNotes: {},
    });
  });

  it('upgrades a real v1/v2 database cleanly to v3, preserves multi-profile custom exercises, and heals stale PRs', async () => {
    const raw = new DatabaseSync(':memory:');
    raw.exec('PRAGMA foreign_keys = ON;');
    const port = openRawNodePort(raw);

    await port.exec(
      `CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)`
    );
    // Apply only v1 & v2 migrations manually to simulate an existing user install before Sprint 1
    for (const m of MIGRATIONS.filter((item) => item.version < 3)) {
      await m.run(port);
      await port.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
        m.version,
        m.name,
        '2026-11-01T00:00:00.000Z',
      ]);
    }
    await port.exec('PRAGMA user_version = 2');

    // Seed two profiles + custom exercise on profile_a + workouts with stale historical PRs
    await port.run(
      `INSERT INTO profiles (id, name, unit, default_rest_seconds, auto_start_rest, haptics_enabled, sound_enabled, weight_increment_kg, weight_increment_lb, has_completed_setup, has_dismissed_effort_tip, created_at, schema_version)
       VALUES (?, ?, 'kg', 90, 1, 1, 0, 2.5, 5, 1, 0, ?, 2)`,
      ['profile_a', 'Lifter A', '2026-11-01T08:00:00.000Z']
    );
    await port.run(
      `INSERT INTO profiles (id, name, unit, default_rest_seconds, auto_start_rest, haptics_enabled, sound_enabled, weight_increment_kg, weight_increment_lb, has_completed_setup, has_dismissed_effort_tip, created_at, schema_version)
       VALUES (?, ?, 'lb', 90, 1, 1, 0, 2.5, 5, 1, 0, ?, 2)`,
      ['profile_b', 'Lifter B', '2026-11-02T08:00:00.000Z']
    );

    await port.run(
      `INSERT INTO custom_exercises (id, profile_id, definition_json) VALUES (?, ?, ?)`,
      [
        'custom_press',
        'profile_a',
        JSON.stringify({
          id: 'custom_press',
          name: 'Custom Press A',
          primaryMuscle: 'chest',
          movementPattern: 'push_horizontal',
          equipment: 'barbell',
          swapGroup: 'bench',
          sets: 3,
          reps: '8',
          rest: 90,
          cue: 'Control eccentric',
          isCustom: true,
        }),
      ]
    );

    // Three workouts:
    // - wk_0: 70kgx5 on Nov 05 (first-ever baseline -> D2 requires isPR = false)
    // - wk__1: 100kgx5 on Nov 10 (beats prior 70kg, wrongly marked is_pr=0, legacy __ IDs -> heals to true)
    // - wk_2: 90kgx5 on Nov 15 (90 < 100, stale is_pr=1 -> heals to false)
    await port.run(
      `INSERT INTO workouts (id, profile_id, date_key, name, duration_minutes, notes) VALUES (?, ?, ?, ?, ?, NULL)`,
      ['wk_0', 'profile_a', '2026-11-05', 'Day 0', 45]
    );
    await port.run(
      `INSERT INTO workout_exercises (id, workout_id, position, exercise_id, name, primary_muscle) VALUES (?, ?, 0, ?, ?, ?)`,
      ['ex_0', 'wk_0', 'bench', 'Flat Barbell Bench Press', 'chest']
    );
    await port.run(
      `INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, set_type, is_completed, is_pr) VALUES (?, ?, 1, 70, 5, 'working', 1, 1)`,
      ['set_0', 'ex_0']
    );

    await port.run(
      `INSERT INTO workouts (id, profile_id, date_key, name, duration_minutes, notes) VALUES (?, ?, ?, ?, ?, NULL)`,
      ['wk__1', 'profile_a', '2026-11-10', 'Day 1', 45]
    );
    await port.run(
      `INSERT INTO workout_exercises (id, workout_id, position, exercise_id, name, primary_muscle) VALUES (?, ?, 0, ?, ?, ?)`,
      ['wk__1__ex_1', 'wk__1', 'bench', 'Flat Barbell Bench Press', 'chest']
    );
    await port.run(
      `INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, set_type, is_completed, is_pr) VALUES (?, ?, 1, 100, 5, 'working', 1, 0)`,
      ['wk__1__set_1', 'wk__1__ex_1']
    );

    await port.run(
      `INSERT INTO workouts (id, profile_id, date_key, name, duration_minutes, notes) VALUES (?, ?, ?, ?, ?, NULL)`,
      ['wk_2', 'profile_a', '2026-11-15', 'Day 2', 45]
    );
    await port.run(
      `INSERT INTO workout_exercises (id, workout_id, position, exercise_id, name, primary_muscle) VALUES (?, ?, 0, ?, ?, ?)`,
      ['ex_2', 'wk_2', 'bench', 'Flat Barbell Bench Press', 'chest']
    );
    await port.run(
      `INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, set_type, is_completed, is_pr) VALUES (?, ?, 1, 90, 5, 'working', 1, 1)`,
      ['set_2', 'ex_2']
    );

    const finalVer = await runMigrations(port);
    expect(finalVer).toBe(LATEST_SCHEMA_VERSION);
    expect(LATEST_SCHEMA_VERSION).toBe(5);

    const versionRow = await port.getFirst<{ max_ver: number }>(
      'SELECT MAX(version) AS max_ver FROM schema_migrations'
    );
    expect(Number(versionRow?.max_ver ?? 0)).toBe(5);

    // Multi-profile custom_exercises composite PK (profile_id, id) allows duplicate id across profiles
    const repo = new VaultRepository(port);
    await repo.saveCustomExercise('profile_b', {
      id: 'custom_press',
      name: 'Custom Press B',
      primaryMuscle: 'shoulders',
      movementPattern: 'push_vertical',
      equipment: 'dumbbell',
      swapGroup: 'overhead_press',
      sets: 3,
      reps: '10',
      rest: 90,
      cue: 'Ribs down',
      isCustom: true,
    });

    const workoutsA = await repo.getWorkoutsForProfile('profile_a');
    const wk0 = workoutsA.find((w) => w.id === 'wk_0');
    const wk1 = workoutsA.find((w) => w.id === 'wk__1');
    const wk2 = workoutsA.find((w) => w.id === 'wk_2');
    expect(wk0?.exercises[0]?.sets[0]?.isPR).toBe(false);
    expect(wk1?.exercises[0]?.sets[0]?.isPR).toBe(true);
    expect(wk2?.exercises[0]?.sets[0]?.isPR).toBe(false);

    const bundle = await repo.exportVaultBundle();
    expect(bundle.profiles.find((p) => p.id === 'profile_a')?.customExercises[0]?.name).toBe(
      'Custom Press A'
    );
    expect(bundle.profiles.find((p) => p.id === 'profile_b')?.customExercises[0]?.name).toBe(
      'Custom Press B'
    );

    await port.close();
  });

  it('serializes concurrent transactions via mutex and isolates nested SAVEPOINT failures', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    await db.exec('CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, val INTEGER NOT NULL)');

    await Promise.all([
      db.withTransaction(async (tx) => {
        await tx.run('INSERT INTO items (id, val) VALUES (?, ?)', ['t1', 1]);
      }),
      db.withTransaction(async (tx) => {
        await tx.run('INSERT INTO items (id, val) VALUES (?, ?)', ['t2', 2]);
      }),
      db.withTransaction(async (tx) => {
        await tx.run('INSERT INTO items (id, val) VALUES (?, ?)', ['t3', 3]);
      }),
    ]);

    await db.withTransaction(async (outer) => {
      await outer.run('INSERT INTO items (id, val) VALUES (?, ?)', ['outer_ok', 10]);
      await expect(
        outer.withTransaction(async (inner) => {
          await inner.run('INSERT INTO items (id, val) VALUES (?, ?)', ['inner_fail', 99]);
          throw new Error('inner rollback trigger');
        })
      ).rejects.toThrow('inner rollback trigger');
    });

    const rows = await db.getAll<{ id: string; val: number }>('SELECT id, val FROM items ORDER BY id');
    expect(rows.map((r) => r.id)).toEqual(['outer_ok', 't1', 't2', 't3']);

    await db.close();
  });

  it('preserves original SQL error without masking and keeps mutex usable if ROLLBACK throws', async () => {
    let failRollback = true;
    const port = createSafeSqlitePort({
      exec: async (sql) => {
        if (sql.startsWith('ROLLBACK') && failRollback) {
          throw new Error('rollback secondary failure');
        }
      },
      run: async (sql) => {
        if (sql.includes('TRIGGER_FAIL')) {
          throw new Error('root primary sqlite error');
        }
        return { changes: 0, lastInsertRowId: 0 };
      },
      getAll: async () => [],
      getFirst: async () => null,
      close: async () => undefined,
    });

    await expect(
      port.withTransaction(async (tx) => {
        await tx.run('INSERT TRIGGER_FAIL');
      })
    ).rejects.toThrow('root primary sqlite error');

    failRollback = false;
    await expect(
      port.withTransaction(async (tx) => {
        await tx.run('SELECT 1');
      })
    ).resolves.toBeUndefined();
  });

  it('keeps activeSession intact when finalizeWorkoutTransaction fails atomically (Sprint 1.2)', async () => {
    const raw = new DatabaseSync(':memory:');
    raw.exec('PRAGMA foreign_keys = ON;');
    let failActiveClear = false;
    const db = createSafeSqlitePort({
      exec: async (sql) => {
        raw.exec(sql);
      },
      run: async (sql, params: readonly SqlValue[] = []) => {
        if (failActiveClear && sql.includes('DELETE FROM active_session')) {
          throw new Error('disk full');
        }
        const res = raw.prepare(sql).run(...(params as []));
        return {
          changes: Number(res.changes ?? 0),
          lastInsertRowId: Number(res.lastInsertRowid ?? 0),
        };
      },
      getAll: async <T extends Record<string, unknown>>(
        sql: string,
        params: readonly SqlValue[] = []
      ) => raw.prepare(sql).all(...(params as [])) as T[],
      getFirst: async <T extends Record<string, unknown>>(
        sql: string,
        params: readonly SqlValue[] = []
      ) => ((raw.prepare(sql).get(...(params as [])) as T | undefined) ?? null),
      close: async () => {
        raw.close();
      },
    });
    await runMigrations(db);
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile('2026-12-06T08:00:00.000Z');

    const nowMs = 1_765_000_000_000;
    const active: ActiveSession = {
      id: 'sess_atomic_fail',
      profileId: 'default',
      name: 'Upper A',
      dateKey: '2026-12-06',
      startedAtMs: nowMs,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [
        {
          id: 'ex_1',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            {
              id: 's_1',
              setNumber: 1,
              weightKg: 80,
              reps: 8,
              setType: 'working',
              isCompleted: true,
              isPR: true,
            },
          ],
        },
      ],
    };
    await repo.saveActiveSession(active, nowMs);

    failActiveClear = true;

    const workout: WorkoutRecord = {
      id: active.id,
      profileId: 'default',
      dateKey: active.dateKey,
      name: active.name,
      durationMinutes: 30,
      exercises: active.exercises,
    };

    await expect(
      repo.finalizeWorkoutTransaction({
        profileId: 'default',
        workout,
        nowMs: nowMs + 60_000,
      })
    ).rejects.toThrow('disk full');

    failActiveClear = false;
    expect(await repo.getWorkoutsForProfile('default')).toHaveLength(0);
    expect((await repo.loadActiveSession())?.id).toBe('sess_atomic_fail');

    await db.close();
  });

  it('coalesces rapid updateSetValues bursts and flushes final state on flushPendingSessionWrites', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    const saveSpy = vi.spyOn(repo, 'saveActiveSession');

    await useActiveSessionStore.getState().startEmptySession('Coalesce Test', '2026-12-06');
    await useActiveSessionStore.getState().addExerciseToSession('bench');

    saveSpy.mockClear();

    const burst = Array.from({ length: 5 }, (_, idx) => {
      const i = idx + 1;
      return useActiveSessionStore
        .getState()
        .updateSetValues(0, 0, { weightKg: 60 + i * 2.5, reps: 5 + i });
    });
    expect(saveSpy).toHaveBeenCalledTimes(0);

    await useActiveSessionStore.getState().flushPendingSessionWrites();
    await Promise.all(burst);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    const persisted = await repo.loadActiveSession();
    expect(persisted?.exercises[0]?.sets[0]?.weightKg).toBe(72.5);
    expect(persisted?.exercises[0]?.sets[0]?.reps).toBe(10);

    await db.close();
  });

  it('promotes the next-highest historical set to isPR when the PR workout is deleted', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();

    const makeWk = (id: string, dateKey: string, weightKg: number, isPR: boolean): WorkoutRecord => ({
      id,
      dateKey,
      name: id,
      durationMinutes: 40,
      exercises: [
        {
          id: `${id}_e1`,
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [
            { id: `${id}_s1`, setNumber: 1, weightKg, reps: 5, setType: 'working', isCompleted: true, isPR },
          ],
        },
      ],
    });

    await repo.saveWorkout('default', makeWk('wk1', '2026-12-01', 80, true));
    await repo.saveWorkout('default', makeWk('wk2', '2026-12-03', 100, true));
    await repo.saveWorkout('default', makeWk('wk3', '2026-12-05', 95, false));
    await useActiveSessionStore.getState().hydrate();

    await useActiveSessionStore.getState().deleteWorkoutRecord('wk2');
    const remaining = await repo.getWorkoutsForProfile('default');
    const wk3After = remaining.find((w) => w.id === 'wk3');
    expect(wk3After?.exercises[0]?.sets[0]?.isPR).toBe(true);

    await db.close();
  });

  it('round-trips every allowlisted app_settings key and clears active session on replace restore', async () => {
    const db1 = await openNodeSqliteDatabase(':memory:');
    const repo1 = new VaultRepository(db1);
    await repo1.ensureDefaultProfile('2026-12-01T08:00:00.000Z');

    const expectedSettings: Record<string, unknown> = {
      theme: 'light',
      theme_preference: 'light',
      training_insights_enabled: false,
      activeProfileId: 'default',
      bar_weight_kg: 15,
      available_plates_kg: [20, 10, 5],
      volume_landmark_preset: 'advanced',
      exercise_sticky_notes: { bench: 'Pause 1s on chest' },
      auto_advance_exercise: false,
      profile_display_name: 'Haki Lifter',
      profile_avatar_uri: null,
      profile_goal: 'strength',
      gym_setup: 'full_gym',
      onboarding_completed: true,
      strategy_assignments: { bench: 'top_set_backoff' },
      schedule_overrides: [],
      resolved_misses: [],
      rolling_cycle: null,
      mesocycles: [],
      chapters: [],
      csv_saved_mappings: { 'Bench Press': 'bench' },
      athlete_sex: 'unspecified',
      notes_date_order: 'dmy',
      sound_level: 'subtle',
      excluded_muscles: ['calves'],
      exercise_baselines: {},
      exercise_setup_pins: {},
      import_batches: [],
    };

    for (const [k, v] of Object.entries(expectedSettings)) {
      await repo1.setSetting(k, v);
    }

    const bundle = await repo1.exportVaultBundle('2026-12-06T10:00:00.000Z');
    expect(Object.keys(bundle.settings ?? {}).sort()).toEqual([...EXPORTED_APP_SETTING_KEYS].sort());

    const db2 = await openNodeSqliteDatabase(':memory:');
    const repo2 = new VaultRepository(db2);
    await repo2.ensureDefaultProfile('2026-12-01T08:00:00.000Z');
    await repo2.saveActiveSession({
      id: 'stale_active',
      profileId: 'default',
      name: 'Old Active',
      dateKey: '2026-12-05',
      startedAtMs: 1_765_000_000_000,
      isPaused: false,
      pausedAtMs: null,
      accumulatedPausedMs: 0,
      exercises: [],
    });

    const { plan } = await repo2.previewRestore({
      rawInput: bundle as unknown as Record<string, unknown>,
      mode: 'replace',
    });
    await repo2.commitRestore(plan);

    expect(await repo2.loadActiveSession()).toBeNull();
    for (const [k, expected] of Object.entries(expectedSettings)) {
      expect(await repo2.getSetting(k, null)).toEqual(expected);
    }

    await db1.close();
    await db2.close();
  });

  it('enforces >= 8 chars on encrypt while allowing < 8 chars on decrypt for legacy .haki files', async () => {
    expect(HAKI_MIN_PASSPHRASE_LENGTH).toBe(8);
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');
    const bundle = await repo.exportVaultBundle();
    await db.close();

    const payload = bundle as unknown as Record<string, unknown>;
    await expect(
      encryptHakiVault(payload, 'short7', nodeCryptoAdapter)
    ).rejects.toThrow(/8 characters/);

    const container = await encryptHakiVault(payload, 'strongpass8', nodeCryptoAdapter);
    const decrypted = await decryptHakiVault(
      JSON.stringify(container),
      'strongpass8',
      nodeCryptoAdapter
    );
    expect(decrypted.schemaVersion).toBe(bundle.schemaVersion);

    await expect(
      decryptHakiVault(JSON.stringify(container), '1234', nodeCryptoAdapter)
    ).rejects.toThrow(/Incorrect passphrase|corrupted/i);
  });

  it('returns unsupported off web and triggers real Blob download + URL cleanup on web', () => {
    const nonWeb = triggerWebBlobDownload('haki-backup.json', '{"ok":true}', 'application/json');
    expect(nonWeb.status).toBe('unsupported');

    const clickSpy = vi.fn();
    const removeSpy = vi.fn();
    const appendSpy = vi.fn();
    const anchorMock = {
      href: '',
      download: '',
      style: { display: '' },
      click: clickSpy,
      remove: removeSpy,
    };

    const origOS = Platform.OS;
    const origDoc = (globalThis as { document?: unknown }).document;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;

    (Platform as { OS: string }).OS = 'web';
    Object.assign(globalThis, {
      document: {
        createElement: vi.fn(() => anchorMock),
        body: { appendChild: appendSpy },
      },
    });
    URL.createObjectURL = vi.fn(() => 'blob:haki-test');
    URL.revokeObjectURL = vi.fn();

    try {
      const res = triggerWebBlobDownload('haki-backup.json', '{"ok":true}', 'application/json');
      expect(res.status).toBe('written');
      expect(anchorMock.download).toBe('haki-backup.json');
      expect(appendSpy).toHaveBeenCalledWith(anchorMock);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(removeSpy).toHaveBeenCalledTimes(1);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:haki-test');
    } finally {
      (Platform as { OS: string }).OS = origOS;
      Object.assign(globalThis, { document: origDoc });
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
