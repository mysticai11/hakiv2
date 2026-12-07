import type { DatabasePort, DatabaseRunResult, SqlValue } from './databasePort';

export interface RawSqliteExecutor {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<DatabaseRunResult>;
  getAll<T extends Record<string, unknown>>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  getFirst<T extends Record<string, unknown>>(sql: string, params?: readonly SqlValue[]): Promise<T | null>;
  close(): Promise<void>;
}

/**
 * Serializes top-level SQLite transactions via a promise-chain mutex so concurrent
 * async callers never interleave `BEGIN IMMEDIATE ... COMMIT` blocks, while nested
 * `tx.withTransaction(...)` calls inside the active transaction scope use named
 * SQLite `SAVEPOINT`s cleanly without deadlocking.
 */
export function createSafeSqlitePort(executor: RawSqliteExecutor): DatabasePort {
  let txLock: Promise<void> = Promise.resolve();
  let savepointSeq = 0;

  const makeTxScopedPort = (txDepth: number): DatabasePort => ({
    exec: (sql) => executor.exec(sql),
    run: (sql, params) => executor.run(sql, params),
    getAll: (sql, params) => executor.getAll(sql, params),
    getFirst: (sql, params) => executor.getFirst(sql, params),
    close: () => executor.close(),
    withTransaction: async <T>(fn: (tx: DatabasePort) => Promise<T>): Promise<T> => {
      savepointSeq += 1;
      const spName = `haki_sp_${txDepth}_${savepointSeq}`;
      await executor.exec(`SAVEPOINT ${spName}`);
      try {
        const result = await fn(makeTxScopedPort(txDepth + 1));
        await executor.exec(`RELEASE SAVEPOINT ${spName}`);
        return result;
      } catch (err) {
        try {
          await executor.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
          await executor.exec(`RELEASE SAVEPOINT ${spName}`);
        } catch {
          // Preserve root exception if SQLite auto-rolled back or savepoint disappeared
        }
        throw err;
      }
    },
  });

  const runRootTransaction = async <T>(fn: (tx: DatabasePort) => Promise<T>): Promise<T> => {
    const previous = txLock;
    let releaseLock!: () => void;
    txLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    await previous;
    let begun = false;
    try {
      await executor.exec('BEGIN IMMEDIATE');
      begun = true;
      const result = await fn(makeTxScopedPort(1));
      await executor.exec('COMMIT');
      begun = false;
      return result;
    } catch (err) {
      if (begun) {
        try {
          await executor.exec('ROLLBACK');
        } catch {
          // Never mask original SQLite/application error with secondary ROLLBACK error
        }
      }
      throw err;
    } finally {
      releaseLock();
    }
  };

  return {
    exec: (sql) => executor.exec(sql),
    run: (sql, params) => executor.run(sql, params),
    getAll: (sql, params) => executor.getAll(sql, params),
    getFirst: (sql, params) => executor.getFirst(sql, params),
    withTransaction: runRootTransaction,
    close: () => executor.close(),
  };
}
