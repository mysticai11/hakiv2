/**
 * Real SQLite WAL Adapter backed by Node 22 built-in `node:sqlite` (`DatabaseSync`).
 * Used by Vitest so Stage 2 persistence tests execute against a genuine SQLite engine
 * with WAL journal mode, foreign-key cascades, and real transactional rollbacks.
 */

import { DatabaseSync } from 'node:sqlite';
import type { DatabasePort, DatabaseRunResult, SqlValue } from './databasePort';
import { runMigrations } from './migrations';

export async function openNodeSqliteDatabase(filename = ':memory:'): Promise<DatabasePort> {
  const db = new DatabaseSync(filename);
  let txDepth = 0;

  const adapter: DatabasePort = {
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

    async withTransaction<T>(fn: () => Promise<T>): Promise<T> {
      txDepth += 1;
      const isRoot = txDepth === 1;
      if (isRoot) {
        db.exec('BEGIN IMMEDIATE');
      }
      try {
        const result = await fn();
        if (isRoot) {
          db.exec('COMMIT');
        }
        return result;
      } catch (err) {
        if (isRoot) {
          db.exec('ROLLBACK');
        }
        throw err;
      } finally {
        txDepth -= 1;
      }
    },

    async close(): Promise<void> {
      db.close();
    },
  };

  await runMigrations(adapter);
  return adapter;
}
