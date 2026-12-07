/**
 * HAKI Editorial Design Tokens — Gate G1+G2 Refinement (`AGENTS.md` §6)
 *
 * Monochrome Alabaster & Surgical Crimson co-flagship system:
 * - Pure neutral Carbon Pitch Dark (`#0A0A0A` / `#141414` / `#1F1F1F`, `R === B`) and
 *   Museum Paper Light (`#F7F6F2` / `#FFFFFF` / `#EBE9E2`) — zero generic orange cast.
 * - Strict WCAG AA/AAA text & interactive legibility (>= 4.5:1 tertiary, >= 7.5:1 secondary).
 * - Matte Alabaster Bone (Dark) and Carbon Obsidian (Light) CTAs with zero outer neon glows;
 *   Surgical Crimson Oxide (`#E04F5C` / `#B82937`) reserved sparsely for active focus & timers.
 */

export type ThemeMode = 'dark' | 'light';

export interface ShaderSurfaceTokens {
  readonly baseRgb: readonly [number, number, number];
  readonly spotRgb: readonly [number, number, number];
  readonly spotGain: number;
  readonly grainAmp: number;
}

export interface ElevationStyle {
  readonly shadowColor: string;
  readonly shadowOffset: { readonly width: number; readonly height: number };
  readonly shadowOpacity: number;
  readonly shadowRadius: number;
  readonly elevation: number;
}

export type ElevationLevel = 'surface' | 'raised' | 'cta' | 'floating';

export interface EditorialPalette {
  readonly mode: ThemeMode;
  readonly ground: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceSubtle: string;
  readonly surfaceGradient: readonly [string, string];
  readonly elevatedGradient: readonly [string, string];
  readonly specularRim: string;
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
  readonly blurScrim: string;
  readonly shadowColor: string;
  readonly toggleOffTrack: string;
  readonly toggleThumb: string;
  readonly shader: ShaderSurfaceTokens;
}

export const DARK_PALETTE: EditorialPalette = {
  mode: 'dark',
  ground: '#0A0A0A',
  surface: '#141414',
  surfaceElevated: '#1F1F1F',
  surfaceSubtle: 'rgba(244, 242, 236, 0.065)',
  surfaceGradient: ['#191919', '#111111'],
  elevatedGradient: ['#262626', '#1A1A1A'],
  specularRim: 'rgba(244, 242, 236, 0.09)',
  hairline: 'rgba(244, 242, 236, 0.14)',
  hairlineStrong: 'rgba(244, 242, 236, 0.26)',
  inkPrimary: '#F4F2EC',
  inkSecondary: '#C2C0B8',
  inkTertiary: '#918F88',
  ctaFill: '#F4F2EC',
  ctaInk: '#0A0A0A',
  accent: '#E04F5C',
  accentSoft: 'rgba(224, 79, 92, 0.16)',
  accentBorder: 'rgba(224, 79, 92, 0.50)',
  sage: '#79B490',
  sageSoft: 'rgba(121, 180, 144, 0.16)',
  danger: '#F2646D',
  tabBarBg: 'rgba(10, 10, 10, 0.94)',
  scrim: 'rgba(10, 10, 10, 0.74)',
  blurScrim: 'rgba(18, 18, 18, 0.88)',
  shadowColor: '#000000',
  toggleOffTrack: 'rgba(244, 242, 236, 0.16)',
  toggleThumb: '#F4F2EC',
  shader: {
    baseRgb: [10 / 255, 10 / 255, 10 / 255],
    spotRgb: [224 / 255, 79 / 255, 92 / 255],
    spotGain: 0.04,
    grainAmp: 0.011,
  },
};

