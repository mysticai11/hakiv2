import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../theme';
import { dur, ease, spring } from './tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface AnimatedProgressBarProps {
  /** Normalized progress in `[0..1]`. */
  readonly progress: number;
  readonly tone?: 'accent' | 'sage' | 'danger' | 'neutral';
  readonly height?: number;
  readonly delay?: number;
  readonly trackColor?: string;
  readonly fillColor?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * Compositor-only (`transform`) physics-filled progress bar:
 * Uses `translateX` + `scaleX` from start edge so fill reveals never trigger layout recalculation.
 */
export function AnimatedProgressBar({
  progress,
  tone = 'accent',
  height = 7,
  delay = 0,
  trackColor,
  fillColor,
  style,
  testID,
}: AnimatedProgressBarProps): React.JSX.Element {
  const { palette, radii } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const [trackWidth, setTrackWidth] = useState(0);

  const animatedProgress = useSharedValue(reducedMotion ? clamped : 0);

  useEffect(() => {
    if (reducedMotion) {
      animatedProgress.value = clamped;
      return;
    }
    const targetAnim = withSpring(clamped, spring.progress);
    animatedProgress.value = delay > 0 ? withDelay(delay, targetAnim) : targetAnim;
  }, [clamped, delay, reducedMotion, animatedProgress]);

  const resolvedFill =
    fillColor ??
    (tone === 'sage'
      ? palette.sage
      : tone === 'danger'
        ? palette.danger
        : tone === 'neutral'
          ? palette.inkSecondary
          : palette.accent);

  const resolvedTrack = trackColor ?? palette.well;

  const fillStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, animatedProgress.value));
    if (trackWidth <= 0) {
      return {
        width: '100%',
        opacity: p > 0 ? 1 : 0,
        transform: [{ scaleX: Math.max(0.001, p) }],
      };
    }
    // Anchor left edge cleanly using compositor-only translateX + scaleX
    const tx = -((1 - p) * trackWidth) / 2;
    return {
      width: trackWidth,
      opacity: p > 0.005 ? 1 : 0,
      transform: [{ translateX: tx }, { scaleX: Math.max(0.001, p) }],
    };
  }, [trackWidth]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== trackWidth) {
      setTrackWidth(w);
    }
  };

  return (
    <View
      testID={testID}
      onLayout={onLayout}
      style={[
        styles.track,
        {
          height,
          borderRadius: radii.pill,
          backgroundColor: resolvedTrack,
          borderColor: palette.wellBorder,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            height: Math.max(2, height - 2),
            borderRadius: radii.pill,
            backgroundColor: resolvedFill,
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

export interface AnimatedProgressRingProps {
  /** Normalized progress in `[0..1]`. */
  readonly progress: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly color?: string;
  readonly trackColor?: string;
  readonly delay?: number;
  /** Smoothly interpolate discrete ticks (e.g. countdown seconds). */
  readonly smoothTiming?: boolean;
}

/**
 * UI-thread SVG radial progress ring driven by Reanimated `useAnimatedProps` with spring physics.
 */
export function AnimatedProgressRing({
  progress,
  size = 18,
  strokeWidth = 2,
  color,
  trackColor,
  delay = 0,
  smoothTiming = false,
}: AnimatedProgressRingProps): React.JSX.Element {
  const { palette } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const r = Math.max(2, (size - strokeWidth) / 2);
  const cx = size / 2;
  const circumference = 2 * Math.PI * r;

  const value = useSharedValue(clamped);

  useEffect(() => {
    if (reducedMotion) {
      value.value = clamped;
      return;
    }
    const anim = smoothTiming
      ? withTiming(clamped, { duration: dur.progressFill, easing: ease.out })
      : withSpring(clamped, spring.progress);
    value.value = delay > 0 ? withDelay(delay, anim) : anim;
  }, [clamped, delay, reducedMotion, smoothTiming, value]);

  const animatedCircleProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - Math.max(0, Math.min(1, value.value))),
  }));

  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      fill="none"
      style={{ transform: [{ rotate: '-90deg' }] }}
    >
      <Circle
        cx={cx}
        cy={cx}
        r={r}
        stroke={trackColor ?? palette.hairlineStrong}
        strokeWidth={strokeWidth}
      />
      {clamped > 0 ? (
        <AnimatedCircle
          cx={cx}
          cy={cx}
          r={r}
          stroke={color ?? palette.accent}
          strokeWidth={strokeWidth}
          strokeDasharray={[circumference, circumference]}
          strokeLinecap="round"
          animatedProps={animatedCircleProps}
        />
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    alignSelf: 'flex-start',
  },
});
