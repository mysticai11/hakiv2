/**
 * Tactile Haptic Vocabulary — HAKI 2026 Specification.
 *
 * Distinct physical feedback per mechanical gesture:
 * - `keyTap` / `lightTick`: keypad digits, tab switches, row taps (`KEYBOARD_TAP` / Light).
 * - `clockTick`: `±2.5` / `±0.25` steppers, Vernier ruler detents, rest-filament scrub (`CLOCK_TICK` / Selection).
 * - `confirm` / `logSet`: logging a set, saving a session/weigh-in (`CONFIRM` / Medium).
 * - `prPulse` / `personalRecord`: distinct two-pulse waveform (`[0, 18, 45, 32]`) on PR.
 * - `restComplete`: distinct 3-pulse pocket buzz (`[0, 35, 65, 35, 65, 35]`) on rest expiry.
 * - `destructiveConfirm`: warning feedback on discard / delete.
 */

import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

function safeRun(fn: () => Promise<void> | void): void {
  if (!hapticsEnabled || Platform.OS === 'web') return;
  try {
    const res = fn();
    if (res && typeof (res as Promise<void>).catch === 'function') {
      (res as Promise<void>).catch(() => {
        // Silently ignore on emulators/hardware without a haptic motor
      });
    }
  } catch {
    // No-op fallback
  }
}

export const haptics = {
  /** Tactile keypad digit click / light detent. */
  keyTap(): void {
    safeRun(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },

  /** Mechanical vernier / stepper / filament scrub tick (`CLOCK_TICK`). */
  clockTick(): void {
    safeRun(() => Haptics.selectionAsync());
  },

  /** Crisp light tick for tab switches, secondary taps, sheet toggles. */
  lightTick(): void {
    safeRun(() => Haptics.selectionAsync());
  },

  /** Authoritative confirmation detent (`CONFIRM` / Medium). */
  confirm(): void {
    safeRun(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Crisp medium thump when logging a set. */
  logSet(): void {
    safeRun(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Distinct 3-pulse pocket buzz when the rest timer finishes (`[0, 35, 65, 35, 65, 35]`). */
  restComplete(): void {
    safeRun(() => {
      if (Platform.OS === 'android') {
        Vibration.vibrate([0, 35, 65, 35, 65, 35]);
        return;
      }
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
  },

  /** Distinct two-pulse waveform for personal records (`[0, 18, 45, 32]`). */
  prPulse(): void {
    safeRun(() => {
      if (Platform.OS === 'android') {
        Vibration.vibrate([0, 18, 45, 32]);
        return;
      }
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
  },

  /** Alias for PR moment. */
  personalRecord(): void {
    this.prPulse();
  },

  /** Workout saved confirmation. */
  workoutSaved(): void {
    safeRun(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  },

  /** Destructive confirm / validation nudge. */
  destructiveConfirm(): void {
    safeRun(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
  },
};
