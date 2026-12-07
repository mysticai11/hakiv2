import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getThemeTokens, useTheme } from '../theme';

/**
 * Crisp circular wipe transition when toggling Warm Obsidian <-> Museum Paper (`AGENTS.md` §3).
 * Immediately clears under `useReducedMotion()`.
 */
export function ThemeWipeOverlay(): React.JSX.Element | null {
  const { wipeState, clearWipe, motion } = useTheme();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const progress = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!wipeState?.active) return;
    if (reducedMotion) {
      clearWipe();
      return;
    }

    progress.value = 0.06;
    opacity.value = 0.92;
    progress.value = withTiming(1, { duration: motion.durationMs.wipe });
    opacity.value = withTiming(0, { duration: motion.durationMs.wipe }, (finished) => {
      'worklet';
      if (finished) {
        scheduleOnRN(clearWipe);
      }
    });
  }, [wipeState, reducedMotion, motion.durationMs.wipe, progress, opacity, clearWipe]);

  const maxRadius = Math.hypot(width, height) * 1.1;

  const circleStyle = useAnimatedStyle(() => {
    const ox = wipeState?.originX ?? width * 0.5;
    const oy = wipeState?.originY ?? 64;
    const size = Math.max(24, progress.value * maxRadius * 2);
    return {
      width: size,
      height: size,
      borderRadius: size * 0.5,
      opacity: opacity.value,
      transform: [{ translateX: ox - size * 0.5 }, { translateY: oy - size * 0.5 }],
    };
  });

  if (!wipeState?.active || reducedMotion) {
    return null;
  }

  const targetPalette = getThemeTokens(wipeState.targetMode).palette;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        circleStyle,
        { backgroundColor: targetPalette.ground },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 99,
  },
});
