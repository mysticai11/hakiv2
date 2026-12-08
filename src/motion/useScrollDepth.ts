import { useCallback } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { useAmbientSurface } from '../kit/AmbientSurfaceContext';
import { spatial, spring } from './tokens';

export interface UseScrollDepthOptions {
  readonly baseSpotX?: number;
  readonly baseSpotY?: number;
  readonly maxScrollSpan?: number;
}

export interface ScrollDepthBindings {
  readonly scrollY: SharedValue<number>;
  readonly onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  readonly heroParallaxStyle: ReturnType<typeof useAnimatedStyle>;
  readonly headerDividerStyle: ReturnType<typeof useAnimatedStyle>;
}

/**
 * Couples vertical scrolling smoothly to:
 * 1. The shared Skia ambient lightfield (`spotYShared`), shifting atmospheric luminance with scroll depth.
 * 2. Subtle hero parallax (`translateY` + gentle opacity fade) on compositor-only properties.
 * 3. Progressive sticky header hairline reveal once scrolled past `12 dp`.
 */
export function useScrollDepth(options?: UseScrollDepthOptions): ScrollDepthBindings {
  const reducedMotion = Boolean(useReducedMotion());
  const ambient = useAmbientSurface();
  const baseSpotX = options?.baseSpotX ?? 0.5;
  const baseSpotY = options?.baseSpotY ?? 0.36;
  const maxSpan = options?.maxScrollSpan ?? 520;

  const scrollY = useSharedValue(0);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      scrollY.value = y;
      if (reducedMotion || !ambient.spotYShared) return;
      const norm = Math.max(0, Math.min(1, y / maxSpan));
      const targetSpotY = Math.max(0.18, Math.min(0.74, baseSpotY + norm * 0.22));
      ambient.spotYShared.value = withSpring(targetSpotY, spring.ambient);
      if (ambient.spotXShared) {
        const gentleDriftX = baseSpotX + Math.sin(norm * Math.PI) * 0.04;
        ambient.spotXShared.value = withSpring(gentleDriftX, spring.ambient);
      }
    },
    [ambient.spotXShared, ambient.spotYShared, baseSpotX, baseSpotY, maxSpan, reducedMotion, scrollY]
  );

  const heroParallaxStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    const y = Math.max(0, Math.min(260, scrollY.value));
    return {
      transform: [{ translateY: -y * spatial.parallaxRatio }],
      opacity: interpolate(y, [0, 220], [1, 0.86]),
    };
  }, [reducedMotion]);

  const headerDividerStyle = useAnimatedStyle(() => {
    const y = Math.max(0, scrollY.value);
    return {
      opacity: interpolate(y, [0, 24], [0, 1]),
    };
  });

  return {
    scrollY,
    onScroll,
    heroParallaxStyle,
    headerDividerStyle,
  };
}
