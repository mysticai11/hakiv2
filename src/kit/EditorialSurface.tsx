import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Line, Rect, Stop } from 'react-native-svg';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { getEditorialSurfaceEffect, useTheme } from '../theme';

export interface EditorialSurfaceProps {
  readonly style?: ViewStyle;
  /** Normalized `[0..1]` horizontal focus center for subtle shader lightfield. */
  readonly spotX?: number;
  /** Normalized `[0..1]` vertical focus center for subtle shader lightfield. */
  readonly spotY?: number;
  readonly children?: React.ReactNode;
}

const PAPER_LAID_ROWS = [6, 14, 22, 30, 38, 46, 54, 62, 70, 78, 86, 94];
const PAPER_FIBER_FLECKS = [
  { x: 14, y: 11, r: 0.24 },
  { x: 37, y: 8, r: 0.2 },
  { x: 68, y: 17, r: 0.26 },
  { x: 84, y: 12, r: 0.2 },
  { x: 23, y: 29, r: 0.22 },
  { x: 52, y: 34, r: 0.25 },
  { x: 76, y: 41, r: 0.2 },
  { x: 12, y: 48, r: 0.24 },
  { x: 43, y: 56, r: 0.22 },
  { x: 64, y: 63, r: 0.26 },
  { x: 89, y: 58, r: 0.2 },
  { x: 28, y: 74, r: 0.24 },
  { x: 56, y: 82, r: 0.22 },
  { x: 81, y: 79, r: 0.25 },
  { x: 18, y: 91, r: 0.2 },
  { x: 71, y: 93, r: 0.24 },
] as const;

/**
 * Full-bleed Skia Graphite/Vulkan editorial substrate (`AGENTS.md` §5 & §6).
 * Renders dithered obsidian sheen or tactile archival cotton paper when GPU + ReducedMotion allow,
 * cleanly degrading with subtle cotton laid grain on Light mode for non-Skia paths.
 */
export function EditorialSurface({
  style,
  spotX = 0.5,
  spotY = 0.36,
  children,
}: EditorialSurfaceProps): React.JSX.Element {
  const { mode, palette } = useTheme();
  const reducedMotion = useReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });

  const effect = useMemo(() => {
    if (reducedMotion || !isSkiaGpuAvailable()) return null;
    return getEditorialSurfaceEffect();
  }, [reducedMotion]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) {
      setSize({ width, height });
    }
  };

  let skiaBackdrop: React.ReactNode = null;
  if (effect && size.width > 0 && size.height > 0) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const skia = require('react-native-skia') as {
        Canvas?: React.ComponentType<{ style?: ViewStyle; pointerEvents?: 'none'; children?: React.ReactNode }>;
        Fill?: React.ComponentType<{ children?: React.ReactNode }>;
        Shader?: React.ComponentType<{
          source: unknown;
          uniforms: Record<string, number | readonly number[]>;
        }>;
      };
      if (skia.Canvas && skia.Fill && skia.Shader) {
        const SkiaCanvas = skia.Canvas;
        const SkiaFill = skia.Fill;
        const SkiaShader = skia.Shader;
        skiaBackdrop = (
          <SkiaCanvas style={styles.absFill} pointerEvents="none">
            <SkiaFill>
              <SkiaShader
                source={effect}
                uniforms={{
                  u_resolution: [size.width, size.height],
                  u_spot: [size.width * spotX, size.height * spotY],
                  u_baseColor: palette.shader.baseRgb,
                  u_spotColor: palette.shader.spotRgb,
                  u_spotGain: palette.shader.spotGain,
                  u_grainAmp: palette.shader.grainAmp,
                }}
              />
            </SkiaFill>
          </SkiaCanvas>
        );
      }
    } catch {
      skiaBackdrop = null;
    }
  }

  return (
    <View
      onLayout={handleLayout}
      style={[styles.root, { backgroundColor: palette.ground }, style]}
    >
      {skiaBackdrop}
      {mode === 'light' ? (
        <Svg
          pointerEvents="none"
          style={styles.absFill}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="cottonPaperWash" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={palette.specularRim} stopOpacity={0.38} />
              <Stop offset="0.52" stopColor={palette.ground} stopOpacity={0.0} />
              <Stop offset="1" stopColor={palette.surfaceElevated} stopOpacity={0.44} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#cottonPaperWash)" />
          {PAPER_LAID_ROWS.map((y) => (
            <Line
              key={`laid-${y}`}
              x1="0"
              y1={y}
              x2="100"
              y2={y}
              stroke={palette.hairline}
              strokeWidth={0.14}
              strokeOpacity={0.28}
            />
          ))}
          {PAPER_FIBER_FLECKS.map((fleck, idx) => (
            <Circle
              key={`fleck-${idx}`}
              cx={fleck.x}
              cy={fleck.y}
              r={fleck.r}
              fill={palette.inkTertiary}
              fillOpacity={0.18}
            />
          ))}
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  absFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    end: 0,
  },
});
