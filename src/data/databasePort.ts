/**
 * HAKIV2 DatabasePort — Storage-Agnostic SQLite WAL Contract
 * Implemented by `expoSqliteAdapter` on Android and `nodeSqliteAdapter` in Vitest.
 */

export type SqlValue = string | number | null | Uint8Array;

export interface DatabaseRunResult {
  readonly changes: number;
  readonly lastInsertRowId?: number;
}

export interface DatabasePort {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<DatabaseRunResult>;
  getAll<T extends Record<string, unknown>>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  getFirst<T extends Record<string, unknown>>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
  withTransaction<T>(fn: () => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
