/**
 * HAKI 4-Level Machined Hardware & Archival Paper Design Tokens
 *
 * Exact 4-level architectural elevation ladder matching the finalized reference spec:
 * - Dark Carbon: L0 Canvas `#0D0E10` -> L1 Card `#151619` (1dp specular lip + hairline) ->
 *   L2 Elevated `#1C1E22` -> L3 Recessed Well `#090A0C`, with sculpted warm ivory CTA `#F3F1EA`.
 * - Daylight Paper: L0 Canvas `#F1EDE4` -> L1 Card `#FAF8F4` -> L2 Elevated `#FFFFFF` ->
 *   L3 Recessed Well `#E3DDD1`, with deep ink CTA `#141518`.
 * - Strict WCAG AA/AAA text & interactive legibility (>= 4.5:1 tertiary, >= 7.5:1 secondary, >= 12:1 primary).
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
  /** Opaque ink used (with stop opacity) for the carved-in top shadow of recessed wells. */
  readonly wellInnerShadow: string;
  /** Subtle 1dp bottom inner catch highlight on recessed wells. */
  readonly wellCatch: string;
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
  readonly muscleRecovering: string;
  readonly muscleFatigued: string;
  readonly muscleFresh: string;
  readonly rigSteelLight: string;
  readonly rigSteelMid: string;
  readonly rigSteelDark: string;
  readonly rigSteelPlate: string;
  readonly rigSteelPlateBorder: string;
  readonly rigBrass: string;
  readonly rigPinCrimson: string;
  readonly danger: string;
  readonly dangerSoft: string;
  readonly dangerBorder: string;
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
  well: '#090A0C',
  wellBorder: 'rgba(243, 241, 234, 0.07)',
  wellInnerShadow: '#000000',
  wellCatch: 'rgba(255, 255, 255, 0.05)',
  ground: '#0D0E10',
  surface: '#151619',
  surfaceElevated: '#1C1E22',
  surfaceSubtle: 'rgba(243, 241, 234, 0.04)',
  surfaceGradient: ['#18191D', '#151619'],
  elevatedGradient: ['#212328', '#1C1E22'],
  specularRim: 'rgba(255, 255, 255, 0.085)',
  bevelTop: 'rgba(255, 255, 255, 0.08)',
  castShadow: '#000000',
  contactShadow: 'rgba(0, 0, 0, 0.56)',
  foilSheen: 'rgba(243, 241, 234, 0.16)',
  hairline: 'rgba(243, 241, 234, 0.085)',
  hairlineStrong: 'rgba(243, 241, 234, 0.16)',
  inkPrimary: '#F3F1EA',
  inkSecondary: '#C8C5BC',
  inkTertiary: '#9A9891',
  ctaFill: '#F3F1EA',
  ctaInk: '#0D0E10',
  accent: '#F3F1EA',
  accentSoft: 'rgba(243, 241, 234, 0.09)',
  accentBorder: 'rgba(243, 241, 234, 0.34)',
  sage: '#69A883',
  sageSoft: 'rgba(105, 168, 131, 0.12)',
  muscleLoaded: '#D64C56',
  muscleRecovering: '#D08452',
  muscleFatigued: '#D64C56',
  muscleFresh: '#69A883',
  rigSteelLight: '#E1E4EB',
  rigSteelMid: '#8F95A3',
  rigSteelDark: '#474C57',
  rigSteelPlate: '#2D313B',
  rigSteelPlateBorder: '#565C68',
  rigBrass: '#DFBE73',
  rigPinCrimson: '#D95D5D',
  danger: '#DF525B',
  dangerSoft: 'rgba(223, 82, 91, 0.14)',
  dangerBorder: 'rgba(223, 82, 91, 0.34)',
  tabBarBg: '#0D0E10',
  scrim: 'rgba(5, 6, 8, 0.72)',
  blurScrim: 'rgba(21, 22, 25, 0.96)',
  shadowColor: '#000000',
  toggleOffTrack: 'rgba(243, 241, 234, 0.16)',
  toggleThumb: '#F3F1EA',
  shader: {
    baseRgb: [13 / 255, 14 / 255, 16 / 255],
    spotRgb: [243 / 255, 241 / 255, 234 / 255],
    spotGain: 0.0,
    grainAmp: 0.008,
    paperStrength: 0.0,
  },
};

