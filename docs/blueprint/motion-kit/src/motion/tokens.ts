import { Easing, ReduceMotion } from 'react-native-reanimated';

const rm = ReduceMotion.System;

/** Springs. Damping ratio = damping / (2 * sqrt(stiffness * mass)). */
export const spring = {
  press: { stiffness: 400, damping: 22, mass: 1, reduceMotion: rm }, // ~0.55  small controls, slight overshoot
  thumb: { stiffness: 350, damping: 20, mass: 1, reduceMotion: rm }, // ~0.53  segmented thumb, tab pill
  drum: { stiffness: 380, damping: 24, mass: 1, reduceMotion: rm }, //  ~0.62  number roll
  settle: { stiffness: 300, damping: 35, mass: 1, reduceMotion: rm }, // ~1.0   sheets, big surfaces (no overshoot)
} as const;

export const dur = { tap: 90, fast: 160, base: 240, slow: 380 } as const;

export const ease = {
  out: Easing.bezier(0.2, 0.8, 0.2, 1),
  inOut: Easing.bezier(0.4, 0, 0.2, 1),
} as const;

/** Press depth (scale-down amount) and card tilt in degrees. */
export const press = { button: 0.05, card: 0.03, tiltCard: 3.5 } as const;

/** Never stagger more than `max` items. */
export const stagger = { step: 40, max: 5 } as const;
