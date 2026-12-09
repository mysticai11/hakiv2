import { playMechanicalDetent } from '../native/audio';
import {
  haptics as nativeHaptics,
  isHapticsEnabled as nativeIsHapticsEnabled,
  setHapticsEnabled as nativeSetHapticsEnabled,
} from '../native/haptics';

/**
 * Bridges the Settings "Tactile Haptics" toggle into the single native haptics state
 * shared by both JS callbacks and 120Hz Reanimated/RNGH worklets.
 */
export const setHaptics = (value: boolean): void => {
  nativeSetHapticsEnabled(value);
};

export const isHapticsEnabled = (): boolean => nativeIsHapticsEnabled();

/**
 * Unified tactile grammar paired with calibrated mechanical audio cues.
 * Cooldown gating (70ms standard / 24ms flywheel spin) is enforced centrally inside `src/native/haptics.ts`.
 */
export const haptic = {
  /** Rail detent, stepper step, tab change. */
  tick: (): void => {
    nativeHaptics.clockTick();
    playMechanicalDetent('tick');
  },
  /** Tight 24ms detent for rapid flywheel spin repeats. */
  spinTick: (): void => {
    nativeHaptics.spinTick();
    playMechanicalDetent('tick', { fastSpin: true });
  },
  /** Button commit, set logged. */
  light: (): void => {
    nativeHaptics.keyTap();
    playMechanicalDetent('light');
  },
  /** Sheet snap, theme reveal, authoritative action. */
  medium: (): void => {
    nativeHaptics.confirm();
    playMechanicalDetent('medium');
  },
  /** Heavy detent for significant shifts. */
  heavy: (): void => {
    nativeHaptics.heavy();
    playMechanicalDetent('heavy');
  },
  /** New PR, finish workout, plan calibrated. */
  success: (): void => {
    nativeHaptics.workoutSaved();
    playMechanicalDetent('success');
  },
  /** Double-tick error rejection (e.g. empty weighted load submit). */
  error: (): void => {
    nativeHaptics.error();
    playMechanicalDetent('medium');
  },
};
