/**
 * Tactile Haptic Vocabulary — HAKI Phase 0 Native Engine (`react-native-turbo-haptics` + `expo-haptics`).
 *
 * Uses synchronous JSI worklet haptics via `react-native-turbo-haptics` on Android/iOS when available,
 * degrading cleanly to `expo-haptics` (or no-op on Web/tests), while preserving Android LRA multi-pulse
 * `Vibration` waveforms for rest expiry and PR milestones.
 */

import * as Haptics from 'expo-haptics';
import { NativeModules, Platform, TurboModuleRegistry, Vibration } from 'react-native';
import type { HapticType } from 'react-native-turbo-haptics';

let hapticsEnabled = true;

type TurboTriggerFn = (type: HapticType) => void;
let cachedTurboTrigger: TurboTriggerFn | null | undefined;

function getTurboTrigger(): TurboTriggerFn | null {
  if (cachedTurboTrigger !== undefined) return cachedTurboTrigger;
  if (Platform.OS === 'web') {
    cachedTurboTrigger = null;
    return null;
  }
  try {
    const hasNativeTurbo =
      Boolean(TurboModuleRegistry?.get?.('TurboHaptics')) ||
      Boolean((NativeModules as Record<string, unknown> | undefined)?.TurboHaptics);
    if (!hasNativeTurbo) {
      cachedTurboTrigger = null;
      return null;
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-turbo-haptics') as {
      triggerHaptics?: TurboTriggerFn;
    };
    cachedTurboTrigger = typeof mod.triggerHaptics === 'function' ? mod.triggerHaptics : null;
  } catch {
    cachedTurboTrigger = null;
  }
  return cachedTurboTrigger;
}

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

/**
 * Fires a synchronous UI-thread JSI haptic pulse when called from Reanimated/RNGH worklets,
 * respecting the global `hapticsEnabled` toggle on native devices.
 */
export function triggerWorkletHaptic(type: HapticType): void {
  'worklet';
  if (!hapticsEnabled) return;
  try {
    const host = globalThis as unknown as {
      createHapticFeedback?: () => { trigger: (t: HapticType) => void };
    };
    if (typeof host.createHapticFeedback === 'function') {
      host.createHapticFeedback().trigger(type);
    }
  } catch {
    // Worklet-safe fallback when native JSI binding is absent
  }
}

function safeRun(turboType: HapticType | null, fallbackFn: () => Promise<void> | void): void {
  if (!hapticsEnabled || Platform.OS === 'web') return;
  try {
    if (turboType) {
      const turbo = getTurboTrigger();
      if (turbo) {
        turbo(turboType);
        return;
      }
    }
    const res = fallbackFn();
    if (res && typeof (res as Promise<void>).catch === 'function') {
      (res as Promise<void>).catch(() => {
        // Silently ignore on hardware without a haptic actuator
      });
    }
  } catch {
    // No-op fallback
  }
}

export const haptics = {
  /** Crisp light detent for keypad keys, chips, and step actions. */
  keyTap(): void {
    safeRun('impactLight', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },

  /** Mechanical tick for dial notches, scrub crosshairs, and increment detents. */
  clockTick(): void {
    safeRun('selection', () => Haptics.selectionAsync());
  },

  /** Light selection tick for navigation switches and overlays. */
  lightTick(): void {
    safeRun('selection', () => Haptics.selectionAsync());
  },

  /** Authoritative confirmation detent. */
  confirm(): void {
    safeRun('impactMedium', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Crisp medium thump when completing a working set. */
  logSet(): void {
    safeRun('impactMedium', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Distinct 3-pulse pocket buzz when the rest timer expires (`[0, 35, 65, 35, 65, 35]`). */
  restComplete(): void {
    safeRun(null, () => {
      if (Platform.OS === 'android') {
        Vibration.vibrate([0, 35, 65, 35, 65, 35]);
        return;
      }
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
  },

  /** Distinct two-pulse waveform for personal records (`[0, 18, 45, 32]`). */
  prPulse(): void {
    safeRun(null, () => {
      if (Platform.OS === 'android') {
        Vibration.vibrate([0, 18, 45, 32]);
        return;
      }
      return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    });
  },

  /** Alias for PR milestone feedback. */
  personalRecord(): void {
    this.prPulse();
  },

  /** Session saved confirmation. */
  workoutSaved(): void {
    safeRun('notificationSuccess', () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },

  /** Destructive confirm / warning feedback. */
  destructiveConfirm(): void {
    safeRun('notificationWarning', () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    );
  },
};
