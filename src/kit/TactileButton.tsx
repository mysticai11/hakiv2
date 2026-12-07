import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';

export type TactileButtonVariant = 'primary' | 'secondary' | 'stepper';

export interface TactileButtonProps {
  readonly label: string;
  readonly secondaryMeta?: string;
  readonly variant?: TactileButtonVariant;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly style?: ViewStyle;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Matte editorial action button (`>= 48 dp` steppers, `>= 54 dp` primary CTA) with zero glow.
 */
export function TactileButton({
  label,
  secondaryMeta,
  variant = 'primary',
  onPress,
  disabled = false,
  style,
  accessibilityLabel,
  testID,
}: TactileButtonProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion } = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    scale.value = withSpring(0.975, motion.springs.tactile);
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    scale.value = withSpring(1, motion.springs.tactile);
  };

  const handlePress = () => {
    if (disabled) return;
    if (variant === 'primary') {
      haptics.confirm();
    } else {
      haptics.keyTap();
    }
    onPress();
  };

  const backgroundColor =
    variant === 'primary' ? palette.ctaFill : palette.surfaceElevated;
  const textColor = variant === 'primary' ? palette.ctaInk : palette.inkPrimary;
  const metaColor = variant === 'primary' ? palette.ctaInk : palette.inkSecondary;

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={[
        styles.base,
        animStyle,
        {
          backgroundColor,
          borderColor: variant === 'primary' ? palette.ctaFill : palette.hairline,
          borderWidth: variant === 'primary' ? 0 : 1,
          borderRadius: variant === 'stepper' ? radii.sm : radii.pill,
          minHeight: variant === 'primary' ? targets.primary : targets.stepper,
          minWidth: variant === 'stepper' ? targets.stepper : undefined,
          paddingHorizontal: variant === 'stepper' ? 0 : spacing.xl,
          opacity: disabled ? 0.5 : 1,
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
            {
              justifyContent: secondaryMeta ? 'space-between' : 'center',
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={{
              color: textColor,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.ctaLabel.fontSize,
              lineHeight: typeScale.ctaLabel.lineHeight,
            }}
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
                  marginStart: spacing.sm,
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
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepperText: {
    fontSize: 20,
    lineHeight: 22,
  },
  meta: {
    opacity: 0.78,
  },
});
