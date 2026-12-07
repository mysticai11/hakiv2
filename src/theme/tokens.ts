/**
 * HAKI Editorial Design Tokens — Gate G1 Locked (`AGENTS.md` §6)
 *
 * Harmonized Warm Obsidian (Dark) + Museum Paper (Light) co-flagship system:
 * - Warm dark obsidian (`R >= B`) calibrated to match the sculpted anatomical figure's
 *   warm charcoal surfaces without cool/olive cast.
 * - Strict WCAG AA/AAA text & interactive legibility (>= 4.5:1 tertiary, >= 7.5:1 secondary).
 * - Matte Bone-Chalk (Dark) and Matte Obsidian (Light) CTAs with zero outer neon glows.
 */

export type ThemeMode = 'dark' | 'light';

export interface ShaderSurfaceTokens {
  readonly baseRgb: readonly [number, number, number];
  readonly spotRgb: readonly [number, number, number];
  readonly spotGain: number;
  readonly grainAmp: number;
}

export interface EditorialPalette {
  readonly mode: ThemeMode;
  readonly ground: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceSubtle: string;
  readonly hairline: string;
  readonly hairlineStrong: string;
  readonly inkPrimary: string;
  readonly inkSecondary: string;
  readonly inkTertiary: string;
  readonly ctaFill: string;
  readonly ctaInk: string;
  readonly accent: string;
  readonly accentSoft: string;
  readonly accentBorder: string;
  readonly sage: string;
  readonly sageSoft: string;
  readonly danger: string;
  readonly tabBarBg: string;
  readonly scrim: string;
  readonly shader: ShaderSurfaceTokens;
}

export const DARK_PALETTE: EditorialPalette = {
  mode: 'dark',
  ground: '#0A0A09',
  surface: '#151412',
  surfaceElevated: '#1F1E1B',
  surfaceSubtle: 'rgba(245, 243, 238, 0.06)',
  hairline: 'rgba(245, 243, 238, 0.13)',
  hairlineStrong: 'rgba(245, 243, 238, 0.25)',
  inkPrimary: '#F5F3EE',
  inkSecondary: '#B8B5AC',
  inkTertiary: '#8E8B82',
  ctaFill: '#F2EFE8',
  ctaInk: '#0A0A09',
  accent: '#EE6C3E',
  accentSoft: 'rgba(238, 108, 62, 0.16)',
  accentBorder: 'rgba(238, 108, 62, 0.48)',
  sage: '#7DA88A',
  sageSoft: 'rgba(125, 168, 138, 0.16)',
  danger: '#F06458',
  tabBarBg: 'rgba(10, 10, 9, 0.94)',
  scrim: 'rgba(10, 10, 9, 0.72)',
  shader: {
    baseRgb: [10 / 255, 10 / 255, 9 / 255],
    spotRgb: [238 / 255, 108 / 255, 62 / 255],
    spotGain: 0.042,
    grainAmp: 0.011,
  },
};

export const LIGHT_PALETTE: EditorialPalette = {
  mode: 'light',
  ground: '#F7F5F0',
  surface: '#FFFFFF',
  surfaceElevated: '#ECE9E1',
  surfaceSubtle: 'rgba(18, 18, 16, 0.045)',
  hairline: 'rgba(18, 18, 16, 0.11)',
  hairlineStrong: 'rgba(18, 18, 16, 0.22)',
  inkPrimary: '#121210',
  inkSecondary: '#4D4C47',
  inkTertiary: '#6B6962',
  ctaFill: '#141412',
  ctaInk: '#F7F5F0',
  accent: '#C24117',
  accentSoft: 'rgba(194, 65, 23, 0.11)',
  accentBorder: 'rgba(194, 65, 23, 0.38)',
  sage: '#2F6144',
  sageSoft: 'rgba(47, 97, 68, 0.12)',
  danger: '#C02B22',
  tabBarBg: 'rgba(247, 245, 240, 0.95)',
  scrim: 'rgba(18, 18, 16, 0.42)',
  shader: {
    baseRgb: [247 / 255, 245 / 255, 240 / 255],
    spotRgb: [255 / 255, 253 / 255, 247 / 255],
    spotGain: 0.035,
    grainAmp: 0.008,
  },
};

