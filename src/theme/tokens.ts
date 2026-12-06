/**
 * HAKI Pure OLED Obsidian and Editorial Paper design tokens.
 *
 * Canonical specification: `docs/DESIGN_SYSTEM_2026.md`
 * - Dark Mode: true OLED black, neutral charcoal surfaces, and restrained ember accents.
 * - Light Mode: clean editorial paper surfaces with WCAG AA text contrast.
 * - Zero raw hex/rgb colors or raw ms durations allowed outside `src/theme/`.
 * - Cross-platform `boxShadow`: native RN New Architecture `BoxShadowValue[]` on Android/iOS,
 *   serialized CSS `box-shadow` string on Web (zero React Native Web shadow warnings).
 * - Offline bundled typography (`HakiSans` & `JetBrainsMono`) with Android `fontWeight: 'normal'`
 *   weight safety and generous editorial type scale.
 */

import { Platform, type BoxShadowValue } from 'react-native';

export type ThemeMode = 'dark' | 'light';
export type HakiBoxShadow = string | readonly BoxShadowValue[];

// ============================================================================
// 1. CROSS-PLATFORM BOX SHADOW TOKENS (ANDROID 10+ NEW ARCH & WEB CSS)
// ============================================================================

export const SHADOW_SURFACE_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_SURFACE_LIGHT: readonly BoxShadowValue[] = [];
export const SHADOW_WELL_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_WELL_LIGHT: readonly BoxShadowValue[] = [];
export const SHADOW_CTA_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_CTA_LIGHT: readonly BoxShadowValue[] = [];
export const SHADOW_SHEET_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_SHEET_LIGHT: readonly BoxShadowValue[] = [];

export function serializeBoxShadow(values: readonly BoxShadowValue[]): string {
  return values
    .map((v) => {
      const inset = v.inset ? 'inset ' : '';
      const ox = typeof v.offsetX === 'number' ? `${v.offsetX}px` : v.offsetX;
      const oy = typeof v.offsetY === 'number' ? `${v.offsetY}px` : v.offsetY;
      const blur = v.blurRadius !== undefined
        ? typeof v.blurRadius === 'number'
          ? `${v.blurRadius}px`
          : v.blurRadius
        : '0px';
      const spread = v.spreadDistance !== undefined
        ? ` ${typeof v.spreadDistance === 'number' ? `${v.spreadDistance}px` : v.spreadDistance}`
        : '';
      const color = typeof v.color === 'string' ? v.color : 'transparent';
      return `${inset}${ox} ${oy} ${blur}${spread} ${color}`;
    })
    .join(', ');
}

function adaptShadow(values: readonly BoxShadowValue[]): HakiBoxShadow {
  return Platform.OS === 'web' ? serializeBoxShadow(values) : values;
}

// ============================================================================
// 2. COLOR & ELEVATION INTERFACES
// ============================================================================

export interface HakiGradientPair {
  readonly start: string;
  readonly end: string;
}

