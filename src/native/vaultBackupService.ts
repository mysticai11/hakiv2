/**
 * Native Android SAF Auto-Backup & Keystore Passphrase Service
 *
 * Security & Retention Guardrails:
 * 1. Passphrase is stored EXCLUSIVELY in Android Keystore via `expo-secure-store`
 *    (NEVER in plaintext SQLite `app_settings`).
 * 2. Auto-backup stays disabled until BOTH a persisted SAF folder URI AND a Keystore
 *    passphrase are set.
 * 3. Filenames strictly follow `haki-auto-<timestamp>.haki` and retention pruning ONLY
 *    targets files matching `^haki-auto-.+\.haki$` beyond the 7 newest (manual exports
 *    and unrelated user files are NEVER touched).
 */

import { requireOptionalNativeModule } from 'expo-modules-core';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const AUTO_BACKUP_PREFIX = 'haki-auto-';
export const AUTO_BACKUP_EXT = '.haki';
export const AUTO_BACKUP_MAX_RETAIN = 7;
export const AUTO_BACKUP_REGEX = /^haki-auto-.+\.haki$/;

const KEYSTORE_PASSPHRASE_KEY = 'haki_vault_auto_backup_passphrase_v1';

export interface AutoBackupWriteResult {
  readonly fileName: string;
  readonly bytesWritten: number;
  readonly retainedCount: number;
  readonly prunedCount: number;
}

export interface AutoBackupConfigStatus {
  readonly folderUri: string | null;
  readonly hasPassphrase: boolean;
  readonly isEnabled: boolean;
  readonly isNativeSupported: boolean;
}

interface HakiVaultBackupNativeModule {
  pickBackupFolder(): Promise<string | null>;
  getPersistedFolderUri(): Promise<string | null>;
  clearPersistedFolderUri(): Promise<void>;
  writeEncryptedAutoBackup(
    folderUri: string,
    vaultJson: string,
    passphrase: string,
    timestampSlug: string,
    createdAtIso: string,
    maxRetain: number
  ): Promise<AutoBackupWriteResult>;
  encryptHakiString(
    vaultJson: string,
    passphrase: string,
    createdAtIso: string
  ): Promise<string>;
  decryptHakiString(hakiJson: string, passphrase: string): Promise<string>;
}

/**
 * Pure retention selector (100% unit-testable in Vitest, mirrors Kotlin module logic):
 * Selects ONLY files matching `^haki-auto-.+\.haki$` beyond the newest `maxRetain`.
 * Manual exports (`haki-manual-*.haki`, `backup.json`, photos, etc.) are NEVER pruned.
 */
export function selectAutoBackupFilesToPrune(
  fileNames: readonly string[],
  maxRetain = AUTO_BACKUP_MAX_RETAIN
): { readonly retained: string[]; readonly toDelete: string[]; readonly untouched: string[] } {
  const keep = Math.max(1, Math.floor(maxRetain));
  const autoFiles: string[] = [];
  const untouched: string[] = [];

  for (const name of fileNames) {
    if (AUTO_BACKUP_REGEX.test(name)) {
      autoFiles.push(name);
    } else {
      untouched.push(name);
    }
  }

  // Lexicographic descending sort works cleanly on ISO-compact timestamps `YYYYMMDD-HHMMSS`
  const sortedDesc = autoFiles.slice().sort((a, b) => b.localeCompare(a));
  return {
    retained: sortedDesc.slice(0, keep),
    toDelete: sortedDesc.slice(keep),
    untouched,
  };
}

export function formatAutoBackupTimestampSlug(nowMs: number): string {
  const d = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(
    d.getUTCHours()
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

export function buildAutoBackupFileName(nowMs: number): string {
  return `${AUTO_BACKUP_PREFIX}${formatAutoBackupTimestampSlug(nowMs)}${AUTO_BACKUP_EXT}`;
}

export function isBackupReminderDue(params: {
  readonly lastBackupAt: string | null;
  readonly completedWorkoutsCount: number;
  readonly nowMs?: number;
}): boolean {
  const nowMs = params.nowMs ?? Date.now();
  if (!params.lastBackupAt) {
    return params.completedWorkoutsCount >= 5;
  }
  const parsed = Date.parse(params.lastBackupAt);
  if (!Number.isFinite(parsed)) return params.completedWorkoutsCount >= 5;
  const ageDays = (nowMs - parsed) / 86_400_000;
  return ageDays >= 14;
}

function getNativeModule(): HakiVaultBackupNativeModule | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<HakiVaultBackupNativeModule>('HakiVaultBackup');
  } catch {
    return null;
  }
}

