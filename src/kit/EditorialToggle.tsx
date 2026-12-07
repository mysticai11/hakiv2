import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';

export interface EditorialToggleProps {
  readonly value: boolean;
  readonly onValueChange: (next: boolean) => void;
  readonly accessibilityLabel: string;
  readonly disabled?: boolean;
  readonly testID?: string;
}

export interface EditorialToggleRowProps extends EditorialToggleProps {
  readonly title: string;
  readonly subtitle?: string;
}

const TRACK_WIDTH = 52;
const TRACK_HEIGHT = 30;
const THUMB_SIZE = 24;
const TRACK_INSET = 3;
const TRAVEL_X = TRACK_WIDTH - THUMB_SIZE - TRACK_INSET * 2;

/**
 * Tactile matte switch (`48x48 dp` minimum hit area, critically-damped `withSpring` detent,
 * subtle press elongation, and zero rubber overshoot).
 */
export function EditorialToggle({
  value,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: EditorialToggleProps): React.JSX.Element {
  const { mode, palette, radii, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();

  const progress = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = value ? 1 : 0;
      return;
    }
    progress.value = withSpring(value ? 1 : 0, motion.springs.switch);
  }, [value, reducedMotion, progress, motion.springs.switch]);

  const trackAnimStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [palette.toggleOffTrack, palette.accent]
    ),
    borderColor: interpolateColor(
      progress.value,
      [0, 1],
      [palette.hairlineStrong, palette.accentBorder]
    ),
    opacity: disabled ? 0.45 : 1,
  }));

  const onThumbColor = mode === 'dark' ? palette.ctaInk : palette.toggleThumb;

  const thumbAnimStyle = useAnimatedStyle(() => {
    const stretchX = reducedMotion ? 1 : 1 + pressed.value * 0.14;
    const scaleY = reducedMotion ? 1 : 1 - pressed.value * 0.04;
    return {
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        [palette.toggleThumb, onThumbColor]
      ),
      transform: [
        { translateX: progress.value * TRAVEL_X },
        { scaleX: stretchX },
        { scaleY },
      ],
    };
  });

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    pressed.value = withTiming(1, {
      duration: motion.durationMs.press,
      easing: Easing.out(Easing.cubic),
    });
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    pressed.value = withTiming(0, {
      duration: motion.durationMs.fast,
      easing: Easing.out(Easing.cubic),
    });
  };

  const handleToggle = () => {
    if (disabled) return;
    haptics.lightTick();
    onValueChange(!value);
  };

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      hitSlop={4}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handleToggle}
      style={[
        styles.hitArea,
        {
          minWidth: targets.toggleHit,
          minHeight: targets.toggleHit,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.track,
          trackAnimStyle,
          {
            borderRadius: radii.pill,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            thumbAnimStyle,
            elevation.surface,
            {
              borderRadius: radii.pill,
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

/**
 * Comfortable preference/control row combining readable label + subtitle with `EditorialToggle`
 * separated cleanly (`>= 12 dp` comfort gap) to eliminate accidental touches.
 */
export function EditorialToggleRow({
  title,
  subtitle,
  value,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: EditorialToggleRowProps): React.JSX.Element {
  const { palette, fonts, typeScale, spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing.sm, paddingVertical: spacing.xs }]}>
      <View style={styles.rowCopy}>
        <Text
          style={{
            color: palette.inkPrimary,
            fontFamily: fonts.sansSemiBold,
            fontSize: typeScale.body.fontSize,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <EditorialToggle
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        accessibilityLabel={accessibilityLabel}
        disabled={disabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    padding: TRACK_INSET,
    borderWidth: 1,
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
  },
});
