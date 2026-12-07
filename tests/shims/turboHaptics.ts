export const HapticTypes = {
  impactHeavy: 'impactHeavy',
  impactLight: 'impactLight',
  impactMedium: 'impactMedium',
  notificationError: 'notificationError',
  notificationSuccess: 'notificationSuccess',
  notificationWarning: 'notificationWarning',
  rigid: 'rigid',
  selection: 'selection',
  soft: 'soft',
} as const;

export type HapticType = (typeof HapticTypes)[keyof typeof HapticTypes];

export function triggerHaptics(_type: HapticType): void {
  // No-op in Vitest Node test environment
}
