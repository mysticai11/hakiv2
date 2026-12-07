/**
 * Production Android/iOS `expo-sqlite` Adapter (SQLite WAL + safe mutex/SAVEPOINT transactions).
 */

import * as SQLite from 'expo-sqlite';
import type { DatabasePort, DatabaseRunResult, SqlValue } from './databasePort';
import { LATEST_SCHEMA_VERSION, runMigrations } from './migrations';
import { capturePreMigrationSnapshotIfNeeded } from './preMigrationSnapshot';
import { createSafeSqlitePort } from './sqliteTransactionHelper';

export interface ExpoSqliteOpenOptions {
  readonly databaseName?: string;
}

export async function openExpoSqliteDatabase(
  options: ExpoSqliteOpenOptions = {}
): Promise<DatabasePort> {
  const dbName = options.databaseName ?? 'haki_vault_v2.db';
  const db = await SQLite.openDatabaseAsync(dbName);

  const adapter = createSafeSqlitePort({
    async exec(sql: string): Promise<void> {
      await db.execAsync(sql);
    },

    async run(sql: string, params: readonly SqlValue[] = []): Promise<DatabaseRunResult> {
      const res = await db.runAsync(sql, [...params]);
      return {
        changes: res.changes,
        lastInsertRowId: res.lastInsertRowId,
      };
    },

    async getAll<T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ): Promise<T[]> {
      return db.getAllAsync<T>(sql, [...params]);
    },

    async getFirst<T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ): Promise<T | null> {
      const row = await db.getFirstAsync<T>(sql, [...params]);
      return row ?? null;
    },

    async close(): Promise<void> {
      await db.closeAsync();
    },
  });

  await capturePreMigrationSnapshotIfNeeded(adapter, { targetVersion: LATEST_SCHEMA_VERSION });
  await runMigrations(adapter);
  return adapter;
}
