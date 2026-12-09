import { describe, expect, it } from 'vitest';
import { EDITORIAL_SURFACE_SKSL } from '../../src/theme/shaders';
import {
  computeContrastRatio,
  concentricRadius,
  DARK_PALETTE,
  getElevationStyle,
  getThemeTokens,
  LIGHT_PALETTE,
  MOTION,
  TOUCH_TARGETS,
} from '../../src/theme/tokens';

function hexLuminanceOrder(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('Editorial Theme Tokens & SkSL Shader Laws (Phase 2)', () => {
  it('enforces WCAG AA/AAA text & interactive legibility across Dark Carbon and Daylight Paper', () => {
    for (const palette of [DARK_PALETTE, LIGHT_PALETTE]) {
      for (const bg of [palette.ground, palette.surface]) {
        expect(computeContrastRatio(palette.inkPrimary, bg)).toBeGreaterThanOrEqual(12);
        expect(computeContrastRatio(palette.inkSecondary, bg)).toBeGreaterThanOrEqual(7.5);
        expect(computeContrastRatio(palette.inkTertiary, bg)).toBeGreaterThanOrEqual(4.5);
        expect(computeContrastRatio(palette.accent, bg)).toBeGreaterThanOrEqual(4.5);
        expect(computeContrastRatio(palette.sage, bg)).toBeGreaterThanOrEqual(4.5);
        expect(computeContrastRatio(palette.danger, bg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(computeContrastRatio(palette.ctaInk, palette.ctaFill)).toBeGreaterThanOrEqual(10);
    }
  });

  it('locks the 4-level Dark Carbon and Daylight Paper elevation ladders cleanly', () => {
    expect(DARK_PALETTE.well).toBe('#090A0C');
    expect(DARK_PALETTE.ground).toBe('#0D0E10');
    expect(DARK_PALETTE.surface).toBe('#151619');
    expect(DARK_PALETTE.surfaceElevated).toBe('#1C1E22');
    expect(DARK_PALETTE.ctaFill).toBe('#F3F1EA');
    expect(DARK_PALETTE.ctaInk).toBe('#0D0E10');

    expect(hexLuminanceOrder(DARK_PALETTE.well)).toBeLessThan(hexLuminanceOrder(DARK_PALETTE.ground));
    expect(hexLuminanceOrder(DARK_PALETTE.ground)).toBeLessThan(hexLuminanceOrder(DARK_PALETTE.surface));
    expect(hexLuminanceOrder(DARK_PALETTE.surface)).toBeLessThan(hexLuminanceOrder(DARK_PALETTE.surfaceElevated));

    expect(LIGHT_PALETTE.well).toBe('#E3DDD1');
    expect(LIGHT_PALETTE.ground).toBe('#F1EDE4');
    expect(LIGHT_PALETTE.surface).toBe('#FAF8F4');
    expect(LIGHT_PALETTE.surfaceElevated).toBe('#FFFFFF');

    expect(DARK_PALETTE.bevelTop).toBeTruthy();
    expect(LIGHT_PALETTE.castShadow).toBeTruthy();
    expect(DARK_PALETTE.shader.paperStrength).toBe(0);
    expect(DARK_PALETTE.shader.spotGain).toBe(0);
    expect(LIGHT_PALETTE.shader.paperStrength).toBe(1);
    expect(concentricRadius(16, 4)).toBe(12);
    expect(getThemeTokens('dark').palette.mode).toBe('dark');
    expect(getThemeTokens('light').palette.mode).toBe('light');
  });

  it('ships premultiplied alpha, paper switch, ripple pulse, and triangular dithering in EDITORIAL_SURFACE_SKSL', () => {
    expect(EDITORIAL_SURFACE_SKSL).toContain('half4(');
    expect(EDITORIAL_SURFACE_SKSL).toContain('* alpha');
    expect(EDITORIAL_SURFACE_SKSL).toContain('triNoise');
    expect(EDITORIAL_SURFACE_SKSL).toContain('u_grainAmp');
    expect(EDITORIAL_SURFACE_SKSL).toContain('u_paperStrength');
    expect(EDITORIAL_SURFACE_SKSL).toContain('u_ripple');
  });

  it('enforces critically-damped springs (no bounce overshoot), elevation tokens, and >= 8dp target spacing', () => {
    for (const [name, spring] of Object.entries(MOTION.springs)) {
      const dampingRatio = spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass));
      expect(dampingRatio, `Spring ${name} damping ratio`).toBeGreaterThanOrEqual(0.9);
    }
    expect(TOUCH_TARGETS.stepper).toBeGreaterThanOrEqual(48);
    expect(TOUCH_TARGETS.gapMin).toBeGreaterThanOrEqual(8);
    expect(getElevationStyle('dark', 'surface').elevation).toBe(0);
    expect(getElevationStyle('dark', 'raised').elevation).toBeGreaterThan(
      getElevationStyle('dark', 'surface').elevation
    );
    expect(getElevationStyle('light', 'cta').shadowOffset.height).toBeGreaterThan(0);
  });
});