export const LIGHT_PALETTE: EditorialPalette = {
  mode: 'light',
  ground: '#F7F6F2',
  surface: '#FFFFFF',
  surfaceElevated: '#EBE9E2',
  surfaceSubtle: 'rgba(16, 16, 16, 0.045)',
  surfaceGradient: ['#FFFFFF', '#F4F3EE'],
  elevatedGradient: ['#F2F0EA', '#E7E4DC'],
  specularRim: 'rgba(255, 255, 255, 0.92)',
  hairline: 'rgba(16, 16, 16, 0.11)',
  hairlineStrong: 'rgba(16, 16, 16, 0.22)',
  inkPrimary: '#101010',
  inkSecondary: '#4A4945',
  inkTertiary: '#686762',
  ctaFill: '#111111',
  ctaInk: '#F7F6F2',
  accent: '#B82937',
  accentSoft: 'rgba(184, 41, 55, 0.10)',
  accentBorder: 'rgba(184, 41, 55, 0.40)',
  sage: '#2C6243',
  sageSoft: 'rgba(44, 98, 67, 0.12)',
  danger: '#B82937',
  tabBarBg: 'rgba(247, 246, 242, 0.95)',
  scrim: 'rgba(16, 16, 16, 0.42)',
  blurScrim: 'rgba(255, 255, 255, 0.88)',
  shadowColor: '#101010',
  toggleOffTrack: 'rgba(16, 16, 16, 0.15)',
  toggleThumb: '#FFFFFF',
  shader: {
    baseRgb: [247 / 255, 246 / 255, 242 / 255],
    spotRgb: [255 / 255, 254 / 255, 250 / 255],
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
  toggleHit: 48,
  gapMin: 8,
  gapComfort: 12,
  edgeClearance: 24,
} as const;

/**
 * Critically-damped Reanimated 4 motion system (`zeta >= 0.90`, zero rubber bounce).
 */
export const MOTION = {
  durationMs: {
    press: 100,
    fast: 140,
    digit: 160,
    switch: 180,
    normal: 200,
    sheet: 260,
    wipe: 340,
    vfxFrame: 105,
    breath: 2400,
  },
  springs: {
    tactile: { damping: 32, stiffness: 380, mass: 0.8 },
    switch: { damping: 30, stiffness: 340, mass: 0.75 },
    settle: { damping: 34, stiffness: 300, mass: 0.85 },
    sheet: { damping: 34, stiffness: 280, mass: 0.9 },
  },
} as const;

export function getElevationStyle(mode: ThemeMode, level: ElevationLevel): ElevationStyle {
  const shadowColor = mode === 'dark' ? DARK_PALETTE.shadowColor : LIGHT_PALETTE.shadowColor;
  const isDark = mode === 'dark';
  switch (level) {
    case 'surface':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.28 : 0.06,
        shadowRadius: isDark ? 6 : 8,
        elevation: isDark ? 2 : 2,
      };
    case 'raised':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: isDark ? 0.36 : 0.09,
        shadowRadius: isDark ? 12 : 14,
        elevation: isDark ? 5 : 4,
      };
    case 'cta':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.32 : 0.14,
        shadowRadius: isDark ? 10 : 12,
        elevation: isDark ? 4 : 5,
      };
    case 'floating':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.44 : 0.12,
        shadowRadius: 18,
        elevation: 8,
      };
  }
}

export interface ThemeTokens {
  readonly mode: ThemeMode;
  readonly palette: EditorialPalette;
  readonly fonts: typeof FONT_FAMILIES;
  readonly typeScale: typeof TYPE_SCALE;
  readonly spacing: typeof SPACING;
  readonly radii: typeof RADII;
  readonly targets: typeof TOUCH_TARGETS;
  readonly motion: typeof MOTION;
  readonly elevation: Readonly<Record<ElevationLevel, ElevationStyle>>;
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
    elevation: {
      surface: getElevationStyle(mode, 'surface'),
      raised: getElevationStyle(mode, 'raised'),
      cta: getElevationStyle(mode, 'cta'),
      floating: getElevationStyle(mode, 'floating'),
    },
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
