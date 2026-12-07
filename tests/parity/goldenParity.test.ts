import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeCryptoAdapter } from '../../src/data/nodeCryptoAdapter';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import { getMonthlyTotals } from '../../src/domain/analytics';
import { decryptHakiVault, encryptHakiVault } from '../../src/domain/backup/hakiCodec';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import { EXTENDED_EXERCISE_PACK } from '../../src/domain/exercises/extendedPack';
import type { VaultBundle } from '../../src/domain/types';

// Self-contained historical v1 fixtures for backend crypto & catalog ID parity only (zero UI files)
import { decryptVaultPayload as legacyDecryptVaultPayload } from './backend-fixtures/backupCrypto.js';
import { EXERCISE_CATALOG as LEGACY_EXERCISE_CATALOG } from './backend-fixtures/exercises.js';

const GOLDEN_PASSPHRASE = 'haki-golden-v1-pass';

const lightRaw = readFileSync(path.resolve(process.cwd(), 'fixtures/light.json'), 'utf8');
const lightBundle = JSON.parse(lightRaw) as VaultBundle;
const heavyRaw = readFileSync(path.resolve(process.cwd(), 'fixtures/heavy.json'), 'utf8');
const heavyBundle = JSON.parse(heavyRaw) as VaultBundle;
const goldenV1HakiRaw = readFileSync(path.resolve(process.cwd(), 'fixtures/golden-v1.haki'), 'utf8');

describe('Backend Crypto & Catalog Alias Parity (v1 .haki Container)', () => {
  it('decrypts real legacy Web-Crypto golden-v1.haki bit-for-bit using Node CryptoPort adapter', async () => {
    const decrypted = await decryptHakiVault(goldenV1HakiRaw, GOLDEN_PASSPHRASE, nodeCryptoAdapter);
    expect(decrypted).toEqual(lightBundle);
  });

  it('encrypts with new CryptoPort codec and decrypts cleanly with real legacy Web-Crypto backupCrypto.js', async () => {
    const encrypted = await encryptHakiVault(
      heavyBundle as unknown as Record<string, unknown>,
      'bidirectional-v1-test',
      nodeCryptoAdapter
    );

    expect(encrypted.format).toBe('HAKI_ENCRYPTED_VAULT');
    expect(encrypted.version).toBe(1);
    expect(encrypted.crypto.cipher).toBe('AES-GCM');
    expect(encrypted.crypto.kdf.algorithm).toBe('PBKDF2-HMAC-SHA-256');
    expect(encrypted.crypto.kdf.iterations).toBe(100000);
    expect(encrypted.compressed).toBe(true);

    // Decrypt using the ACTUAL legacy Web Crypto implementation!
    const roundTripped = await legacyDecryptVaultPayload(encrypted, 'bidirectional-v1-test');
    expect(roundTripped).toEqual(heavyBundle);
  });

  it('rejects wrong passphrase and tampered AAD headers on golden-v1.haki', async () => {
    await expect(
      decryptHakiVault(goldenV1HakiRaw, 'wrong-passphrase', nodeCryptoAdapter)
    ).rejects.toThrow(/Incorrect passphrase|tampered/i);

    const tampered = JSON.parse(goldenV1HakiRaw);
    tampered.schemaVersion = 999; // AAD mismatch!
    await expect(
      decryptHakiVault(tampered, GOLDEN_PASSPHRASE, nodeCryptoAdapter)
    ).rejects.toThrow(/Incorrect passphrase|tampered/i);
  });

  it('maintains 100% 63-exercise catalog & legacy alias parity with legacy exercises.js', () => {
    expect(EXERCISE_CATALOG.length).toBe(
      LEGACY_EXERCISE_CATALOG.length + EXTENDED_EXERCISE_PACK.length
    );
    for (const legacyEx of LEGACY_EXERCISE_CATALOG) {
      const found = getExerciseById(legacyEx.id);
      expect(found?.id).toBe(legacyEx.id);
      expect(found?.primaryMuscle).toBe(legacyEx.primaryMuscle);
      for (const alias of legacyEx.legacyIds ?? []) {
        expect(getExerciseById(alias)?.id).toBe(legacyEx.id);
      }
    }
  });

  it('ingests heavy.json (156 workouts / 12 months) into SQLite WAL with lossless monthly rollup parity', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    const { plan, summary } = await repo.previewRestore({
      rawInput: heavyRaw,
      mode: 'replace',
    });
    expect(summary.workoutsAdded).toBe(156);
    await repo.commitRestore(plan);

    const loaded = await repo.getWorkoutsForProfile('default');
    expect(loaded.length).toBe(156);

    const monthly = getMonthlyTotals(loaded);
    const summedSessions = monthly.reduce((acc, m) => acc + m.sessionCount, 0);
    expect(summedSessions).toBe(156);
    expect(monthly.length).toBeGreaterThanOrEqual(12);

    await db.close();
  });
});
