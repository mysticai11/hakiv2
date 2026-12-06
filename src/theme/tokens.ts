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
export const SHADOW_SURFACE_LIGHT: readonly BoxShadowValue[] = [
  { offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(20, 21, 24, 0.06)' },
  { offsetX: 0, offsetY: 6, blurRadius: 18, color: 'rgba(20, 21, 24, 0.06)' },
];
export const SHADOW_WELL_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_WELL_LIGHT: readonly BoxShadowValue[] = [];
export const SHADOW_CTA_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_CTA_LIGHT: readonly BoxShadowValue[] = [
  { offsetX: 0, offsetY: 2, blurRadius: 6, color: 'rgba(184, 67, 22, 0.18)' },
];
export const SHADOW_SHEET_DARK: readonly BoxShadowValue[] = [];
export const SHADOW_SHEET_LIGHT: readonly BoxShadowValue[] = [
  { offsetX: 0, offsetY: -4, blurRadius: 20, color: 'rgba(20, 21, 24, 0.10)' },
];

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
  readonly plates: {
    readonly p25: string;
    readonly p20: string;
    readonly p15: string;
    readonly p10: string;
    readonly p5: string;
    readonly p5Border: string;
    readonly p2_5: string;
    readonly p1_25: string;
    readonly collar: string;
    readonly bar: string;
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
    readonly snappy: {
      readonly damping: number;
      readonly stiffness: number;
      readonly mass: number;
    };
    readonly smooth: {
      readonly damping: number;
      readonly stiffness: number;
      readonly mass: number;
    };
    readonly bouncy: {
      readonly damping: number;
      readonly stiffness: number;
      readonly mass: number;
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
    readonly datumRailWidth: number;
    readonly hairlineWidth: number;
  };
}

export type HakiThemeTokens = HakiTokens;

// ============================================================================
// 3. HYBRID CHALK (LIGHT-FIRST) + WARM SLATE (NIGHT) + IPF PLATE PALETTES
// ============================================================================

const IPF_PLATE_COLORS = {
  p25: '#C93B3B',
  p20: '#2563EB',
  p15: '#CA9A16',
  p10: '#1E8E5A',
  p5: '#E8E5DD',
  p5Border: '#C7C3B8',
  p2_5: '#3A3D44',
  p1_25: '#787D86',
  collar: '#9CA3AF',
  bar: '#6B7280',
} as const;

export const DARK_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#111214',
    poster: '#111214',
    well: '#15171A',
    dock: '#16181C',
    surface1: '#191B1E',
    surface2: '#23262B',
    card: '#191B1E',
    deck: '#191B1E',
    sheet: '#1B1D21',
    scrim: 'rgba(0, 0, 0, 0.72)',
    completedWash: 'rgba(229, 106, 58, 0.09)',
  },
  gradient: {
    surface1: { start: '#22252D', end: '#16181D' },
    surface2: { start: '#2C303A', end: '#202329' },
    emberFill: { start: '#F07E50', end: '#CE5326' },
  },
  border: {
    hairline: 'rgba(255, 255, 255, 0.085)',
    subtle: 'rgba(255, 255, 255, 0.085)',
    control: '#484B54',
    strong: '#72757F',
    selected: '#72757F',
    accent: '#E56A3A',
  },
  specular: {
    top: 'rgba(255, 255, 255, 0.10)',
    ctaTop: 'rgba(255, 255, 255, 0.18)',
  },
  text: {
    primary: '#F5F4F0',
    secondary: '#AEAEB6',
    muted: '#8C8D96',
    dimmed: 'rgba(140, 141, 150, 0.68)',
    inverse: '#111214',
  },
  accent: {
    ember: '#E56A3A',
    emberFill: '#E56A3A',
    onEmber: '#111214',
    emberTint: 'rgba(229, 106, 58, 0.14)',
    emberBorder: 'rgba(229, 106, 58, 0.28)',
    coachTint: 'rgba(229, 106, 58, 0.06)',
    emberInk: '#111214',
    emberSoft: 'rgba(229, 106, 58, 0.14)',
    live: '#E56A3A',
    paused: '#E56A3A',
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
    level0: '#202227',
    level1: '#492216',
    level2: '#89361B',
    level3: '#BD4F27',
    level4: '#E56A3A',
  },
  recovery: {
    freshFill: '#202227',
    freshText: '#D4D4D8',
    freshTint: 'rgba(174, 174, 182, 0.12)',
    recoveringFill: '#6B441A',
    recoveringText: '#E0A358',
    recoveringTint: 'rgba(107, 68, 26, 0.24)',
    fatiguedFill: '#E56A3A',
    fatiguedText: '#F0885E',
    fatiguedTint: 'rgba(229, 106, 58, 0.14)',
  },
  chart: {
    anatomyBase: '#202227',
    anatomyOutline: 'rgba(245, 244, 240, 0.22)',
    axisText: '#8C8D96',
    gridLine: 'rgba(255, 255, 255, 0.07)',
    linePrimary: '#F5F4F0',
    heatLow: '#492216',
    heatMid: '#89361B',
    heatHigh: '#BD4F27',
    heatTarget: '#E56A3A',
  },
  control: {
    primaryBg: '#E56A3A',
    primaryInk: '#111214',
    logSetBg: '#E56A3A',
    logSetInk: '#111214',
    selectedBg: '#23262B',
    selectedBorder: '#72757F',
    selectedInk: '#F5F4F0',
    secondaryBg: '#23262B',
    secondaryBorder: 'rgba(255, 255, 255, 0.075)',
    secondaryInk: '#F5F4F0',
    disabledBg: '#1E2025',
    disabledInk: '#8C8D96',
    destructiveBg: '#EF4444',
    destructiveBorder: '#EF4444',
    destructiveInk: '#111214',
  },
  posterSelfie: {
    cardBg: 'rgba(17, 18, 20, 0.90)',
    cardBorder: 'rgba(255, 255, 255, 0.14)',
    topBadgeBg: 'rgba(17, 18, 20, 0.76)',
    topBadgeBorder: 'rgba(255, 255, 255, 0.14)',
    topScrim: 'rgba(0, 0, 0, 0.56)',
    bottomScrim: 'rgba(0, 0, 0, 0.80)',
    inkPrimary: '#F5F4F0',
    inkSecondary: '#D4D4D8',
    inkMuted: '#AEAEB6',
    accent: '#E56A3A',
  },
  plates: IPF_PLATE_COLORS,
};