export const LIGHT_PALETTE: EditorialPalette = {
  mode: 'light',
  well: '#E3DDD1',
  wellBorder: 'rgba(20, 21, 24, 0.09)',
  wellInnerShadow: '#141518',
  wellCatch: 'rgba(255, 255, 255, 0.70)',
  ground: '#F1EDE4',
  surface: '#FAF8F4',
  surfaceElevated: '#FFFFFF',
  surfaceSubtle: 'rgba(20, 21, 24, 0.04)',
  surfaceGradient: ['#FFFFFF', '#FAF8F4'],
  elevatedGradient: ['#FFFFFF', '#F6F3EC'],
  specularRim: 'rgba(255, 255, 255, 0.90)',
  bevelTop: 'rgba(255, 255, 255, 0.96)',
  castShadow: '#BDB4A0',
  contactShadow: 'rgba(20, 21, 24, 0.10)',
  foilSheen: 'rgba(255, 255, 255, 0.75)',
  hairline: 'rgba(20, 21, 24, 0.09)',
  hairlineStrong: 'rgba(20, 21, 24, 0.18)',
  inkPrimary: '#141518',
  inkSecondary: '#3E3C37',
  inkTertiary: '#5C5952',
  ctaFill: '#141518',
  ctaInk: '#FAF8F4',
  accent: '#141518',
  accentSoft: 'rgba(20, 21, 24, 0.075)',
  accentBorder: 'rgba(20, 21, 24, 0.34)',
  sage: '#2F6D4F',
  sageSoft: 'rgba(47, 109, 79, 0.11)',
  muscleLoaded: '#B83B44',
  muscleRecovering: '#C97A4A',
  muscleFatigued: '#B83B44',
  muscleFresh: '#2F6D4F',
  rigSteelLight: '#FFFFFF',
  rigSteelMid: '#989CA6',
  rigSteelDark: '#4D525E',
  rigSteelPlate: '#292D36',
  rigSteelPlateBorder: '#4A505D',
  rigBrass: '#C59F49',
  rigPinCrimson: '#C44545',
  danger: '#B83B42',
  dangerSoft: 'rgba(184, 59, 66, 0.11)',
  dangerBorder: 'rgba(184, 59, 66, 0.32)',
  tabBarBg: '#F1EDE4',
  scrim: 'rgba(20, 21, 24, 0.44)',
  blurScrim: 'rgba(250, 248, 244, 0.96)',
  shadowColor: '#8B826E',
  toggleOffTrack: 'rgba(20, 21, 24, 0.17)',
  toggleThumb: '#FFFFFF',
  shader: {
    baseRgb: [241 / 255, 237 / 255, 228 / 255],
    spotRgb: [255 / 255, 254 / 255, 250 / 255],
    spotGain: 0.04,
    grainAmp: 0.022,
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
  liftTitle: { fontSize: 23, lineHeight: 28, letterSpacing: -0.35 },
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
  md: 16,
  lg: 20,
  /** Machined hardware button geometry (Primary / Secondary / Danger CTAs). */
  button: 15,
  sheet: 26,
  /** Reserved strictly for tiny status badges and chips. */
  pill: 999,
} as const;

/** Concentric corner math: guarantees nested pills/thumbs match outer container geometry cleanly. */
export function concentricRadius(outerRadius: number, padding: number): number {
  return Math.max(4, outerRadius - padding);
}

export const TOUCH_TARGETS = {
  min: 44,
  stepper: 48,
  primary: 54,
  toggleHit: 48,
  gapMin: 8,
  gapComfort: 12,
  edgeClearance: 20,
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
    wipe: 580,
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
    pressDown: { damping: 42, stiffness: 520, mass: 0.9 },
    pressRelease: { damping: 38, stiffness: 440, mass: 0.9 },
    press: { damping: 24, stiffness: 460, mass: 0.36 },
    thumb: { damping: 28, stiffness: 420, mass: 0.56 },
    drum: { damping: 26, stiffness: 380, mass: 0.5 },
    tactile: { damping: 26, stiffness: 360, mass: 0.56 },
    switch: { damping: 25, stiffness: 340, mass: 0.54 },
    settle: { damping: 28, stiffness: 280, mass: 0.78 },
    sheet: { damping: 28, stiffness: 240, mass: 0.92 },
    glide: { damping: 26, stiffness: 260, mass: 0.76 },
    magnetic: { damping: 26, stiffness: 320, mass: 0.62 },
    detent: { damping: 28, stiffness: 420, mass: 0.55 },
    recoil: { damping: 24, stiffness: 360, mass: 0.48 },
    screen: { damping: 27, stiffness: 230, mass: 0.92 },
    cardExpand: { damping: 26, stiffness: 250, mass: 0.8 },
    tab: { damping: 26, stiffness: 270, mass: 0.72 },
    progress: { damping: 28, stiffness: 190, mass: 1.15 },
    ambient: { damping: 30, stiffness: 150, mass: 1.65 },
    plate: { damping: 30, stiffness: 420, mass: 0.62 },
  },
} as const;

