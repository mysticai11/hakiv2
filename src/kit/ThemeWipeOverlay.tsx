import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { getThemeIrisEffect, getThemeTokens, useTheme } from '../theme';

interface SkiaIrisDeps {
  readonly Canvas: React.ComponentType<{
    style?: object;
    pointerEvents?: 'none';
    children?: React.ReactNode;
  }>;
  readonly Fill: React.ComponentType<{ children?: React.ReactNode }>;
  readonly RuntimeShader: React.ComponentType<{
    source: unknown;
    uniforms: unknown;
  }>;
}

let cachedSkiaIrisDeps: SkiaIrisDeps | null | undefined;
function getSkiaIrisDeps(): SkiaIrisDeps | null {
  if (cachedSkiaIrisDeps !== undefined) return cachedSkiaIrisDeps;
  if (!isSkiaGpuAvailable()) {
    cachedSkiaIrisDeps = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-skia') as Partial<SkiaIrisDeps>;
    if (mod.Canvas && mod.Fill && mod.RuntimeShader) {
      cachedSkiaIrisDeps = mod as SkiaIrisDeps;
      return cachedSkiaIrisDeps;
    }
  } catch {
    cachedSkiaIrisDeps = null;
  }
  cachedSkiaIrisDeps = null;
  return null;
}

function SkiaIrisCanvas({
  deps,
  effect,
  width,
  height,
  originX,
  originY,
  maxRadius,
  progress,
  opacity,
  fillRgb,
  rimRgb,
}: {
  readonly deps: SkiaIrisDeps;
  readonly effect: unknown;
  readonly width: number;
  readonly height: number;
  readonly originX: number;
  readonly originY: number;
  readonly maxRadius: number;
  readonly progress: SharedValue<number>;
  readonly opacity: SharedValue<number>;
  readonly fillRgb: readonly [number, number, number];
  readonly rimRgb: readonly [number, number, number];
}): React.JSX.Element {
  const uniforms = useDerivedValue(
    () => ({
      u_origin: [originX, originY],
      u_radius: Math.max(8, progress.value * maxRadius),
      u_opacity: opacity.value,
      u_fillColor: [fillRgb[0], fillRgb[1], fillRgb[2]],
      u_rimColor: [rimRgb[0], rimRgb[1], rimRgb[2]],
    }),
    [originX, originY, maxRadius, fillRgb, rimRgb, progress, opacity]
  );

  const { Canvas, Fill, RuntimeShader } = deps;
  return (
    <Canvas
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        start: 0,
        width,
        height,
        zIndex: 9999,
        elevation: 9999,
      }}
    >
      <Fill>
        <RuntimeShader source={effect} uniforms={uniforms} />
      </Fill>
    </Canvas>
  );
}

/**
 * GPU-only circular iris reveal when toggling Daylight Paper <-> Dark Carbon (`AGENTS.md` §5, `B10`).
 * Uses a Skia RuntimeEffect radial aperture shader radiating from `(originX, originY)` over
 * `motion.durationMs.wipe` (`380 ms`) with premultiplied alpha + dithering, falling back to a
 * compositor-only Reanimated transform+opacity disc on non-Skia/Jest runtimes, and skipping
 * instantaneously under `useReducedMotion()`.
 */
export function ThemeWipeOverlay(): React.JSX.Element | null {
  const { wipeState, clearWipe, motion } = useTheme();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const progress = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!wipeState?.active) return;
    if (reducedMotion) {
      clearWipe();
      return;
    }

    progress.value = 0.04;
    opacity.value = 0.92;
    progress.value = withTiming(1, {
      duration: motion.durationMs.wipe,
      easing: Easing.out(Easing.cubic),
    });
    opacity.value = withTiming(
      0,
      { duration: motion.durationMs.wipe, easing: Easing.inOut(Easing.quad) },
      (finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(clearWipe);
        }
      }
    );
  }, [wipeState, reducedMotion, motion.durationMs.wipe, progress, opacity, clearWipe]);

  const irisEffect = useMemo(() => {
    if (reducedMotion || !isSkiaGpuAvailable()) return null;
    return getThemeIrisEffect();
  }, [reducedMotion]);
  const skiaDeps = irisEffect ? getSkiaIrisDeps() : null;

  const ox = wipeState?.originX ?? width * 0.5;
  const oy = wipeState?.originY ?? 64;
  const maxCornerRadius = Math.ceil(
    Math.max(
      Math.hypot(ox, oy),
      Math.hypot(width - ox, oy),
      Math.hypot(ox, height - oy),
      Math.hypot(width - ox, height - oy)
    ) + 24
  );
  const diameter = maxCornerRadius * 2;

  const circleStyle = useAnimatedStyle(() => {
    const half = diameter * 0.5;
    return {
      opacity: opacity.value,
      transform: [
        { translateX: ox - half },
        { translateY: oy - half },
        { scale: Math.max(0.03, progress.value) },
      ],
    };
  }, [ox, oy, diameter]);

  if (!wipeState?.active || reducedMotion) {
    return null;
  }

  const targetTokens = getThemeTokens(wipeState.targetMode);
  const targetPalette = targetTokens.palette;

  if (skiaDeps && irisEffect) {
    const toRgb = (hex: string): readonly [number, number, number] => {
      const clean = hex.trim().replace('#', '');
      if (clean.length !== 6) return [0.05, 0.05, 0.05];
      return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
      ];
    };
    const fillRgb = toRgb(targetPalette.ground);
    const rimRgb = toRgb(targetPalette.accent);
    return (
      <SkiaIrisCanvas
        deps={skiaDeps}
        effect={irisEffect}
        width={width}
        height={height}
        originX={ox}
        originY={oy}
        maxRadius={maxCornerRadius}
        progress={progress}
        opacity={opacity}
        fillRgb={fillRgb}
        rimRgb={rimRgb}
      />
    );
  }

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        circleStyle,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter * 0.5,
          backgroundColor: targetPalette.ground,
          borderColor: targetPalette.accent,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    start: 0,
    borderWidth: 3,
    zIndex: 9999,
    elevation: 9999,
  },
});
