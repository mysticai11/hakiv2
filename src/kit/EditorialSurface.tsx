import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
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

/**
 * Full-bleed Skia Graphite/Vulkan editorial substrate (`AGENTS.md` §5 & §6).
 * Renders dithered obsidian grain or archival paper lightfield when GPU + ReducedMotion allow,
 * cleanly degrading to flat `palette.ground` on Web, Jest, or Reduced Motion.
 */
export function EditorialSurface({
  style,
  spotX = 0.5,
  spotY = 0.36,
  children,
}: EditorialSurfaceProps): React.JSX.Element {
  const { palette } = useTheme();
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
