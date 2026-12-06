import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it, vi } from 'vitest';
import type { DatabasePort } from '../../src/data/databasePort';
import { openExpoSqliteDatabase } from '../../src/data/expoSqliteAdapter';
import { openNodeSqliteDatabase } from '../../src/data/nodeSqliteAdapter';
import { createWebMemoryDatabase } from '../../src/data/platformDatabase.web';
import { VaultRepository } from '../../src/data/vaultRepository';
import { createFullBody3DayProgram } from '../../src/domain/program';
import type { ExerciseDefinition, MeasurementEntry, WeightEntry, WorkoutRecord } from '../../src/domain/types';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (dbName: string) => {
    const db = new DatabaseSync(dbName === 'haki_vault_v2.db' ? ':memory:' : dbName);
    return {
      execAsync: async (sql: string) => {
        db.exec(sql);
      },
      runAsync: async (sql: string, params: unknown[] = []) => {
        const res = db.prepare(sql).run(...(params as []));
        return {
          changes: Number(res.changes ?? 0),
          lastInsertRowId: Number(res.lastInsertRowid ?? 0),
        };
      },
      getAllAsync: async <T>(sql: string, params: unknown[] = []): Promise<T[]> =>
        db.prepare(sql).all(...(params as [])) as T[],
      getFirstAsync: async <T>(sql: string, params: unknown[] = []): Promise<T | null> =>
        ((db.prepare(sql).get(...(params as [])) as T | undefined) ?? null),
      closeAsync: async () => {
        db.close();
      },
    };
  },
}));

interface AdapterHarness {
  readonly name: 'node' | 'expo' | 'web';
  readonly open: () => Promise<DatabasePort>;
}

const ADAPTERS: readonly AdapterHarness[] = [
  {
    name: 'node',
    open: () => openNodeSqliteDatabase(':memory:'),
  },
  {
    name: 'expo',
    open: () => openExpoSqliteDatabase({ databaseName: ':memory:' }),
  },
  {
    name: 'web',
    open: async () => createWebMemoryDatabase(),
  },
];

describe.each(ADAPTERS)('Sprint 0.3 — Shared Repository Contract ($name adapter)', ({ open }) => {
  it('round-trips workouts, sets, weights, settings, and custom exercises', async () => {
    const db = await open();
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');

    const customExercise: ExerciseDefinition = {
      id: 'custom_landmine_press',
      name: 'Single-Arm Landmine Press',
      primaryMuscle: 'shoulders',
      secondaryMuscle: 'chest',
      movementPattern: 'push_vertical',
      equipment: 'barbell',
      swapGroup: 'overhead_press',
      sets: 3,
      reps: '8-12',
      rest: 90,
      cue: 'Ribs down, press along arc',
      isCustom: true,
    };
    await repo.saveCustomExercise('default', customExercise);

    const workout: WorkoutRecord = {
      id: 'wk_contract_01',
      profileId: 'default',
      dateKey: '2026-12-05',
      name: 'Contract Upper',
      programId: 'fullbody-3day-v1',
      programDayId: 'A',
      startTime: '2026-12-05T09:00:00.000Z',
      endTime: '2026-12-05T09:45:00.000Z',
      durationMinutes: 45,
      notes: 'Crisp bar speed',
      exercises: [
        {
          id: 'ex_contract_1',
          exerciseId: 'bench',
          name: 'Flat Barbell Bench Press',
          primaryMuscle: 'chest',
          secondaryMuscle: 'triceps',
          equipment: 'barbell',
          targetSets: 2,
          targetReps: '6-10',
          restSeconds: 150,
          incrementKg: 2.5,
          cue: 'Control eccentric',
          notes: 'Felt strong',
          sets: [
            {
              id: 'set_c_1',
              setNumber: 1,
              weightKg: 60,
              reps: 8,
              setType: 'warmup',
              isCompleted: true,
              rir: null,
              effortSelected: false,
              isPR: false,
              completedAtMs: 1_764_925_500_000,
            },
            {
              id: 'set_c_2',
              setNumber: 2,
              weightKg: 102.5,
              reps: 8,
              setType: 'working',
              isCompleted: true,
              rir: 2,
              effortSelected: true,
              isPR: true,
              completedAtMs: 1_764_925_800_000,
            },
          ],
        },
      ],
    };
    await repo.saveWorkout('default', workout);

    const weight: WeightEntry = {
      id: 'wt_contract_01',
      dateKey: '2026-12-05',
      weightKg: 78.4,
      note: 'Post-coffee',
      createdAt: '2026-12-05T07:15:00.000Z',
    };
    await repo.saveWeightEntry('default', weight);

    await repo.setSetting('theme', 'light');
    await repo.setSetting('bar_weight_kg', 15);
    const existingProfile = (await repo.exportVaultBundle()).profiles[0]!;
    await repo.saveProfile({
      ...existingProfile,
      program: createFullBody3DayProgram('2026-12-01', [customExercise]),
    });

    const workouts = await repo.getWorkoutsForProfile('default');
    expect(workouts).toHaveLength(1);
    expect(workouts[0]?.name).toBe('Contract Upper');
    expect(workouts[0]?.exercises[0]?.sets[1]).toMatchObject({
      weightKg: 102.5,
      reps: 8,
      rir: 2,
      effortSelected: true,
      isPR: true,
    });

    const bundle = await repo.exportVaultBundle('2026-12-06T00:00:00.000Z');
    expect(bundle.theme).toBe('light');
    expect(bundle.profiles[0]?.weights[0]).toMatchObject({
      id: 'wt_contract_01',
      weightKg: 78.4,
      note: 'Post-coffee',
    });
    expect(bundle.profiles[0]?.customExercises.map((e) => e.id)).toContain('custom_landmine_press');
    expect(await repo.getSetting<number>('bar_weight_kg', 20)).toBe(15);

    await db.close();
  });

  it('round-trips every measurement column including body_fat_pct, note, and createdAt', async () => {
    const db = await open();
    const repo = new VaultRepository(db);
    await repo.ensureDefaultProfile('2026-12-01T08:00:00.000Z');

    const entry: MeasurementEntry = {
      id: 'ms_contract_01',
      dateKey: '2026-12-05',
      waistCm: 81.2,
      chestCm: 104.5,
      armsCm: 39.1,
      thighsCm: 61.0,
      shouldersCm: 121.4,
      neckCm: 39.5,
      calvesCm: 38.8,
      bodyFatPct: 14.2,
      note: 'Morning tape',
      createdAt: '2026-12-05T07:30:00.000Z',
    };
    await repo.saveMeasurementEntry('default', entry);

    const bundle = await repo.exportVaultBundle();
    await db.close();

    expect(bundle.profiles[0]?.measurements[0]).toEqual(entry);
  });
});
