import React from 'react';
import {
  Platform,
  Pressable,
  type AccessibilityRole,
  type AccessibilityState,
  type AccessibilityValue,
  type GestureResponderEvent,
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
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from './haptics';
import { dur, press as pressTokens, spring } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface PressProps {
  readonly onPress?: () => void;
  /** Optional tap handler receiving screen coordinates for origin-anchored transitions. */
  readonly onPressWithOrigin?: (x: number, y: number) => void;
  /** Touch down / touch up (also fires on cancel). Use with `useHoldRepeat` for steppers. */
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  /** Scale-down amount: buttons ~0.06, cards ~0.038 (use tokens). */
  readonly depth?: number;
  /** Semantic shortcut that maps `'none' | 'button' | 'card'` when `depth` is omitted. */
  readonly scaleOnTap?: 'none' | 'button' | 'card';
  /** Max 3D perspective tilt in degrees; 0 disables. Cards use `press.tiltCard`. */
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
 * - Volume-preserving squash (`sy = 1 - depth * d`, `sx = 1 + (1 - sy) * 0.44`) + physical depression (`translateY`).
 * - Subtle hover elevation on Web + 3D perspective corner tilt (`perspective: 800`, `rotateX`/`rotateY`).
 * - Stable ref-backed callbacks so parent re-renders (e.g., 1s workout clocks) NEVER drop taps.
 * - Uses native `Pressable` on Web (zero RNGH pointerCapture / Modal / ScrollView conflicts) and
 *   UI-thread RNGH `Gesture.Tap()` + Reanimated worklets on iOS/Android.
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
  const hover = useSharedValue(0);
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);
  const lastFireMsRef = React.useRef(0);

  const callbacksRef = React.useRef({
    onPress,
    onPressWithOrigin,
    onPressIn,
    onPressOut,
    disabled,
    debounceMs,
    haptics,
  });
  callbacksRef.current = {
    onPress,
    onPressWithOrigin,
    onPressIn,
    onPressOut,
    disabled,
    debounceMs,
    haptics,
  };

  const fire = React.useCallback((absX?: number, absY?: number) => {
    const cb = callbacksRef.current;
    if (cb.disabled) return;
    if (cb.debounceMs > 0) {
      const now = Date.now();
      if (now - lastFireMsRef.current < cb.debounceMs) return;
      lastFireMsRef.current = now;
    }
    if (cb.haptics) haptic.light();
    if (cb.onPressWithOrigin) {
      cb.onPressWithOrigin(absX ?? 0, absY ?? 0);
    }
    cb.onPress?.();
  }, []);

  const begin = React.useCallback(() => {
    const cb = callbacksRef.current;
    if (cb.disabled) return;
    cb.onPressIn?.();
  }, []);

  const end = React.useCallback(() => {
    callbacksRef.current.onPressOut?.();
  }, []);

  const isCardSurface = scaleOnTap === 'card';

  const gesture = React.useMemo(
    () =>
      Gesture.Tap()
        .enabled(!disabled)
        .maxDistance(8)
        .maxDuration(60000)
        .onBegin((e) => {
          'worklet';
          if (tilt && !reducedMotion && w.value > 0 && h.value > 0) {
            ry.value = (e.x / w.value - 0.5) * 2 * tilt;
            rx.value = -(e.y / h.value - 0.5) * 2 * tilt;
          }
          scheduleOnRN(begin);
          if (!reducedMotion && resolvedDepth > 0) {
            const pressAnim = withSequence(
              withSpring(0.72, spring.press),
              withTiming(1, { duration: dur.pressCharge, easing: Easing.out(Easing.quad) })
            );
            d.value = isCardSurface ? withDelay(dur.cardHold, pressAnim) : pressAnim;
          }
        })
        .onFinalize((e, success) => {
          'worklet';
          if (!reducedMotion && resolvedDepth > 0) {
            d.value = withSpring(0, spring.press);
          } else {
            d.value = 0;
          }
          scheduleOnRN(end);
          if (success) {
            scheduleOnRN(fire, e.absoluteX, e.absoluteY);
          }
        }),
    [disabled, tilt, reducedMotion, resolvedDepth, isCardSurface, begin, end, fire, d, rx, ry, w, h]
  );

  const animated = useAnimatedStyle(() => {
    if (reducedMotion || resolvedDepth === 0) {
      return {};
    }
    const hoverLift = hover.value * (1 - d.value);
    const sy = 1 - resolvedDepth * d.value + hoverLift * 0.012;
    const sx = 1 + (1 - (1 - resolvedDepth * d.value)) * 0.44 + hoverLift * 0.012;
    const ty = resolvedDisplaceY * d.value - hoverLift * 1.5;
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

  if (Platform.OS === 'web') {
    const handleWebPressIn = (e: GestureResponderEvent) => {
      if (disabled) return;
      if (tilt && !reducedMotion && w.value > 0 && h.value > 0) {
        const lx = e.nativeEvent?.locationX ?? w.value * 0.5;
        const ly = e.nativeEvent?.locationY ?? h.value * 0.5;
        ry.value = (lx / w.value - 0.5) * 2 * tilt;
        rx.value = -(ly / h.value - 0.5) * 2 * tilt;
      }
      begin();
      if (!reducedMotion && resolvedDepth > 0) {
        const pressAnim = withSequence(
          withSpring(0.72, spring.press),
          withTiming(1, { duration: dur.pressCharge, easing: Easing.out(Easing.quad) })
        );
        d.value = isCardSurface ? withDelay(dur.cardHold, pressAnim) : pressAnim;
      }
    };

    const handleWebPressOut = () => {
      if (!reducedMotion && resolvedDepth > 0) {
        d.value = withSpring(0, spring.press);
      } else {
        d.value = 0;
      }
      end();
    };

    const handleWebPress = (e: GestureResponderEvent) => {
      const px = e.nativeEvent?.pageX;
      const py = e.nativeEvent?.pageY;
      fire(
        typeof px === 'number' && Number.isFinite(px) ? px : undefined,
        typeof py === 'number' && Number.isFinite(py) ? py : undefined
      );
    };

    const handleWebHoverIn = () => {
      if (disabled || reducedMotion || resolvedDepth === 0 || isCardSurface) return;
      hover.value = withSpring(1, spring.press);
    };

    const handleWebHoverOut = () => {
      if (reducedMotion || resolvedDepth === 0 || isCardSurface) return;
      hover.value = withSpring(0, spring.press);
    };

    return (
      <AnimatedPressable
        testID={testID}
        hitSlop={hitSlop}
        disabled={disabled}
        accessible={accessible}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={mergedA11yState}
        accessibilityValue={accessibilityValue}
        onPressIn={handleWebPressIn}
        onPressOut={handleWebPressOut}
        onPress={handleWebPress}
        onHoverIn={handleWebHoverIn}
        onHoverOut={handleWebHoverOut}
        onLayout={onLayout}
        style={[style, animated, disabled ? { opacity: 0.48 } : null]}
      >
        {children}
      </AnimatedPressable>
    );
  }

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
