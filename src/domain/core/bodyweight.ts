import type { WeightEntry } from '../types';

/**
 * Bodyweight on (or nearest to) a date: the latest weigh-in on/before `dateKey`, otherwise the
 * earliest weigh-in after it. Returns null when there are no usable weigh-ins.
 */
export function resolveBodyweightKgAt(
  weights: readonly WeightEntry[] | null | undefined,
  dateKey: string
): number | null {
  if (!weights || weights.length === 0) return null;
  let before: WeightEntry | null = null;
  let after: WeightEntry | null = null;
  for (const w of weights) {
    if (!Number.isFinite(w.weightKg) || w.weightKg <= 0 || !w.dateKey) continue;
    if (w.dateKey <= dateKey) {
      if (!before || w.dateKey >= before.dateKey) before = w;
    } else if (!after || w.dateKey < after.dateKey) {
      after = w;
    }
  }
  return (before ?? after)?.weightKg ?? null;
}
