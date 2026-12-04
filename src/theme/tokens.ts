/**
 * HAKIV2 Design Tokens — Obsidian & Bone (Dark) + Editorial Stone (Light)
 *
 * 5-Tier Control Hierarchy (Zero White-Pill Collision):
 * 1. Primary CTA (max 1/viewport): `#F4F4F5` bg / `#09090B` ink, OR `#F97316` EXCLUSIVELY for in-workout `Log set`.
 * 2. Selected Tab / Filter / Calendar Cell: `#27272A` bg + `1px` `#52525B` border + `#FAFAFA` text (NEVER solid white).
 * 3. Secondary: `#18181B` bg + `1px` `#27272A` border.
 * 4. Tertiary: text-only 14px medium.
 * 5. Destructive: crimson `#EF4444`.
 */

import type { ThemeMode } from '../domain/types';

export interface SpringToken {
  readonly damping?: number;
  readonly stiffness?: number;
  readonly mass?: number;
  readonly dampingRatio?: number;
  readonly duration?: number;
}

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
    readonly durationMs: {
      readonly instant: number;
      readonly press: number;
      readonly fast: number;
      readonly collapse: number;
      readonly standard: number;
      readonly sheet: number;
      readonly slow: number;
    };
    readonly spring: {
      readonly spatial: SpringToken;
      readonly sheet: SpringToken;
      readonly effects: SpringToken;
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
    heading: 'System',
    body: 'System',
    mono: 'monospace',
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
  pressScale: 0.97,
  entryScale: 0.94,
  durationMs: {
    instant: 0,
    press: 120,
    fast: 160,
    collapse: 220,
    standard: 240,
    sheet: 300,
    slow: 420,
  },
  spring: {
    spatial: { damping: 24, stiffness: 320, mass: 0.9 },
    sheet: { damping: 28, stiffness: 340, mass: 0.95 },
    effects: { dampingRatio: 1, duration: 240 },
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
      scrim: 'rgba(0, 0, 0, 0.68)',
    },
    border: {
      hairline: '#222226',
      subtle: '#222226',
      strong: '#3F3F46',
      selected: '#52525B',
      accent: 'rgba(249, 115, 22, 0.45)',
    },
    text: {
      primary: '#FAFAFA',
      secondary: '#A1A1AA',
      muted: '#71717A',
      dimmed: 'rgba(250, 250, 250, 0.55)',
      inverse: '#09090B',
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
      destructiveBorder: 'rgba(239, 68, 68, 0.42)',
      destructiveInk: '#EF4444',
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
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
};

export const lightTokens: HakiThemeTokens = {
  mode: 'light',
  color: {
    bg: {
      canvas: '#F6F7F9',
      card: '#FFFFFF',
      surface1: '#FFFFFF',
      surface2: '#F1F2F6',
      well: '#E8EAEF',
      deck: '#FFFFFF',
      scrim: 'rgba(9, 9, 11, 0.45)',
    },
    border: {
      hairline: '#E2E4E9',
      subtle: '#E2E4E9',
      strong: '#C4C7D0',
      selected: '#71717A',
      accent: 'rgba(234, 88, 12, 0.40)',
    },
    text: {
      primary: '#09090B',
      secondary: '#52525B',
      muted: '#71717A',
      dimmed: 'rgba(9, 9, 11, 0.55)',
      inverse: '#FAFAFA',
    },
    control: {
      primaryBg: '#18181B',
      primaryInk: '#FAFAFA',
      logSetBg: '#EA580C',
      logSetInk: '#FFFFFF',
      selectedBg: '#E4E4E7',
      selectedBorder: '#71717A',
      selectedInk: '#09090B',
      secondaryBg: '#F4F4F5',
      secondaryBorder: '#D4D4D8',
      secondaryInk: '#09090B',
      destructiveBg: 'rgba(220, 38, 38, 0.10)',
      destructiveBorder: 'rgba(220, 38, 38, 0.35)',
      destructiveInk: '#DC2626',
    },
    accent: {
      ember: '#EA580C',
      emberInk: '#FFFFFF',
      emberSoft: 'rgba(234, 88, 12, 0.12)',
      vermilion: '#EA580C',
      vermilionInk: '#FFFFFF',
      vermilionSoft: 'rgba(234, 88, 12, 0.12)',
      live: '#16A34A',
      paused: '#D97706',
      warning: '#D97706',
      danger: '#DC2626',
    },
  },
  spacing: SHARED_SPACING,
  radius: SHARED_RADIUS,
  typography: SHARED_TYPOGRAPHY,
  motion: SHARED_MOTION,
};

export function getThemeTokens(mode: ThemeMode): HakiThemeTokens {
  return mode === 'light' ? lightTokens : darkTokens;
}
