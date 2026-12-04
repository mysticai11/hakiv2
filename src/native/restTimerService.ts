/**
 * Typed TypeScript wrapper for Kotlin Expo Module `modules/haki-rest-timer`.
 * Bridges Android Foreground Service chronometer notifications (+15s, -15s, Skip)
 * to our persisted SQLite `rest_timer_state`, with graceful no-op fallback on web/Node.
 */

import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export type NativeRestTimerActionType = 'adjust_minus_15' | 'adjust_plus_15' | 'skip' | 'expired';

export interface NativeRestTimerActionEvent {
  readonly action: NativeRestTimerActionType;
  readonly endsAtMs: number;
}

interface HakiRestTimerNativeModule {
  startRestTimer(endsAtMs: number, totalSeconds: number, exerciseName: string): Promise<void>;
  updateRestTimer(endsAtMs: number, totalSeconds: number): Promise<void>;
  stopRestTimer(): Promise<void>;
  getPersistedEndsAtMs(): Promise<number>;
  addListener?(
    eventName: 'onRestTimerAction',
    listener: (event: NativeRestTimerActionEvent) => void
  ): { remove: () => void };
}

function getNativeModule(): HakiRestTimerNativeModule | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<HakiRestTimerNativeModule>('HakiRestTimer');
  } catch {
    return null;
  }
}

export const restTimerService = {
  isNativeSupported(): boolean {
    return getNativeModule() !== null;
  },

  async start(endsAtMs: number, totalSeconds: number, exerciseName: string | null): Promise<void> {
    const mod = getNativeModule();
    if (!mod) return;
    await mod.startRestTimer(endsAtMs, totalSeconds, exerciseName ?? 'Rest timer').catch(() => {});
  },

  async update(endsAtMs: number, totalSeconds: number): Promise<void> {
    const mod = getNativeModule();
    if (!mod) return;
    await mod.updateRestTimer(endsAtMs, totalSeconds).catch(() => {});
  },

  async stop(): Promise<void> {
    const mod = getNativeModule();
    if (!mod) return;
    await mod.stopRestTimer().catch(() => {});
  },

  async getPersistedEndsAtMs(): Promise<number | null> {
    const mod = getNativeModule();
    if (!mod) return null;
    try {
      const value = await mod.getPersistedEndsAtMs();
      return value > 0 ? value : null;
    } catch {
      return null;
    }
  },

  subscribeToNotificationActions(
    listener: (event: NativeRestTimerActionEvent) => void
  ): () => void {
    const mod = getNativeModule();
    if (!mod?.addListener) return () => {};
    const sub = mod.addListener('onRestTimerAction', listener);
    return () => sub.remove();
  },
};
