/**
 * HAKI Editorial Design Tokens — Gate G1+G2 Refinement (`AGENTS.md` §6)
 *
 * Monochrome Carbon & Textured Cotton Paper co-flagship system:
 * - Pure neutral Carbon Pitch Dark (`#0A0A0A` / `#141414` / `#1F1F1F`, `R === B`) with
 *   subtle Sparkling Pearlescent Frost White (`#F0F3F8`) UI highlights (zero cheap orange/coral UI accents).
 * - Textured Archival Cotton Paper Light (`#F1EDE2` / `#FAF7EF` / `#E7E1D3`) with
 *   Obsidian Charcoal Ink (`#181A1F`) accents and laid cotton fiber grain.
 * - Strict WCAG AA/AAA text & interactive legibility (>= 4.5:1 tertiary, >= 7.5:1 secondary).
 */

export type ThemeMode = 'dark' | 'light';

export interface ShaderSurfaceTokens {
  readonly baseRgb: readonly [number, number, number];
  readonly spotRgb: readonly [number, number, number];
  readonly spotGain: number;
  readonly grainAmp: number;
  readonly paperStrength: number;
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
  readonly well: string;
  readonly wellBorder: string;
  readonly ground: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly surfaceSubtle: string;
  readonly surfaceGradient: readonly [string, string];
  readonly elevatedGradient: readonly [string, string];
  readonly specularRim: string;
  readonly bevelTop: string;
  readonly castShadow: string;
  readonly contactShadow: string;
  readonly foilSheen: string;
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
  readonly muscleLoaded: string;
  readonly muscleFresh: string;
  readonly danger: string;
  readonly dangerSoft: string;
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
  well: '#060606',
  wellBorder: 'rgba(244, 242, 236, 0.08)',
  ground: '#0B0B0B',
  surface: '#171717',
  surfaceElevated: '#262625',
  surfaceSubtle: 'rgba(244, 242, 236, 0.075)',
  surfaceGradient: ['#1E1E1D', '#141414'],
  elevatedGradient: ['#2F2F2D', '#212120'],
  specularRim: 'rgba(244, 242, 236, 0.11)',
  bevelTop: 'rgba(240, 243, 248, 0.16)',
  castShadow: '#000000',
  contactShadow: 'rgba(0, 0, 0, 0.72)',
  foilSheen: 'rgba(240, 244, 252, 0.28)',
  hairline: 'rgba(244, 242, 236, 0.15)',
  hairlineStrong: 'rgba(244, 242, 236, 0.28)',
  inkPrimary: '#F4F2EC',
  inkSecondary: '#C8C6BE',
  inkTertiary: '#999790',
  ctaFill: '#F4F2EC',
  ctaInk: '#0A0A0A',
  accent: '#F0F3F8',
  accentSoft: 'rgba(240, 243, 248, 0.12)',
  accentBorder: 'rgba(240, 243, 248, 0.44)',
  sage: '#79B490',
  sageSoft: 'rgba(121, 180, 144, 0.16)',
  muscleLoaded: '#E44A52',
  muscleFresh: '#668773',
  danger: '#DC6E76',
  dangerSoft: 'rgba(220, 110, 118, 0.14)',
  tabBarBg: 'rgba(11, 11, 11, 0.95)',
  scrim: 'rgba(6, 6, 6, 0.76)',
  blurScrim: 'rgba(20, 20, 20, 0.90)',
  shadowColor: '#000000',
  toggleOffTrack: 'rgba(244, 242, 236, 0.16)',
  toggleThumb: '#F4F2EC',
  shader: {
    baseRgb: [11 / 255, 11 / 255, 11 / 255],
    spotRgb: [238 / 255, 243 / 255, 250 / 255],
    spotGain: 0.068,
    grainAmp: 0.014,
    paperStrength: 0.0,
  },
};

