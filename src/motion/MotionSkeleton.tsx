import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme';
import { dur } from './tokens';

export interface SkeletonBlockProps {
  readonly width?: DimensionValue;
  readonly height?: number;
  readonly radius?: number;
  readonly style?: StyleProp<ViewStyle>;
}

/**
 * Calm architectural breathing placeholder block (static under Reduce Motion).
 */
export function SkeletonBlock({
  width = '100%',
  height = 14,
  radius,
  style,
}: SkeletonBlockProps): React.JSX.Element {
  const { palette, radii } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    if (reducedMotion) {
      pulse.value = 0.55;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(0.92, { duration: dur.skeleton, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.42, { duration: dur.skeleton, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [pulse, reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius ?? radii.sm,
          backgroundColor: palette.surfaceElevated,
        },
        animStyle,
        style,
      ]}
    />
  );
}

export interface SkeletonCardProps {
  readonly lines?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * Layout-preserving 3-plane skeleton card matching HAKI's card cadence.
 */
export function SkeletonCard({
  lines = 3,
  style,
  testID,
}: SkeletonCardProps): React.JSX.Element {
  const { palette, radii, spacing, elevation } = useTheme();
  const widths: readonly DimensionValue[] = ['42%', '86%', '68%', '54%'];
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading content"
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.lg,
          gap: spacing.sm,
        },
        style,
      ]}
    >
      {Array.from({ length: Math.max(1, lines) }).map((_, idx) => (
        <SkeletonBlock
          key={idx}
          width={widths[idx % widths.length]}
          height={idx === 0 ? 18 : 13}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
});
