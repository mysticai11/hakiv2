import { describe, expect, it } from 'vitest';
import {
  DARK_COLORS,
  DARK_TOKENS,
  FONT_FAMILIES_NATIVE,
  FONT_FAMILIES_WEB,
  LIGHT_COLORS,
  LIGHT_TOKENS,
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

describe('Hybrid Chalk & Calibrated Plate 2026 Design Tokens', () => {
  it('retires Pure OLED black in favor of Warm Paper light-first and Warm Slate night surfaces', () => {
    expect(LIGHT_COLORS.bg.canvas).toBe('#F5F3EE');
    expect(LIGHT_COLORS.bg.poster).toBe('#F5F3EE');
    expect(LIGHT_COLORS.bg.surface1).toBe('#FFFFFF');
    expect(LIGHT_COLORS.bg.surface2).toBe('#ECE8DF');
    expect(LIGHT_COLORS.bg.well).toBe('#E6E1D6');
    expect(LIGHT_COLORS.bg.dock).toBe('#FAF8F4');
    expect(LIGHT_COLORS.text.primary).toBe('#141518');
    expect(LIGHT_COLORS.text.secondary).toBe('#4D4F56');
    expect(LIGHT_COLORS.text.muted).toBe('#62646C');
    expect(LIGHT_COLORS.accent.ember).toBe('#B84316');
    expect(LIGHT_COLORS.control.primaryBg).toBe('#B84316');
    expect(LIGHT_COLORS.control.primaryInk).toBe('#FFFFFF');

    expect(DARK_COLORS.bg.canvas).toBe('#111214');
    expect(DARK_COLORS.bg.poster).toBe('#111214');
    expect(DARK_COLORS.bg.surface1).toBe('#191B1E');
    expect(DARK_COLORS.bg.surface2).toBe('#23262B');
    expect(DARK_COLORS.bg.well).toBe('#15171A');
    expect(DARK_COLORS.bg.dock).toBe('#16181C');
    expect(DARK_COLORS.text.primary).toBe('#F5F4F0');
    expect(DARK_COLORS.text.secondary).toBe('#AEAEB6');
    expect(DARK_COLORS.text.muted).toBe('#8C8D96');
    expect(DARK_COLORS.accent.ember).toBe('#E56A3A');
    expect(DARK_COLORS.control.primaryBg).toBe('#E56A3A');
    expect(DARK_COLORS.control.primaryInk).toBe('#111214');

    expect(LIGHT_COLORS.plates.p25).toBe('#C93B3B');
    expect(LIGHT_COLORS.plates.p20).toBe('#2563EB');
    expect(LIGHT_COLORS.plates.p15).toBe('#CA9A16');
    expect(LIGHT_COLORS.plates.p10).toBe('#1E8E5A');
    expect(LIGHT_COLORS.plates.p5).toBe('#E8E5DD');
  });

  it('meets WCAG 2.2 AA text contrast on canvas and card surfaces', () => {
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

  it('provides high-contrast control boundaries and enforces >= 12 sp floor & >= 64 dp row height', () => {
    expect(contrastRatio(DARK_COLORS.border.selected, DARK_COLORS.bg.surface1)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(LIGHT_COLORS.border.selected, LIGHT_COLORS.bg.surface1)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(DARK_COLORS.control.primaryInk, DARK_COLORS.control.primaryBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(LIGHT_COLORS.control.primaryInk, LIGHT_COLORS.control.primaryBg)).toBeGreaterThanOrEqual(4.5);

    expect(LIGHT_TOKENS.typography.size.micro).toBeGreaterThanOrEqual(12);
    expect(LIGHT_TOKENS.typography.size.tab).toBeGreaterThanOrEqual(12);
    expect(LIGHT_TOKENS.typography.size.body).toBeGreaterThanOrEqual(16);
    expect(LIGHT_TOKENS.touch.rowHeight).toBeGreaterThanOrEqual(64);
    expect(DARK_TOKENS.motion.spring.snappy.stiffness).toBe(260);
  });

  it('keeps bundled fonts and layered light elevation vs flat dark tonal surfaces', () => {
    expect(FONT_FAMILIES_NATIVE.body).toBe('HakiSans-Regular');
    expect(FONT_FAMILIES_NATIVE.heading).toBe('HakiSans-Bold');
    expect(FONT_FAMILIES_NATIVE.mono).toBe('JetBrainsMono-Regular');
    expect(FONT_FAMILIES_NATIVE.monoBold).toBe('JetBrainsMono-Bold');
    expect(FONT_FAMILIES_WEB.body).toContain('sans-serif');
    expect(FONT_FAMILIES_WEB.mono).toContain('monospace');

    expect(SHADOW_SURFACE_DARK).toHaveLength(0);
    expect(SHADOW_WELL_DARK).toHaveLength(0);
    expect(SHADOW_WELL_LIGHT).toHaveLength(0);
    expect(SHADOW_CTA_DARK).toHaveLength(0);
    expect(SHADOW_SURFACE_LIGHT.length).toBeGreaterThanOrEqual(2);
    expect(SHADOW_CTA_LIGHT.length).toBeGreaterThanOrEqual(1);
  });
});