export const LIGHT_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#F5F3EE',
    poster: '#F5F3EE',
    well: '#E6E1D6',
    dock: '#FAF8F4',
    surface1: '#FFFFFF',
    surface2: '#ECE8DF',
    card: '#FFFFFF',
    deck: '#FFFFFF',
    sheet: '#FAF8F4',
    scrim: 'rgba(20, 21, 24, 0.42)',
    completedWash: 'rgba(184, 67, 22, 0.06)',
  },
  gradient: {
    surface1: { start: '#FFFFFF', end: '#F7F5F0' },
    surface2: { start: '#F2EFE8', end: '#E6E1D6' },
    emberFill: { start: '#CA4E1E', end: '#A33910' },
  },
  border: {
    hairline: 'rgba(20, 21, 24, 0.09)',
    subtle: 'rgba(20, 21, 24, 0.09)',
    control: '#A39E93',
    strong: '#8A857B',
    selected: '#8A857B',
    accent: '#B84316',
  },
  specular: {
    top: 'rgba(255, 255, 255, 0.72)',
    ctaTop: 'rgba(255, 255, 255, 0.24)',
  },
  text: {
    primary: '#141518',
    secondary: '#4D4F56',
    muted: '#62646C',
    dimmed: 'rgba(98, 100, 108, 0.68)',
    inverse: '#FFFFFF',
  },
  accent: {
    ember: '#B84316',
    emberFill: '#B84316',
    onEmber: '#FFFFFF',
    emberTint: 'rgba(184, 67, 22, 0.10)',
    emberBorder: 'rgba(184, 67, 22, 0.22)',
    coachTint: 'rgba(184, 67, 22, 0.05)',
    emberInk: '#FFFFFF',
    emberSoft: 'rgba(184, 67, 22, 0.10)',
    live: '#B84316',
    paused: '#B84316',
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
    level0: '#E4DFD4',
    level1: '#F1CBB8',
    level2: '#DF9772',
    level3: '#CB6031',
    level4: '#B84316',
  },
  recovery: {
    freshFill: '#E4DFD4',
    freshText: '#3F3F46',
    freshTint: 'rgba(63, 63, 70, 0.08)',
    recoveringFill: '#DFC5A4',
    recoveringText: '#854D0E',
    recoveringTint: 'rgba(133, 77, 14, 0.10)',
    fatiguedFill: '#B84316',
    fatiguedText: '#9A3412',
    fatiguedTint: 'rgba(154, 52, 18, 0.10)',
  },
  chart: {
    anatomyBase: '#E4DFD4',
    anatomyOutline: 'rgba(20, 21, 24, 0.24)',
    axisText: '#62646C',
    gridLine: 'rgba(20, 21, 24, 0.08)',
    linePrimary: '#141518',
    heatLow: '#F1CBB8',
    heatMid: '#DF9772',
    heatHigh: '#CB6031',
    heatTarget: '#B84316',
  },
  control: {
    primaryBg: '#B84316',
    primaryInk: '#FFFFFF',
    logSetBg: '#B84316',
    logSetInk: '#FFFFFF',
    selectedBg: '#ECE8DF',
    selectedBorder: '#8A857B',
    selectedInk: '#141518',
    secondaryBg: '#ECE8DF',
    secondaryBorder: 'rgba(20, 21, 24, 0.08)',
    secondaryInk: '#141518',
    disabledBg: '#ECE8DF',
    disabledInk: '#62646C',
    destructiveBg: '#B91C1C',
    destructiveBorder: '#B91C1C',
    destructiveInk: '#FFFFFF',
  },
  posterSelfie: {
    cardBg: 'rgba(245, 243, 238, 0.94)',
    cardBorder: 'rgba(20, 21, 24, 0.12)',
    topBadgeBg: 'rgba(245, 243, 238, 0.94)',
    topBadgeBorder: 'rgba(20, 21, 24, 0.12)',
    topScrim: 'rgba(245, 243, 238, 0.32)',
    bottomScrim: 'rgba(20, 21, 24, 0.28)',
    inkPrimary: '#141518',
    inkSecondary: '#4D4F56',
    inkMuted: '#62646C',
    accent: '#B84316',
  },
  plates: IPF_PLATE_COLORS,
};

