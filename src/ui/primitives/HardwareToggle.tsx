import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';

export interface HardwareToggleProps {
  readonly value: boolean;
  readonly onValueChange: (next: boolean) => void;
  readonly disabled?: boolean;
  readonly accessibilityLabel: string;
}

const TRACK_WIDTH = 48;
const TRACK_HEIGHT = 28;
const THUMB_SIZE = 22;
const TRAVEL = TRACK_WIDTH - THUMB_SIZE - 6;

/**
 * Bespoke Hardware-Instrument Orange-LED Toggle.
 * Animates thumb via Reanimated 4 transform-only spatial spring + LED indicator opacity.
 */
export function HardwareToggle({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
}: HardwareToggleProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.set(value ? 1 : 0);
    } else {
      progress.set(
        withSpring(value ? 1 : 0, {
          duration: tokens.motion.spring.spatial.duration,
          dampingRatio: tokens.motion.spring.spatial.dampingRatio,
          overshootClamping: tokens.motion.spring.spatial.overshootClamping,
        })
      );
    }
  }, [value, reducedMotion, progress, tokens.motion.spring.spatial]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.get() * TRAVEL }],
  }));

  const ledStyle = useAnimatedStyle(() => ({
    opacity: withTiming(progress.get(), {
      duration: tokens.motion.durationMs.fast,
    }),
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
      onPress={() => {
        if (disabled) return;
        haptics.lightTick();
        onValueChange(!value);
      }}
      style={[
        styles.track,
        {
          backgroundColor: value ? tokens.color.control.selectedBg : tokens.color.bg.well,
          borderColor: value ? tokens.color.border.accent : tokens.color.border.hairline,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.ledDot,
          styles.pointerNone,
          { backgroundColor: tokens.color.accent.ember },
          ledStyle,
        ]}
      />
      <Animated.View
        style={[
          styles.thumb,
          {
            backgroundColor: value ? tokens.color.accent.ember : tokens.color.text.muted,
          },
          thumbStyle,
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    borderWidth: 1,
    paddingHorizontal: 3,
    justifyContent: 'center',
  },
  ledDot: {
    position: 'absolute',
    left: 8,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
  },
  pointerNone: {
    pointerEvents: 'none',
  },
});
