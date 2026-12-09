/**
 * Tactile Haptic Vocabulary — HAKI Unified 70ms-Cooldown Native Engine
 *
 * Uses synchronous JSI worklet haptics via `react-native-turbo-haptics` when compiled into
 * the native Dev Client binary (`TurboModuleRegistry.get('TurboHaptics')`), with automatic
 * Android `Vibration` LRA pulses + `expo-haptics` fallback, all governed by a single
 * centralized `70ms` global cooldown gate (bypassed on earned milestones and error feedback).
 */

import * as Haptics from 'expo-haptics';
import { NativeModules, Platform, TurboModuleRegistry, Vibration } from 'react-native';
import type { HapticType } from 'react-native-turbo-haptics';
import { scheduleOnRN } from 'react-native-worklets';

const HAPTIC_COOLDOWN_MS = 70;
const FAST_SPIN_COOLDOWN_MS = 24;

let hapticsEnabled = true;
let lastHapticAtMs = 0;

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

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = Boolean(enabled);
  hapticsEnabledShared.value = Boolean(enabled);
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

export function resetHapticsCooldownForTest(): void {
  lastHapticAtMs = 0;
}

function allowHapticPulse(cooldownMs: number, bypassCooldown: boolean): boolean {
  if (!hapticsEnabled) return false;
  const now = Date.now();
  if (!bypassCooldown && now - lastHapticAtMs < cooldownMs) {
    return false;
  }
  lastHapticAtMs = now;
  return true;
}

/**
 * Unified global 70ms cooldown-gated vibration primitive shared across HAKI tactile surfaces.
 */
export function vibrateWithCooldown(
  pattern: number | readonly number[],
  bypassCooldown = false
): boolean {
  if (!allowHapticPulse(HAPTIC_COOLDOWN_MS, bypassCooldown)) return false;
  if (Platform.OS === 'web') return true;
  try {
    if (Platform.OS === 'android' && typeof Vibration?.vibrate === 'function') {
      if (Array.isArray(pattern)) {
        Vibration.vibrate([...pattern]);
      } else {
        Vibration.vibrate(pattern as number);
      }
      return true;
    }
    void Haptics.selectionAsync().catch(() => {});
    return true;
  } catch {
    return false;
  }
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
 * falling back to `scheduleOnRN` LRA pulses on APKs without native TurboHaptics.
 */
export function triggerWorkletHaptic(type: HapticType): void {
  'worklet';
  if (!hapticsEnabledShared.value) return;
  scheduleOnRN(runFallbackWorkletHaptic, type);
}

function safeRun(
  turboType: HapticType | null,
  androidPulseMs: number | readonly number[] | null,
  fallbackFn: () => Promise<void> | void,
  options: { readonly bypassCooldown?: boolean; readonly cooldownMs?: number } = {}
): void {
  const cooldown = options.cooldownMs ?? HAPTIC_COOLDOWN_MS;
  if (!allowHapticPulse(cooldown, Boolean(options.bypassCooldown))) return;
  if (Platform.OS === 'web') return;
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

  /** Tight 24ms detent exclusively for rapid flywheel stepper spins. */
  spinTick(): void {
    safeRun('selection', 6, () => Haptics.selectionAsync(), { cooldownMs: FAST_SPIN_COOLDOWN_MS });
  },

  /** Light selection tick for navigation switches and overlays. */
  lightTick(): void {
    safeRun('selection', 8, () => Haptics.selectionAsync());
  },

  /** Authoritative confirmation detent. */
  confirm(): void {
    safeRun('impactMedium', 18, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
  },

  /** Heavy tactile detent for major gear shifts. */
  heavy(): void {
    safeRun('impactHeavy', 24, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy));
  },

  /** Crisp medium thump when completing a working set. */
  logSet(): void {
    safeRun('impactMedium', 24, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), {
      bypassCooldown: true,
    });
  },

  /** Sharp double-tick error pulse for empty-load validation rejection. */
  error(): void {
    safeRun('notificationError', [0, 12, 34, 14], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error), {
      bypassCooldown: true,
    });
  },

  /** Distinct 3-pulse pocket buzz when the rest timer expires (`[0, 35, 65, 35, 65, 35]`). */
  restComplete(): void {
    safeRun(null, [0, 35, 65, 35, 65, 35], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), {
      bypassCooldown: true,
    });
  },

  /** Distinct two-pulse waveform for personal records (`[0, 18, 45, 32]`). */
  prPulse(): void {
    safeRun(null, [0, 18, 45, 32], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), {
      bypassCooldown: true,
    });
  },

  /** Alias for PR milestone feedback. */
  personalRecord(): void {
    this.prPulse();
  },

  /** Session saved confirmation. */
  workoutSaved(): void {
    safeRun('notificationSuccess', [0, 16, 40, 26], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), {
      bypassCooldown: true,
    });
  },

  /** Subtle caution notification tick before destructive/unsaved prompts. */
  warning(): void {
    safeRun('notificationWarning', [0, 18, 36, 18], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), {
      bypassCooldown: true,
    });
  },

  /** Destructive confirm / warning feedback. */
  destructiveConfirm(): void {
    safeRun('notificationWarning', [0, 28, 40, 28], () =>
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), {
      bypassCooldown: true,
    });
  },
};
