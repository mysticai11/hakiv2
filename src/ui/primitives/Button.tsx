import React from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';

export type ButtonTier =
  | 'primary'
  | 'logSet'
  | 'selected'
  | 'secondary'
  | 'tertiary'
  | 'destructive';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly tier?: ButtonTier;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly compact?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  tier = 'secondary',
  disabled = false,
  fullWidth = false,
  compact = false,
  accessibilityLabel,
  testID,
  style,
}: ButtonProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = (): void => {
    if (disabled) return;
    if (reducedMotion) {
      scale.set(1);
    } else {
      scale.set(
        withTiming(tokens.motion.pressScale, {
          duration: tokens.motion.durationMs.press,
        })
      );
    }
  };

  const handlePressOut = (): void => {
    if (reducedMotion) {
      scale.set(1);
    } else {
      scale.set(
        withTiming(1, {
          duration: tokens.motion.durationMs.press,
        })
      );
    }
  };

  const handlePress = (): void => {
    if (disabled) return;
    if (tier === 'logSet') {
      haptics.logSet();
    } else if (tier === 'destructive') {
      haptics.destructiveConfirm();
    } else {
      haptics.lightTick();
    }
    onPress();
  };

  const palette = (() => {
    switch (tier) {
      case 'primary':
        return {
          bg: tokens.color.control.primaryBg,
          border: tokens.color.control.primaryBg,
          ink: tokens.color.control.primaryInk,
          borderWidth: 1,
          weight: '700' as const,
        };
      case 'logSet':
        return {
          bg: tokens.color.control.logSetBg,
          border: tokens.color.control.logSetBg,
          ink: tokens.color.control.logSetInk,
          borderWidth: 1,
          weight: '700' as const,
        };
      case 'selected':
        return {
          bg: tokens.color.control.selectedBg,
          border: tokens.color.control.selectedBorder,
          ink: tokens.color.control.selectedInk,
          borderWidth: 1,
          weight: '600' as const,
        };
      case 'tertiary':
        return {
          bg: 'transparent',
          border: 'transparent',
          ink: tokens.color.text.secondary,
          borderWidth: 0,
          weight: '500' as const,
        };
      case 'destructive':
        return {
          bg: tokens.color.control.destructiveBg,
          border: tokens.color.control.destructiveBorder,
          ink: tokens.color.control.destructiveInk,
          borderWidth: 1,
          weight: '600' as const,
        };
      case 'secondary':
      default:
        return {
          bg: tokens.color.control.secondaryBg,
          border: tokens.color.control.secondaryBorder,
          ink: tokens.color.control.secondaryInk,
          borderWidth: 1,
          weight: '600' as const,
        };
    }
  })();

  const minHeight = compact ? tokens.spacing.touchCompact : tokens.spacing.touchMin;
  const hitSlopPad = compact ? Math.max(0, Math.ceil((tokens.spacing.touchMin - minHeight) / 2)) : 0;

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={hitSlopPad > 0 ? { top: hitSlopPad, bottom: hitSlopPad, left: 6, right: 6 } : undefined}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[
        styles.base,
        {
          minHeight,
          borderRadius: tokens.radius.md,
          paddingHorizontal: tier === 'tertiary' ? tokens.spacing.xs : tokens.spacing.md,
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderWidth: palette.borderWidth,
          opacity: disabled ? 0.45 : 1,
        },
        fullWidth && styles.fullWidth,
        animStyle,
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          {
            color: palette.ink,
            fontSize: tier === 'tertiary' ? tokens.typography.size.meta : tokens.typography.size.meta,
            fontWeight: palette.weight,
          },
        ]}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  label: {
    letterSpacing: 0.1,
  },
});
