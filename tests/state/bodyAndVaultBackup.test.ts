import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import { nodeCryptoAdapter } from '../../src/data/nodeCryptoAdapter';
import { decryptHakiVault, encryptHakiVault } from '../../src/domain';
import {
  AUTO_BACKUP_MAX_RETAIN,
  AUTO_BACKUP_REGEX,
  buildAutoBackupFileName,
  isBackupReminderDue,
  selectAutoBackupFilesToPrune,
} from '../../src/native/vaultBackupService';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';

describe('Stage 5 Body Mutations & Kotlin Vault Auto-Backup Contracts', () => {
  let repo: VaultRepository;

  beforeEach(async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    repo = new VaultRepository(db);
    useActiveSessionStore.getState().bindRepository(repo);
    await useActiveSessionStore.getState().hydrate();
  });

  afterEach(() => {
    useActiveSessionStore.setState({
      activeSession: null,
      lastDeletedSet: null,
      lastDeletedWeight: null,
      lastDeletedMeasurement: null,
      lastCompletedSummary: null,
    });
  });

  it('logs, deletes, and undoes weigh-ins and per-site measurements with SQLite WAL persistence', async () => {
    const store = useActiveSessionStore.getState();

    const wEntry = await store.logWeightEntry({
      weightKg: 74.2,
      dateKey: '2026-11-20',
      note: 'Morning fasted',
    });
    expect(wEntry).not.toBeNull();
    expect(useActiveSessionStore.getState().profile?.weights).toHaveLength(1);

    await store.deleteWeightEntry(wEntry!.id);
    expect(useActiveSessionStore.getState().profile?.weights).toHaveLength(0);
    expect(useActiveSessionStore.getState().lastDeletedWeight?.id).toBe(wEntry!.id);

    await store.undoDeleteWeight();
    expect(useActiveSessionStore.getState().profile?.weights).toHaveLength(1);

    const mEntry = await store.logMeasurementEntry({
      dateKey: '2026-11-20',
      armsCm: 38.5,
      note: 'Left side',
    });
    expect(mEntry).not.toBeNull();
    expect(useActiveSessionStore.getState().profile?.measurements).toHaveLength(1);
    expect(useActiveSessionStore.getState().profile?.measurements[0]?.armsCm).toBe(38.5);
    expect(useActiveSessionStore.getState().profile?.measurements[0]?.note).toBe('Left side');

    await store.deleteMeasurementEntry(mEntry!.id);
    expect(useActiveSessionStore.getState().profile?.measurements).toHaveLength(0);

    await store.undoDeleteMeasurement();
    expect(useActiveSessionStore.getState().profile?.measurements).toHaveLength(1);

    // Confirm write-through persisted in SQLite on fresh hydrate
    await store.hydrate();
    expect(useActiveSessionStore.getState().profile?.weights).toHaveLength(1);
    expect(useActiveSessionStore.getState().profile?.measurements).toHaveLength(1);
  });

  it('prunes ONLY haki-auto-*.haki beyond the 7 newest and never touches manual or unrelated files', () => {
    const mixedFolderFiles = [
      'haki-auto-20261101-100000.haki',
      'haki-auto-20261102-100000.haki',
      'haki-auto-20261103-100000.haki',
      'haki-auto-20261104-100000.haki',
      'haki-auto-20261105-100000.haki',
      'haki-auto-20261106-100000.haki',
      'haki-auto-20261107-100000.haki',
      'haki-auto-20261108-100000.haki',
      'haki-auto-20261109-100000.haki',
      'haki-manual-20261015.haki',
      'my-notes.txt',
      'gym-selfie.png',
      'haki-backup-legacy.json',
    ];

    const result = selectAutoBackupFilesToPrune(mixedFolderFiles, AUTO_BACKUP_MAX_RETAIN);

    expect(result.retained).toHaveLength(7);
    expect(result.retained[0]).toBe('haki-auto-20261109-100000.haki');
    expect(result.retained[6]).toBe('haki-auto-20261103-100000.haki');

    expect(result.toDelete).toEqual([
      'haki-auto-20261102-100000.haki',
      'haki-auto-20261101-100000.haki',
    ]);

    expect(result.untouched).toEqual([
      'haki-manual-20261015.haki',
      'my-notes.txt',
      'gym-selfie.png',
      'haki-backup-legacy.json',
    ]);
  });

  it('generates canonical haki-auto-<timestamp>.haki filenames and computes backup reminders cleanly', () => {
    const fileName = buildAutoBackupFileName(Date.UTC(2026, 10, 20, 14, 30, 5));
    expect(fileName).toBe('haki-auto-20261120-143005.haki');
    expect(AUTO_BACKUP_REGEX.test(fileName)).toBe(true);
    expect(AUTO_BACKUP_REGEX.test('haki-manual-20261120.haki')).toBe(false);

    const nowMs = Date.UTC(2026, 10, 20, 12, 0, 0);
    expect(
      isBackupReminderDue({ lastBackupAt: null, completedWorkoutsCount: 4, nowMs })
    ).toBe(false);
    expect(
      isBackupReminderDue({ lastBackupAt: null, completedWorkoutsCount: 5, nowMs })
    ).toBe(true);
    expect(
      isBackupReminderDue({
        lastBackupAt: new Date(nowMs - 10 * 86_400_000).toISOString(),
        completedWorkoutsCount: 20,
        nowMs,
      })
    ).toBe(false);
    expect(
      isBackupReminderDue({
        lastBackupAt: new Date(nowMs - 14 * 86_400_000).toISOString(),
        completedWorkoutsCount: 1,
        nowMs,
      })
    ).toBe(true);
  });

  it('maintains exact v1 .haki envelope header fields matching Kotlin HakiVaultCrypto.kt', async () => {
    const bundle = await repo.exportVaultBundle('2026-11-20T12:00:00.000Z');
    const container = await encryptHakiVault(
      bundle as unknown as Record<string, unknown>,
      'test-vault-passphrase',
      nodeCryptoAdapter,
      { createdAt: '2026-11-20T12:00:00.000Z' }
    );

    // Exact field parity with Kotlin HakiVaultCrypto.kt AAD + header
    expect(container.format).toBe('HAKI_ENCRYPTED_VAULT');
    expect(container.version).toBe(1);
    expect(container.compressed).toBe(true);
    expect(container.crypto.cipher).toBe('AES-GCM');
    expect(container.crypto.keyLength).toBe(256);
    expect(container.crypto.tagLength).toBe(128);
    expect(container.crypto.kdf.algorithm).toBe('PBKDF2-HMAC-SHA-256');
    expect(container.crypto.kdf.iterations).toBe(100000);

    const roundTrip = await decryptHakiVault(container, 'test-vault-passphrase', nodeCryptoAdapter);
    expect(roundTrip.app).toBe('haki');
    expect(roundTrip.schemaVersion).toBe(3);
  });
});