export interface HakiColorTokens {
  readonly bg: {
    readonly canvas: string;
    readonly poster: string;
    readonly well: string;
    readonly dock: string;
    readonly surface1: string;
    readonly surface2: string;
    readonly card: string;
    readonly deck: string;
    readonly sheet: string;
    readonly scrim: string;
    readonly completedWash: string;
  };
  readonly gradient: {
    readonly surface1: HakiGradientPair;
    readonly surface2: HakiGradientPair;
    readonly emberFill: HakiGradientPair;
  };
  readonly border: {
    readonly hairline: string;
    readonly subtle: string;
    readonly control: string;
    readonly strong: string;
    readonly selected: string;
    readonly accent: string;
  };
  readonly specular: {
    readonly top: string;
    readonly ctaTop: string;
  };
  readonly text: {
    readonly primary: string;
    readonly secondary: string;
    readonly muted: string;
    readonly dimmed: string;
    readonly inverse: string;
  };
  readonly accent: {
    readonly ember: string;
    readonly emberFill: string;
    readonly onEmber: string;
    readonly emberTint: string;
    readonly emberBorder: string;
    readonly coachTint: string;
    readonly emberInk: string;
    readonly emberSoft: string;
    readonly live: string;
    readonly paused: string;
    readonly success: string;
    readonly warning: string;
    readonly danger: string;
    readonly dangerSoft: string;
  };
  readonly semantic: {
    readonly danger: string;
    readonly dangerSoft: string;
    readonly success: string;
    readonly warning: string;
    readonly positive: string;
    readonly amber: string;
  };
  readonly heat: {
    readonly level0: string;
    readonly level1: string;
    readonly level2: string;
    readonly level3: string;
    readonly level4: string;
  };
  readonly recovery: {
    readonly freshFill: string;
    readonly freshText: string;
    readonly freshTint: string;
    readonly recoveringFill: string;
    readonly recoveringText: string;
    readonly recoveringTint: string;
    readonly fatiguedFill: string;
    readonly fatiguedText: string;
    readonly fatiguedTint: string;
  };
  readonly chart: {
    readonly anatomyBase: string;
    readonly anatomyOutline: string;
    readonly axisText: string;
    readonly gridLine: string;
    readonly linePrimary: string;
    readonly heatLow: string;
    readonly heatMid: string;
    readonly heatHigh: string;
    readonly heatTarget: string;
  };
  readonly control: {
    readonly primaryBg: string;
    readonly primaryInk: string;
    readonly logSetBg: string;
    readonly logSetInk: string;
    readonly selectedBg: string;
    readonly selectedBorder: string;
    readonly selectedInk: string;
    readonly secondaryBg: string;
    readonly secondaryBorder: string;
    readonly secondaryInk: string;
    readonly disabledBg: string;
    readonly disabledInk: string;
    readonly destructiveBg: string;
    readonly destructiveBorder: string;
    readonly destructiveInk: string;
  };
  readonly posterSelfie: {
    readonly cardBg: string;
    readonly cardBorder: string;
    readonly topBadgeBg: string;
    readonly topBadgeBorder: string;
    readonly topScrim: string;
    readonly bottomScrim: string;
    readonly inkPrimary: string;
    readonly inkSecondary: string;
    readonly inkMuted: string;
    readonly accent: string;
  };
}

export interface HakiShadowTokens {
  readonly surface: HakiBoxShadow;
  readonly well: HakiBoxShadow;
  readonly cta: HakiBoxShadow;
  readonly sheet: HakiBoxShadow;
  readonly card: HakiBoxShadow;
  readonly elevated: HakiBoxShadow;
}

export interface HakiMotionTokens {
  readonly durationMs: {
    readonly pressDown: number;
    readonly instant: number;
    readonly fast: number;
    readonly snap: number;
    readonly crossFade: number;
    readonly standard: number;
    readonly sheet: number;
    readonly collapse: number;
    readonly prTraverse: number;
    readonly plateFlash: number;
    readonly autoAdvanceBanner: number;
    readonly reducedFade: number;
  };
  readonly spring: {
    readonly spatial: {
      readonly duration: number;
      readonly dampingRatio: number;
      readonly overshootClamping: boolean;
    };
    readonly effects: {
      readonly duration: number;
      readonly dampingRatio: number;
      readonly overshootClamping: boolean;
    };
    readonly sheet: {
      readonly duration: number;
      readonly dampingRatio: number;
      readonly overshootClamping: boolean;
    };
    readonly snap: {
      readonly stiffness: number;
      readonly damping: number;
      readonly mass: number;
      readonly overshootClamping: boolean;
    };
    readonly keyRelease: {
      readonly stiffness: number;
      readonly damping: number;
      readonly mass: number;
      readonly overshootClamping: boolean;
    };
    readonly checkPop: {
      readonly stiffness: number;
      readonly damping: number;
      readonly overshootClamping: boolean;
    };
  };
}

