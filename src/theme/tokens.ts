/**
 * HAKI 2026 "Iron Ledger" (Option 02) Design Tokens — Single Source of Truth.
 *
 * Canonical specification: `docs/DESIGN_SYSTEM_2026.md`
 * - Dark Mode ("Warm Forged Graphite"): #100F0E canvas, warm milled graphite gradients,
 *   bone ink (#F6F2EA), copper-ember (#EF6C2F) forged CTAs, warm copper anatomy ramp.
 * - Light Mode ("Warm Mineral Paper"): #F3EFE6 canvas, warm mineral card gradients,
 *   ink (#181613), deep forged ember (#B84210), dedicated light copper anatomy ramp.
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

export const SHADOW_SURFACE_DARK: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,247,235,0.08)' },
  { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(0,0,0,0.48)' },
  { offsetX: 0, offsetY: 10, blurRadius: 22, spreadDistance: -6, color: 'rgba(0,0,0,0.52)' },
];

export const SHADOW_SURFACE_LIGHT: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.95)' },
  { offsetX: 0, offsetY: 1, blurRadius: 2, color: 'rgba(24,22,19,0.08)' },
  { offsetX: 0, offsetY: 8, blurRadius: 18, spreadDistance: -6, color: 'rgba(24,22,19,0.08)' },
];

export const SHADOW_WELL_DARK: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(0,0,0,0.72)' },
  { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,247,235,0.05)' },
];

export const SHADOW_WELL_LIGHT: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 3, color: 'rgba(24,22,19,0.12)' },
  { offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.85)' },
];

export const SHADOW_CTA_DARK: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,232,214,0.34)' },
  { offsetX: 0, offsetY: 2, blurRadius: 4, color: 'rgba(0,0,0,0.42)' },
  { offsetX: 0, offsetY: 10, blurRadius: 20, spreadDistance: -6, color: 'rgba(239,108,47,0.28)' },
];

export const SHADOW_CTA_LIGHT: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,235,220,0.38)' },
  { offsetX: 0, offsetY: 2, blurRadius: 4, color: 'rgba(24,22,19,0.16)' },
  { offsetX: 0, offsetY: 8, blurRadius: 16, spreadDistance: -6, color: 'rgba(184,66,16,0.26)' },
];

export const SHADOW_SHEET_DARK: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,247,235,0.09)' },
  { offsetX: 0, offsetY: -8, blurRadius: 28, color: 'rgba(0,0,0,0.62)' },
];

export const SHADOW_SHEET_LIGHT: readonly BoxShadowValue[] = [
  { inset: true, offsetX: 0, offsetY: 1, blurRadius: 0, color: 'rgba(255,255,255,0.95)' },
  { offsetX: 0, offsetY: -6, blurRadius: 24, color: 'rgba(24,22,19,0.14)' },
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
    readonly well: string;
    readonly dock: string;
    readonly surface1: string;
    readonly surface2: string;
    readonly card: string;
    readonly deck: string;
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
// 3. CANONICAL IRON LEDGER PALETTES (WARM FORGED GRAPHITE + WARM MINERAL PAPER)
// ============================================================================

export const DARK_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#100F0E',
    well: '#090807',
    dock: '#141311',
    surface1: '#191714',
    surface2: '#23201C',
    card: '#191714',
    deck: '#141311',
    scrim: 'rgba(10, 9, 8, 0.76)',
    completedWash: 'rgba(246, 242, 234, 0.03)',
  },
  gradient: {
    surface1: { start: '#1D1B18', end: '#161412' },
    surface2: { start: '#272420', end: '#1D1B18' },
    emberFill: { start: '#F77C42', end: '#DC5A1E' },
  },
  border: {
    hairline: 'rgba(245, 240, 230, 0.09)',
    subtle: 'rgba(245, 240, 230, 0.09)',
    control: '#5C564E',
    strong: '#5C564E',
    selected: '#5C564E',
    accent: '#EF6C2F',
  },
  specular: {
    top: 'rgba(255, 247, 235, 0.08)',
    ctaTop: 'rgba(255, 232, 214, 0.34)',
  },
  text: {
    primary: '#F6F2EA',
    secondary: '#B5AEA2',
    muted: '#8A8377',
    dimmed: 'rgba(138, 131, 119, 0.62)',
    inverse: '#120B07',
  },
  accent: {
    ember: '#EF6C2F',
    emberFill: '#EF6C2F',
    onEmber: '#120B07',
    emberTint: 'rgba(239, 108, 47, 0.15)',
    emberInk: '#120B07',
    emberSoft: 'rgba(239, 108, 47, 0.15)',
    live: '#EF6C2F',
    paused: '#EF6C2F',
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
  },
  heat: {
    level0: '#221F1C',
    level1: '#4D2C1C',
    level2: '#87431F',
    level3: '#C45922',
    level4: '#EF6C2F',
  },
  recovery: {
    freshFill: '#3D3934',
    freshText: '#C8C2B7',
    freshTint: 'rgba(200, 194, 183, 0.12)',
    recoveringFill: '#B97B22',
    recoveringText: '#F0AE4A',
    recoveringTint: 'rgba(240, 174, 74, 0.14)',
    fatiguedFill: '#EF6C2F',
    fatiguedText: '#F5854F',
    fatiguedTint: 'rgba(239, 108, 47, 0.16)',
  },
  chart: {
    anatomyBase: '#221F1C',
    anatomyOutline: 'rgba(246, 242, 234, 0.22)',
    axisText: '#8A8377',
    gridLine: 'rgba(245, 240, 230, 0.08)',
    linePrimary: '#F6F2EA',
    heatLow: '#4D2C1C',
    heatMid: '#87431F',
    heatHigh: '#C45922',
    heatTarget: '#EF6C2F',
  },
  control: {
    primaryBg: '#EF6C2F',
    primaryInk: '#120B07',
    logSetBg: '#EF6C2F',
    logSetInk: '#120B07',
    selectedBg: '#23201C',
    selectedBorder: '#5C564E',
    selectedInk: '#F6F2EA',
    secondaryBg: '#23201C',
    secondaryBorder: 'transparent',
    secondaryInk: '#F6F2EA',
    disabledBg: '#23201C',
    disabledInk: '#8A8377',
    destructiveBg: '#EF4444',
    destructiveBorder: '#EF4444',
    destructiveInk: '#120B07',
  },
};

export const LIGHT_COLORS: HakiColorTokens = {
  bg: {
    canvas: '#F3EFE6',
    well: '#E6E0D4',
    dock: '#FAF7F0',
    surface1: '#FAF7F0',
    surface2: '#FFFFFF',
    card: '#FAF7F0',
    deck: '#FAF7F0',
    scrim: 'rgba(24, 22, 19, 0.44)',
    completedWash: 'rgba(24, 22, 19, 0.03)',
  },
  gradient: {
    surface1: { start: '#FDFBF7', end: '#F7F3EB' },
    surface2: { start: '#FFFFFF', end: '#F5F0E6' },
    emberFill: { start: '#CF4F18', end: '#A93B0B' },
  },
  border: {
    hairline: 'rgba(28, 24, 18, 0.11)',
    subtle: 'rgba(28, 24, 18, 0.11)',
    control: '#8A8275',
    strong: '#8A8275',
    selected: '#8A8275',
    accent: '#B84210',
  },
  specular: {
    top: 'rgba(255, 255, 255, 0.95)',
    ctaTop: 'rgba(255, 235, 220, 0.38)',
  },
  text: {
    primary: '#181613',
    secondary: '#575148',
    muted: '#6E675D',
    dimmed: 'rgba(110, 103, 93, 0.62)',
    inverse: '#FFFFFF',
  },
  accent: {
    ember: '#B84210',
    emberFill: '#B84210',
    onEmber: '#FFFFFF',
    emberTint: 'rgba(184, 66, 16, 0.11)',
    emberInk: '#FFFFFF',
    emberSoft: 'rgba(184, 66, 16, 0.11)',
    live: '#B84210',
    paused: '#B84210',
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
  },
  heat: {
    level0: '#E2DCD0',
    level1: '#ECD1BE',
    level2: '#DF9F79',
    level3: '#C96832',
    level4: '#B84210',
  },
  recovery: {
    freshFill: '#C7BFB1',
    freshText: '#4F4940',
    freshTint: 'rgba(79, 73, 64, 0.10)',
    recoveringFill: '#C57F18',
    recoveringText: '#8A5200',
    recoveringTint: 'rgba(138, 82, 0, 0.11)',
    fatiguedFill: '#B84210',
    fatiguedText: '#A83809',
    fatiguedTint: 'rgba(184, 66, 16, 0.12)',
  },
  chart: {
    anatomyBase: '#E2DCD0',
    anatomyOutline: 'rgba(24, 22, 19, 0.26)',
    axisText: '#6E675D',
    gridLine: 'rgba(28, 24, 18, 0.08)',
    linePrimary: '#181613',
    heatLow: '#ECD1BE',
    heatMid: '#DF9F79',
    heatHigh: '#C96832',
    heatTarget: '#B84210',
  },
  control: {
    primaryBg: '#B84210',
    primaryInk: '#FFFFFF',
    logSetBg: '#B84210',
    logSetInk: '#FFFFFF',
    selectedBg: '#FFFFFF',
    selectedBorder: '#8A8275',
    selectedInk: '#181613',
    secondaryBg: '#FFFFFF',
    secondaryBorder: 'transparent',
    secondaryInk: '#181613',
    disabledBg: '#E6E0D4',
    disabledInk: '#6E675D',
    destructiveBg: '#B91C1C',
    destructiveBorder: '#B91C1C',
    destructiveInk: '#FFFFFF',
  },
};

const SHARED_MOTION: HakiMotionTokens = {
  durationMs: {
    pressDown: 60,
    instant: 90,
    fast: 120,
    snap: 140,
    crossFade: 180,
    standard: 220,
    sheet: 240,
    collapse: 200,
    prTraverse: 280,
    plateFlash: 400,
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
  sm: 10,
  md: 13,
  lg: 16,
  cta: 16,
  card: 20,
  hero: 24,
  sheet: 24,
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
    screenTitle: 32,
    heroTitle: 28,
    telemetry: 28,
    h1: 28,
    h2: 22,
    h3: 18,
    exercise: 19.5,
    cell: 19.5,
    keypad: 21,
    cta: 16,
    body: 15,
    label: 14,
    caption: 13,
    date: 12.5,
    meta: 12.5,
    micro: 11,
    tab: 11,
  },
  lineHeight: {
    display: 46,
    screenTitle: 36,
    heroTitle: 33,
    telemetry: 33,
    h1: 34,
    h2: 28,
    h3: 24,
    exercise: 24,
    cell: 24,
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
  hairlineWidth: 0.75,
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
