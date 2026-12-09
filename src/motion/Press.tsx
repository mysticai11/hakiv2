import React, { useEffect } from 'react';
import {
  AppState,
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
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from './haptics';
import { dur, press as pressTokens, spring } from './tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const MAX_TILT_DEG = 1.4;

export interface PressProps {
  readonly onPress?: () => void;
  /** Optional tap handler receiving screen coordinates for origin-anchored transitions. */
  readonly onPressWithOrigin?: (x: number, y: number) => void;
  /** Touch down / touch up (also fires on cancel). Use with `useHoldRepeat` for steppers. */
  readonly onPressIn?: () => void;
  readonly onPressOut?: () => void;
  /** Scale-down amount: buttons ~0.045, cards ~0.022 (use tokens). */
  readonly depth?: number;
  /** Semantic shortcut that maps `'none' | 'button' | 'card'` when `depth` is omitted. */
  readonly scaleOnTap?: 'none' | 'button' | 'card';
  /** Max 3D perspective tilt in degrees (strictly clamped <= 1.4deg; forced 0 inside scroll lists). */
  readonly tilt?: number;
  /** Locks tilt to 0deg and applies a 35ms / 8dp scroll-intent guard for ScrollView/FlatList rows. */
  readonly inScrollList?: boolean;
  /** Physical downward Z-depression in dp on press (+1.5dp to +2.0dp). */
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
 * Canonical 120Hz machined hardware tactile pressable for HAKI:
 * - Physical Z-travel (+1.5dp..+2.0dp) + volume-preserving squash (`sy = 1 - depth * d`, `sx = 1 + (1 - sy) * 0.45`).
 * - Asymmetric hold-aware springs: weighted `spring.pressDown` on press-in, velocity-preserving
 *   `spring.pressRelease` on release (crisper on quick taps, heavier settle on deep holds).
 * - Restrained touch-origin leverage tilt capped strictly at <= ±1.4deg (`perspective: 900`),
 *   locked at 0deg inside ScrollViews/FlatLists with 35ms / 8dp scroll-intent cancel guard.
 * - Cleanly releases held state on gesture cancel or AppState blur.
 */
export function Press({
  onPress,
  onPressWithOrigin,
  onPressIn,
  onPressOut,
  depth,
  scaleOnTap = 'button',
  tilt = 0,
  inScrollList = false,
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

  const clampedTilt = inScrollList ? 0 : Math.min(MAX_TILT_DEG, Math.max(0, tilt));

  const d = useSharedValue(0);
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const w = useSharedValue(1);
  const h = useSharedValue(1);
  const downAtMs = useSharedValue(0);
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

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') {
        cancelAnimation(d);
        d.value = 0;
        rx.value = 0;
        ry.value = 0;
        callbacksRef.current.onPressOut?.();
      }
    });
    return () => sub.remove();
  }, [d, rx, ry]);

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

  const isScrollGuarded = scaleOnTap === 'card' || inScrollList;

  const gesture = React.useMemo(
    () =>
      Gesture.Tap()
        .enabled(!disabled)
        .maxDistance(8)
        .maxDuration(60000)
        .onBegin((e) => {
          'worklet';
          downAtMs.value = Date.now();
          if (clampedTilt > 0 && !reducedMotion && w.value > 0 && h.value > 0) {
            ry.value = Math.max(-clampedTilt, Math.min(clampedTilt, (e.x / w.value - 0.5) * 2 * clampedTilt));
            rx.value = Math.max(-clampedTilt, Math.min(clampedTilt, -(e.y / h.value - 0.5) * 2 * clampedTilt));
          } else {
            rx.value = 0;
            ry.value = 0;
          }
          scheduleOnRN(begin);
          if (!reducedMotion && resolvedDepth > 0) {
            const pressAnim = withSpring(1, spring.pressDown);
            d.value = isScrollGuarded ? withDelay(dur.cardHold, pressAnim) : pressAnim;
          }
        })
        .onFinalize((e, success) => {
          'worklet';
          const holdMs = downAtMs.value > 0 ? Math.max(0, Date.now() - downAtMs.value) : 100;
          downAtMs.value = 0;
          if (!reducedMotion && resolvedDepth > 0) {
            const releaseVel = success ? (holdMs < 110 ? -2.2 : -1.1) : 0;
            d.value = withSpring(0, { ...spring.pressRelease, velocity: releaseVel });
          } else {
            d.value = 0;
          }
          scheduleOnRN(end);
          if (success) {
            scheduleOnRN(fire, e.absoluteX, e.absoluteY);
          }
        }),
    [disabled, clampedTilt, reducedMotion, resolvedDepth, isScrollGuarded, begin, end, fire, d, rx, ry, w, h, downAtMs]
  );

  const animated = useAnimatedStyle(() => {
    if (reducedMotion || resolvedDepth === 0) {
      return {};
    }
    const sy = 1 - resolvedDepth * d.value;
    const sx = 1 + (1 - sy) * 0.45;
    const ty = resolvedDisplaceY * d.value;
    if (clampedTilt > 0) {
      return {
        transform: [
          { perspective: 900 },
          { translateY: ty },
          { rotateX: `${rx.value * d.value}deg` },
          { rotateY: `${ry.value * d.value}deg` },
          { scaleX: sx },
          { scaleY: sy },
        ],
      };
    }
    return {
      transform: [
        { translateY: ty },
        { scaleX: sx },
        { scaleY: sy },
      ],
    };
  }, [reducedMotion, resolvedDepth, resolvedDisplaceY, clampedTilt]);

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
      downAtMs.value = Date.now();
      if (clampedTilt > 0 && !reducedMotion && w.value > 0 && h.value > 0) {
        const lx = e.nativeEvent?.locationX ?? w.value * 0.5;
        const ly = e.nativeEvent?.locationY ?? h.value * 0.5;
        ry.value = Math.max(-clampedTilt, Math.min(clampedTilt, (lx / w.value - 0.5) * 2 * clampedTilt));
        rx.value = Math.max(-clampedTilt, Math.min(clampedTilt, -(ly / h.value - 0.5) * 2 * clampedTilt));
      } else {
        rx.value = 0;
        ry.value = 0;
      }
      begin();
      if (!reducedMotion && resolvedDepth > 0) {
        const pressAnim = withSpring(1, spring.pressDown);
        d.value = isScrollGuarded ? withDelay(dur.cardHold, pressAnim) : pressAnim;
      }
    };

    const handleWebPressOut = () => {
      if (!reducedMotion && resolvedDepth > 0) {
        d.value = withSpring(0, spring.pressRelease);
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
        onLayout={onLayout}
        style={[style, animated, disabled ? { opacity: 0.44 } : null]}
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
        style={[style, animated, disabled ? { opacity: 0.44 } : null]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
