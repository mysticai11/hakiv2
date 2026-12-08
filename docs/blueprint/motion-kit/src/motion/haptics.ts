import * as Haptics from 'expo-haptics';

let last = 0;
let enabled = true;

/** Wire this to a Settings toggle. */
export const setHaptics = (value: boolean) => {
  enabled = value;
};

const gate = () => {
  const now = Date.now();
  if (!enabled || now - last < 70) return false;
  last = now;
  return true;
};

/** One grammar, four sounds. Call from worklets with runOnJS(haptic.tick)(). */
export const haptic = {
  tick: () => {
    if (gate()) void Haptics.selectionAsync();
  }, // rail detent, stepper step, tab change
  light: () => {
    if (gate()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, // button commit, set logged
  medium: () => {
    if (gate()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, // sheet snap, theme change
  success: () => {
    if (enabled) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, // new PR, finish workout, plan built
};