export interface HakiTokens {
  readonly mode: ThemeMode;
  readonly color: HakiColorTokens;
  readonly shadow: HakiShadowTokens;
  readonly spacing: {
    readonly xxs: number;
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
    readonly xxl: number;
    readonly section: number;
    readonly touchMin: number;
    readonly touchCompact: number;
  };
  readonly radius: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly cta: number;
    readonly card: number;
    readonly hero: number;
    readonly sheet: number;
    readonly pill: number;
    readonly full: number;
  };
  readonly typography: {
    readonly family: {
      readonly body: string;
      readonly heading: string;
      readonly mono: string;
      readonly monoBold: string;
    };
    readonly weight: {
      readonly regular: 'normal' | '400';
      readonly medium: 'normal' | '500';
      readonly semibold: 'normal' | '600';
      readonly bold: 'normal' | '700';
    };
    readonly size: {
      readonly display: number;
      readonly screenTitle: number;
      readonly heroTitle: number;
      readonly telemetry: number;
      readonly h1: number;
      readonly h2: number;
      readonly h3: number;
      readonly exercise: number;
      readonly cell: number;
      readonly keypad: number;
      readonly cta: number;
      readonly body: number;
      readonly label: number;
      readonly caption: number;
      readonly date: number;
      readonly meta: number;
      readonly micro: number;
      readonly tab: number;
    };
    readonly lineHeight: {
      readonly display: number;
      readonly screenTitle: number;
      readonly heroTitle: number;
      readonly telemetry: number;
      readonly h1: number;
      readonly h2: number;
      readonly h3: number;
      readonly exercise: number;
      readonly cell: number;
      readonly keypad: number;
      readonly body: number;
      readonly label: number;
      readonly caption: number;
      readonly micro: number;
    };
  };
  readonly motion: HakiMotionTokens;
  readonly touch: {
    readonly minTarget: number;
    readonly rowHeight: number;
    readonly keypadHeight: number;
    readonly datumRailWidth: number;
    readonly hairlineWidth: number;
  };
}

export type HakiThemeTokens = HakiTokens;

// ============================================================================
// 3. PURE OLED OBSIDIAN + EDITORIAL PAPER PALETTES
// ============================================================================

