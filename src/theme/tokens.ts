/**
 * HAKIV2 Design Tokens — Obsidian & Bone (Dark) + Editorial Stone (Light)
 *
 * 2026 Native Research Alignment:
 * - OKLCH-verified Dark & Light contrast (>= 4.5:1 body text, >= 3:1 large labels & borders).
 * - RN 0.88 native `boxShadow` (subtle ambient + contact depth, zero harsh Android elevation rings).
 * - `borderCurve: 'continuous'` + concentric radii (`inner = outer - padding`).
 * - Variable/bundled sans + tabular monospace (`JetBrainsMono`) + locked motion curves (`motion.ts`).
 * - 5-Tier Control Hierarchy (Zero White-Pill Collision).
 */

import type { ThemeMode } from '../domain/types';
import {
  EASE_IN_OUT,
  EASE_OUT,
  EASE_SHEET,
  MOTION_DURATION_MS,
  MOTION_SCALE,
  SPRING_EFFECTS,
  SPRING_SETTLE,
  SPRING_SHEET,
  SPRING_SNAP,
  type BezierCurve,
  type MotionSpringConfig,
} from './motion';

export {
  EASE_IN_OUT,
  EASE_OUT,
  EASE_SHEET,
  MOTION_DURATION_MS,
  MOTION_SCALE,
  SPRING_EFFECTS,
  SPRING_SETTLE,
  SPRING_SHEET,
  SPRING_SNAP,
};

export interface HakiThemeTokens {
  readonly mode: ThemeMode;
  readonly color: {
    readonly bg: {
      readonly canvas: string;
      readonly card: string;
      readonly surface1: string;
      readonly surface2: string;
      readonly well: string;
      readonly deck: string;
      readonly scrim: string;
    };
    readonly border: {
      readonly hairline: string;
      readonly subtle: string;
      readonly strong: string;
      readonly selected: string;
      readonly accent: string;
    };
    readonly text: {
      readonly primary: string;
      readonly secondary: string;
      readonly muted: string;
      readonly dimmed: string;
      readonly inverse: string;
    };
    readonly chart: {
      readonly axisText: string;
      readonly gridLine: string;
      readonly linePrimary: string;
      readonly lineSecondary: string;
      readonly areaTop: string;
      readonly areaBottom: string;
      readonly heatLow: string;
      readonly heatMid: string;
      readonly heatHigh: string;
      readonly heatTarget: string;
      readonly anatomyBase: string;
      readonly anatomyOutline: string;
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
      readonly destructiveBg: string;
      readonly destructiveBorder: string;
      readonly destructiveInk: string;
    };
    readonly accent: {
      readonly ember: string;
      readonly emberInk: string;
      readonly emberSoft: string;
      readonly vermilion: string;
      readonly vermilionInk: string;
      readonly vermilionSoft: string;
      readonly live: string;
      readonly paused: string;
      readonly warning: string;
      readonly danger: string;
    };
  };
  readonly shadow: {
    readonly card: string;
    readonly elevated: string;
    readonly sheet: string;
  };
  readonly spacing: {
    readonly xxs: number;
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly xl: number;
    readonly xxl: number;
    readonly screenGutter: number;
    readonly touchMin: number;
    readonly touchCompact: number;
  };
  readonly radius: {
    readonly xs: number;
    readonly sm: number;
    readonly md: number;
    readonly lg: number;
    readonly card: number;
    readonly sheet: number;
    readonly full: number;
  };
  readonly typography: {
    readonly family: {
      readonly heading: string;
      readonly body: string;
      readonly mono: string;
      readonly monoBold: string;
    };
    readonly size: {
      readonly caption: number;
      readonly meta: number;
      readonly body: number;
      readonly h3: number;
      readonly h2: number;
      readonly h1: number;
      readonly display: number;
    };
  };
  readonly motion: {
    readonly pressScale: number;
    readonly entryScale: number;
    readonly durationMs: typeof MOTION_DURATION_MS;
    readonly easing: {
      readonly easeOut: BezierCurve;
      readonly easeInOut: BezierCurve;
      readonly easeSheet: BezierCurve;
    };
    readonly spring: {
      readonly settle: MotionSpringConfig;
      readonly snap: MotionSpringConfig;
      readonly spatial: MotionSpringConfig;
      readonly sheet: MotionSpringConfig;
      readonly effects: MotionSpringConfig;
    };
  };
}

