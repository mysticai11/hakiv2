import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';

export type TactileButtonVariant = 'primary' | 'secondary' | 'stepper' | 'danger';

export interface TactileButtonProps {
  readonly label: string;
  readonly secondaryMeta?: string;
  readonly variant?: TactileButtonVariant;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
  readonly onPressOut?: () => void;
  readonly disabled?: boolean;
  /** Suppresses built-in haptic when caller owns domain-specific impulse (e.g. `haptics.logSet`). */
  readonly silentHaptic?: boolean;
  readonly style?: ViewStyle;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * 3-plane editorial action button (`>= 48 dp` steppers, `>= 54 dp` primary CTA) with
 * top specular bevel, directional shadow compression, zero forced truncation, and spring settle.
 */
export function TactileButton({
  label,
  secondaryMeta,
  variant = 'primary',
  onPress,
  onLongPress,
  onPressOut,
  disabled = false,
  silentHaptic = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: TactileButtonProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const pressDepth = useSharedValue(0);

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: reducedMotion ? 0 : pressDepth.value * 1.5 },
      { scale: reducedMotion ? 1 : 1 - pressDepth.value * 0.016 },
    ],
    opacity: disabled ? 0.5 : 1 - pressDepth.value * 0.08,
  }));

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    pressDepth.value = withTiming(1, {
      duration: motion.durationMs.press,
      easing: Easing.out(Easing.cubic),
    });
  };

  const handlePressOut = () => {
    onPressOut?.();
    if (reducedMotion) return;
    pressDepth.value = withSpring(0, motion.springs.tactile);
  };

  const handlePress = () => {
    if (disabled) return;
    if (!silentHaptic) {
      if (variant === 'primary') {
        haptics.confirm();
      } else {
        haptics.keyTap();
      }
    }
    onPress();
  };

  const backgroundColor =
    variant === 'primary'
      ? palette.ctaFill
      : variant === 'danger'
        ? palette.dangerSoft
        : palette.surfaceElevated;
  const textColor =
    variant === 'primary'
      ? palette.ctaInk
      : variant === 'danger'
        ? palette.danger
        : palette.inkPrimary;
  const metaColor =
    variant === 'primary'
      ? palette.ctaInk
      : variant === 'danger'
        ? palette.danger
        : palette.inkSecondary;
  const topBevelColor =
    variant === 'primary'
      ? mode === 'dark'
        ? palette.bevelTop
        : palette.hairlineStrong
      : variant === 'danger'
        ? palette.danger
        : palette.bevelTop;
  const resolvedBorderColor =
    variant === 'primary'
      ? palette.ctaFill
      : variant === 'danger'
        ? palette.danger
        : palette.hairlineStrong;

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      onLongPress={disabled ? undefined : onLongPress}
      style={[
        styles.base,
        variant === 'primary' ? elevation.cta : elevation.raised,
        animStyle,
        {
          backgroundColor,
          borderColor: resolvedBorderColor,
          borderTopColor: topBevelColor,
          borderWidth: 1,
          borderRadius: variant === 'stepper' ? radii.sm : radii.pill,
          minHeight: variant === 'primary' ? targets.primary : targets.stepper,
          minWidth: variant === 'stepper' ? targets.stepper : undefined,
          paddingHorizontal: variant === 'stepper' ? 0 : spacing.lg,
        },
        style,
      ]}
    >
      {variant === 'stepper' ? (
        <Text
          style={[
            styles.stepperText,
            {
              color: textColor,
              fontFamily: fonts.sansMedium,
            },
          ]}
        >
          {label}
        </Text>
      ) : (
        <View
          style={[
            styles.row,
            secondaryMeta ? styles.rowSpread : styles.rowCenter,
            { gap: spacing.sm },
          ]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.primaryLabel,
              {
                color: textColor,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.ctaLabel.fontSize,
                lineHeight: typeScale.ctaLabel.lineHeight,
              },
            ]}
          >
            {label}
          </Text>
          {secondaryMeta ? (
            <Text
              numberOfLines={1}
              style={[
                styles.meta,
                {
                  color: metaColor,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            >
              {secondaryMeta}
            </Text>
          ) : null}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowSpread: {
    width: '100%',
    justifyContent: 'space-between',
  },
  rowCenter: {
    justifyContent: 'center',
  },
  primaryLabel: {
    flexShrink: 1,
  },
  stepperText: {
    fontSize: 20,
    lineHeight: 22,
  },
  meta: {
    flexShrink: 0,
    opacity: 0.82,
  },
});
