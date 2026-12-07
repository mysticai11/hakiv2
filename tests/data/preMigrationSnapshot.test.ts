import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DatabasePort, SqlValue } from '../../src/data/databasePort';
import { LATEST_SCHEMA_VERSION, MIGRATIONS, runMigrations } from '../../src/data/migrations';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import {
  capturePreMigrationSnapshotIfNeeded,
  type SnapshotStoragePort,
} from '../../src/data/preMigrationSnapshot';
import { createSafeSqlitePort } from '../../src/data/sqliteTransactionHelper';
import { VaultRepository } from '../../src/data/vaultRepository';
import type { VaultBundle } from '../../src/domain/types';

async function openPreV3Database(): Promise<DatabasePort> {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  const db = createSafeSqlitePort({
    exec: async (sql) => {
      raw.exec(sql);
    },
    run: async (sql, params: readonly SqlValue[] = []) => {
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
  await db.exec(
    `CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL, applied_at TEXT NOT NULL)`
  );
  for (const m of MIGRATIONS.filter((item) => item.version < 3)) {
    await m.run(db);
    await db.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [
      m.version,
      m.name,
      '2026-12-01T08:00:00.000Z',
    ]);
  }
  await db.exec('PRAGMA user_version = 2');
  return db;
}

describe('Sprint 0.5 — Pre-Migration Vault Snapshot Safety Net', () => {
  it('exports full vault via VaultRepository and retains restorable JSON before v3 migration', async () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'haki-pre-mig-'));
    try {
      const db = await openPreV3Database();
      const repo = new VaultRepository(db);
      await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');

      // Seed valid v2 workout + exercise + set rows (before v3 columns exist)
      await db.run(
        `INSERT INTO workouts (id, profile_id, date_key, name, duration_minutes, notes)
         VALUES (?, ?, ?, ?, ?, NULL)`,
        ['wk_snap_01', 'default', '2026-12-05', 'Pre-v3 Heavy Push', 48]
      );
      await db.run(
        `INSERT INTO workout_exercises (id, workout_id, position, exercise_id, name, primary_muscle)
         VALUES (?, ?, 0, ?, ?, ?)`,
        ['ex_snap_1', 'wk_snap_01', 'bench', 'Flat Barbell Bench Press', 'chest']
      );
      await db.run(
        `INSERT INTO workout_sets (id, workout_exercise_id, set_number, weight_kg, reps, set_type, is_completed, is_pr)
         VALUES (?, ?, 1, 100, 5, 'working', 1, 1)`,
        ['s1', 'ex_snap_1']
      );
      await repo.saveWeightEntry('default', {
        id: 'wt_snap_01',
        dateKey: '2026-12-05',
        weightKg: 79.1,
      });

      const fsStorage: SnapshotStoragePort = {
        async writeSnapshot(fileName, content) {
          const outPath = path.join(tmpDir, fileName);
          writeFileSync(outPath, content, 'utf8');
          return outPath;
        },
      };

      const record = await capturePreMigrationSnapshotIfNeeded(db, {
        targetVersion: 3,
        storage: fsStorage,
        nowIso: '2026-12-06T09:00:00.000Z',
      });

      expect(record).not.toBeNull();
      expect(record?.targetVersion).toBe(3);
      expect(record?.previousVersion).toBe(2);
      expect(record?.bytes).toBeGreaterThan(100);

      const snapshotRaw = readFileSync(record!.uri, 'utf8');
      const parsed = JSON.parse(snapshotRaw) as VaultBundle;
      expect(parsed.profiles[0]?.workouts[0]?.id).toBe('wk_snap_01');
      expect(parsed.profiles[0]?.weights[0]?.weightKg).toBe(79.1);

      // Idempotent second call must retain original snapshot without overwriting
      const second = await capturePreMigrationSnapshotIfNeeded(db, {
        targetVersion: 3,
        storage: {
          async writeSnapshot() {
            throw new Error('Should not rewrite existing v3 pre-migration snapshot');
          },
        },
        nowIso: '2026-12-06T09:05:00.000Z',
      });
      expect(second?.uri).toBe(record?.uri);

      // Upgrade v2 -> v3 after snapshot succeeds cleanly
      expect(await runMigrations(db)).toBe(LATEST_SCHEMA_VERSION);
      expect((await repo.getWorkoutsForProfile('default'))[0]?.id).toBe('wk_snap_01');

      // Verify snapshot is restorable cleanly into a fresh database
      const freshDb = await openNodeSqliteDatabase(':memory:');
      const freshRepo = new VaultRepository(freshDb);
      const { plan, summary } = await freshRepo.previewRestore({ rawInput: snapshotRaw, mode: 'replace' });
      expect(summary.workoutsAdded).toBe(1);
      await freshRepo.commitRestore(plan);
      expect((await freshRepo.getWorkoutsForProfile('default'))[0]?.id).toBe('wk_snap_01');

      await db.close();
      await freshDb.close();
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('skips snapshot when database is already at or above targetVersion', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile();

    const skipped = await capturePreMigrationSnapshotIfNeeded(db, {
      targetVersion: 2,
      storage: {
        async writeSnapshot() {
          throw new Error('Should not run snapshot when already at v2');
        },
      },
    });
    expect(skipped).toBeNull();
    await db.close();
  });
});
