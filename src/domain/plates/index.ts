/**
 * Pure Barbell Plate Loading Engine (`src/domain/plates/index.ts`) — 100% Pure TypeScript.
 *
 * Uses integer quarter-kilogram arithmetic (`×4`) to guarantee zero IEEE-754 floating-point drift
 * on fractional micro-loads (`1.25`, `2.5`, `0.25`, `11.25`, `62.5`).
 */

import type { EquipmentType } from '../types';

export const DEFAULT_BAR_WEIGHT_KG = 20;

export const STANDARD_METRIC_PLATES_KG: readonly number[] = [
  20, 15, 10, 5, 2.5, 1.25,
] as const;

export interface PlatePiece {
  readonly weightKg: number;
  readonly count: number;
}

export interface PlateSlot {
  readonly weightKg: number;
  /** True when this plate slot is newly added compared to the previous set's per-side stack. */
  readonly isChanged: boolean;
}

export interface BarbellPlateSolution {
  readonly barWeightKg: number;
  readonly targetWeightKg: number;
  readonly loadableWeightKg: number;
  readonly perSideWeightKg: number;
  readonly perSide: readonly PlatePiece[];
  /** Individual ordered plate disks from collar outward (heaviest -> lightest), with diff flags. */
  readonly sleeveDisks: readonly PlateSlot[];
  readonly isBarOnly: boolean;
  readonly isExact: boolean;
  readonly remainderKg: number;
  readonly hasChangesFromPrev: boolean;
}

function toQuarterUnits(valueKg: number): number {
  if (!Number.isFinite(valueKg) || valueKg <= 0) return 0;
  return Math.round(valueKg * 4);
}

function solvePerSideQuarterUnits(
  perSideQuarter: number,
  inventoryKg: readonly number[]
): { readonly pieces: PlatePiece[]; readonly loadedQuarter: number; readonly remainderQuarter: number } {
  const sortedQuarters = [...inventoryKg]
    .filter((w) => Number.isFinite(w) && w > 0)
    .map((w) => toQuarterUnits(w))
    .filter((q) => q > 0)
    .sort((a, b) => b - a);

  let remaining = Math.max(0, perSideQuarter);
  let loaded = 0;
  const pieces: PlatePiece[] = [];

  for (const plateQ of sortedQuarters) {
    if (remaining < plateQ) continue;
    const count = Math.floor(remaining / plateQ);
    if (count <= 0) continue;
    pieces.push({
      weightKg: plateQ / 4,
      count,
    });
    loaded += count * plateQ;
    remaining -= count * plateQ;
  }

  return {
    pieces,
    loadedQuarter: loaded,
    remainderQuarter: remaining,
  };
}

/**
 * Computes exact per-side plates for a loaded barbell in kg using integer quarter-kg math.
 * Optionally diffs against `prevWeightKg` so newly added plates can flash Ember on the sleeve.
 */
export function computeBarbellPlates(
  targetWeightKg: number | null,
  options?: {
    readonly barWeightKg?: number;
    readonly plateInventoryKg?: readonly number[];
    readonly prevWeightKg?: number | null;
  }
): BarbellPlateSolution {
  const barWeightKg = options?.barWeightKg ?? DEFAULT_BAR_WEIGHT_KG;
  const inventory = options?.plateInventoryKg ?? STANDARD_METRIC_PLATES_KG;
  const safeTarget =
    targetWeightKg !== null && Number.isFinite(targetWeightKg) && targetWeightKg > 0
      ? targetWeightKg
      : 0;

  const barQ = toQuarterUnits(barWeightKg);
  const targetQ = toQuarterUnits(safeTarget);

  if (targetQ <= barQ) {
    return {
      barWeightKg,
      targetWeightKg: safeTarget,
      loadableWeightKg: targetQ === barQ ? barWeightKg : safeTarget,
      perSideWeightKg: 0,
      perSide: [],
      sleeveDisks: [],
      isBarOnly: targetQ > 0 && targetQ <= barQ,
      isExact: targetQ === barQ,
      remainderKg: targetQ < barQ && targetQ > 0 ? (barQ - targetQ) / 4 : 0,
      hasChangesFromPrev: false,
    };
  }

  const totalPlateQ = targetQ - barQ;
  // Each pair adds 2 * plateQ; floor to per-side quarter units
  const perSideTargetQ = Math.floor(totalPlateQ / 2);
  const oddTotalRemainderQ = totalPlateQ - perSideTargetQ * 2;

  const solved = solvePerSideQuarterUnits(perSideTargetQ, inventory);
  const totalRemainderQ = solved.remainderQuarter * 2 + oddTotalRemainderQ;
  const loadableQ = barQ + solved.loadedQuarter * 2;

  // Compute previous set's per-side multiset for diff highlighting
  const prevCounts = new Map<number, number>();
  const prevW = options?.prevWeightKg;
  const hasPrev = prevW !== null && prevW !== undefined && Number.isFinite(prevW) && prevW > 0;
  if (hasPrev) {
    const prevQ = toQuarterUnits(prevW);
    if (prevQ > barQ) {
      const prevSolved = solvePerSideQuarterUnits(Math.floor((prevQ - barQ) / 2), inventory);
      for (const p of prevSolved.pieces) {
        prevCounts.set(p.weightKg, p.count);
      }
    }
  }

  const sleeveDisks: PlateSlot[] = [];
  let hasChangesFromPrev = false;

  for (const piece of solved.pieces) {
    const prevCount = prevCounts.get(piece.weightKg) ?? 0;
    for (let i = 0; i < piece.count; i += 1) {
      const isChanged = hasPrev && i >= prevCount;
      if (isChanged) hasChangesFromPrev = true;
      sleeveDisks.push({
        weightKg: piece.weightKg,
        isChanged,
      });
    }
  }

  return {
    barWeightKg,
    targetWeightKg: safeTarget,
    loadableWeightKg: loadableQ / 4,
    perSideWeightKg: solved.loadedQuarter / 4,
    perSide: solved.pieces,
    sleeveDisks,
    isBarOnly: solved.pieces.length === 0,
    isExact: totalRemainderQ === 0,
    remainderKg: totalRemainderQ / 4,
    hasChangesFromPrev,
  };
}

/**
 * Determines whether an exercise uses a plate-loaded barbell sleeve (shows the Live Plate Strip).
 * Machines, cables, dumbbells, kettlebells, bands, and bodyweight movements return `false`.
 */
export function isBarbellExercise(
  equipment?: EquipmentType | string,
  name?: string
): boolean {
  if (equipment === 'barbell') return true;
  if (
    equipment === 'machine' ||
    equipment === 'cable' ||
    equipment === 'dumbbell' ||
    equipment === 'bodyweight' ||
    equipment === 'kettlebell' ||
    equipment === 'band'
  ) {
    return false;
  }
  if (!name) return false;
  const lower = name.toLowerCase();
  if (lower.includes('smith') || lower.includes('machine') || lower.includes('dumbbell') || lower.includes('cable')) {
    return false;
  }
  return lower.includes('barbell') || lower.includes('ez-bar') || lower.includes('ez bar');
}

/**
 * Returns proportional visual disk height (0.45..1.0) for end-on sleeve rendering.
 */
export function getPlateHeightRatio(plateKg: number): number {
  if (plateKg >= 20) return 1.0;
  if (plateKg >= 15) return 0.9;
  if (plateKg >= 10) return 0.78;
  if (plateKg >= 5) return 0.64;
  if (plateKg >= 2.5) return 0.54;
  return 0.45;
}
