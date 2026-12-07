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
 * GPU-only circular iris reveal when toggling Carbon Dark <-> Embossed Cotton Paper (`AGENTS.md` §6).
 * Animates strictly compositor-safe `transform` (`translate` + `scale`) and `opacity` — zero layout
 * `width`/`height` thrashing; instant under `useReducedMotion()`.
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

  const diameter = Math.ceil(Math.hypot(width, height) * 2.2);

  const circleStyle = useAnimatedStyle(() => {
    const ox = wipeState?.originX ?? width * 0.5;
    const oy = wipeState?.originY ?? 64;
    const half = diameter * 0.5;
    return {
      opacity: opacity.value,
      transform: [
        { translateX: ox - half },
        { translateY: oy - half },
        { scale: Math.max(0.03, progress.value) },
      ],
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
          width: diameter,
          height: diameter,
          borderRadius: diameter * 0.5,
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
    start: 0,
    borderWidth: 3,
    zIndex: 99,
  },
});