export const DARK_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#000000',
    poster: '#0B0B0D',
    well: '#09090B',
    dock: '#0C0C0E',
    surface1: '#121215',
    surface2: '#1C1C21',
    card: '#121215',
    deck: '#121215',
    sheet: '#0E0E11',
    scrim: 'rgba(0, 0, 0, 0.76)',
    completedWash: 'rgba(248, 248, 250, 0.025)',
  },
  gradient: {
    surface1: { start: '#121215', end: '#121215' },
    surface2: { start: '#1C1C21', end: '#1C1C21' },
    emberFill: { start: '#FF5A1F', end: '#FF5A1F' },
  },
  border: {
    hairline: 'rgba(255, 255, 255, 0.085)',
    subtle: 'rgba(255, 255, 255, 0.085)',
    control: '#3F3F46',
    strong: '#66666F',
    selected: '#66666F',
    accent: '#FF5A1F',
  },
  specular: {
    top: 'rgba(255, 255, 255, 0.20)',
    ctaTop: 'rgba(255, 255, 255, 0.20)',
  },
  text: {
    primary: '#F8F8FA',
    secondary: '#A1A1AA',
    muted: '#82828C',
    dimmed: 'rgba(130, 130, 140, 0.62)',
    inverse: '#09090B',
  },
  accent: {
    ember: '#FF5A1F',
    emberFill: '#FF5A1F',
    onEmber: '#09090B',
    emberTint: 'rgba(255, 90, 31, 0.13)',
    emberBorder: 'rgba(255, 90, 31, 0.24)',
    coachTint: 'rgba(255, 90, 31, 0.04)',
    emberInk: '#09090B',
    emberSoft: 'rgba(255, 90, 31, 0.13)',
    live: '#FF5A1F',
    paused: '#FF5A1F',
    success: '#22C55E',
    warning: '#F59E0B',
    danger: '#EF4444',
    dangerSoft: 'rgba(239, 68, 68, 0.15)',
  },
  semantic: {
    danger: '#EF4444',
    dangerSoft: 'rgba(239, 68, 68, 0.15)',
    success: '#22C55E',
    warning: '#F59E0B',
    positive: '#22C55E',
    amber: '#F59E0B',
  },
  heat: {
    level0: '#1B1B20',
    level1: '#451C12',
    level2: '#852E16',
    level3: '#C74218',
    level4: '#FF5A1F',
  },
  recovery: {
    freshFill: '#1E1E24',
    freshText: '#D4D4D8',
    freshTint: 'rgba(161, 161, 170, 0.12)',
    recoveringFill: '#6B441A',
    recoveringText: '#E0A358',
    recoveringTint: 'rgba(107, 68, 26, 0.24)',
    fatiguedFill: '#FF5A1F',
    fatiguedText: '#FF7A4D',
    fatiguedTint: 'rgba(255, 90, 31, 0.14)',
  },
  chart: {
    anatomyBase: '#1B1B20',
    anatomyOutline: 'rgba(255, 255, 255, 0.24)',
    axisText: '#82828C',
    gridLine: 'rgba(255, 255, 255, 0.085)',
    linePrimary: '#F8F8FA',
    heatLow: '#451C12',
    heatMid: '#852E16',
    heatHigh: '#C74218',
    heatTarget: '#FF5A1F',
  },
  control: {
    primaryBg: '#F8F8FA',
    primaryInk: '#09090B',
    logSetBg: '#FF5A1F',
    logSetInk: '#09090B',
    selectedBg: '#1C1C21',
    selectedBorder: '#66666F',
    selectedInk: '#F8F8FA',
    secondaryBg: '#1C1C21',
    secondaryBorder: 'rgba(255, 255, 255, 0.085)',
    secondaryInk: '#F8F8FA',
    disabledBg: '#1C1C21',
    disabledInk: '#82828C',
    destructiveBg: '#EF4444',
    destructiveBorder: '#EF4444',
    destructiveInk: '#09090B',
  },
  posterSelfie: {
    cardBg: 'rgba(11, 11, 13, 0.88)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    topBadgeBg: 'rgba(11, 11, 13, 0.72)',
    topBadgeBorder: 'rgba(255, 255, 255, 0.14)',
    topScrim: 'rgba(0, 0, 0, 0.56)',
    bottomScrim: 'rgba(0, 0, 0, 0.80)',
    inkPrimary: '#F8F8FA',
    inkSecondary: '#D4D4D8',
    inkMuted: '#A1A1AA',
    accent: '#FF5A1F',
  },
};

