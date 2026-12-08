import React from 'react';
import {
  type AccessibilityRole,
  type AccessibilityState,
  type AccessibilityValue,
  type Insets,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from './haptics';
import { dur, press as pressTokens, spring } from './tokens';

export interface PressProps {
  readonly onPress?: () => void;
  /** Optional tap handler receiving screen coordinates for origin-anchored transitions. */
  readonly onPressWithOrigin?: (x: number, y: number) => void;
  /** Touch down / touch up (also fires on cancel). Use with `useHoldRepeat` for steppers. */
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  /** Scale-down amount: buttons ~0.048, cards ~0.028 (use tokens). */
  readonly depth?: number;
  /** Semantic shortcut that maps `'none' | 'button' | 'card'` when `depth` is omitted. */
  readonly scaleOnTap?: 'none' | 'button' | 'card';
  /** Max 3D perspective tilt in degrees; 0 disables. Cards use `press.tiltCard` (3.5). */
  readonly tilt?: number;
  /** Physical downward depression in dp on press; defaults automatically from `scaleOnTap`. */
  readonly displaceY?: number;
  /** Minimum ms between accepted commits to protect against accidental double-taps (0 disables). */
  readonly debounceMs?: number;
  readonly disabled?: boolean;
  /** Play light haptic on commit (default true). */
  readonly haptics?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly hitSlop?: number | Insets;
  readonly accessible?: boolean;
  readonly accessibilityRole?: AccessibilityRole;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly accessibilityState?: AccessibilityState;
  readonly accessibilityValue?: AccessibilityValue;
  readonly children: React.ReactNode;
}

/**
 * Canonical 120Hz tactile pressable for HAKI:
 * - Volume-preserving squash (`sy = 1 - depth * d`, `sx = 1 + (1 - sy) * 0.42`) + physical depression (`translateY`).
 * - Optional 3D perspective corner tilt (`perspective: 800`, `rotateX`/`rotateY`) anchored to contact point.
 * - Optional double-tap guard (`debounceMs`) and coordinate origin reporting (`onPressWithOrigin`).
 * - 100% UI-thread Reanimated 4 + RNGH worklet bridge via `scheduleOnRN`.
 */
export function Press({
  onPress,
  onPressWithOrigin,
  onPressIn,
  onPressOut,
  depth,
  scaleOnTap = 'button',
  tilt = 0,
  displaceY,
  debounceMs = 0,
  disabled = false,
  haptics = true,
  style,
  testID,
  hitSlop,
  accessible = true,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  accessibilityValue,
  children,
}: PressProps): React.JSX.Element {
  const reducedMotion = Boolean(useReducedMotion());
  const resolvedDepth =
    depth !== undefined
      ? depth
      : scaleOnTap === 'none'
        ? 0
        : scaleOnTap === 'card'
          ? pressTokens.card
          : pressTokens.button;

  const resolvedDisplaceY =
    displaceY !== undefined
      ? displaceY
      : resolvedDepth === 0
        ? 0
        : scaleOnTap === 'card'
          ? pressTokens.displacementCard
          : pressTokens.displacementButton;

  const d = useSharedValue(0);
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);
  const lastFireMsRef = React.useRef(0);

  const fire = React.useCallback(
    (absX?: number, absY?: number) => {
      if (disabled) return;
      if (debounceMs > 0) {
        const now = Date.now();
        if (now - lastFireMsRef.current < debounceMs) return;
        lastFireMsRef.current = now;
      }
      if (haptics) haptic.light();
      if (onPressWithOrigin && absX !== undefined && absY !== undefined) {
        onPressWithOrigin(absX, absY);
      }
      onPress?.();
    },
    [disabled, debounceMs, haptics, onPress, onPressWithOrigin]
  );

  const begin = React.useCallback(() => {
    if (disabled) return;
    onPressIn?.();
  }, [disabled, onPressIn]);

  const end = React.useCallback(() => {
    onPressOut?.();
  }, [onPressOut]);

  const gesture = React.useMemo(
    () =>
      Gesture.Tap()
        .enabled(!disabled)
        .maxDuration(60000)
        .onBegin((e) => {
          'worklet';
          if (tilt && !reducedMotion && w.value > 0 && h.value > 0) {
            ry.value = (e.x / w.value - 0.5) * 2 * tilt;
            rx.value = -(e.y / h.value - 0.5) * 2 * tilt;
          }
          if (onPressIn) scheduleOnRN(begin);
          if (!reducedMotion && resolvedDepth > 0) {
            d.value = withSequence(
              withSpring(0.62, spring.press),
              withTiming(1, { duration: dur.pressCharge, easing: Easing.out(Easing.quad) })
            );
          }
        })
        .onFinalize((e, success) => {
          'worklet';
          if (!reducedMotion && resolvedDepth > 0) {
            d.value = withSpring(0, spring.press);
          } else {
            d.value = 0;
          }
          if (onPressOut) scheduleOnRN(end);
          if (success && (onPress || onPressWithOrigin)) {
            scheduleOnRN(fire, e.absoluteX, e.absoluteY);
          }
        }),
    [
      disabled,
      tilt,
      reducedMotion,
      resolvedDepth,
      onPressIn,
      onPressOut,
      onPress,
      onPressWithOrigin,
      begin,
      end,
      fire,
      d,
      rx,
      ry,
      w,
      h,
    ]
  );

  const animated = useAnimatedStyle(() => {
    if (reducedMotion || resolvedDepth === 0) {
      return {};
    }
    const sy = 1 - resolvedDepth * d.value;
    const sx = 1 + (1 - sy) * 0.42;
    const ty = resolvedDisplaceY * d.value;
    return {
      transform: [
        { perspective: 800 },
        { translateY: ty },
        { rotateX: `${rx.value * d.value}deg` },
        { rotateY: `${ry.value * d.value}deg` },
        { scaleX: sx },
        { scaleY: sy },
      ],
    };
  }, [reducedMotion, resolvedDepth, resolvedDisplaceY]);

  const onLayout = (e: LayoutChangeEvent) => {
    const nextW = e.nativeEvent.layout.width;
    const nextH = e.nativeEvent.layout.height;
    if (nextW > 0) w.value = nextW;
    if (nextH > 0) h.value = nextH;
  };

  const mergedA11yState: AccessibilityState = {
    ...accessibilityState,
    disabled: Boolean(disabled || accessibilityState?.disabled),
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        testID={testID}
        hitSlop={hitSlop}
        accessible={accessible}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={mergedA11yState}
        accessibilityValue={accessibilityValue}
        onAccessibilityTap={disabled ? undefined : () => fire()}
        onLayout={onLayout}
        style={[style, animated, disabled ? { opacity: 0.48 } : null]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
