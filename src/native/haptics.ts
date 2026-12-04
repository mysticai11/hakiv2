/**
 * Causal Single-Fire Haptics Module
 * Obeys user's Settings `hapticsEnabled` preference cleanly across Android & web.
 *
 * Mapping:
 * - lightTick: tabs, toggles, steppers
 * - logSet: Medium impact on Log set
 * - restComplete: Double pulse on rest countdown expiry
 * - workoutSaved: Success notification on Finish saved
 * - personalRecord: Success notification (paired with ember flash in UI)
 * - destructiveConfirm: Warning notification on destructive confirmations
 */

import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

let hapticsEnabledFlag = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabledFlag = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabledFlag;
}

function canFire(): boolean {
  return hapticsEnabledFlag && Platform.OS !== 'web';
}

export const haptics = {
  lightTick(): void {
    if (!canFire()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },

  logSet(): void {
    if (!canFire()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  },

  restComplete(): void {
    if (!canFire()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      .then(() => new Promise<void>((resolve) => setTimeout(resolve, 110)))
      .then(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
      .catch(() => {});
  },

  workoutSaved(): void {
    if (!canFire()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  personalRecord(): void {
    if (!canFire()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  destructiveConfirm(): void {
    if (!canFire()) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
} as const;
