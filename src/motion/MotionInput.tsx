import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme';
import { dur, ease, spring } from './tokens';

export interface MotionInputProps extends Omit<TextInputProps, 'style'> {
  readonly label?: string;
  readonly helperText?: string;
  readonly errorText?: string | null;
  readonly savedFlashCount?: number;
  readonly containerStyle?: StyleProp<ViewStyle>;
  readonly inputStyle?: StyleProp<TextStyle>;
}

/**
 * Tactile Focus-Animated TextInput:
 * - Smoothly lifts from recessed `well` to focused `surface` via `spring.tactile` hairline.
 * - Plays a crisp impulse + damped `spring.recoil` micro-shake on validation error and a sage pulse on saved state.
 * - Preserves full keyboard accessibility, `testID`, and zero layout shift.
 */
export function MotionInput({
  label,
  helperText,
  errorText,
  savedFlashCount = 0,
  containerStyle,
  inputStyle,
  onFocus,
  onBlur,
  ...rest
}: MotionInputProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const [focused, setFocused] = useState(false);

  const focusProgress = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const savedPulse = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      focusProgress.value = focused ? 1 : 0;
      return;
    }
    focusProgress.value = withSpring(focused ? 1 : 0, spring.tactile);
  }, [focused, focusProgress, reducedMotion]);

  useEffect(() => {
    if (!errorText || reducedMotion) return;
    shakeX.value = withSequence(
      withTiming(-7, { duration: dur.shakeStep, easing: ease.out }),
      withTiming(5, { duration: dur.shakeStep, easing: ease.out }),
      withSpring(0, spring.recoil)
    );
  }, [errorText, shakeX, reducedMotion]);

  useEffect(() => {
    if (savedFlashCount <= 0 || reducedMotion) return;
    savedPulse.value = withSequence(
      withTiming(1, { duration: dur.micro, easing: ease.out }),
      withTiming(0, { duration: dur.complex, easing: ease.out })
    );
  }, [savedFlashCount, savedPulse, reducedMotion]);

  const shellAnimatedStyle = useAnimatedStyle(() => {
    const activeBorder = errorText ? palette.danger : palette.accentBorder;
    return {
      backgroundColor: interpolateColor(
        focusProgress.value,
        [0, 1],
        [palette.well, palette.surface]
      ),
      borderColor: errorText
        ? palette.danger
        : interpolateColor(focusProgress.value, [0, 1], [palette.wellBorder, activeBorder]),
      transform: [{ translateX: shakeX.value }],
    };
  }, [errorText, palette.accentBorder, palette.danger, palette.surface, palette.well, palette.wellBorder]);

  const indicatorStyle = useAnimatedStyle(() => {
    const activeScale = Math.max(focusProgress.value, savedPulse.value);
    return {
      opacity: activeScale,
      transform: [{ scaleX: Math.max(0.01, activeScale) }],
      backgroundColor: errorText
        ? palette.danger
        : savedPulse.value > 0.1
          ? palette.sage
          : palette.accent,
    };
  }, [errorText, palette.accent, palette.danger, palette.sage]);

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text
          style={{
            color: errorText ? palette.danger : focused ? palette.inkPrimary : palette.inkTertiary,
            fontFamily: fonts.monoMedium,
            fontSize: typeScale.monoMicro.fontSize,
            letterSpacing: 0.4,
            marginBottom: spacing.xxs,
          }}
        >
          {label}
        </Text>
      ) : null}

      <Animated.View
        style={[
          styles.shell,
          {
            borderRadius: radii.md,
          },
          shellAnimatedStyle,
        ]}
      >
        <TextInput
          placeholderTextColor={palette.inkTertiary}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            {
              color: palette.inkPrimary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              paddingHorizontal: spacing.md,
            },
            inputStyle,
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.focusLine,
            {
              borderBottomLeftRadius: radii.md,
              borderBottomRightRadius: radii.md,
            },
            indicatorStyle,
          ]}
        />
      </Animated.View>

      {errorText ? (
        <Text
          accessibilityRole="alert"
          style={{
            color: palette.danger,
            fontFamily: fonts.sansMedium,
            fontSize: typeScale.monoMicro.fontSize,
            marginTop: spacing.xxs,
          }}
        >
          {errorText}
        </Text>
      ) : helperText ? (
        <Text
          style={{
            color: palette.inkTertiary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.monoMicro.fontSize,
            marginTop: spacing.xxs,
          }}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  shell: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  input: {
    minHeight: 48,
    paddingVertical: 10,
  },
  focusLine: {
    position: 'absolute',
    bottom: 0,
    start: 10,
    end: 10,
    height: 2,
  },
});
