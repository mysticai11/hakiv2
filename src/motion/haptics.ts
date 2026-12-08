import {
  haptics as nativeHaptics,
  isHapticsEnabled as nativeIsHapticsEnabled,
  setHapticsEnabled as nativeSetHapticsEnabled,
} from '../native/haptics';

let lastTickAt = 0;
const GATE_MS = 70;

/**
 * Bridges the Settings "Tactile Haptics" toggle into the single native haptics state
 * shared by both JS callbacks and 120Hz Reanimated/RNGH worklets.
 */
export const setHaptics = (value: boolean): void => {
  nativeSetHapticsEnabled(value);
};

export const isHapticsEnabled = (): boolean => nativeIsHapticsEnabled();

const gate = (): boolean => {
  const now = Date.now();
  if (!nativeIsHapticsEnabled() || now - lastTickAt < GATE_MS) return false;
  lastTickAt = now;
  return true;
};

/**
 * One tactile grammar, four pulses. Safe to invoke from worklets via `scheduleOnRN(haptic.tick)`.
 */
export const haptic = {
  /** Rail detent, stepper step, tab change. */
  tick: (): void => {
    if (gate()) nativeHaptics.clockTick();
  },
  /** Button commit, set logged. */
  light: (): void => {
    if (gate()) nativeHaptics.keyTap();
  },
  /** Sheet snap, theme reveal, authoritative action. */
  medium: (): void => {
    if (gate()) nativeHaptics.confirm();
  },
  /** New PR, finish workout, plan calibrated. */
  success: (): void => {
    if (nativeIsHapticsEnabled()) nativeHaptics.workoutSaved();
  },
};
