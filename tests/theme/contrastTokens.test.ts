import { describe, expect, it } from 'vitest';
import {
  concentricRadius,
  DARK_COLORS,
  FONT_FAMILIES_NATIVE,
  FONT_FAMILIES_WEB,
  LIGHT_COLORS,
  serializeBoxShadow,
  SHADOW_CTA_DARK,
  SHADOW_CTA_LIGHT,
  SHADOW_SURFACE_DARK,
  SHADOW_SURFACE_LIGHT,
  SHADOW_WELL_DARK,
  SHADOW_WELL_LIGHT,
} from '../../src/theme/tokens';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function channelToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('HAKI 2026 Option 02 "Iron Ledger" Tokens — WCAG AA Contrast & Materiality', () => {
  it('Dark Warm Forged Graphite text tokens clear >= 4.5:1 on bg.canvas and bg.surface1', () => {
    expect(DARK_COLORS.bg.canvas).toBe('#100F0E');
    expect(DARK_COLORS.bg.well).toBe('#090807');
    expect(DARK_COLORS.bg.dock).toBe('#141311');
    expect(DARK_COLORS.accent.ember).toBe('#EF6C2F');

    for (const bg of [DARK_COLORS.bg.canvas, DARK_COLORS.bg.surface1]) {
      expect(contrastRatio(DARK_COLORS.text.primary, bg)).toBeGreaterThanOrEqual(15);
      expect(contrastRatio(DARK_COLORS.text.secondary, bg)).toBeGreaterThanOrEqual(7.5);
      expect(contrastRatio(DARK_COLORS.text.muted, bg)).toBeGreaterThanOrEqual(4.6);
      expect(contrastRatio(DARK_COLORS.accent.ember, bg)).toBeGreaterThanOrEqual(5.4);
    }
  });

  it('Light Warm Mineral Paper text tokens clear >= 4.5:1 on bg.canvas and bg.surface1', () => {
    expect(LIGHT_COLORS.bg.canvas).toBe('#F3EFE6');
    expect(LIGHT_COLORS.bg.well).toBe('#E6E0D4');
    expect(LIGHT_COLORS.bg.dock).toBe('#FAF7F0');
    expect(LIGHT_COLORS.accent.ember).toBe('#B84210');

    for (const bg of [LIGHT_COLORS.bg.canvas, LIGHT_COLORS.bg.surface1]) {
      expect(contrastRatio(LIGHT_COLORS.text.primary, bg)).toBeGreaterThanOrEqual(15);
      expect(contrastRatio(LIGHT_COLORS.text.secondary, bg)).toBeGreaterThanOrEqual(6.8);
      expect(contrastRatio(LIGHT_COLORS.text.muted, bg)).toBeGreaterThanOrEqual(4.8);
      expect(contrastRatio(LIGHT_COLORS.accent.ember, bg)).toBeGreaterThanOrEqual(4.7);
    }
  });

  it('Ember CTA fills clear >= 5.4:1 for onEmber ink in both modes (zero white CTA pills on dark)', () => {
    expect(DARK_COLORS.accent.onEmber).toBe('#120B07');
    expect(LIGHT_COLORS.accent.onEmber).toBe('#FFFFFF');
    expect(contrastRatio(DARK_COLORS.accent.onEmber, DARK_COLORS.accent.emberFill)).toBeGreaterThanOrEqual(6.0);
    expect(contrastRatio(LIGHT_COLORS.accent.onEmber, LIGHT_COLORS.accent.emberFill)).toBeGreaterThanOrEqual(5.4);
    expect(DARK_COLORS.control.primaryBg).toBe(DARK_COLORS.accent.emberFill);
    expect(DARK_COLORS.control.primaryBg).not.toBe('#FFFFFF');
    expect(DARK_COLORS.control.primaryBg).not.toBe('#F4F4F5');
  });

  it('Control boundary tokens clear >= 2.6:1 Dark / >= 3.2:1 Light against canvas', () => {
    expect(contrastRatio(DARK_COLORS.border.control, DARK_COLORS.bg.canvas)).toBeGreaterThanOrEqual(2.6);
    expect(contrastRatio(LIGHT_COLORS.border.control, LIGHT_COLORS.bg.canvas)).toBeGreaterThanOrEqual(3.2);
  });

  it('Defines Iron Ledger forged vertical gradients, cross-platform shadows, and concentric radius math', () => {
    expect(DARK_COLORS.gradient.surface1).toEqual({ start: '#1D1B18', end: '#161412' });
    expect(DARK_COLORS.gradient.surface2).toEqual({ start: '#272420', end: '#1D1B18' });
    expect(DARK_COLORS.gradient.emberFill).toEqual({ start: '#F77C42', end: '#DC5A1E' });

    expect(LIGHT_COLORS.gradient.surface1).toEqual({ start: '#FDFBF7', end: '#F7F3EB' });
    expect(LIGHT_COLORS.gradient.surface2).toEqual({ start: '#FFFFFF', end: '#F5F0E6' });
    expect(LIGHT_COLORS.gradient.emberFill).toEqual({ start: '#CF4F18', end: '#A93B0B' });

    for (const shadow of [
      SHADOW_SURFACE_DARK,
      SHADOW_SURFACE_LIGHT,
      SHADOW_WELL_DARK,
      SHADOW_WELL_LIGHT,
      SHADOW_CTA_DARK,
      SHADOW_CTA_LIGHT,
    ]) {
      const serialized = serializeBoxShadow(shadow);
      expect(typeof serialized === 'string' || Array.isArray(serialized)).toBe(true);
      expect(shadow.length).toBeGreaterThanOrEqual(2);
    }

    expect(concentricRadius(24, 10)).toBe(14);
    expect(concentricRadius(20, 18)).toBe(6);
  });

  it('Maps bundled offline native fonts cleanly, uses sans/mono web fallbacks, and defines 5-step warm copper heat ramps', () => {
    expect(FONT_FAMILIES_NATIVE.body).toBe('HakiSans-Regular');
    expect(FONT_FAMILIES_NATIVE.heading).toBe('HakiSans-Bold');
    expect(FONT_FAMILIES_NATIVE.mono).toBe('JetBrainsMono-Regular');
    expect(FONT_FAMILIES_NATIVE.monoBold).toBe('JetBrainsMono-Bold');

    expect(FONT_FAMILIES_WEB.body).toContain('sans-serif');
    expect(FONT_FAMILIES_WEB.heading).toContain('sans-serif');
    expect(FONT_FAMILIES_WEB.mono).toContain('monospace');
    expect(FONT_FAMILIES_WEB.monoBold).toContain('monospace');
    expect(FONT_FAMILIES_WEB.body.toLowerCase()).not.toContain('times');

    for (const colors of [DARK_COLORS, LIGHT_COLORS]) {
      const levels = [
        colors.heat.level0,
        colors.heat.level1,
        colors.heat.level2,
        colors.heat.level3,
        colors.heat.level4,
      ];
      expect(new Set(levels).size).toBe(5);
    }
  });

  it('Recovery Fresh / Recovering / Fatigued tokens clear >= 4.5:1 WCAG AA contrast in both Dark and Light modes', () => {
    for (const colors of [DARK_COLORS, LIGHT_COLORS]) {
      for (const bg of [colors.bg.canvas, colors.bg.surface1]) {
        expect(contrastRatio(colors.recovery.freshText, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.recovery.recoveringText, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.recovery.fatiguedText, bg)).toBeGreaterThanOrEqual(4.5);
      }

      const fills = [
        colors.recovery.freshFill,
        colors.recovery.recoveringFill,
        colors.recovery.fatiguedFill,
      ];
      expect(new Set(fills).size).toBe(3);
    }
  });
});
