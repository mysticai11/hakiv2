import React, { createContext, useCallback, useContext, useMemo } from 'react';
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from '../theme';

export interface AmbientSurfaceContextValue {
  readonly spotXShared: SharedValue<number> | null;
  readonly spotYShared: SharedValue<number> | null;
  readonly rippleShared: SharedValue<number> | null;
  /** Immediate spotlight update for continuous 120Hz drag tracking (e.g. 3D turntable). */
  readonly setLightSpot: (normX: number, normY?: number) => void;
  /** Critically-damped spring glide for tab switches, focus shifts, and spatial continuity. */
  readonly glideLightSpot: (normX: number, normY?: number) => void;
  readonly triggerRipple: () => void;
}

const NOOP_AMBIENT: AmbientSurfaceContextValue = {
  spotXShared: null,
  spotYShared: null,
  rippleShared: null,
  setLightSpot: () => {},
  glideLightSpot: () => {},
  triggerRipple: () => {},
};

const AmbientSurfaceContext = createContext<AmbientSurfaceContextValue>(NOOP_AMBIENT);

export interface AmbientSurfaceProviderProps {
  readonly initialSpotX?: number;
  readonly initialSpotY?: number;
  readonly children: React.ReactNode;
}

/**
 * Provides shared 120Hz Reanimated coordinates (`spotXShared`, `spotYShared`, `rippleShared`)
 * for a single outer `EditorialSurface` across tab switches, scroll parallax, and 3D turntable drags.
 */
export function AmbientSurfaceProvider({
  initialSpotX = 0.5,
  initialSpotY = 0.36,
  children,
}: AmbientSurfaceProviderProps): React.JSX.Element {
  const { motion } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const spotXShared = useSharedValue(initialSpotX);
  const spotYShared = useSharedValue(initialSpotY);
  const rippleShared = useSharedValue(0);

  const setLightSpot = useCallback(
    (normX: number, normY?: number) => {
      if (reducedMotion) return;
      spotXShared.value = Math.max(0.15, Math.min(0.85, normX));
      if (normY !== undefined) {
        spotYShared.value = Math.max(0.15, Math.min(0.85, normY));
      }
    },
    [reducedMotion, spotXShared, spotYShared]
  );

  const glideLightSpot = useCallback(
    (normX: number, normY?: number) => {
      const clampedX = Math.max(0.15, Math.min(0.85, normX));
      const clampedY = normY !== undefined ? Math.max(0.15, Math.min(0.85, normY)) : undefined;
      if (reducedMotion) {
        spotXShared.value = clampedX;
        if (clampedY !== undefined) spotYShared.value = clampedY;
        return;
      }
      spotXShared.value = withSpring(clampedX, motion.springs.ambient);
      if (clampedY !== undefined) {
        spotYShared.value = withSpring(clampedY, motion.springs.ambient);
      }
    },
    [motion.springs.ambient, reducedMotion, spotXShared, spotYShared]
  );

  const triggerRipple = useCallback(() => {
    if (reducedMotion) return;
    rippleShared.value = 0;
    rippleShared.value = withTiming(1, {
      duration: motion.durationMs.ripple,
      easing: Easing.out(Easing.cubic),
    });
  }, [reducedMotion, rippleShared, motion.durationMs.ripple]);

  const value = useMemo<AmbientSurfaceContextValue>(
    () => ({
      spotXShared,
      spotYShared,
      rippleShared,
      setLightSpot,
      glideLightSpot,
      triggerRipple,
    }),
    [spotXShared, spotYShared, rippleShared, setLightSpot, glideLightSpot, triggerRipple]
  );

  return <AmbientSurfaceContext.Provider value={value}>{children}</AmbientSurfaceContext.Provider>;
}

export function useAmbientSurface(): AmbientSurfaceContextValue {
  return useContext(AmbientSurfaceContext);
}
