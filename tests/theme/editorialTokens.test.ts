import { describe, expect, it } from 'vitest';
import { EDITORIAL_SURFACE_SKSL } from '../../src/theme/shaders';
import {
  computeContrastRatio,
  DARK_PALETTE,
  getElevationStyle,
  getThemeTokens,
  LIGHT_PALETTE,
  MOTION,
  TOUCH_TARGETS,
} from '../../src/theme/tokens';

describe('Editorial Theme Tokens & SkSL Shader Laws (Phase 2)', () => {
  it('enforces WCAG AA/AAA text & interactive legibility across Warm Obsidian Dark and Museum Paper Light', () => {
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

  it('harmonizes Dark obsidian surfaces warmly (R >= B, zero cool/olive cast) and defines 3-plane depth tokens', () => {
    for (const hex of [
      DARK_PALETTE.well,
      DARK_PALETTE.ground,
      DARK_PALETTE.surface,
      DARK_PALETTE.surfaceElevated,
      DARK_PALETTE.inkPrimary,
      DARK_PALETTE.ctaFill,
    ]) {
      const r = parseInt(hex.slice(1, 3), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      expect(r).toBeGreaterThanOrEqual(b);
    }
    expect(DARK_PALETTE.bevelTop).toBeTruthy();
    expect(LIGHT_PALETTE.castShadow).toBeTruthy();
    expect(DARK_PALETTE.shader.paperStrength).toBe(0);
    expect(LIGHT_PALETTE.shader.paperStrength).toBe(1);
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
    expect(getElevationStyle('dark', 'raised').elevation).toBeGreaterThan(
      getElevationStyle('dark', 'surface').elevation
    );
    expect(getElevationStyle('light', 'cta').shadowOffset.height).toBeGreaterThan(0);
  });
});
