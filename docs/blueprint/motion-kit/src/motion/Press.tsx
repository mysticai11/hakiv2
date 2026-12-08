import React from 'react';
import { StyleProp, ViewStyle, LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { haptic } from './haptics';
import { press as pressTokens, spring } from './tokens';

type Props = {
  onPress?: () => void;
  /** touch down / touch up (also fires on cancel). Use with useHoldRepeat for steppers. */
  onPressIn?: () => void;
  onPressOut?: () => void;
  /** scale-down amount: buttons 0.05, cards 0.03 (use tokens) */
  depth?: number;
  /** max tilt in degrees; 0 disables. Cards only (3.5). */
  tilt?: number;
  disabled?: boolean;
  /** play haptic on commit (default true) */
  haptics?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children: React.ReactNode;
};

/**
 * The one pressable. Squash keeps volume, springs keep velocity (interruptible),
 * nothing waits for the JS thread to start moving.
 */
export function Press({
  onPress,
  onPressIn,
  onPressOut,
  depth = pressTokens.button,
  tilt = 0,
  disabled = false,
  haptics = true,
  style,
  accessibilityLabel,
  children,
}: Props) {
  const d = useSharedValue(0); // 0 rest .. 1 fully pressed
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);

  const fire = React.useCallback(() => {
    if (haptics) haptic.light();
    onPress?.();
  }, [haptics, onPress]);

  const begin = React.useCallback(() => onPressIn?.(), [onPressIn]);
  const end = React.useCallback(() => onPressOut?.(), [onPressOut]);

  const gesture = Gesture.Tap()
    .enabled(!disabled)
    .maxDuration(60000) // long holds must not cancel the tap
    .onBegin((e) => {
      if (tilt) {
        ry.value = (e.x / w.value - 0.5) * 2 * tilt;
        rx.value = -(e.y / h.value - 0.5) * 2 * tilt;
      }
      if (onPressIn) runOnJS(begin)();
      // quick dip, then a slow charge if the finger stays down
      d.value = withSequence(
        withSpring(0.6, spring.press),
        withTiming(1, { duration: 650, easing: Easing.out(Easing.quad) }),
      );
    })
    .onFinalize((_e, success) => {
      d.value = withSpring(0, spring.press);
      if (onPressOut) runOnJS(end)();
      if (success && onPress) runOnJS(fire)();
    });

  const animated = useAnimatedStyle(() => {
    const sy = 1 - depth * d.value;
    const sx = 1 + (1 - sy) * 0.45; // squash keeps volume
    return {
      transform: [
        { perspective: 800 },
        { rotateX: `${rx.value * d.value}deg` },
        { rotateY: `${ry.value * d.value}deg` },
        { scaleX: sx },
        { scaleY: sy },
      ],
    };
  });

  const onLayout = (e: LayoutChangeEvent) => {
    w.value = e.nativeEvent.layout.width;
    h.value = e.nativeEvent.layout.height;
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        onAccessibilityTap={disabled ? undefined : fire}
        onLayout={onLayout}
        style={[style, animated, disabled && { opacity: 0.5 }]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