export function getElevationStyle(mode: ThemeMode, level: ElevationLevel): ElevationStyle {
  const shadowColor = mode === 'dark' ? DARK_PALETTE.shadowColor : LIGHT_PALETTE.shadowColor;
  const isDark = mode === 'dark';
  switch (level) {
    case 'surface':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: isDark ? 3 : 2 },
        shadowOpacity: isDark ? 0.28 : 0.06,
        shadowRadius: isDark ? 8 : 10,
        elevation: isDark ? 0 : 1,
      };
    case 'raised':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: isDark ? 0.42 : 0.1,
        shadowRadius: isDark ? 14 : 14,
        elevation: 1,
      };
    case 'cta':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.36 : 0.16,
        shadowRadius: isDark ? 10 : 12,
        elevation: isDark ? 1 : 2,
      };
    case 'floating':
      return {
        shadowColor,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: isDark ? 0.5 : 0.16,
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

export interface EquipmentRigPalette {
  readonly bayBg: string;
  readonly bayBorder: string;
  readonly datumLine: string;
  readonly steelLight: string;
  readonly steelMid: string;
  readonly steelDark: string;
  readonly ironTop: string;
  readonly ironBody: string;
  readonly ironDeep: string;
  readonly ironEdge: string;
  readonly ironHighlight: string;
  readonly brassLight: string;
  readonly brassDark: string;
  readonly pinLight: string;
  readonly pinDark: string;
  readonly shadowFill: string;
  readonly plateText: string;
  readonly mutedPlateText: string;
  readonly ghostStroke: string;
  readonly chipSteelBg: string;
  readonly chipSteelBorder: string;
  readonly chipBrassBg: string;
  readonly chipBrassBorder: string;
  readonly chipBrassInk: string;
  readonly chipCrimsonBg: string;
  readonly chipCrimsonBorder: string;
  readonly chipCrimsonInk: string;
  readonly knurlStroke: string;
  readonly adderInk: string;
}

export function getEquipmentRigPalette(mode: ThemeMode): EquipmentRigPalette {
  if (mode === 'dark') {
    return {
      bayBg: '#090A0C',
      bayBorder: 'rgba(243,241,234,0.08)',
      datumLine: 'rgba(243,241,234,0.08)',
      steelLight: '#E1E4EB',
      steelMid: '#8F95A3',
      steelDark: '#474C57',
      ironTop: '#565C68',
      ironBody: '#2D313B',
      ironDeep: '#1A1C22',
      ironEdge: 'rgba(243,241,234,0.22)',
      ironHighlight: 'rgba(255,255,255,0.16)',
      brassLight: '#DFBE73',
      brassDark: '#9A782F',
      pinLight: '#D95D5D',
      pinDark: '#8F2D2D',
      shadowFill: 'rgba(0,0,0,0.52)',
      plateText: '#F3F1EA',
      mutedPlateText: 'rgba(243,241,234,0.34)',
      ghostStroke: 'rgba(243,241,234,0.18)',
      chipSteelBg: 'rgba(243,241,234,0.06)',
      chipSteelBorder: 'rgba(243,241,234,0.14)',
      chipBrassBg: 'rgba(201,164,82,0.14)',
      chipBrassBorder: 'rgba(201,164,82,0.34)',
      chipBrassInk: '#DFBE73',
      chipCrimsonBg: 'rgba(200,75,75,0.16)',
      chipCrimsonBorder: 'rgba(200,75,75,0.36)',
      chipCrimsonInk: '#EA8686',
      knurlStroke: 'rgba(0,0,0,0.45)',
      adderInk: '#0D0E10',
    };
  }
  return {
    bayBg: '#E3DDD1',
    bayBorder: 'rgba(20,21,24,0.13)',
    datumLine: 'rgba(20,21,24,0.14)',
    steelLight: '#FFFFFF',
    steelMid: '#989CA6',
    steelDark: '#4D525E',
    ironTop: '#4A505D',
    ironBody: '#292D36',
    ironDeep: '#16181F',
    ironEdge: 'rgba(20,21,24,0.42)',
    ironHighlight: 'rgba(255,255,255,0.46)',
    brassLight: '#C59F49',
    brassDark: '#7F5D19',
    pinLight: '#C44545',
    pinDark: '#852424',
    shadowFill: 'rgba(20,21,24,0.28)',
    plateText: '#FAF8F4',
    mutedPlateText: 'rgba(250,248,244,0.56)',
    ghostStroke: 'rgba(20,21,24,0.24)',
    chipSteelBg: 'rgba(20,21,24,0.06)',
    chipSteelBorder: 'rgba(20,21,24,0.16)',
    chipBrassBg: 'rgba(168,131,50,0.15)',
    chipBrassBorder: 'rgba(168,131,50,0.34)',
    chipBrassInk: '#785A17',
    chipCrimsonBg: 'rgba(176,58,58,0.14)',
    chipCrimsonBorder: 'rgba(176,58,58,0.32)',
    chipCrimsonInk: '#932626',
    knurlStroke: 'rgba(20,21,24,0.34)',
    adderInk: '#FAF8F4',
  };
}

export function getRigBandColor(band: string, isDark: boolean): string {
  switch (band) {
    case 'red':
      return isDark ? '#C94E56' : '#B53841';
    case 'blue':
      return isDark ? '#5482B5' : '#3E6899';
    case 'yellow':
      return isDark ? '#D4B055' : '#A68329';
    case 'green':
      return isDark ? '#5F9A76' : '#3C7554';
    case 'white':
      return isDark ? '#DDDAD1' : '#74726A';
    case 'brass':
      return isDark ? '#DFBE73' : '#A67C37';
    default:
      return isDark ? '#8F95A3' : '#585C66';
  }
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
