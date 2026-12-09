import { describe, expect, it } from 'vitest';
import {
  EMPTY_METRIC,
  KG_TO_LB,
  formatBodyweight,
  formatBodyweightNumber,
  formatDuration,
  formatElapsedClock,
  formatLoadNumber,
  formatLoadWithUnit,
  formatPrevSet,
  formatRest,
  formatSessionCount,
  formatSetCount,
  formatSetSummary,
  formatTonnage,
  kgToUnit,
  parseDateKeyParts,
  unitToKg,
} from '../../src/domain/formatters';

describe('Precision Policy & Canonical Formatters', () => {
  it('preserves up to 2 meaningful decimals for loads (fixes 1.25 -> 1.3 bug)', () => {
    expect(formatLoadNumber(1.25, 'kg')).toBe('1.25');
    expect(formatLoadNumber(11.25, 'kg')).toBe('11.25');
    expect(formatLoadNumber(2.75, 'kg')).toBe('2.75');
    expect(formatLoadNumber(5.0, 'kg')).toBe('5');
    expect(formatLoadNumber(10.5, 'kg')).toBe('10.5');
    expect(formatLoadNumber(72.5, 'kg')).toBe('72.5');
    expect(formatLoadNumber(0, 'kg')).toBe('0');
    expect(formatLoadNumber(null, 'kg')).toBe(EMPTY_METRIC);
  });

  it('never formats blank or zero weighted loads as "0 kg"', () => {
    expect(formatLoadWithUnit(null, 'kg')).toBe('—');
    expect(formatLoadWithUnit(0, 'kg')).toBe('—');
    expect(formatLoadWithUnit(11.25, 'kg')).toBe('11.25\u00A0kg');
    expect(formatLoadWithUnit(0, 'kg', { allowZero: true })).toBe('0\u00A0kg');
  });

  it('formats bodyweight to exactly 1 decimal place', () => {
    expect(formatBodyweight(54, 'kg')).toBe('54.0\u00A0kg');
    expect(formatBodyweight(72.34, 'kg')).toBe('72.3\u00A0kg');
    expect(formatBodyweightNumber(68, 'kg')).toBe('68.0');
    expect(formatBodyweight(null, 'kg')).toBe('—');
  });

  it('converts lb <-> kg accurately with exact KG_TO_LB constant', () => {
    const kg = unitToKg(135, 'lb');
    expect(kgToUnit(kg, 'lb')).toBeCloseTo(135, 2);
    expect(KG_TO_LB).toBeCloseTo(2.20462262185, 8);
  });

  it('uses explicit singular/plural set and session labels (never "10s" or "1 working sets")', () => {
    expect(formatSetCount(1)).toBe('1\u00A0set');
    expect(formatSetCount(10)).toBe('10\u00A0sets');
    expect(formatSetCount(1, 'working')).toBe('1\u00A0working set');
    expect(formatSetCount(10, 'working')).toBe('10\u00A0working sets');
    expect(formatSessionCount(1)).toBe('1\u00A0session');
    expect(formatSessionCount(4)).toBe('4\u00A0sessions');
  });

  it('formats tonnage, set summaries, previous sets, durations, and clocks cleanly', () => {
    expect(formatTonnage(4520, 'kg').compact).toBe('4,520\u00A0kg');
    expect(formatTonnage(12500, 'kg', { compactTonnes: true }).compact).toBe('12.5\u00A0t');

    expect(formatSetSummary({ weightKg: 11.25, reps: 12 }, false, 'kg')).toBe('11.25 kg × 12');
    expect(formatSetSummary({ weightKg: 0, reps: 10 }, true, 'kg')).toBe('Bodyweight × 10');
    expect(formatSetSummary({ weightKg: 5, reps: 8 }, true, 'kg')).toBe('Bodyweight + 5 kg × 8');
    expect(formatPrevSet({ weightKg: 1.25, reps: 15 }, false, 'kg')).toBe('1.25 × 15');
    expect(formatPrevSet(null, false, 'kg')).toBe('—');

    expect(formatElapsedClock(8)).toBe('00:08');
    expect(formatElapsedClock(3665)).toBe('1:01:05');
    expect(formatRest(90)).toBe('1:30');
    expect(formatDuration(0)).toBe('—');
    expect(formatDuration(52)).toBe('52\u00A0min');
    expect(formatDuration(75)).toBe('1h\u00A015m');
  });

  it('rejects impossible calendar dates in parseDateKeyParts while accepting leap days', () => {
    expect(parseDateKeyParts('2026-02-30')).toBeNull();
    expect(parseDateKeyParts('2025-02-29')).toBeNull();
    expect(parseDateKeyParts('2026-04-31')).toBeNull();
    expect(parseDateKeyParts('2026-13-01')).toBeNull();
    expect(parseDateKeyParts('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseDateKeyParts('2026-12-05')).toEqual({ year: 2026, month: 12, day: 5 });
  });
});
