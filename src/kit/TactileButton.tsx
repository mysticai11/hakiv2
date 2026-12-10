import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Press, dur, ease, press } from '../motion';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_PATH_LENGTH = 26;
/** Machined hardware CTA height (46-50dp band; secondary/danger use the 48dp stepper target). */
const PRIMARY_HEIGHT = 50;

export type TactileButtonVariant = 'primary' | 'secondary' | 'stepper' | 'danger';

export interface TactileButtonProps {
  readonly label: string;
  readonly secondaryMeta?: string;
  readonly variant?: TactileButtonVariant;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
  readonly onPressOut?: () => void;
  readonly disabled?: boolean;
  /** Displays a calm inline loading pulse and prevents duplicate taps. */
  readonly loading?: boolean;
  /** Shows a brief mineral-sage completion confirmation state (`✓`). */
  readonly completed?: boolean;
  /** Temporarily morphs CTA content into a drawn SVG checkmark (240ms). */
  readonly checkMorph?: boolean;
  /** Double-tap protection window in ms (defaults to 200ms on primary/danger, 0 on steppers). */
  readonly debounceMs?: number;
  /** Suppresses built-in haptic when caller owns domain-specific impulse (e.g. `haptics.logSet`). */
  readonly silentHaptic?: boolean;
  readonly style?: ViewStyle;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly testID?: string;
}

/**
 * 3-plane editorial action button (`>= 48 dp` steppers, `>= 54 dp` primary CTA) backed by
 * `src/motion/Press` volume-preserving squash + physical depression physics, top specular bevel,
 * loading & completion states, drawn check morph, double-tap protection, and crisp disabled contrast.
 */
export function TactileButton({
  label,
  secondaryMeta,
  variant = 'primary',
  onPress,
  onPressOut,
  disabled = false,
  loading = false,
  completed = false,
  checkMorph = false,
  debounceMs,
  silentHaptic = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: TactileButtonProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const pulse = useSharedValue(1);
  const checkDraw = useSharedValue(checkMorph ? 1 : 0);

  useEffect(() => {
    if (!loading || reducedMotion) {
      pulse.value = 1;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: dur.slow, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: dur.slow, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [loading, pulse, reducedMotion]);

  useEffect(() => {
    if (checkMorph) {
      if (reducedMotion) {
        checkDraw.value = 1;
      } else {
        checkDraw.value = 0;
        checkDraw.value = withTiming(1, { duration: dur.base, easing: ease.out });
      }
    } else {
      checkDraw.value = 0;
    }
  }, [checkDraw, checkMorph, reducedMotion]);

  const loadingDotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  const checkAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_PATH_LENGTH * (1 - checkDraw.value),
  }));

  const isDisabled = disabled || loading;
  const resolvedDebounce = debounceMs ?? 0;

  const handlePress = () => {
    if (isDisabled) return;
    if (!silentHaptic) {
      if (variant === 'primary') {
        haptics.confirm();
      } else if (variant === 'danger') {
        haptics.destructiveConfirm();
      } else {
        haptics.keyTap();
      }
    }
    onPress();
  };

  const backgroundColor = completed
    ? palette.sageSoft
    : variant === 'primary'
      ? palette.ctaFill
      : variant === 'danger'
        ? palette.dangerSoft
        : palette.surfaceElevated;
  const textColor = completed
    ? palette.sage
    : variant === 'primary'
      ? palette.ctaInk
      : variant === 'danger'
        ? palette.danger
        : palette.inkPrimary;
  const metaColor = completed
    ? palette.sage
    : variant === 'primary'
      ? palette.ctaInk
      : variant === 'danger'
        ? palette.danger
        : palette.inkSecondary;
  const topBevelColor = completed
    ? palette.sage
    : variant === 'primary'
      ? mode === 'dark'
        ? palette.bevelTop
        : palette.hairlineStrong
      : variant === 'danger'
        ? palette.danger
        : palette.bevelTop;
  const resolvedBorderColor = completed
    ? palette.sage
    : variant === 'primary'
      ? palette.ctaFill
      : variant === 'danger'
        ? palette.danger
        : palette.hairlineStrong;

  const isMultiCharStepper = variant === 'stepper' && label.trim().length > 1;

  return (
    <Press
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (loading ? `${label}, loading` : label)}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      debounceMs={resolvedDebounce}
      haptics={false}
      scaleOnTap={variant === 'stepper' ? 'button' : 'card'}
      depth={variant === 'stepper' ? press.button : press.card}
      onPressOut={onPressOut}
      onPress={handlePress}
      style={[
        styles.base,
        variant === 'primary' ? elevation.cta : elevation.raised,
        {
          backgroundColor,
          borderColor: resolvedBorderColor,
          borderTopColor: topBevelColor,
          borderWidth: 1,
          borderRadius: variant === 'stepper' ? radii.sm : radii.button,
          minHeight: variant === 'primary' ? PRIMARY_HEIGHT : targets.stepper,
          minWidth: variant === 'stepper' ? targets.stepper : undefined,
          paddingHorizontal:
            variant === 'stepper' ? (isMultiCharStepper ? spacing.sm : 0) : spacing.lg,
          paddingVertical: variant === 'stepper' ? 0 : spacing.xs,
        },
        style,
      ]}
    >
      {variant === 'stepper' ? (
        <Text
          numberOfLines={1}
          style={[
            isMultiCharStepper ? styles.stepperCompactText : styles.stepperText,
            {
              color: textColor,
              fontFamily: isMultiCharStepper ? fonts.monoMedium : fonts.sansMedium,
            },
          ]}
        >
          {label}
        </Text>
      ) : checkMorph ? (
        <View style={styles.checkMorphWrap} testID={testID ? `${testID}-check-morph` : undefined}>
          <Svg width={22} height={22} viewBox="0 0 22 22" fill="none">
            <AnimatedPath
              d="M4.5 11.5L9 16L17.5 6.5"
              stroke={textColor}
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={CHECK_PATH_LENGTH}
              animatedProps={checkAnimatedProps}
            />
          </Svg>
        </View>
      ) : (
        <View
          style={[
            styles.row,
            secondaryMeta ? styles.rowSpread : styles.rowCenter,
            { gap: spacing.sm },
          ]}
        >
          <View style={[styles.labelCluster, { gap: spacing.xs }]}>
            {loading ? (
              <Animated.View
                style={[styles.loadingIndicator, { backgroundColor: textColor }, loadingDotStyle]}
              />
            ) : null}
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
              {completed ? `✓ ${label}` : label}
            </Text>
          </View>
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
    </Press>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMorphWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 22,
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
  labelCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  loadingIndicator: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  primaryLabel: {
    flexShrink: 1,
  },
  stepperText: {
    fontSize: 18,
    lineHeight: 20,
  },
  stepperCompactText: {
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  meta: {
    flexShrink: 0,
    opacity: 0.82,
  },
});
