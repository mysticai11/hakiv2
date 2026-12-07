import React, { useEffect } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getThemeTokens, useTheme } from '../theme';

/**
 * Crisp circular wave iris reveal when toggling Dark <-> Museum Paper (`AGENTS.md` §3).
 * Sweeps an expanding crimson-rimmed circular iris across the screen; instant under `useReducedMotion()`.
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

    progress.value = 0.04;
    opacity.value = 0.92;
    progress.value = withTiming(1, {
      duration: motion.durationMs.wipe,
      easing: Easing.out(Easing.cubic),
    });
    opacity.value = withTiming(
      0,
      { duration: motion.durationMs.wipe, easing: Easing.inOut(Easing.quad) },
      (finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(clearWipe);
        }
      }
    );
  }, [wipeState, reducedMotion, motion.durationMs.wipe, progress, opacity, clearWipe]);

  const maxRadius = Math.hypot(width, height) * 1.15;

  const circleStyle = useAnimatedStyle(() => {
    const ox = wipeState?.originX ?? width * 0.5;
    const oy = wipeState?.originY ?? 64;
    const size = Math.max(28, progress.value * maxRadius * 2);
    return {
      width: size,
      height: size,
      borderRadius: size * 0.5,
      borderWidth: Math.max(2, 24 * (1 - progress.value)),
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
        {
          backgroundColor: targetPalette.surfaceSubtle,
          borderColor: targetPalette.accent,
        },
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
