/**
 * Pre-Migration Vault Snapshot Utility (`0.5` Safety Net)
 *
 * Exports the entire vault using the existing `VaultRepository.exportVaultBundle()`
 * and retains a JSON snapshot on device BEFORE any v3+ destructive/structural schema
 * migration runs.
 */

import { Platform } from 'react-native';
import type { DatabasePort } from './databasePort';
import { LATEST_SCHEMA_VERSION } from './migrations';
import { VaultRepository } from './vaultRepository';

export interface PreMigrationSnapshotRecord {
  readonly targetVersion: number;
  readonly previousVersion: number;
  readonly uri: string;
  readonly bytes: number;
  readonly createdAt: string;
}

export interface SnapshotStoragePort {
  writeSnapshot(fileName: string, content: string): Promise<string>;
}

const SNAPSHOT_SETTING_PREFIX = 'pre_migration_snapshot_v';

function formatSnapshotSlug(isoTimestamp: string): string {
  return isoTimestamp.replace(/[:.]/g, '-').replace(/[^0-9A-Za-z_-]/g, '');
}

async function createNativeSnapshotStorage(): Promise<SnapshotStoragePort | null> {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FileSystem = require('expo-file-system/legacy') as typeof import('expo-file-system/legacy');
    const baseDir = FileSystem.documentDirectory ?? FileSystem.cacheDirectory;
    if (!baseDir) return null;

    return {
      async writeSnapshot(fileName: string, content: string): Promise<string> {
        const dir = `${baseDir}haki-snapshots/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
        const uri = `${dir}${fileName}`;
        await FileSystem.writeAsStringAsync(uri, content);
        return uri;
      },
    };
  } catch {
    return null;
  }
}

async function tableExists(db: DatabasePort, tableName: string): Promise<boolean> {
  const row = await db.getFirst<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
    [tableName]
  );
  return Boolean(row?.name);
}

/**
 * Captures and retains a pre-migration JSON snapshot before upgrading a populated
 * database (`schema_migrations < targetVersion`) to `targetVersion`.
 *
 * Idempotent: if a snapshot for `targetVersion` was already recorded in `app_settings`,
 * it keeps the untouched pre-migration snapshot intact.
 */
export async function capturePreMigrationSnapshotIfNeeded(
  db: DatabasePort,
  options: {
    readonly targetVersion?: number;
    readonly storage?: SnapshotStoragePort;
    readonly nowIso?: string;
  } = {}
): Promise<PreMigrationSnapshotRecord | null> {
  const targetVersion = options.targetVersion ?? LATEST_SCHEMA_VERSION;
  const nowIso = options.nowIso ?? new Date().toISOString();

  const hasMigrationsTable = await tableExists(db, 'schema_migrations');
  const hasProfilesTable = await tableExists(db, 'profiles');
  if (!hasMigrationsTable || !hasProfilesTable) {
    return null;
  }

  const versionRow = await db.getFirst<{ max_ver: number | null }>(
    'SELECT MAX(version) as max_ver FROM schema_migrations'
  );
  const previousVersion = Number(versionRow?.max_ver ?? 0);
  if (previousVersion <= 0 || previousVersion >= targetVersion) {
    return null;
  }

  const profileCountRow = await db.getFirst<{ cnt: number }>('SELECT COUNT(*) as cnt FROM profiles');
  if (!profileCountRow || Number(profileCountRow.cnt) <= 0) {
    return null;
  }

  const repo = new VaultRepository(db);
  const settingKey = `${SNAPSHOT_SETTING_PREFIX}${targetVersion}`;
  const existingRecord = await repo.getSetting<PreMigrationSnapshotRecord | null>(settingKey, null);
  if (existingRecord && existingRecord.targetVersion === targetVersion) {
    return existingRecord;
  }

  const storage = options.storage ?? (await createNativeSnapshotStorage());
  if (!storage) {
    return null;
  }

  const bundle = await repo.exportVaultBundle(nowIso);
  const json = JSON.stringify(bundle);
  const fileName = `haki-pre-migration-v${targetVersion}-${formatSnapshotSlug(nowIso)}.json`;
  const uri = await storage.writeSnapshot(fileName, json);

  const record: PreMigrationSnapshotRecord = {
    targetVersion,
    previousVersion,
    uri,
    bytes: json.length,
    createdAt: nowIso,
  };
  await repo.setSetting(settingKey, record);
  return record;
}