export const LIGHT_PALETTE: EditorialPalette = {
  mode: 'light',
  well: '#DCD5C4',
  wellBorder: 'rgba(24, 26, 31, 0.14)',
  ground: '#EBE5D7',
  surface: '#FCFBF7',
  surfaceElevated: '#F2ECE0',
  surfaceSubtle: 'rgba(24, 26, 31, 0.055)',
  surfaceGradient: ['#FFFFFF', '#F6F2E9'],
  elevatedGradient: ['#F7F3E9', '#E9E2D2'],
  specularRim: 'rgba(255, 255, 255, 0.96)',
  bevelTop: 'rgba(255, 255, 255, 0.98)',
  castShadow: '#BDB4A0',
  contactShadow: 'rgba(24, 26, 31, 0.16)',
  foilSheen: 'rgba(255, 255, 255, 0.75)',
  hairline: 'rgba(24, 26, 31, 0.13)',
  hairlineStrong: 'rgba(24, 26, 31, 0.25)',
  inkPrimary: '#111215',
  inkSecondary: '#3E3D39',
  inkTertiary: '#585650',
  ctaFill: '#121316',
  ctaInk: '#F6F3EB',
  accent: '#181A1F',
  accentSoft: 'rgba(24, 26, 31, 0.09)',
  accentBorder: 'rgba(24, 26, 31, 0.38)',
  sage: '#265A3C',
  sageSoft: 'rgba(38, 90, 60, 0.12)',
  muscleLoaded: '#D63B46',
  muscleFresh: '#4F7B62',
  danger: '#8C2D2D',
  dangerSoft: 'rgba(140, 45, 45, 0.11)',
  tabBarBg: 'rgba(235, 229, 215, 0.96)',
  scrim: 'rgba(18, 19, 22, 0.44)',
  blurScrim: 'rgba(252, 251, 247, 0.92)',
  shadowColor: '#8B826E',
  toggleOffTrack: 'rgba(24, 26, 31, 0.17)',
  toggleThumb: '#FCFBF7',
  shader: {
    baseRgb: [235 / 255, 229 / 255, 215 / 255],
    spotRgb: [255 / 255, 253 / 255, 248 / 255],
    spotGain: 0.055,
    grainAmp: 0.032,
    paperStrength: 1.0,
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
  heroTitle: { fontSize: 28, lineHeight: 34, letterSpacing: -0.45 },
  sheetTitle: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  liftTitle: { fontSize: 24, lineHeight: 30, letterSpacing: -0.35 },
  numericHero: { fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  statHero: { fontSize: 26, lineHeight: 32, letterSpacing: -0.35 },
  rowTitle: { fontSize: 15, lineHeight: 21, letterSpacing: -0.1 },
  ctaLabel: { fontSize: 14, lineHeight: 19, letterSpacing: 0 },
  body: { fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  meta: { fontSize: 12.5, lineHeight: 18, letterSpacing: 0 },
  monoMeta: { fontSize: 11.5, lineHeight: 16, letterSpacing: 0.2 },
  monoMicro: { fontSize: 10.5, lineHeight: 14, letterSpacing: 0.35 },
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
    instant: 1,
    cardHold: 35,
    hitStop: 40,
    shakeStep: 55,
    tap: 90,
    press: 100,
    micro: 140,
    exit: 140,
    fast: 160,
    digit: 160,
    switch: 180,
    focusRing: 180,
    normal: 200,
    enter: 200,
    component: 240,
    base: 240,
    sheet: 260,
    radarMorph: 260,
    vfxTier1: 280,
    screen: 340,
    wipe: 380,
    slow: 380,
    complex: 420,
    chartReveal: 420,
    progressFill: 440,
    vfxTier2: 480,
    ripple: 520,
    vfxTier3: 550,
    calibrationSweep: 620,
    pressCharge: 650,
    foilSweep: 900,
    skeleton: 1150,
    vfxFrame: 105,
    breath: 2400,
    toastHold: 5000,
  },
  springs: {
    press: { damping: 24, stiffness: 460, mass: 0.36 },
    thumb: { damping: 26, stiffness: 360, mass: 0.55 },
    drum: { damping: 24, stiffness: 340, mass: 0.5 },
    tactile: { damping: 26, stiffness: 360, mass: 0.56 },
    switch: { damping: 25, stiffness: 340, mass: 0.54 },
    settle: { damping: 26, stiffness: 260, mass: 0.78 },
    sheet: { damping: 27, stiffness: 220, mass: 0.95 },
    glide: { damping: 25, stiffness: 240, mass: 0.78 },
    magnetic: { damping: 26, stiffness: 320, mass: 0.62 },
    detent: { damping: 28, stiffness: 420, mass: 0.55 },
    recoil: { damping: 24, stiffness: 360, mass: 0.48 },
    screen: { damping: 27, stiffness: 230, mass: 0.92 },
    cardExpand: { damping: 26, stiffness: 250, mass: 0.8 },
    tab: { damping: 26, stiffness: 270, mass: 0.72 },
    progress: { damping: 28, stiffness: 190, mass: 1.15 },
    ambient: { damping: 30, stiffness: 150, mass: 1.65 },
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
        shadowOpacity: isDark ? 0.36 : 0.12,
        shadowRadius: isDark ? 6 : 8,
        elevation: isDark ? 0 : 1,
      };
    case 'raised':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: isDark ? 0.46 : 0.16,
        shadowRadius: isDark ? 12 : 12,
        elevation: 1,
      };
    case 'cta':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.42 : 0.2,
        shadowRadius: isDark ? 10 : 10,
        elevation: isDark ? 1 : 2,
      };
    case 'floating':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.54 : 0.18,
        shadowRadius: 18,
        elevation: isDark ? 2 : 3,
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
