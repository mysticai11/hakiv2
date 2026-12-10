import React, { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Press } from '../motion';
import { useTheme } from '../theme';

/** Hard ceiling for leverage tilt on static hero / hub cards (degrees). */
const MAX_HERO_TILT_DEG = 1.4;
/** Physical Z-travel (dp) on interactive cards. */
const CARD_Z_TRAVEL_DP = 1.6;
/** Depth of the carved-in top shadow inside recessed wells (dp). */
const WELL_INNER_SHADOW_DP = 4;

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
  /** Locks tilt to 0deg and applies the 35ms scroll-intent guard for ScrollView/FlatList cards. */
  readonly inScrollList?: boolean;
  /** Opt-in leverage tilt for static hero/hub cards only (clamped to <= 1.4deg, default 0). */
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
 * Machined 4-level hardware card surface (both themes):
 * - Vertical machined gradient (`surfaceGradient` / `elevatedGradient`) + crisp 1dp perimeter border.
 * - Crisp 1dp inner top specular lip (`specularRim`) and grounded shadows; Android elevation is kept
 *   at 0 on Dark Carbon so no muddy grey halo appears.
 * - Recessed wells carry a carved-in top shadow gradient (4dp) and a 1dp bottom inner catch lip.
 * - Non-interactive cards stay 100% still. Interactive cards delegate to ONE `<Press>` with physical
 *   Z-travel; tilt is opt-in (`maxTiltDeg <= 1.4`) and forced to 0 inside scroll lists.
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
  maxTiltDeg = 0,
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
  const rawId = useId();
  const gradientId = `cs${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const resolvedLevel = elevationLevel ?? level;
  const isRecessed = recessed || resolvedLevel === 'well';
  const isElevated = !isRecessed && (elevated || resolvedLevel === 'elevated');
  const isInteractive = Boolean((interactive ?? true) && (onPress || onPressWithOrigin));
  const resolvedRadius = radius ?? radii.md;
  const isDark = mode === 'dark';

  const backgroundColor = isRecessed
    ? palette.well
    : isElevated
      ? palette.surfaceElevated
      : palette.surface;
  const gradient = isElevated ? palette.elevatedGradient : palette.surfaceGradient;
  const resolvedBorderColor = borderColor ?? (isRecessed ? palette.wellBorder : palette.hairline);

  const depthShadow = isRecessed ? null : isElevated ? elevation.raised : elevation.surface;
  const shadowStyle: ViewStyle | null = depthShadow
    ? {
        shadowColor: depthShadow.shadowColor,
        shadowOffset: depthShadow.shadowOffset,
        shadowOpacity: depthShadow.shadowOpacity,
        shadowRadius: depthShadow.shadowRadius,
        elevation: isDark ? 0 : depthShadow.elevation,
      }
    : null;

  const lipInset = Math.max(6, Math.round(resolvedRadius * 0.55));

  const containerStyle: StyleProp<ViewStyle> = [
    styles.base,
    shadowStyle,
    {
      backgroundColor,
      borderColor: resolvedBorderColor,
      borderRadius: resolvedRadius,
      padding,
    },
    style,
  ];

  const layers = (
    <>
      {isRecessed ? (
        <>
          <Svg
            pointerEvents="none"
            width="100%"
            height={WELL_INNER_SHADOW_DP}
            style={styles.wellShadow}
          >
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop
                  offset="0"
                  stopColor={palette.wellInnerShadow}
                  stopOpacity={isDark ? 0.62 : 0.14}
                />
                <Stop offset="1" stopColor={palette.wellInnerShadow} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height={WELL_INNER_SHADOW_DP} fill={`url(#${gradientId})`} />
          </Svg>
          <View
            pointerEvents="none"
            style={[styles.wellCatch, { backgroundColor: palette.wellCatch, start: lipInset, end: lipInset }]}
          />
        </>
      ) : (
        <>
          <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={gradient[0]} stopOpacity={1} />
                <Stop offset="1" stopColor={gradient[1]} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
          <View
            pointerEvents="none"
            style={[styles.lip, { backgroundColor: palette.specularRim, start: lipInset, end: lipInset }]}
          />
        </>
      )}
    </>
  );

  if (!isInteractive) {
    return (
      <View testID={testID} style={containerStyle}>
        {layers}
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
      displaceY={CARD_Z_TRAVEL_DP}
      inScrollList={inScrollList}
      tilt={inScrollList ? 0 : Math.min(MAX_HERO_TILT_DEG, Math.max(0, maxTiltDeg))}
      onPress={onPress}
      onPressWithOrigin={onPressWithOrigin}
      style={containerStyle}
    >
      {layers}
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
  lip: {
    position: 'absolute',
    top: 0,
    height: 1,
  },
  wellShadow: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
  },
  wellCatch: {
    position: 'absolute',
    bottom: 0,
    height: 1,
  },
});
