import {
  snapToStepKg,
  stepBodyweightInDisplayUnit,
  stepLoadInDisplayUnit,
} from '../domain/core/load';
import {
  formatBodyweightNumber,
  formatElapsedClock,
  formatLoadNumber,
  formatLoadWithUnit,
  plural as domainPlural,
  unitToKg,
} from '../domain/formatters';
import type { WeightUnit } from '../domain/types';

export type Unit = WeightUnit;

/**
 * Formats a canonical kg load for display in the active unit using domain formatters.
 * Never performs inline `.toFixed()` or unit-string literals.
 */
export function formatLoad(kg: number | null | undefined, unit: Unit): string {
  return formatLoadNumber(kg, unit);
}

/**
 * Formats a canonical kg load with its display unit suffix via `src/domain/formatters/`.
 */
export function formatLoadValue(
  kg: number | null | undefined,
  unit: Unit,
  options?: { allowZero?: boolean }
): string {
  return formatLoadWithUnit(kg, unit, options);
}

/**
 * Formats bodyweight to 1 decimal via `src/domain/formatters/`.
 */
export function formatBodyweightValue(kg: number | null | undefined, unit: Unit): string {
  return formatBodyweightNumber(kg, unit);
}

/**
 * Steps a load cleanly in the active display unit's domain (`+5 lb` from `220 lb` -> `225 lb`),
 * delegating exact integer math to `src/domain/core/load.ts`.
 */
export function stepLoad(
  kg: number | null,
  dir: 1 | -1,
  unit: Unit,
  stepInDisplayUnit: number,
  maxKg?: number
): number {
  const stepKg = unit === 'lb' ? unitToKg(stepInDisplayUnit, 'lb') : stepInDisplayUnit;
  return stepLoadInDisplayUnit({
    currentKg: kg,
    direction: dir,
    stepKg,
    unit,
    maxKg,
  }).nextKg;
}

/**
 * Steps a load with explicit clamp metadata (for `useHoldRepeat` boundary haptics).
 */
export function stepLoadWithClamp(params: {
  readonly currentKg: number | null;
  readonly direction: 1 | -1;
  readonly stepKg: number;
  readonly unit: Unit;
  readonly maxKg?: number;
}): { readonly nextKg: number; readonly clamped: boolean } {
  return stepLoadInDisplayUnit(params);
}

export { snapToStepKg, stepBodyweightInDisplayUnit };

export const plural = (count: number, singular: string, pluralForm?: string): string =>
  domainPlural(count, singular, pluralForm);

export const formatClockDisplay = (totalSeconds: number): string =>
  formatElapsedClock(totalSeconds);
