import { describe, expect, it } from 'vitest';
import * as domain from '../../../src/domain';
import { MIGRATIONS } from '../../../src/data/migrations';

describe('v3 wiring', () => {
  it('exposes every engine on the domain barrel without collisions', () => {
    for (const key of ['notesParser', 'csvTransfer', 'scheduler', 'swap', 'dossier', 'splitSimulator', 'bodyTrend', 'passport', 'tapeReview', 'freshGenerator', 'programStudio', 'strategies', 'readiness', 'loadModes', 'matching']) {
      expect(domain).toHaveProperty(key);
    }
    expect(typeof domain.computeE1RM).toBe('function'); // v2 flat export untouched
  });
  it('adds a nullable migration v4 for the new set columns', async () => {
    const v4 = MIGRATIONS.find((m) => m.version === 4);
    expect(v4).toBeDefined();
    expect(v4?.name).toBe('add_load_mode_snapshot_and_context_tags_to_sets');
    expect(MIGRATIONS.map((m) => m.version)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('backup round-trip of v3 set fields', () => {
  const raw = {
    id: 'w1', dateKey: '2026-12-01', name: 'Pull', durationMinutes: 40,
    exercises: [{
      id: 'e1', exerciseId: 'pull_ups', name: 'Pull Ups',
      sets: [
        { id: 's1', setNumber: 1, weightKg: 10, reps: 6, setType: 'working', isCompleted: true, loadMode: 'bw_plus', bodyweightKgSnapshot: 82.5, contextTags: ['belt', 'bogus', 'paused'] },
        { id: 's2', setNumber: 2, weightKg: 0, reps: 6, setType: 'working', isCompleted: true, loadMode: 'nonsense', bodyweightKgSnapshot: -3 },
      ],
    }],
  };
  it('keeps valid fields and sanitizes invalid ones', () => {
    const w = domain.normalizeWorkoutRecord(raw as unknown as Record<string, unknown>);
    const [a, b] = w.exercises[0]!.sets;
    expect(a).toMatchObject({ loadMode: 'bw_plus', bodyweightKgSnapshot: 82.5, contextTags: ['belt', 'paused'] });
    expect(b).toMatchObject({ loadMode: null, bodyweightKgSnapshot: null });
  });
  it('old backups without the fields still normalize', () => {
    const legacy = { ...raw, exercises: [{ ...raw.exercises[0]!, sets: [{ id: 's', setNumber: 1, weightKg: 80, reps: 5, setType: 'working' }] }] };
    const w = domain.normalizeWorkoutRecord(legacy as unknown as Record<string, unknown>);
    expect(w.exercises[0]!.sets[0]).toMatchObject({ weightKg: 80, reps: 5, loadMode: null });
  });
});