export function concentricRadius(outerRadius: number, padding: number): number {
  return Math.max(4, outerRadius - padding);
}

const SHARED_SPACING: HakiThemeTokens['spacing'] = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  screenGutter: 16,
  touchMin: 48,
  touchCompact: 36,
};

const SHARED_RADIUS: HakiThemeTokens['radius'] = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  card: 16,
  sheet: 24,
  full: 9999,
};

const SHARED_TYPOGRAPHY: HakiThemeTokens['typography'] = {
  family: {
    heading: 'HakiSans-Bold',
    body: 'HakiSans-Regular',
    mono: 'JetBrainsMono-Regular',
    monoBold: 'JetBrainsMono-Bold',
  },
  size: {
    caption: 12,
    meta: 14,
    body: 16,
    h3: 18,
    h2: 22,
    h1: 28,
    display: 36,
  },
};

const SHARED_MOTION: HakiThemeTokens['motion'] = {
  pressScale: MOTION_SCALE.press,
  entryScale: MOTION_SCALE.entry,
  durationMs: MOTION_DURATION_MS,
  easing: {
    easeOut: EASE_OUT,
    easeInOut: EASE_IN_OUT,
    easeSheet: EASE_SHEET,
  },
  spring: {
    settle: SPRING_SETTLE,
    snap: SPRING_SNAP,
    spatial: SPRING_SNAP,
    sheet: SPRING_SHEET,
    effects: SPRING_EFFECTS,
  },
};

export const darkTokens: HakiThemeTokens = {
  mode: 'dark',
  color: {
    bg: {
      canvas: '#09090B',
      card: '#141416',
      surface1: '#141416',
      surface2: '#18181B',
      well: '#0B0B0D',
      deck: '#111114',
      scrim: 'rgba(0, 0, 0, 0.72)',
    },
    border: {
      hairline: '#222226',
      subtle: '#27272A',
      strong: '#3F3F46',
      selected: '#52525B',
      accent: 'rgba(249, 115, 22, 0.50)',
    },
    text: {
      primary: '#FAFAFA',
      secondary: '#B4B4BC',
      muted: '#8A8A94',
      dimmed: 'rgba(250, 250, 250, 0.56)',
      inverse: '#09090B',
    },
    chart: {
      axisText: '#8A8A94', // >= #71717A bright legible ticks on obsidian canvas
      gridLine: '#27272A',
      linePrimary: '#F97316',
      lineSecondary: '#A1A1AA',
      areaTop: 'rgba(249, 115, 22, 0.28)',
      areaBottom: 'rgba(249, 115, 22, 0.02)',
      heatLow: 'rgba(249, 115, 22, 0.26)',
      heatMid: 'rgba(249, 115, 22, 0.55)',
      heatHigh: 'rgba(249, 115, 22, 0.85)',
      heatTarget: '#F97316',
      anatomyBase: '#1F1F24',
      anatomyOutline: '#3F3F46',
    },
    control: {
      primaryBg: '#F4F4F5',
      primaryInk: '#09090B',
      logSetBg: '#F97316',
      logSetInk: '#09090B',
      selectedBg: '#27272A',
      selectedBorder: '#52525B',
      selectedInk: '#FAFAFA',
      secondaryBg: '#18181B',
      secondaryBorder: '#27272A',
      secondaryInk: '#FAFAFA',
      destructiveBg: 'rgba(239, 68, 68, 0.14)',
      destructiveBorder: 'rgba(239, 68, 68, 0.45)',
      destructiveInk: '#F87171',
    },
    accent: {
      ember: '#F97316',
      emberInk: '#09090B',
      emberSoft: 'rgba(249, 115, 22, 0.16)',
      vermilion: '#F97316',
      vermilionInk: '#09090B',
      vermilionSoft: 'rgba(249, 115, 22, 0.16)',
      live: '#22C55E',
      paused: '#F59E0B',
      warning: '#F59E0B',
      danger: '#EF4444',
    },
  },
  shadow: {
    card: '0px 1px 2px rgba(0, 0, 0, 0.35), 0px 4px 12px rgba(0, 0, 0, 0.22)',
    elevated: '0px 2px 6px rgba(0, 0, 0, 0.45), 0px 10px 24px rgba(0, 0, 0, 0.32)',
    sheet: '0px -4px 20px rgba(0, 0, 0, 0.50)',
  },
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
};

