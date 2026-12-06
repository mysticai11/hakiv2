/**
 * Native Android SAF Auto-Backup, Keystore Passphrase & Cross-Platform `.haki` Codec Bridge
 */

import { requireOptionalNativeModule } from 'expo-modules-core';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { isWebCryptoSupported, webCryptoAdapter } from '../data/webCryptoAdapter';
import {
  decryptHakiVault,
  encryptHakiVault,
  HAKI_MIN_PASSPHRASE_LENGTH,
} from '../domain/backup/hakiCodec';
import type { ExportResult, ExportResultStatus } from './exportResult';

export const AUTO_BACKUP_PREFIX = 'haki-auto-';
export const AUTO_BACKUP_EXT = '.haki';
export const AUTO_BACKUP_MAX_RETAIN = 7;
export const AUTO_BACKUP_REGEX = /^haki-auto-.+\.haki$/;

const KEYSTORE_PASSPHRASE_KEY = 'haki_vault_auto_backup_passphrase_v1';

export interface AutoBackupWriteResult {
  readonly status: ExportResultStatus;
  readonly message: string;
  readonly fileName?: string;
  readonly bytesWritten?: number;
  readonly retainedCount?: number;
  readonly prunedCount?: number;
}

export interface AutoBackupConfigStatus {
  readonly folderUri: string | null;
  readonly hasPassphrase: boolean;
  readonly isEnabled: boolean;
  readonly isNativeSupported: boolean;
}

interface NativeAutoBackupWriteResponse {
  readonly fileName: string;
  readonly bytesWritten: number;
  readonly retainedCount: number;
  readonly prunedCount: number;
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
  ): Promise<NativeAutoBackupWriteResponse>;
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

export const vaultBackupService = {
  isNativeSupported(): boolean {
    return getNativeModule() !== null;
  },

  canUseCrossPlatformCrypto(): boolean {
    return getNativeModule() !== null || isWebCryptoSupported();
  },

  async setPassphrase(passphrase: string): Promise<void> {
    if (passphrase.trim().length < HAKI_MIN_PASSPHRASE_LENGTH) {
      throw new Error(`Passphrase must be at least ${HAKI_MIN_PASSPHRASE_LENGTH} characters.`);
    }
    if (Platform.OS === 'web') {
      throw new Error('Hardware Keystore passphrase storage requires native Android.');
    }
    await SecureStore.setItemAsync(KEYSTORE_PASSPHRASE_KEY, passphrase, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  async getPassphrase(): Promise<string | null> {
    if (Platform.OS === 'web') {
      return null;
    }
    try {
      return await SecureStore.getItemAsync(KEYSTORE_PASSPHRASE_KEY);
    } catch {
      return null;
    }
  },

  async clearPassphrase(): Promise<void> {
    if (Platform.OS === 'web') return;
    try {
      await SecureStore.deleteItemAsync(KEYSTORE_PASSPHRASE_KEY);
    } catch {
      // ignore
    }
  },

  async pickFolder(): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) {
      return null;
    }
    return mod.pickBackupFolder();
  },

  async getFolderUri(): Promise<string | null> {
    const mod = getNativeModule();
    if (!mod) return null;
    return mod.getPersistedFolderUri();
  },

  async clearFolderUri(): Promise<void> {
    const mod = getNativeModule();
    if (!mod) return;
    await mod.clearPersistedFolderUri();
  },

  async getConfigStatus(): Promise<AutoBackupConfigStatus> {
    const [folderUri, passphrase] = await Promise.all([
      this.getFolderUri(),
      this.getPassphrase(),
    ]);
    const hasPassphrase = Boolean(passphrase && passphrase.trim().length >= HAKI_MIN_PASSPHRASE_LENGTH);
    return {
      folderUri,
      hasPassphrase,
      isEnabled: Boolean(folderUri && hasPassphrase && this.isNativeSupported()),
      isNativeSupported: this.isNativeSupported(),
    };
  },

  async runAutoBackupIfConfigured(
    vaultJson: string,
    nowMs = Date.now()
  ): Promise<AutoBackupWriteResult> {
    const mod = getNativeModule();
    if (!mod) {
      return {
        status: 'unsupported',
        message: 'SAF encrypted auto-backup is only supported on Android.',
      };
    }

    const status = await this.getConfigStatus();
    if (!status.isEnabled || !status.folderUri) {
      return {
        status: 'cancelled',
        message: 'Auto-backup folder or passphrase is not configured.',
      };
    }
    const passphrase = await this.getPassphrase();
    if (!passphrase) {
      return {
        status: 'cancelled',
        message: 'Auto-backup passphrase unavailable.',
      };
    }

    const slug = formatAutoBackupTimestampSlug(nowMs);
    const createdAtIso = new Date(nowMs).toISOString();

    try {
      const nativeRes = await mod.writeEncryptedAutoBackup(
        status.folderUri,
        vaultJson,
        passphrase,
        slug,
        createdAtIso,
        AUTO_BACKUP_MAX_RETAIN
      );
      return {
        status: 'written',
        message: `Saved ${nativeRes.fileName}`,
        fileName: nativeRes.fileName,
        bytesWritten: nativeRes.bytesWritten,
        retainedCount: nativeRes.retainedCount,
        prunedCount: nativeRes.prunedCount,
      };
    } catch (err) {
      return {
        status: 'failed',
        message: err instanceof Error ? err.message : 'Auto-backup failed.',
      };
    }
  },

  async encryptNative(
    vaultJson: string,
    passphrase: string,
    createdAtIso = new Date().toISOString()
  ): Promise<ExportResult<string>> {
    if (passphrase.trim().length < HAKI_MIN_PASSPHRASE_LENGTH) {
      return {
        status: 'failed',
        message: `Passphrase must be at least ${HAKI_MIN_PASSPHRASE_LENGTH} characters.`,
      };
    }

    const mod = getNativeModule();
    if (mod) {
      try {
        const encrypted = await mod.encryptHakiString(vaultJson, passphrase, createdAtIso);
        return {
          status: 'written',
          message: 'Encrypted .haki archive created.',
          data: encrypted,
        };
      } catch (err) {
        return {
          status: 'failed',
          message: err instanceof Error ? err.message : 'Native encryption failed.',
        };
      }
    }

    if (isWebCryptoSupported()) {
      try {
        const payload = JSON.parse(vaultJson) as Record<string, unknown>;
        const container = await encryptHakiVault(payload, passphrase, webCryptoAdapter, {
          createdAt: createdAtIso,
          compress: true,
        });
        return {
          status: 'written',
          message: 'Encrypted .haki archive created.',
          data: JSON.stringify(container, null, 2),
        };
      } catch (err) {
        return {
          status: 'failed',
          message: err instanceof Error ? err.message : 'Web encryption failed.',
        };
      }
    }

    return {
      status: 'unsupported',
      message: 'Encrypted .haki export requires Android native crypto or WebCrypto.',
    };
  },

  async decryptHaki(hakiJson: string, passphrase: string): Promise<string> {
    if (!passphrase || passphrase.trim().length === 0) {
      throw new Error('Passphrase is required to unlock this .haki backup.');
    }

    const mod = getNativeModule();
    if (mod) {
      return mod.decryptHakiString(hakiJson, passphrase);
    }

    if (isWebCryptoSupported()) {
      const decrypted = await decryptHakiVault(hakiJson, passphrase, webCryptoAdapter);
      return JSON.stringify(decrypted);
    }

    throw new Error('Crypto backend unavailable on this platform to unlock .haki files.');
  },
};
