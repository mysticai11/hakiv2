import React, { createContext, useCallback, useContext, useMemo } from 'react';
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from '../theme';

export interface AmbientSurfaceContextValue {
  readonly spotXShared: SharedValue<number> | null;
  readonly spotYShared: SharedValue<number> | null;
  readonly rippleShared: SharedValue<number> | null;
  readonly setLightSpot: (normX: number, normY?: number) => void;
  readonly triggerRipple: () => void;
}

const NOOP_AMBIENT: AmbientSurfaceContextValue = {
  spotXShared: null,
  spotYShared: null,
  rippleShared: null,
  setLightSpot: () => {},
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
 * for a single outer `EditorialSurface` across tab switches and 3D turntable drags.
 */
export function AmbientSurfaceProvider({
  initialSpotX = 0.5,
  initialSpotY = 0.36,
  children,
}: AmbientSurfaceProviderProps): React.JSX.Element {
  const { motion } = useTheme();
  const reducedMotion = useReducedMotion();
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
      triggerRipple,
    }),
    [spotXShared, spotYShared, rippleShared, setLightSpot, triggerRipple]
  );

  return <AmbientSurfaceContext.Provider value={value}>{children}</AmbientSurfaceContext.Provider>;
}

export function useAmbientSurface(): AmbientSurfaceContextValue {
  return useContext(AmbientSurfaceContext);
}
