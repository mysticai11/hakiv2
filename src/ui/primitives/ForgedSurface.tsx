import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { isSkiaGpuAvailable } from '../../graphics/skiaGuard';
import { useTheme } from '../../theme/ThemeProvider';

export type ForgedSurfaceVariant = 'surface1' | 'surface2' | 'ember';

export interface ForgedSurfaceProps {
  readonly variant?: ForgedSurfaceVariant;
  readonly radius?: number;
  readonly bordered?: boolean;
  readonly zenithGlow?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: React.ReactNode;
}

function SkiaMachinedSurface({
  width,
  height,
  radius,
  startColor,
  endColor,
  zenithGlow,
  emberTint,
  specularTop,
}: {
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly startColor: string;
  readonly endColor: string;
  readonly zenithGlow: boolean;
  readonly emberTint: string;
  readonly specularTop: string;
}): React.JSX.Element | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const {
      Canvas,
      LinearGradient,
      RadialGradient,
      RoundedRect,
      vec,
    } = skiaMod;

    return (
      <Canvas
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { width, height }]}
      >
        <RoundedRect x={0} y={0} width={width} height={height} r={radius}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(width * 0.2, height)}
            colors={[startColor, endColor]}
          />
        </RoundedRect>
        {zenithGlow && (
          <RoundedRect x={0} y={0} width={width} height={height} r={radius}>
            <RadialGradient
              c={vec(width * 0.84, 0)}
              r={Math.max(width, height) * 0.72}
              colors={[emberTint, 'transparent']}
              positions={[0, 1]}
            />
          </RoundedRect>
        )}
        <RoundedRect x={0.5} y={0.5} width={width - 1} height={1.2} r={radius} color={specularTop} />
      </Canvas>
    );
  } catch {
    return null;
  }
}

export function ForgedSurface({
  variant = 'surface1',
  radius,
  bordered,
  zenithGlow = false,
  style,
  children,
}: ForgedSurfaceProps): React.JSX.Element {
  const tokens = useTheme();
  const [layoutSize, setLayoutSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const useSkia = isSkiaGpuAvailable();

  const resolvedRadius = radius ?? tokens.radius.card;
  const gradientPair =
    variant === 'ember'
      ? tokens.color.gradient.emberFill
      : variant === 'surface2'
        ? tokens.color.gradient.surface2
        : tokens.color.gradient.surface1;

  const backgroundColor =
    variant === 'ember'
      ? tokens.color.accent.emberFill
      : variant === 'surface2'
        ? tokens.color.bg.surface2
        : tokens.color.bg.surface1;

  const showBorder = bordered ?? variant === 'ember';
  const elevationShadow = variant === 'surface1' ? tokens.shadow.surface : undefined;

  const handleLayout = (e: LayoutChangeEvent): void => {
    const w = Math.round(e.nativeEvent.layout.width);
    const h = Math.round(e.nativeEvent.layout.height);
    if (Math.abs(w - layoutSize.w) > 1 || Math.abs(h - layoutSize.h) > 1) {
      setLayoutSize({ w, h });
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.surface,
        {
          backgroundColor,
          borderWidth: showBorder ? StyleSheet.hairlineWidth : 0,
          borderColor:
            variant === 'ember'
              ? tokens.color.accent.emberBorder
              : tokens.color.border.hairline,
          borderTopWidth: !showBorder ? StyleSheet.hairlineWidth : undefined,
          borderTopColor: !showBorder ? tokens.color.specular.top : undefined,
          borderRadius: resolvedRadius,
          boxShadow: elevationShadow,
        },
        style,
      ]}
    >
      {useSkia && layoutSize.w > 8 && layoutSize.h > 8 && (
        <SkiaMachinedSurface
          width={layoutSize.w}
          height={layoutSize.h}
          radius={resolvedRadius}
          startColor={gradientPair.start}
          endColor={gradientPair.end}
          zenithGlow={zenithGlow}
          emberTint={tokens.color.accent.emberTint}
          specularTop={tokens.color.specular.top}
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    position: 'relative',
    overflow: 'hidden',
  },
});
