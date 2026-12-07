/**
 * Tactile Haptic Vocabulary — HAKI Phase 2 Engine
 *
 * Uses synchronous JSI worklet haptics via `react-native-turbo-haptics` when compiled into
 * the native Dev Client binary (`TurboModuleRegistry.get('TurboHaptics')`), and automatically
 * drives direct Android `Vibration` LRA pulses (`VIBRATE` permission declared in `app.config.ts`)
 * + `expo-haptics` when running over Metro on an older APK so taps always give tactile feedback.
 */

import * as Haptics from 'expo-haptics';
import { NativeModules, Platform, TurboModuleRegistry, Vibration } from 'react-native';
import type { HapticType } from 'react-native-turbo-haptics';
import { scheduleOnRN } from 'react-native-worklets';

let hapticsEnabled = true;

interface WorkletBoolRef {
  value: boolean;
}

const hapticsEnabledShared: WorkletBoolRef = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const reanimated = require('react-native-reanimated') as {
      makeMutable?: <T>(initial: T) => WorkletBoolRef;
    };
    if (typeof reanimated.makeMutable === 'function') {
      return reanimated.makeMutable(true);
    }
  } catch {
    // Vitest Node runtime without Reanimated plugin
  }
  return { value: true };
})();

type TurboTriggerFn = (type: HapticType) => void;
let cachedTurboTrigger: TurboTriggerFn | null | undefined;

export type HapticsEngineMode =
  | 'turbo_jsi'
  | 'android_lra_fallback'
  | 'expo_haptics'
  | 'web_noop';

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

export function getHapticsEngineMode(): HapticsEngineMode {
  if (Platform.OS === 'web') return 'web_noop';
  if (getTurboTrigger() !== null) return 'turbo_jsi';
  if (Platform.OS === 'android') return 'android_lra_fallback';
  return 'expo_haptics';
}

const workletTurboTrigger: TurboTriggerFn | null = getTurboTrigger();

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
  hapticsEnabledShared.value = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

function runFallbackWorkletHaptic(type: HapticType): void {
  if (!hapticsEnabled) return;
  if (type === 'impactMedium' || type === 'impactHeavy') {
    haptics.confirm();
  } else {
    haptics.clockTick();
  }
}

/**
 * Fires a synchronous UI-thread JSI haptic pulse when called from Reanimated/RNGH worklets,
 * capturing `triggerHaptics` + reactive `hapticsEnabledShared` cleanly and falling back to
 * `scheduleOnRN` LRA pulses on APKs without native TurboHaptics.
 */
export function triggerWorkletHaptic(type: HapticType): void {
  'worklet';
  if (!hapticsEnabledShared.value) return;
  if (workletTurboTrigger) {
    try {
      workletTurboTrigger(type);
      return;
    } catch {
      // Fallback below if UI runtime cannot invoke JSI handle
    }
  }
  scheduleOnRN(runFallbackWorkletHaptic, type);
}

function safeRun(
  turboType: HapticType | null,
  androidPulseMs: number | readonly number[] | null,
  fallbackFn: () => Promise<void> | void
): void {
  if (!hapticsEnabled || Platform.OS === 'web') return;
  try {
    if (turboType) {
      const turbo = getTurboTrigger();
      if (turbo) {
        turbo(turboType);
        return;
      }
    }
    if (Platform.OS === 'android' && androidPulseMs !== null && typeof Vibration?.vibrate === 'function') {
      if (Array.isArray(androidPulseMs)) {
        Vibration.vibrate([...androidPulseMs]);
      } else {
        Vibration.vibrate(androidPulseMs as number);
      }
      return;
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
    safeRun('impactLight', 10, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },

  /** Mechanical tick for dial notches, scrub crosshairs, and increment detents. */
  clockTick(): void {
    safeRun('selection', 8, () => Haptics.selectionAsync());
  },

  /** Light selection tick for navigation switches and overlays. */
  lightTick(): void {
    safeRun('selection', 8, () => Haptics.selectionAsync());
  },

  /** Authoritative confirmation detent. */
  confirm(): void {
    safeRun('impactMedium', 18, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Crisp medium thump when completing a working set. */
  logSet(): void {
    safeRun('impactMedium', 24, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Distinct 3-pulse pocket buzz when the rest timer expires (`[0, 35, 65, 35, 65, 35]`). */
  restComplete(): void {
    safeRun(null, [0, 35, 65, 35, 65, 35], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },

  /** Distinct two-pulse waveform for personal records (`[0, 18, 45, 32]`). */
  prPulse(): void {
    safeRun(null, [0, 18, 45, 32], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },

  /** Alias for PR milestone feedback. */
  personalRecord(): void {
    this.prPulse();
  },

  /** Session saved confirmation. */
  workoutSaved(): void {
    safeRun('notificationSuccess', [0, 16, 40, 26], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    );
  },

  /** Destructive confirm / warning feedback. */
  destructiveConfirm(): void {
    safeRun('notificationWarning', [0, 28, 40, 28], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    );
  },
};
