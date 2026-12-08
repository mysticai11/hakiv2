/**
 * Pure Backend Zustand Store for HAKI v3 Engine State (API Contract §4 & §5).
 *
 * Persists small JSON configurations via `VaultRepository.getSetting` / `setSetting`
 * (`EXPORTED_APP_SETTING_KEYS`), runs `scheduler.pruneCatchUpState` at startup hydration,
 * and exposes deterministic backend mutations ready for Phase 3–5 UI consumption.
 */

import { create } from 'zustand';
import type { VaultRepository } from '../data/vaultRepository';
import {
  dossier,
  programStudio,
  scheduler,
  strategies,
  type CanonicalMuscleId,
} from '../domain';

export type AthleteSex = dossier.StandardsSex;
export type NotesDateOrder = 'dmy' | 'mdy';

const CANONICAL_MUSCLE_SET: ReadonlySet<CanonicalMuscleId> = new Set<CanonicalMuscleId>([
  'chest',
  'back',
  'shoulders',
  'quads',
  'hamstrings',
  'glutes',
  'biceps',
  'triceps',
  'calves',
  'core',
]);

function sanitizeExcludedMuscles(raw: unknown): readonly CanonicalMuscleId[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<CanonicalMuscleId>();
  const out: CanonicalMuscleId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && CANONICAL_MUSCLE_SET.has(item as CanonicalMuscleId)) {
      const m = item as CanonicalMuscleId;
      if (!seen.has(m)) {
        seen.add(m);
        out.push(m);
      }
    }
  }
  return out;
}

export interface V3EnginesState {
  readonly hydrated: boolean;
  readonly strategyAssignments: strategies.StrategyAssignments;
  readonly scheduleOverrides: readonly scheduler.ScheduleOverride[];
  readonly resolvedMisses: readonly scheduler.ResolvedMiss[];
  readonly rollingCycle: scheduler.RollingCycle | null;
  readonly mesocycles: readonly programStudio.Mesocycle[];
  readonly chapters: readonly programStudio.TrainingChapter[];
  readonly csvSavedMappings: Readonly<Record<string, string>>;
  readonly athleteSex: AthleteSex;
  readonly notesDateOrder: NotesDateOrder;
  readonly excludedMuscles: readonly CanonicalMuscleId[];

  bindRepository: (repo: VaultRepository | null) => void;
  hydrateFromRepository: (repo: VaultRepository, todayKey: string) => Promise<void>;
  setStrategyAssignment: (exerciseId: string, strategyId: strategies.StrategyId | null) => Promise<void>;
  applyCatchUpOption: (option: scheduler.CatchUpOption) => Promise<void>;
  restoreCatchUpSnapshot: (snapshot: {
    readonly scheduleOverrides: readonly scheduler.ScheduleOverride[];
    readonly resolvedMisses: readonly scheduler.ResolvedMiss[];
    readonly rollingCycle: scheduler.RollingCycle | null;
  }) => Promise<void>;
  setRollingCycle: (cycle: scheduler.RollingCycle | null) => Promise<void>;
  pruneCatchUpHistory: (todayKey: string, keepDays?: number) => Promise<void>;
  saveMesocycle: (mesocycle: programStudio.Mesocycle) => Promise<void>;
  deleteMesocycle: (mesocycleId: string) => Promise<void>;
  syncArchivedChapters: (
    workouts: Parameters<typeof programStudio.archiveFinishedMesocycles>[1],
    todayKey: string
  ) => Promise<readonly programStudio.TrainingChapter[]>;
  saveCsvMappings: (mappings: Readonly<Record<string, string>>) => Promise<void>;
  setAthleteSex: (sex: AthleteSex) => Promise<void>;
  setNotesDateOrder: (order: NotesDateOrder) => Promise<void>;
  toggleExcludedMuscle: (muscle: CanonicalMuscleId) => Promise<void>;
  setExcludedMuscles: (muscles: readonly CanonicalMuscleId[]) => Promise<void>;
  reset: () => void;
}

let boundRepo: VaultRepository | null = null;

function sanitizeStrategyAssignments(raw: unknown): strategies.StrategyAssignments {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const cleaned: Record<string, strategies.StrategyId> = {};
  for (const [exerciseId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (exerciseId && strategies.isStrategyId(value)) {
      cleaned[exerciseId] = value;
    }
  }
  return cleaned;
}

function sanitizeArray<T>(raw: unknown): readonly T[] {
  return Array.isArray(raw) ? (raw as readonly T[]) : [];
}

function sanitizeStringRecord(raw: unknown): Readonly<Record<string, string>> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k && typeof v === 'string' && v.trim().length > 0) {
      out[k] = v;
    }
  }
  return out;
}

