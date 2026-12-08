export const KG_PER_LB = 0.45359237;
export type Unit = 'kg' | 'lb';

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** Display string for a load stored in kilograms. One decimal at most, no trailing noise. */
export function formatLoad(kg: number, unit: Unit): string {
  const v = unit === 'kg' ? roundTo(kg, 0.1) : roundTo(kg / KG_PER_LB, 0.1);
  return Number.isInteger(v) ? v.toFixed(1) : v.toFixed(1);
}

/**
 * Step a load in the DISPLAY unit's domain, so +5 lb from 220 lb is exactly 225 lb.
 * Canonical storage stays kg (unrounded), conversion happens only at the edges.
 */
export function stepLoad(kg: number, dir: 1 | -1, unit: Unit, step: number): number {
  if (unit === 'kg') return Math.max(0, roundTo(kg + dir * step, 0.01));
  const lbNow = roundTo(kg / KG_PER_LB, 0.1);
  const lbNext = Math.max(0, roundTo(lbNow + dir * step, 0.1));
  return lbNext * KG_PER_LB;
}

export const plural = (n: number, one: string, many: string = `${one}s`) => `${n} ${n === 1 ? one : many}`;