const SHARED_MOTION: HakiMotionTokens = {
  durationMs: {
    pressDown: 90,
    instant: 90,
    fast: 150,
    snap: 140,
    crossFade: 180,
    standard: 250,
    sheet: 260,
    collapse: 220,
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
    snappy: { damping: 18, stiffness: 260, mass: 0.8 },
    smooth: { damping: 22, stiffness: 180, mass: 1 },
    bouncy: { damping: 12, stiffness: 200, mass: 0.9 },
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
  section: 32,
  touchMin: 48,
  touchCompact: 44,
} as const;

const SHARED_RADIUS = {
  xs: 8,
  sm: 12,
  md: 14,
  lg: 16,
  cta: 16,
  card: 20,
  hero: 24,
  sheet: 28,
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
    display: 52,
    screenTitle: 32,
    heroTitle: 24,
    telemetry: 26,
    h1: 32,
    h2: 22,
    h3: 20,
    exercise: 22,
    cell: 20,
    cta: 16,
    body: 16,
    label: 14,
    caption: 13,
    date: 13,
    meta: 13,
    micro: 12,
    tab: 12,
  },
  lineHeight: {
    display: 56,
    screenTitle: 38,
    heroTitle: 30,
    telemetry: 32,
    h1: 38,
    h2: 28,
    h3: 26,
    exercise: 28,
    cell: 24,
    body: 22,
    label: 19,
    caption: 18,
    micro: 15,
  },
} as const;

const SHARED_TOUCH = {
  minTarget: 48,
  rowHeight: 64,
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
