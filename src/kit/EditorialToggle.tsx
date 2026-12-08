import React, { useCallback, useEffect, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Press, haptic } from '../motion';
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
 * interactive drag-to-toggle gesture with mid-point haptic detent and press elongation).
 */
export function EditorialToggle({
  value,
  onValueChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: EditorialToggleProps): React.JSX.Element {
  const { mode, palette, radii, targets, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());

  const progress = useSharedValue(value ? 1 : 0);
  const pressed = useSharedValue(0);
  const dragStart = useSharedValue(value ? 1 : 0);
  const crossedHalf = useSharedValue(value ? 1 : 0);
  const isDragging = useSharedValue(0);

  useEffect(() => {
    if (isDragging.value) return;
    const target = value ? 1 : 0;
    if (reducedMotion) {
      progress.value = target;
      return;
    }
    if (Math.abs(progress.value - target) > 0.01) {
      progress.value = withSpring(target, motion.springs.switch);
    }
  }, [value, isDragging, reducedMotion, progress, motion.springs.switch]);

  const commitToggle = useCallback(
    (next: boolean) => {
      if (disabled) return;
      haptics.lightTick();
      onValueChange(next);
    },
    [disabled, onValueChange]
  );

  const fireDetent = useCallback(() => {
    haptic.tick();
  }, []);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          'worklet';
          isDragging.value = 1;
          dragStart.value = progress.value;
          crossedHalf.value = progress.value >= 0.5 ? 1 : 0;
          if (!reducedMotion) {
            pressed.value = withSpring(1, motion.springs.press);
          }
        })
        .onUpdate((e) => {
          'worklet';
          const raw = dragStart.value + e.translationX / Math.max(1, TRAVEL_X);
          const clamped = Math.max(-0.08, Math.min(1.08, raw));
          progress.value = clamped;
          const side = clamped >= 0.5 ? 1 : 0;
          if (side !== crossedHalf.value) {
            crossedHalf.value = side;
            scheduleOnRN(fireDetent);
          }
        })
        .onEnd((e) => {
          'worklet';
          const projected = progress.value + e.velocityX / 1600;
          const targetNext = projected >= 0.5;
          const targetVal = targetNext ? 1 : 0;
          const normalizedVel = e.velocityX / Math.max(1, TRAVEL_X);
          progress.value = reducedMotion
            ? targetVal
            : withSpring(targetVal, { ...motion.springs.switch, velocity: normalizedVel });
          if (targetNext !== value) {
            scheduleOnRN(commitToggle, targetNext);
          }
        })
        .onFinalize(() => {
          'worklet';
          isDragging.value = 0;
          if (!reducedMotion) {
            pressed.value = withSpring(0, motion.springs.press);
          } else {
            pressed.value = 0;
          }
        }),
    [
      commitToggle,
      crossedHalf,
      disabled,
      dragStart,
      fireDetent,
      isDragging,
      motion.springs.press,
      motion.springs.switch,
      pressed,
      progress,
      reducedMotion,
      value,
    ]
  );

  const trackAnimStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, progress.value));
    return {
      backgroundColor: interpolateColor(p, [0, 1], [palette.toggleOffTrack, palette.accent]),
      borderColor: interpolateColor(p, [0, 1], [palette.hairlineStrong, palette.accentBorder]),
      opacity: disabled ? 0.45 : 1,
    };
  });

  const onThumbColor = mode === 'dark' ? palette.ctaInk : palette.toggleThumb;

  const thumbAnimStyle = useAnimatedStyle(() => {
    const p = Math.max(-0.08, Math.min(1.08, progress.value));
    const stretchX = reducedMotion ? 1 : 1 + pressed.value * 0.16;
    const scaleY = reducedMotion ? 1 : 1 - pressed.value * 0.04;
    return {
      backgroundColor: interpolateColor(
        Math.max(0, Math.min(1, p)),
        [0, 1],
        [palette.toggleThumb, onThumbColor]
      ),
      transform: [{ translateX: p * TRAVEL_X }, { scaleX: stretchX }, { scaleY }],
    };
  });

  const handlePressIn = () => {
    if (disabled || reducedMotion) return;
    pressed.value = withSpring(1, motion.springs.press);
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    pressed.value = withSpring(0, motion.springs.press);
  };

  const handleToggle = () => {
    commitToggle(!value);
  };

  const toggleContent = (
    <Press
      testID={testID}
      depth={0}
      haptics={false}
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
    </Press>
  );

  if (Platform.OS === 'web') {
    return toggleContent;
  }

  return <GestureDetector gesture={panGesture}>{toggleContent}</GestureDetector>;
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
