import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Press, press } from '../motion';
import { useTheme } from '../theme';

export interface CardSurfaceProps {
  /** Optional press handler; omitting it renders a 100% still non-interactive container card. */
  readonly onPress?: () => void;
  readonly onPressWithOrigin?: (x: number, y: number) => void;
  /** Uses L2 elevated surface (`#1C1E22` / `#FFFFFF`) instead of L1 card (`#151619` / `#FAF8F4`). */
  readonly elevated?: boolean;
  /** Uses L3 recessed well surface (`#090A0C` / `#E3DDD1`). */
  readonly recessed?: boolean;
  /** Optional unified semantic level alias ('surface' | 'elevated' | 'well'). */
  readonly elevationLevel?: 'surface' | 'elevated' | 'well';
  readonly level?: 'surface' | 'elevated' | 'well';
  /** Optional explicit interactive hint (still requires onPress/onPressWithOrigin to render Press). */
  readonly interactive?: boolean;
  /** Locks tilt to 0deg and applies a 35ms / 8dp scroll-intent guard for ScrollView/FlatList cards. */
  readonly inScrollList?: boolean;
  /** Restrained touch-origin leverage tilt for static hero/hub cards (clamped <= 1.4deg). */
  readonly maxTiltDeg?: number;
  readonly disabled?: boolean;
  readonly radius?: number;
  readonly padding?: number;
  readonly borderColor?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
  readonly accessibilityRole?: 'button' | 'radio' | 'tab' | 'checkbox' | 'none';
  readonly accessibilityState?: { selected?: boolean; disabled?: boolean; checked?: boolean };
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly children: React.ReactNode;
}

/**
 * Canonical 4-level machined hardware card surface matching `<REF>/src/web/motion/CardSurface.tsx`:
 * - Non-interactive cards (`!onPress`) stay 100% still on touch and scroll.
 * - Interactive cards delegate to ONE `<Press>` primitive (zero double-nesting) with physical Z-travel,
 *   volume-preserving squash, crisp 1dp top inner specular lip, and zero muddy Android elevation on Dark Carbon.
 */
export function CardSurface({
  onPress,
  onPressWithOrigin,
  elevated = false,
  recessed = false,
  elevationLevel,
  level,
  interactive,
  inScrollList = false,
  maxTiltDeg = press.tiltCard,
  disabled = false,
  radius,
  padding,
  borderColor,
  style,
  testID,
  accessibilityRole,
  accessibilityState,
  accessibilityLabel,
  accessibilityHint,
  children,
}: CardSurfaceProps): React.JSX.Element {
  const { mode, palette, radii, elevation } = useTheme();
  const resolvedLevel = elevationLevel ?? level;
  const isRecessed = recessed || resolvedLevel === 'well';
  const isElevated = !isRecessed && (elevated || resolvedLevel === 'elevated');
  const isInteractive = Boolean((interactive ?? true) && (onPress || onPressWithOrigin));
  const resolvedRadius = radius ?? radii.md;

  const backgroundColor = isRecessed
    ? palette.well
    : isElevated
      ? palette.surfaceElevated
      : palette.surface;
  const resolvedBorderColor = borderColor ?? (isRecessed ? palette.wellBorder : palette.hairline);
  const topBevelColor = isRecessed ? palette.wellBorder : palette.bevelTop;
  const shadowStyle =
    isRecessed || mode === 'dark'
      ? null
      : isElevated
        ? elevation.raised
        : elevation.surface;

  const containerStyle: StyleProp<ViewStyle> = [
    styles.base,
    shadowStyle,
    {
      backgroundColor,
      borderColor: resolvedBorderColor,
      borderTopColor: topBevelColor,
      borderRadius: resolvedRadius,
      padding,
    },
    style,
  ];

  if (!isInteractive) {
    return (
      <View testID={testID} style={containerStyle}>
        {children}
      </View>
    );
  }

  return (
    <Press
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityState={accessibilityState}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      scaleOnTap="card"
      inScrollList={inScrollList}
      tilt={inScrollList ? 0 : Math.min(press.tiltCard, Math.max(0, maxTiltDeg))}
      onPress={onPress}
      onPressWithOrigin={onPressWithOrigin}
      style={containerStyle}
    >
      {children}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    overflow: 'hidden',
    minWidth: 0,
  },
});
