import { describe, expect, it } from 'vitest';
import {
  DARK_COLORS,
  FONT_FAMILIES_NATIVE,
  FONT_FAMILIES_WEB,
  LIGHT_COLORS,
  SHADOW_CTA_DARK,
  SHADOW_CTA_LIGHT,
  SHADOW_SURFACE_DARK,
  SHADOW_SURFACE_LIGHT,
  SHADOW_WELL_DARK,
  SHADOW_WELL_LIGHT,
} from '../../src/theme/tokens';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function channelToLinear(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('Pure OLED Obsidian and Editorial Paper tokens', () => {
  it('locks the specified neutral surfaces, type, and accent values', () => {
    expect(DARK_COLORS.bg.canvas).toBe('#000000');
    expect(DARK_COLORS.bg.poster).toBe('#0B0B0D');
    expect(DARK_COLORS.bg.surface1).toBe('#121215');
    expect(DARK_COLORS.bg.surface2).toBe('#1C1C21');
    expect(DARK_COLORS.bg.well).toBe('#09090B');
    expect(DARK_COLORS.bg.dock).toBe('#0C0C0E');
    expect(DARK_COLORS.border.control).toBe('#3F3F46');
    expect(DARK_COLORS.text.primary).toBe('#F8F8FA');
    expect(DARK_COLORS.text.secondary).toBe('#A1A1AA');
    expect(DARK_COLORS.text.muted).toBe('#82828C');
    expect(DARK_COLORS.accent.ember).toBe('#FF5A1F');
    expect(DARK_COLORS.accent.emberTint).toBe('rgba(255, 90, 31, 0.13)');
    expect(DARK_COLORS.accent.emberBorder).toBe('rgba(255, 90, 31, 0.24)');
    expect(DARK_COLORS.control.primaryBg).toBe('#F8F8FA');
    expect(DARK_COLORS.control.primaryInk).toBe('#09090B');
    expect(DARK_COLORS.heat).toEqual({
      level0: '#1B1B20',
      level1: '#451C12',
      level2: '#852E16',
      level3: '#C74218',
      level4: '#FF5A1F',
    });

    expect(LIGHT_COLORS.bg.canvas).toBe('#F6F5F1');
    expect(LIGHT_COLORS.bg.poster).toBe('#F6F5F1');
    expect(LIGHT_COLORS.bg.surface1).toBe('#FFFFFF');
    expect(LIGHT_COLORS.bg.surface2).toBe('#ECEAE3');
    expect(LIGHT_COLORS.bg.well).toBe('#E7E4DC');
    expect(LIGHT_COLORS.bg.dock).toBe('#FAF9F6');
    expect(LIGHT_COLORS.border.control).toBe('#A19E95');
    expect(LIGHT_COLORS.text.primary).toBe('#121214');
    expect(LIGHT_COLORS.text.secondary).toBe('#52525B');
    expect(LIGHT_COLORS.text.muted).toBe('#63636B');
    expect(LIGHT_COLORS.accent.ember).toBe('#C2410C');
    expect(LIGHT_COLORS.control.primaryBg).toBe('#121214');
    expect(LIGHT_COLORS.control.primaryInk).toBe('#FFFFFF');
    expect(LIGHT_COLORS.heat).toEqual({
      level0: '#E2DFD7',
      level1: '#F0CCB8',
      level2: '#E39A74',
      level3: '#CF632D',
      level4: '#C2410C',
    });
  });

  it('meets WCAG AA text contrast on canvas and card surfaces', () => {
    for (const colors of [DARK_COLORS, LIGHT_COLORS]) {
      for (const background of [colors.bg.canvas, colors.bg.surface1]) {
        expect(contrastRatio(colors.text.primary, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.text.secondary, background)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(colors.text.muted, background)).toBeGreaterThanOrEqual(4.5);
      }
    }

    expect(contrastRatio(DARK_COLORS.accent.ember, DARK_COLORS.bg.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(DARK_COLORS.accent.ember, DARK_COLORS.bg.surface1)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT_COLORS.accent.ember, LIGHT_COLORS.bg.canvas)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT_COLORS.accent.ember, LIGHT_COLORS.bg.surface1)).toBeGreaterThanOrEqual(4.5);
  });

  it('provides high-contrast control boundaries without changing the requested subtle border tokens', () => {
    expect(contrastRatio(DARK_COLORS.border.selected, DARK_COLORS.bg.surface1)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(LIGHT_COLORS.border.selected, LIGHT_COLORS.bg.surface1)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(DARK_COLORS.control.primaryInk, DARK_COLORS.control.primaryBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT_COLORS.control.primaryInk, LIGHT_COLORS.control.primaryBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps bundled fonts and flat, shadow-free surfaces', () => {
    expect(FONT_FAMILIES_NATIVE.body).toBe('HakiSans-Regular');
    expect(FONT_FAMILIES_NATIVE.heading).toBe('HakiSans-Bold');
    expect(FONT_FAMILIES_NATIVE.mono).toBe('JetBrainsMono-Regular');
    expect(FONT_FAMILIES_NATIVE.monoBold).toBe('JetBrainsMono-Bold');
    expect(FONT_FAMILIES_WEB.body).toContain('sans-serif');
    expect(FONT_FAMILIES_WEB.mono).toContain('monospace');

    for (const shadows of [
      SHADOW_SURFACE_DARK,
      SHADOW_SURFACE_LIGHT,
      SHADOW_WELL_DARK,
      SHADOW_WELL_LIGHT,
      SHADOW_CTA_DARK,
      SHADOW_CTA_LIGHT,
    ]) {
      expect(shadows).toHaveLength(0);
    }
  });
});