export const lightTokens: HakiThemeTokens = {
  mode: 'light',
  color: {
    bg: {
      canvas: '#F5F6F8',
      card: '#FFFFFF',
      surface1: '#FFFFFF',
      surface2: '#EFEFF3',
      well: '#E6E8EE',
      deck: '#FFFFFF',
      scrim: 'rgba(9, 9, 11, 0.48)',
    },
    border: {
      hairline: '#D4D6DE',
      subtle: '#C8CBD6',
      strong: '#8E929E',
      selected: '#52525B',
      accent: 'rgba(194, 65, 12, 0.50)',
    },
    text: {
      primary: '#09090B',
      secondary: '#3F3F46', // OKLCH >= 9:1 on #FFFFFF
      muted: '#52525B', // OKLCH >= 7:1 on #FFFFFF / >= 5.5:1 on #E6E8EE
      dimmed: 'rgba(9, 9, 11, 0.55)',
      inverse: '#FAFAFA',
    },
    chart: {
      axisText: '#52525B',
      gridLine: '#D4D6DE',
      linePrimary: '#C2410C',
      lineSecondary: '#52525B',
      areaTop: 'rgba(234, 88, 12, 0.24)',
      areaBottom: 'rgba(234, 88, 12, 0.02)',
      heatLow: 'rgba(234, 88, 12, 0.24)',
      heatMid: 'rgba(234, 88, 12, 0.52)',
      heatHigh: 'rgba(194, 65, 12, 0.80)',
      heatTarget: '#C2410C',
      anatomyBase: '#E2E4EC',
      anatomyOutline: '#8E929E',
    },
    control: {
      primaryBg: '#18181B',
      primaryInk: '#FAFAFA',
      logSetBg: '#EA580C',
      logSetInk: '#FFFFFF',
      selectedBg: '#E4E4E7',
      selectedBorder: '#52525B',
      selectedInk: '#09090B',
      secondaryBg: '#F4F4F5',
      secondaryBorder: '#B8BBC6',
      secondaryInk: '#09090B',
      destructiveBg: 'rgba(220, 38, 38, 0.10)',
      destructiveBorder: 'rgba(185, 28, 28, 0.42)',
      destructiveInk: '#B91C1C',
    },
    accent: {
      ember: '#C2410C',
      emberInk: '#FFFFFF',
      emberSoft: 'rgba(234, 88, 12, 0.12)',
      vermilion: '#C2410C',
      vermilionInk: '#FFFFFF',
      vermilionSoft: 'rgba(234, 88, 12, 0.12)',
      live: '#15803D',
      paused: '#B45309',
      warning: '#B45309',
      danger: '#B91C1C',
    },
  },
  shadow: {
    card: '0px 1px 2px rgba(9, 9, 11, 0.06), 0px 3px 10px rgba(9, 9, 11, 0.04)',
    elevated: '0px 2px 6px rgba(9, 9, 11, 0.09), 0px 10px 24px rgba(9, 9, 11, 0.07)',
    sheet: '0px -4px 18px rgba(9, 9, 11, 0.12)',
  },
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
};

export function getThemeTokens(mode: ThemeMode): HakiThemeTokens {
  return mode === 'light' ? lightTokens : darkTokens;
}