export const LIGHT_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#F6F5F1',
    poster: '#F6F5F1',
    well: '#E7E4DC',
    dock: '#FAF9F6',
    surface1: '#FFFFFF',
    surface2: '#ECEAE3',
    card: '#FFFFFF',
    deck: '#FFFFFF',
    sheet: '#FFFFFF',
    scrim: 'rgba(18, 18, 20, 0.44)',
    completedWash: 'rgba(18, 18, 20, 0.025)',
  },
  gradient: {
    surface1: { start: '#FFFFFF', end: '#FFFFFF' },
    surface2: { start: '#ECEAE3', end: '#ECEAE3' },
    emberFill: { start: '#C2410C', end: '#C2410C' },
  },
  border: {
    hairline: 'rgba(18, 18, 20, 0.10)',
    subtle: 'rgba(18, 18, 20, 0.10)',
    control: '#A19E95',
    strong: '#8A877F',
    selected: '#8A877F',
    accent: '#C2410C',
  },
  specular: {
    top: 'rgba(18, 18, 20, 0.18)',
    ctaTop: 'rgba(18, 18, 20, 0.18)',
  },
  text: {
    primary: '#121214',
    secondary: '#52525B',
    muted: '#63636B',
    dimmed: 'rgba(99, 99, 107, 0.62)',
    inverse: '#FFFFFF',
  },
  accent: {
    ember: '#C2410C',
    emberFill: '#C2410C',
    onEmber: '#FFFFFF',
    emberTint: 'rgba(194, 65, 12, 0.10)',
    emberBorder: 'rgba(194, 65, 12, 0.24)',
    coachTint: 'rgba(194, 65, 12, 0.04)',
    emberInk: '#FFFFFF',
    emberSoft: 'rgba(194, 65, 12, 0.10)',
    live: '#C2410C',
    paused: '#C2410C',
    success: '#15803D',
    warning: '#B45309',
    danger: '#B91C1C',
    dangerSoft: 'rgba(185, 28, 28, 0.11)',
  },
  semantic: {
    danger: '#B91C1C',
    dangerSoft: 'rgba(185, 28, 28, 0.11)',
    success: '#15803D',
    warning: '#B45309',
    positive: '#15803D',
    amber: '#B45309',
  },
  heat: {
    level0: '#E2DFD7',
    level1: '#F0CCB8',
    level2: '#E39A74',
    level3: '#CF632D',
    level4: '#C2410C',
  },
  recovery: {
    freshFill: '#E2DFD7',
    freshText: '#3F3F46',
    freshTint: 'rgba(63, 63, 70, 0.08)',
    recoveringFill: '#DFC5A4',
    recoveringText: '#854D0E',
    recoveringTint: 'rgba(133, 77, 14, 0.10)',
    fatiguedFill: '#C2410C',
    fatiguedText: '#9A3412',
    fatiguedTint: 'rgba(154, 52, 18, 0.10)',
  },
  chart: {
    anatomyBase: '#E2DFD7',
    anatomyOutline: 'rgba(18, 18, 20, 0.26)',
    axisText: '#63636B',
    gridLine: 'rgba(18, 18, 20, 0.10)',
    linePrimary: '#121214',
    heatLow: '#F0CCB8',
    heatMid: '#E39A74',
    heatHigh: '#CF632D',
    heatTarget: '#C2410C',
  },
  control: {
    primaryBg: '#121214',
    primaryInk: '#FFFFFF',
    logSetBg: '#C2410C',
    logSetInk: '#FFFFFF',
    selectedBg: '#ECEAE3',
    selectedBorder: '#8A877F',
    selectedInk: '#121214',
    secondaryBg: '#FFFFFF',
    secondaryBorder: 'rgba(18, 18, 20, 0.10)',
    secondaryInk: '#121214',
    disabledBg: '#ECEAE3',
    disabledInk: '#63636B',
    destructiveBg: '#B91C1C',
    destructiveBorder: '#B91C1C',
    destructiveInk: '#FFFFFF',
  },
  posterSelfie: {
    cardBg: 'rgba(246, 245, 241, 0.94)',
    cardBorder: 'rgba(18, 18, 20, 0.12)',
    topBadgeBg: 'rgba(246, 245, 241, 0.94)',
    topBadgeBorder: 'rgba(18, 18, 20, 0.12)',
    topScrim: 'rgba(246, 245, 241, 0.32)',
    bottomScrim: 'rgba(18, 18, 20, 0.28)',
    inkPrimary: '#121214',
    inkSecondary: '#3F3F46',
    inkMuted: '#63636B',
    accent: '#C2410C',
  },
};

const SHARED_MOTION: HakiMotionTokens = {
  durationMs: {
    pressDown: 90,
    instant: 90,
    fast: 120,
    snap: 140,
    crossFade: 180,
    standard: 220,
    sheet: 240,
    collapse: 200,
    prTraverse: 280,
    plateFlash: 400,
    autoAdvanceBanner: 450,
    reducedFade: 80,
  },
  spring: {
    spatial: { duration: 220, dampingRatio: 1.0, overshootClamping: true },
    effects: { duration: 150, dampingRatio: 1.0, overshootClamping: true },
    sheet: { duration: 240, dampingRatio: 1.0, overshootClamping: true },
    snap: { stiffness: 420, damping: 36, mass: 0.7, overshootClamping: true },
    keyRelease: { stiffness: 520, damping: 38, mass: 0.45, overshootClamping: true },
    checkPop: { stiffness: 380, damping: 28, overshootClamping: true },
  },
};

const SHARED_SPACING = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  section: 28,
  touchMin: 48,
  touchCompact: 40,
} as const;

const SHARED_RADIUS = {
  xs: 6,
  sm: 8,
  md: 10,
  lg: 12,
  cta: 14,
  card: 14,
  hero: 22,
  sheet: 22,
  pill: 999,
  full: 999,
} as const;

