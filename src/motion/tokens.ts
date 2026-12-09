import { Easing, ReduceMotion } from 'react-native-reanimated';
import { MOTION } from '../theme/tokens';

const rm = ReduceMotion?.System ?? ('system' as ReduceMotion);

/**
 * Unified HAKI Physics Motion Configuration (`src/theme/tokens.ts` single source).
 * Every spring is verified critically damped (`zeta >= 0.90`) for tactile precision without rubbery bounce.
 */
export const spring = {
  pressDown: { ...MOTION.springs.pressDown, reduceMotion: rm },
  pressRelease: { ...MOTION.springs.pressRelease, reduceMotion: rm },
  press: { ...MOTION.springs.press, reduceMotion: rm },
  thumb: { ...MOTION.springs.thumb, reduceMotion: rm },
  drum: { ...MOTION.springs.drum, reduceMotion: rm },
  tactile: { ...MOTION.springs.tactile, reduceMotion: rm },
  switch: { ...MOTION.springs.switch, reduceMotion: rm },
  settle: { ...MOTION.springs.settle, reduceMotion: rm },
  sheet: { ...MOTION.springs.sheet, reduceMotion: rm },
  glide: { ...MOTION.springs.glide, reduceMotion: rm },
  magnetic: { ...MOTION.springs.magnetic, reduceMotion: rm },
  detent: { ...MOTION.springs.detent, reduceMotion: rm },
  recoil: { ...MOTION.springs.recoil, reduceMotion: rm },
  screen: { ...MOTION.springs.screen, reduceMotion: rm },
  cardExpand: { ...MOTION.springs.cardExpand, reduceMotion: rm },
  tab: { ...MOTION.springs.tab, reduceMotion: rm },
  progress: { ...MOTION.springs.progress, reduceMotion: rm },
  ambient: { ...MOTION.springs.ambient, reduceMotion: rm },
  plate: { ...MOTION.springs.plate, reduceMotion: rm },
} as const;

export const dur = {
  instant: MOTION.durationMs.instant,
  cardHold: MOTION.durationMs.cardHold,
  hitStop: MOTION.durationMs.hitStop,
  shakeStep: MOTION.durationMs.shakeStep,
  tap: MOTION.durationMs.tap,
  micro: MOTION.durationMs.micro,
  fast: MOTION.durationMs.fast,
  exit: MOTION.durationMs.exit,
  focusRing: MOTION.durationMs.focusRing,
  normal: MOTION.durationMs.normal,
  component: MOTION.durationMs.component,
  base: MOTION.durationMs.base,
  sheet: MOTION.durationMs.sheet,
  screen: MOTION.durationMs.screen,
  wipe: MOTION.durationMs.wipe,
  slow: MOTION.durationMs.slow,
  complex: MOTION.durationMs.complex,
  chartReveal: MOTION.durationMs.chartReveal,
  progressFill: MOTION.durationMs.progressFill,
  pressCharge: MOTION.durationMs.pressCharge,
  skeleton: MOTION.durationMs.skeleton,
  breath: MOTION.durationMs.breath,
  toastHold: MOTION.durationMs.toastHold,
} as const;

export const ease = {
  /** Standard architectural deceleration curve (fast take-off, calm settle). */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Symmetric spatial transition curve for screen & panel transforms. */
  inOut: Easing.bezier(0.4, 0, 0.2, 1),
  /** Emphasized expressive deceleration for primary entrances & hero reveals. */
  emphasized: Easing.bezier(0.05, 0.7, 0.1, 1),
  /** Clean exit acceleration so dismissed elements clear out of the way promptly. */
  exit: Easing.bezier(0.3, 0, 0.8, 0.15),
} as const;

/** Press depth (scale-down amount), physical Z depression travel (dp), and restrained 3D tilt (deg). */
export const press = {
  button: 0.045,
  card: 0.022,
  tiltCard: 1.4,
  displacementButton: 1.8,
  displacementCard: 1.5,
} as const;

/** Stagger choreography — capped at `max` items so long lists stay immediate. */
export const stagger = {
  step: 56,
  fastStep: 36,
  max: 5,
  delayFor: (index: number, stepMs = 56): number => Math.min(Math.max(0, index), 5) * stepMs,
} as const;

/** Spatial offsets used across screen transitions and choreographed reveals. */
export const spatial = {
  liftY: 26,
  screenSlideX: 44,
  tabSlideX: 32,
  modalScale: 0.962,
  parallaxRatio: 0.22,
} as const;
