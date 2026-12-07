/**
 * Real SQLite WAL Adapter backed by Node 22 built-in `node:sqlite` (`DatabaseSync`).
 * Used by Vitest so persistence tests execute against a genuine SQLite engine
 * with WAL journal mode, foreign-key cascades, mutex transactions, and SAVEPOINT nesting.
 */

import { DatabaseSync } from 'node:sqlite';
import type { DatabasePort, DatabaseRunResult, SqlValue } from './databasePort';
import { runMigrations } from './migrations';
import { createSafeSqlitePort } from './sqliteTransactionHelper';

export async function openNodeSqliteDatabase(filename = ':memory:'): Promise<DatabasePort> {
  const db = new DatabaseSync(filename);

  const adapter = createSafeSqlitePort({
    async exec(sql: string): Promise<void> {
      db.exec(sql);
    },

    async run(sql: string, params: readonly SqlValue[] = []): Promise<DatabaseRunResult> {
      const stmt = db.prepare(sql);
      const res = stmt.run(...params);
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowId: Number(res.lastInsertRowid ?? 0),
      };
    },

    async getAll<T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ): Promise<T[]> {
      const stmt = db.prepare(sql);
      return stmt.all(...params) as T[];
    },

    async getFirst<T extends Record<string, unknown>>(
      sql: string,
      params: readonly SqlValue[] = []
    ): Promise<T | null> {
      const stmt = db.prepare(sql);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },

    async close(): Promise<void> {
      db.close();
    },
  });

  await runMigrations(adapter);
  return adapter;
}