// Offline bundled native fonts everywhere (zero external font requests)
export const FONT_FAMILIES_NATIVE = {
  body: 'HakiSans-Regular',
  heading: 'HakiSans-Bold',
  mono: 'JetBrainsMono-Regular',
  monoBold: 'JetBrainsMono-Bold',
} as const;

export const FONT_FAMILIES_WEB = {
  body: "'HakiSans-Regular', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  heading: "'HakiSans-Bold', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  mono: "'JetBrainsMono-Regular', ui-monospace, SFMono-Regular, Menlo, monospace",
  monoBold: "'JetBrainsMono-Bold', ui-monospace, SFMono-Regular, Menlo, monospace",
} as const;

const IS_WEB = Platform.OS === 'web';
const IS_ANDROID = Platform.OS === 'android';

const SHARED_TYPOGRAPHY = {
  family: IS_WEB ? FONT_FAMILIES_WEB : FONT_FAMILIES_NATIVE,
  weight: IS_ANDROID
    ? ({
        regular: 'normal',
        medium: 'normal',
        semibold: 'normal',
        bold: 'normal',
      } as const)
    : ({
        regular: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
      } as const),
  size: {
    display: 42,
    screenTitle: 28,
    heroTitle: 22,
    telemetry: 24,
    h1: 28,
    h2: 21,
    h3: 18,
    exercise: 20,
    cell: 16,
    keypad: 21,
    cta: 16,
    body: 15,
    label: 14,
    caption: 13,
    date: 12.5,
    meta: 12.5,
    micro: 10.5,
    tab: 11,
  },
  lineHeight: {
    display: 46,
    screenTitle: 34,
    heroTitle: 33,
    telemetry: 33,
    h1: 34,
    h2: 26,
    h3: 24,
    exercise: 26,
    cell: 20,
    keypad: 26,
    body: 21,
    label: 18,
    caption: 17,
    micro: 14,
  },
} as const;

const SHARED_TOUCH = {
  minTarget: 48,
  rowHeight: 52,
  keypadHeight: 288,
  datumRailWidth: 3,
  hairlineWidth: 1,
} as const;

export const DARK_TOKENS: HakiTokens = {
  mode: 'dark',
  color: DARK_COLORS,
  shadow: {
    surface: adaptShadow(SHADOW_SURFACE_DARK),
    well: adaptShadow(SHADOW_WELL_DARK),
    cta: adaptShadow(SHADOW_CTA_DARK),
    sheet: adaptShadow(SHADOW_SHEET_DARK),
    card: adaptShadow(SHADOW_SURFACE_DARK),
    elevated: adaptShadow(SHADOW_SURFACE_DARK),
  },
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
  touch: SHARED_TOUCH,
};

export const LIGHT_TOKENS: HakiTokens = {
  mode: 'light',
  color: LIGHT_COLORS,
  shadow: {
    surface: adaptShadow(SHADOW_SURFACE_LIGHT),
    well: adaptShadow(SHADOW_WELL_LIGHT),
    cta: adaptShadow(SHADOW_CTA_LIGHT),
    sheet: adaptShadow(SHADOW_SHEET_LIGHT),
    card: adaptShadow(SHADOW_SURFACE_LIGHT),
    elevated: adaptShadow(SHADOW_SURFACE_LIGHT),
  },
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
  touch: SHARED_TOUCH,
};

export function getThemeTokens(mode: ThemeMode): HakiTokens {
  return mode === 'light' ? LIGHT_TOKENS : DARK_TOKENS;
}

/**
 * Concentric radius formula (`R_inner = Math.max(6, R_outer - padding)`).
 */
export function concentricRadius(outerRadius: number, padding: number): number {
  return Math.max(6, outerRadius - padding);
}

/**
 * Helper to build a CSS vertical linear-gradient string on Web (returns undefined on Native).
 */
export function webVerticalGradient(pair: HakiGradientPair): string | undefined {
  return Platform.OS === 'web'
    ? `linear-gradient(180deg, ${pair.start} 0%, ${pair.end} 100%)`
    : undefined;
}
