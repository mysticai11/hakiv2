/**
 * Web Preview Platform Database Bootstrapper (`.web.ts` resolved by Metro on Web).
 */

import { VaultRepository } from './vaultRepository';
import { createWebMemoryDatabase } from './webMemoryDatabase';

export { createWebMemoryDatabase };

let cachedRepoPromise: Promise<VaultRepository> | null = null;

export function resetPlatformVaultRepositoryCache(): void {
  cachedRepoPromise = null;
}

export function getPlatformVaultRepository(): Promise<VaultRepository> {
  if (!cachedRepoPromise) {
    cachedRepoPromise = Promise.resolve(new VaultRepository(createWebMemoryDatabase()));
  }
  return cachedRepoPromise;
}
