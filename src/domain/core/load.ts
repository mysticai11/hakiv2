/** Quarter-kg / unit-exact load snapping helpers (zero float drift in kg or lb per B1). */

import { kgToUnit, unitToKg } from '../formatters';
import type { WeightUnit } from '../types';

const SCALE = 4;

export function toQuarterUnits(kg: number): number {
  return Math.round(kg * SCALE);
}
export function fromQuarterUnits(units: number): number {
  return units / SCALE;
}

export type SnapDirection = 'nearest' | 'down' | 'up';

/**
 * Snaps `kg` to a multiple of `stepKg`.
 * - In `'kg'` (or omitted): exact quarter-kg (`>= 0.25 kg`) integer arithmetic.
 * - In `'lb'`: snaps cleanly in the user's `lb` display unit (`0.25 lb` grid) and converts back
 *   via `unitToKg` so `2.5 lb` / `5 lb` increments never drift to `2.76 lb` (`B1`).
 */
export function snapToStepKg(
  kg: number,
  stepKg: number,
  direction: SnapDirection = 'nearest',
  unit: WeightUnit = 'kg'
): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  if (unit === 'lb') {
    const stepLb = Math.max(
      0.25,
      Math.round(kgToUnit(Number.isFinite(stepKg) && stepKg > 0 ? stepKg : unitToKg(5, 'lb'), 'lb') * SCALE) /
        SCALE
    );
    const valLb = kgToUnit(kg, 'lb');
    const q = valLb / stepLb;
    const snappedLb =
      direction === 'down' ? Math.floor(q + 1e-9) : direction === 'up' ? Math.ceil(q - 1e-9) : Math.round(q);
    return Math.max(0, unitToKg(snappedLb * stepLb, 'lb'));
  }
  const stepUnits = Math.max(1, toQuarterUnits(Number.isFinite(stepKg) && stepKg > 0 ? stepKg : 2.5));
  const units = toQuarterUnits(kg);
  const q = units / stepUnits;
  const snapped = direction === 'down' ? Math.floor(q + 1e-9) : direction === 'up' ? Math.ceil(q - 1e-9) : Math.round(q);
  return fromQuarterUnits(Math.max(0, snapped) * stepUnits);
}
