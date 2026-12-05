import React from 'react';
import { StyleSheet, Text, type AccessibilityRole } from 'react-native';
import { Pressable } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';

export type ButtonTier = 'primary' | 'logSet' | 'secondary' | 'tertiary' | 'destructive';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly tier?: ButtonTier;
  readonly disabled?: boolean;
  readonly fullWidth?: boolean;
  readonly compact?: boolean;
  readonly accessibilityLabel?: string;
  readonly accessibilityRole?: AccessibilityRole;
  readonly testID?: string;
}

const PRESS_RETENTION = { top: 20, bottom: 20, left: 20, right: 20 } as const;

/**
 * 5-Tier Control Hierarchy Button (Gesture Handler 3 Pressable + Reanimated 4):
 * - Primary CTA: light `#F4F4F5` / dark ink (or dark `#18181B` in Light mode), max 1 per viewport.
 * - `logSet`: ember-orange `#F97316` EXCLUSIVELY for in-workout `Log set`.
 * - Secondary: `#18181B` + `1px` `#27272A` hairline border.
 * - Tertiary: text-only 14px medium (never heavier than section label).
 * - Destructive: crimson `#EF4444`.
 * - Press-in scales subtly to `0.97` (`120 ms`), commits on press-out; `>= 48dp` effective hit target.
 */
export function Button({
  label,
  onPress,
  tier = 'secondary',
  disabled = false,
  fullWidth = false,
  compact = false,
  accessibilityLabel,
  accessibilityRole = 'button',
  testID,
}: ButtonProps): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const handlePressIn = (): void => {
    if (disabled || reducedMotion) return;
    scale.set(
      withTiming(tokens.motion.pressScale, {
        duration: tokens.motion.durationMs.press,
      })
    );
  };

  const handlePressOut = (): void => {
    if (reducedMotion) {
      scale.set(1);
      return;
    }
    scale.set(
      withSpring(1, {
        duration: tokens.motion.spring.snap.duration,
        dampingRatio: tokens.motion.spring.snap.dampingRatio,
      })
    );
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

  const bgColor =
    tier === 'primary'
      ? tokens.color.control.primaryBg
      : tier === 'logSet'
        ? tokens.color.control.logSetBg
        : tier === 'secondary'
          ? tokens.color.control.secondaryBg
          : tier === 'destructive'
            ? tokens.color.control.destructiveBg
            : 'transparent';

  const borderColor =
    tier === 'secondary'
      ? tokens.color.control.secondaryBorder
      : tier === 'destructive'
        ? tokens.color.control.destructiveBorder
        : 'transparent';

  const textColor =
    tier === 'primary'
      ? tokens.color.control.primaryInk
      : tier === 'logSet'
        ? tokens.color.control.logSetInk
        : tier === 'destructive'
          ? tokens.color.control.destructiveInk
          : tier === 'tertiary'
            ? tokens.color.text.secondary
            : tokens.color.control.secondaryInk;

  const isTertiary = tier === 'tertiary';
  const minHeight = compact ? tokens.spacing.touchCompact : tokens.spacing.touchMin;
  const hitSlop = compact ? { top: 6, bottom: 6, left: 6, right: 6 } : undefined;
  const useShadow = tier === 'primary' || tier === 'logSet';

  return (
    <Animated.View style={[fullWidth && styles.fullWidth, animatedStyle]}>
      <Pressable
        testID={testID}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={hitSlop}
        pressRetentionOffset={PRESS_RETENTION}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        style={[
          styles.base,
          {
            minHeight,
            backgroundColor: bgColor,
            borderColor,
            borderWidth: tier === 'secondary' || tier === 'destructive' ? 1 : 0,
            borderRadius: tokens.radius.md,
            borderCurve: 'continuous',
            boxShadow: useShadow ? tokens.shadow.card : undefined,
            paddingHorizontal: isTertiary ? tokens.spacing.xs : tokens.spacing.md,
            opacity: disabled ? 0.45 : 1,
          },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            {
              color: textColor,
              fontSize: isTertiary ? tokens.typography.size.meta : tokens.typography.size.meta,
              fontWeight: isTertiary ? '500' : '600',
              fontFamily: isTertiary
                ? tokens.typography.family.body
                : tokens.typography.family.heading,
            },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  label: {
    letterSpacing: 0.1,
  },
});