function sanitizeAthleteSex(raw: unknown): AthleteSex {
  if (raw === 'male' || raw === 'female') return raw;
  return 'unspecified';
}

function sanitizeDateOrder(raw: unknown): NotesDateOrder {
  return raw === 'mdy' ? 'mdy' : 'dmy';
}

function sanitizeRollingCycle(raw: unknown): scheduler.RollingCycle | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<scheduler.RollingCycle>;
  if (
    typeof obj.id !== 'string' ||
    !Array.isArray(obj.pattern) ||
    typeof obj.anchorDateKey !== 'string'
  ) {
    return null;
  }
  return {
    id: obj.id,
    pattern: obj.pattern.filter((p): p is string => typeof p === 'string' && p.length > 0),
    anchorDateKey: obj.anchorDateKey,
    startDateKey: typeof obj.startDateKey === 'string' ? obj.startDateKey : obj.anchorDateKey,
  };
}

export const useV3EnginesStore = create<V3EnginesState>((set, get) => ({
  hydrated: false,
  strategyAssignments: {},
  scheduleOverrides: [],
  resolvedMisses: [],
  rollingCycle: null,
  mesocycles: [],
  chapters: [],
  csvSavedMappings: {},
  athleteSex: 'unspecified',
  notesDateOrder: 'dmy',
  excludedMuscles: [],

  bindRepository: (repo) => {
    boundRepo = repo;
  },

  hydrateFromRepository: async (repo, todayKey) => {
    boundRepo = repo;
    const [
      rawStrategies,
      rawOverrides,
      rawResolved,
      rawCycle,
      rawMesos,
      rawChapters,
      rawCsvMappings,
      rawSex,
      rawDateOrder,
      rawExcludedMuscles,
    ] = await Promise.all([
      repo.getSetting<unknown>('strategy_assignments', {}),
      repo.getSetting<unknown>('schedule_overrides', []),
      repo.getSetting<unknown>('resolved_misses', []),
      repo.getSetting<unknown>('rolling_cycle', null),
      repo.getSetting<unknown>('mesocycles', []),
      repo.getSetting<unknown>('chapters', []),
      repo.getSetting<unknown>('csv_saved_mappings', {}),
      repo.getSetting<unknown>('athlete_sex', 'unspecified'),
      repo.getSetting<unknown>('notes_date_order', 'dmy'),
      repo.getSetting<unknown>('excluded_muscles', []),
    ]);

    const rawOverrideArr = sanitizeArray<scheduler.ScheduleOverride>(rawOverrides);
    const rawResolvedArr = sanitizeArray<scheduler.ResolvedMiss>(rawResolved);
    const rollingCycle = sanitizeRollingCycle(rawCycle);

    // §5.5 Startup pruning of expired catch-up overrides & resolved misses
    const pruned = scheduler.pruneCatchUpState(
      {
        overrides: rawOverrideArr,
        resolved: rawResolvedArr,
        cycle: rollingCycle ?? undefined,
      },
      todayKey
    );

    if (
      pruned.overrides.length !== rawOverrideArr.length ||
      pruned.resolved.length !== rawResolvedArr.length
    ) {
      await Promise.all([
        repo.setSetting('schedule_overrides', pruned.overrides),
        repo.setSetting('resolved_misses', pruned.resolved),
      ]);
    }

    set({
      hydrated: true,
      strategyAssignments: sanitizeStrategyAssignments(rawStrategies),
      scheduleOverrides: pruned.overrides,
      resolvedMisses: pruned.resolved,
      rollingCycle: pruned.cycle ?? null,
      mesocycles: sanitizeArray<programStudio.Mesocycle>(rawMesos),
      chapters: sanitizeArray<programStudio.TrainingChapter>(rawChapters),
      csvSavedMappings: sanitizeStringRecord(rawCsvMappings),
      athleteSex: sanitizeAthleteSex(rawSex),
      notesDateOrder: sanitizeDateOrder(rawDateOrder),
      excludedMuscles: sanitizeExcludedMuscles(rawExcludedMuscles),
    });
  },

  setStrategyAssignment: async (exerciseId, strategyId) => {
    const next: Record<string, strategies.StrategyId> = { ...get().strategyAssignments };
    if (strategyId === null || strategyId === strategies.DEFAULT_STRATEGY_ID) {
      delete next[exerciseId];
    } else {
      next[exerciseId] = strategyId;
    }
    set({ strategyAssignments: next });
    if (boundRepo) {
      await boundRepo.setSetting('strategy_assignments', next);
    }
  },

  applyCatchUpOption: async (option) => {
    const current = get();
    const updated = scheduler.applyCatchUp(
      {
        overrides: current.scheduleOverrides,
        resolved: current.resolvedMisses,
        cycle: current.rollingCycle ?? undefined,
      },
      option
    );
    set({
      scheduleOverrides: updated.overrides,
      resolvedMisses: updated.resolved,
      rollingCycle: updated.cycle ?? current.rollingCycle,
    });
    if (boundRepo) {
      await Promise.all([
        boundRepo.setSetting('schedule_overrides', updated.overrides),
        boundRepo.setSetting('resolved_misses', updated.resolved),
        ...(updated.cycle ? [boundRepo.setSetting('rolling_cycle', updated.cycle)] : []),
      ]);
    }
  },

  restoreCatchUpSnapshot: async (snapshot) => {
    set({
      scheduleOverrides: snapshot.scheduleOverrides,
      resolvedMisses: snapshot.resolvedMisses,
      rollingCycle: snapshot.rollingCycle,
    });
    if (boundRepo) {
      await Promise.all([
        boundRepo.setSetting('schedule_overrides', snapshot.scheduleOverrides),
        boundRepo.setSetting('resolved_misses', snapshot.resolvedMisses),
        boundRepo.setSetting('rolling_cycle', snapshot.rollingCycle),
      ]);
    }
  },

  setRollingCycle: async (cycle) => {
    set({ rollingCycle: cycle });
    if (boundRepo) {
      await boundRepo.setSetting('rolling_cycle', cycle);
    }
  },

  pruneCatchUpHistory: async (todayKey, keepDays = 60) => {
    const current = get();
    const pruned = scheduler.pruneCatchUpState(
      {
        overrides: current.scheduleOverrides,
        resolved: current.resolvedMisses,
        cycle: current.rollingCycle ?? undefined,
      },
      todayKey,
      keepDays
    );
    set({
      scheduleOverrides: pruned.overrides,
      resolvedMisses: pruned.resolved,
    });
    if (boundRepo) {
      await Promise.all([
        boundRepo.setSetting('schedule_overrides', pruned.overrides),
        boundRepo.setSetting('resolved_misses', pruned.resolved),
      ]);
    }
  },

  saveMesocycle: async (mesocycle) => {
    const existing = get().mesocycles;
    const next = [...existing.filter((m) => m.id !== mesocycle.id), mesocycle];
    set({ mesocycles: next });
    if (boundRepo) {
      await boundRepo.setSetting('mesocycles', next);
    }
  },

  deleteMesocycle: async (mesocycleId) => {
    const next = get().mesocycles.filter((m) => m.id !== mesocycleId);
    set({ mesocycles: next });
    if (boundRepo) {
      await boundRepo.setSetting('mesocycles', next);
    }
  },

  syncArchivedChapters: async (workouts, todayKey) => {
    const current = get();
    const nextChapters = programStudio.archiveFinishedMesocycles(
      current.mesocycles,
      workouts,
      todayKey,
      current.chapters
    );
    if (nextChapters.length !== current.chapters.length) {
      set({ chapters: nextChapters });
      if (boundRepo) {
        await boundRepo.setSetting('chapters', nextChapters);
      }
    }
    return nextChapters;
  },

  saveCsvMappings: async (mappings) => {
    const merged = { ...get().csvSavedMappings, ...sanitizeStringRecord(mappings) };
    set({ csvSavedMappings: merged });
    if (boundRepo) {
      await boundRepo.setSetting('csv_saved_mappings', merged);
    }
  },

  setAthleteSex: async (sex) => {
    const safe = sanitizeAthleteSex(sex);
    set({ athleteSex: safe });
    if (boundRepo) {
      await boundRepo.setSetting('athlete_sex', safe);
    }
  },

  setNotesDateOrder: async (order) => {
    const safe = sanitizeDateOrder(order);
    set({ notesDateOrder: safe });
    if (boundRepo) {
      await boundRepo.setSetting('notes_date_order', safe);
    }
  },

  toggleExcludedMuscle: async (muscle) => {
    const safe = sanitizeExcludedMuscles([muscle])[0];
    if (!safe) return;
    const prev = get().excludedMuscles;
    const next = prev.includes(safe) ? prev.filter((m) => m !== safe) : [...prev, safe];
    set({ excludedMuscles: next });
    if (boundRepo) {
      await boundRepo.setSetting('excluded_muscles', next);
    }
  },

  setExcludedMuscles: async (muscles) => {
    const next = sanitizeExcludedMuscles(muscles);
    set({ excludedMuscles: next });
    if (boundRepo) {
      await boundRepo.setSetting('excluded_muscles', next);
    }
  },

  reset: () => {
    boundRepo = null;
    set({
      hydrated: false,
      strategyAssignments: {},
      scheduleOverrides: [],
      resolvedMisses: [],
      rollingCycle: null,
      mesocycles: [],
      chapters: [],
      csvSavedMappings: {},
      athleteSex: 'unspecified',
      notesDateOrder: 'dmy',
      excludedMuscles: [],
    });
  },
}));
