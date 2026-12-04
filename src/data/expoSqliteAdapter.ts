/**
 * Production Android `expo-sqlite` Adapter (WAL + SQLCipher ready)
 */

import * as SQLite from 'expo-sqlite';
import type { DatabasePort, DatabaseRunResult, SqlValue } from './databasePort';
import { runMigrations } from './migrations';

export interface ExpoSqliteOpenOptions {
  readonly databaseName?: string;
  readonly sqlCipherKeyHex?: string | null;
}

export async function openExpoSqliteDatabase(
  options: ExpoSqliteOpenOptions = {}
): Promise<DatabasePort> {
  const dbName = options.databaseName ?? 'haki_vault_v2.db';
  const db = await SQLite.openDatabaseAsync(dbName);

  if (options.sqlCipherKeyHex) {
    // Escaped strictly hex-only key guard before PRAGMA key
    if (!/^[0-9a-fA-F]{64}$/.test(options.sqlCipherKeyHex)) {
      throw new Error('SQLCipher key must be a 64-character hex string.');
    }
    await db.execAsync(`PRAGMA key = "x'${options.sqlCipherKeyHex}'";`);
  }

  let txDepth = 0;

  const adapter: DatabasePort = {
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

    async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
      txDepth += 1;
      const isRoot = txDepth === 1;
      if (isRoot) {
        await db.execAsync('BEGIN IMMEDIATE');
      }
      try {
        const result = await fn();
        if (isRoot) {
          await db.execAsync('COMMIT');
        }
        return result;
      } catch (err) {
        if (isRoot) {
          await db.execAsync('ROLLBACK');
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },

    async close(): Promise<void> {
      await db.closeAsync();
    },
  };

  await runMigrations(adapter);
  return adapter;
}
