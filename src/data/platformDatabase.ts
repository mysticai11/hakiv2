/**
 * Platform Database Bootstrapper:
 * - Android / iOS: Real SQLite WAL via `expo-sqlite` (`openExpoSqliteDatabase`).
 * - Web / Fallback: Shared in-memory `DatabasePort` (`createWebMemoryDatabase`).
 *
 * Failure-safe: Never caches a rejected promise in `cachedRepoPromise` so Retry works cleanly.
 */

import { Platform } from 'react-native';
import { VaultRepository } from './vaultRepository';
import { createWebMemoryDatabase } from './webMemoryDatabase';

let cachedRepoPromise: Promise<VaultRepository> | null = null;

export function resetPlatformVaultRepositoryCache(): void {
  cachedRepoPromise = null;
}

export function getPlatformVaultRepository(): Promise<VaultRepository> {
  if (!cachedRepoPromise) {
    const attempt = (async () => {
      if (Platform.OS === 'web') {
        return new VaultRepository(createWebMemoryDatabase());
      }
      const mod = await import('./expoSqliteAdapter');
      const db = await mod.openExpoSqliteDatabase({ databaseName: 'haki_vault_v2.db' });
      return new VaultRepository(db);
    })();

    cachedRepoPromise = attempt.catch((err) => {
      if (cachedRepoPromise === attempt) {
        cachedRepoPromise = null;
      }
      throw err;
    });
  }
  return cachedRepoPromise;
}