// Memory-only fallback for non-native preview/tests (never written to SQLite!)
let webEphemeralFolderUri: string | null = null;
let webEphemeralPassphrase: string | null = null;

export const vaultBackupService = {
  isNativeSupported(): boolean {
    return getNativeModule() !== null;
  },

  async setPassphrase(passphrase: string): Promise<void> {
    if (passphrase.trim().length < 4) {
      throw new Error('Passphrase must be at least 4 characters.');
    }
    if (Platform.OS === 'web') {
      webEphemeralPassphrase = passphrase;
      return;
    }
    await SecureStore.setItemAsync(KEYSTORE_PASSPHRASE_KEY, passphrase, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  async getPassphrase(): Promise<string | null> {
    if (Platform.OS === 'web') {
      return webEphemeralPassphrase;
    }
    try {
      return await SecureStore.getItemAsync(KEYSTORE_PASSPHRASE_KEY);
    } catch {
      return null;
    }
  },

  async clearPassphrase(): Promise<void> {
    if (Platform.OS === 'web') {
      webEphemeralPassphrase = null;
      return;
    }
    try {
      await SecureStore.deleteItemAsync(KEYSTORE_PASSPHRASE_KEY);
    } catch {
      // ignore
    }
  },

  async pickFolder(): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) {
      webEphemeralFolderUri = 'content://haki.preview/Documents/HAKI-Backups';
      return webEphemeralFolderUri;
    }
    return mod.pickBackupFolder();
  },

  async getFolderUri(): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) return webEphemeralFolderUri;
    return mod.getPersistedFolderUri();
  },

  async clearFolderUri(): Promise<void> {
    const mod = getNativeModule();
    if (!mod) {
      webEphemeralFolderUri = null;
      return;
    }
    await mod.clearPersistedFolderUri();
  },

  async getConfigStatus(): Promise<AutoBackupConfigStatus> {
    const [folderUri, passphrase] = await Promise.all([
      this.getFolderUri(),
      this.getPassphrase(),
    ]);
    const hasPassphrase = Boolean(passphrase && passphrase.length >= 4);
    return {
      folderUri,
      hasPassphrase,
      isEnabled: Boolean(folderUri && hasPassphrase),
      isNativeSupported: this.isNativeSupported(),
    };
  },

  async runAutoBackupIfConfigured(
    vaultJson: string,
    nowMs = Date.now()
  ): Promise<AutoBackupWriteResult | null> {
    const status = await this.getConfigStatus();
    if (!status.isEnabled || !status.folderUri) return null;
    const passphrase = await this.getPassphrase();
    if (!passphrase) return null;

    const mod = getNativeModule();
    const slug = formatAutoBackupTimestampSlug(nowMs);
    const createdAtIso = new Date(nowMs).toISOString();

    if (!mod) {
      // Web preview simulation (no plaintext written to SQLite)
      return {
        fileName: `${AUTO_BACKUP_PREFIX}${slug}${AUTO_BACKUP_EXT}`,
        bytesWritten: vaultJson.length,
        retainedCount: 1,
        prunedCount: 0,
      };
    }

    return mod.writeEncryptedAutoBackup(
      status.folderUri,
      vaultJson,
      passphrase,
      slug,
      createdAtIso,
      AUTO_BACKUP_MAX_RETAIN
    );
  },

  async encryptNative(
    vaultJson: string,
    passphrase: string,
    createdAtIso = new Date().toISOString()
  ): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) return null;
    return mod.encryptHakiString(vaultJson, passphrase, createdAtIso);
  },

  async decryptNative(hakiJson: string, passphrase: string): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) return null;
    return mod.decryptHakiString(hakiJson, passphrase);
  },
};