export const FONT_FAMILIES = {
  displayRegular: 'Newsreader-Regular',
  displayMedium: 'Newsreader-Medium',
  displaySemiBold: 'Newsreader-SemiBold',
  sansRegular: 'PlusJakartaSans-Regular',
  sansMedium: 'PlusJakartaSans-Medium',
  sansSemiBold: 'PlusJakartaSans-SemiBold',
  sansBold: 'PlusJakartaSans-Bold',
  monoRegular: 'JetBrainsMono-Regular',
  monoMedium: 'JetBrainsMono-Medium',
  monoBold: 'JetBrainsMono-Bold',
} as const;

export const TYPE_SCALE = {
  heroTitle: { fontSize: 32, lineHeight: 36, letterSpacing: -0.5 },
  sheetTitle: { fontSize: 30, lineHeight: 34, letterSpacing: -0.4 },
  liftTitle: { fontSize: 28, lineHeight: 33, letterSpacing: -0.4 },
  numericHero: { fontSize: 38, lineHeight: 42, letterSpacing: -0.5 },
  statHero: { fontSize: 32, lineHeight: 34, letterSpacing: -0.4 },
  rowTitle: { fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  ctaLabel: { fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  body: { fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  meta: { fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  monoMeta: { fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  monoMicro: { fontSize: 11, lineHeight: 14, letterSpacing: 0.3 },
} as const;

export const SPACING = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const RADII = {
  sm: 10,
  md: 14,
  lg: 18,
  sheet: 26,
  pill: 999,
} as const;

export const TOUCH_TARGETS = {
  min: 44,
  stepper: 48,
  primary: 54,
} as const;

export const MOTION = {
  durationMs: {
    fast: 140,
    normal: 220,
    wipe: 340,
    sheet: 280,
  },
  springs: {
    tactile: { damping: 20, stiffness: 320, mass: 0.8 },
    sheet: { damping: 26, stiffness: 280, mass: 0.9 },
    settle: { damping: 24, stiffness: 240, mass: 0.9 },
  },
} as const;

export interface ThemeTokens {
  readonly mode: ThemeMode;
  readonly palette: EditorialPalette;
  readonly fonts: typeof FONT_FAMILIES;
  readonly typeScale: typeof TYPE_SCALE;
  readonly spacing: typeof SPACING;
  readonly radii: typeof RADII;
  readonly targets: typeof TOUCH_TARGETS;
  readonly motion: typeof MOTION;
}

export function getThemeTokens(mode: ThemeMode): ThemeTokens {
  return {
    mode,
    palette: mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
    fonts: FONT_FAMILIES,
    typeScale: TYPE_SCALE,
    spacing: SPACING,
    radii: RADII,
    targets: TOUCH_TARGETS,
    motion: MOTION,
  };
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received: ${hex}`);
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function channelRelativeLuminance(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * Computes exact WCAG 2.1 contrast ratio between two opaque 6-digit hex colors.
 */
export function computeContrastRatio(fgHex: string, bgHex: string): number {
  const [r1, g1, b1] = parseHexRgb(fgHex);
  const [r2, g2, b2] = parseHexRgb(bgHex);
  const l1 =
    0.2126 * channelRelativeLuminance(r1) +
    0.7152 * channelRelativeLuminance(g1) +
    0.0722 * channelRelativeLuminance(b1);
  const l2 =
    0.2126 * channelRelativeLuminance(r2) +
    0.7152 * channelRelativeLuminance(g2) +
    0.0722 * channelRelativeLuminance(b2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
