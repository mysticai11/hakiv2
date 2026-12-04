import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeCryptoAdapter } from '../../src/data/nodeCryptoAdapter';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { VaultRepository } from '../../src/data/vaultRepository';
import { computeRestTimerSnapshot, computeSessionElapsedSeconds, startRestTimer } from '../../src/domain/timers';
import type { ActiveSession, VaultBundle, WorkoutRecord } from '../../src/domain/types';

const emptyBundle = JSON.parse(
  readFileSync(path.resolve(process.cwd(), 'fixtures/empty.json'), 'utf8')
) as VaultBundle;

const lightBundle = JSON.parse(
  readFileSync(path.resolve(process.cwd(), 'fixtures/light.json'), 'utf8')
) as VaultBundle;

describe('SQLite WAL Write-Through Persistence & Transactional Restore', () => {
  it('enables WAL mode on file-backed DB and survives cold close/reopen without losing active session or expired rest timer', async () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'haki-wal-'));
    const dbFile = path.join(tmpDir, 'vault.db');

    try {
      const db1 = await openNodeSqliteDatabase(dbFile);
      const journalRow = await db1.getFirst<{ journal_mode: string }>('PRAGMA journal_mode');
      expect(journalRow?.journal_mode.toLowerCase()).toBe('wal');

      const repo1 = new VaultRepository(db1);
      await repo1.ensureDefaultProfile('2026-12-04T08:00:00.000Z');

      const t0 = 1_700_000_000_000;
      const active: ActiveSession = {
        id: 'sess_live_01',
        profileId: 'default',
        name: 'Full Body A',
        dateKey: '2026-12-04',
        startedAtMs: t0,
        isPaused: false,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        exercises: [
          {
            id: 'e1',
            exerciseId: 'lateral_raise_machine',
            name: 'Machine Lateral Raise',
            primaryMuscle: 'shoulders',
            sets: [
              { id: 's1', setNumber: 1, weightKg: 11.25, reps: 14, setType: 'working', isCompleted: true },
            ],
          },
        ],
      };

      // Write-through immediately (zero debounce)
      await repo1.saveActiveSession(active, t0 + 8_000);
      await repo1.saveRestTimerState(startRestTimer(60, t0 + 8_000, 'Machine Lateral Raise'), t0 + 8_000);
      await db1.close();

      // Simulate Android force-stop + reopen 5 minutes later
      const db2 = await openNodeSqliteDatabase(dbFile);
      const repo2 = new VaultRepository(db2);
      const restoredSession = await repo2.loadActiveSession();
      const restoredTimer = await repo2.loadRestTimerState();

      expect(restoredSession?.id).toBe('sess_live_01');
      expect(restoredSession?.exercises[0]?.sets[0]?.weightKg).toBe(11.25);
      // Session elapsed time advances cleanly to 300s (never frozen at 8s)
      expect(computeSessionElapsedSeconds(restoredSession, t0 + 300_000)).toBe(300);

      // Rest timer reports explicit 'expired' status instead of silently disappearing
      const snap = computeRestTimerSnapshot(restoredTimer, t0 + 300_000);
      expect(snap.status).toBe('expired');
      expect(snap.isExpired).toBe(true);
      expect(snap.exerciseName).toBe('Machine Lateral Raise');
      await db2.close();
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('defaults Restore to merge with mandatory dry-run summary and deduplicates by ID', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile();

    // Pre-populate 1 existing workout with same ID as light.json but OLDER endTime + 1 local-only workout
    const localOnly: WorkoutRecord = {
      id: 'wk_local_only',
      dateKey: '2026-12-03',
      name: 'Local Extra Session',
      startTime: '2026-12-03T18:00:00.000Z',
      endTime: '2026-12-03T18:40:00.000Z',
      durationMinutes: 40,
      exercises: [
        {
          id: 'ex_loc',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          sets: [{ id: 'sl1', setNumber: 1, weightKg: 82.5, reps: 5, setType: 'working', isCompleted: true }],
        },
      ],
    };
    const olderDuplicate: WorkoutRecord = {
      ...lightBundle.profiles[0]!.workouts[0]!,
      endTime: '2026-12-04T07:10:00.000Z', // older than light.json 07:52:00.000Z
    };
    const identicalDuplicate: WorkoutRecord = lightBundle.profiles[0]!.workouts[1]!;

    await repo.saveWorkout('default', localOnly);
    await repo.saveWorkout('default', olderDuplicate);
    await repo.saveWorkout('default', identicalDuplicate);

    // Step 1: Preview Restore (mode omitted -> MUST default to 'merge')
    const { plan, summary } = await repo.previewRestore({
      rawInput: lightBundle as unknown as Record<string, unknown>,
    });

    expect(summary.mode).toBe('merge');
    expect(summary.willOverwriteExisting).toBe(false);
    expect(summary.workoutsAdded).toBe(4);
    expect(summary.workoutsUpdated).toBe(1);
    expect(summary.workoutsSkipped).toBe(1);
    expect(summary.weighInsAdded).toBe(4);
    expect(summary.measurementsAdded).toBe(2);
    expect(summary.setsAdded).toBeGreaterThan(0);

    // Dry-run must NOT mutate SQLite yet
    expect((await repo.getWorkoutsForProfile('default')).length).toBe(3);

    // Step 2: Commit Restore atomically
    await repo.commitRestore(plan);
    const mergedWorkouts = await repo.getWorkoutsForProfile('default');
    expect(mergedWorkouts.length).toBe(7); // 3 existing + 4 added (localOnly preserved!)
    expect(mergedWorkouts.map((w) => w.id)).toContain('wk_local_only');

    // Exact 11.25 kg micro-load preserved through normalized SQLite tables
    const dec02 = mergedWorkouts.find((w) => w.id === 'wk_light_dec_02')!;
    expect(dec02.exercises[1]?.sets[0]?.weightKg).toBe(11.25);
    expect(dec02.exercises[1]?.sets[2]?.weightKg).toBe(1.25);

    await db.close();
  });

  it('rolls back SQLite transaction completely if restore fails mid-commit', async () => {
    const db = await openNodeSqliteDatabase(':memory:');
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile();
    await repo.saveWorkout('default', lightBundle.profiles[0]!.workouts[0]!);

    const { plan, summary } = await repo.previewRestore({
      rawInput: emptyBundle as unknown as Record<string, unknown>,
      mode: 'replace',
    });
    expect(summary.mode).toBe('replace');
    expect(summary.willOverwriteExisting).toBe(true);

    await expect(
      repo.commitRestore(plan, {
        beforeCommitHook: async () => {
          throw new Error('Simulated disk I/O error before commit');
        },
      })
    ).rejects.toThrow('Simulated disk I/O error');

    // Existing workout must still be 100% intact after rollback!
    const surviving = await repo.getWorkoutsForProfile('default');
    expect(surviving.length).toBe(1);
    expect(surviving[0]?.id).toBe('wk_light_dec_02');

    await db.close();
  });

  it('exports and re-imports encrypted .haki vaults end-to-end via SQLite repository', async () => {
    const db1 = await openNodeSqliteDatabase(':memory:');
    const repo1 = new VaultRepository(db1);
    const { plan } = await repo1.previewRestore({
      rawInput: lightBundle as unknown as Record<string, unknown>,
      mode: 'replace',
    });
    await repo1.commitRestore(plan);

    const encrypted = await repo1.exportEncryptedHaki('strong-passphrase-123', nodeCryptoAdapter);
    expect(encrypted.format).toBe('HAKI_ENCRYPTED_VAULT');
    expect(encrypted.compressed).toBe(true);

    const db2 = await openNodeSqliteDatabase(':memory:');
    const repo2 = new VaultRepository(db2);
    await repo2.ensureDefaultProfile();

    const preview = await repo2.previewRestore({
      rawInput: JSON.stringify(encrypted),
      passphrase: 'strong-passphrase-123',
      cryptoPort: nodeCryptoAdapter,
    });
    expect(preview.summary.mode).toBe('merge');
    expect(preview.summary.workoutsAdded).toBe(6);

    await repo2.commitRestore(preview.plan);
    const restored = await repo2.getWorkoutsForProfile('default');
    expect(restored.length).toBe(6);

    await db1.close();
    await db2.close();
  });
});
