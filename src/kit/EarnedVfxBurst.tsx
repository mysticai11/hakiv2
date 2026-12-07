import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import finishLockDark from '../../assets/vfx/finish_lock_dark.png';
import finishLockLight from '../../assets/vfx/finish_lock_light.png';
import glintDark from '../../assets/vfx/glint_dark.png';
import glintLight from '../../assets/vfx/glint_light.png';
import prParryDark from '../../assets/vfx/pr_parry_dark.png';
import prParryLight from '../../assets/vfx/pr_parry_light.png';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { useTheme } from '../theme';

export type VfxTier = 1 | 2 | 3;

const CELL_PX = 48;

interface TierSpec {
  readonly dark: number;
  readonly light: number;
  readonly frames: number;
}

const TIER_SPECS: Readonly<Record<VfxTier, TierSpec>> = {
  1: { dark: glintDark, light: glintLight, frames: 8 },
  2: { dark: prParryDark, light: prParryLight, frames: 10 },
  3: { dark: finishLockDark, light: finishLockLight, frames: 12 },
};

interface SkiaAtlasDeps {
  readonly Canvas: React.ComponentType<{
    style?: ViewStyle;
    pointerEvents?: 'none';
    children?: React.ReactNode;
  }>;
  readonly Atlas: React.ComponentType<{
    image: unknown;
    sprites: unknown;
    transforms: unknown;
    sampling?: { readonly filter: number; readonly mipmap: number };
  }>;
  readonly useImage: (source: number) => unknown;
  readonly Skia: {
    readonly XYWHRect: (x: number, y: number, w: number, h: number) => unknown;
    readonly RSXform: (scos: number, ssin: number, tx: number, ty: number) => unknown;
  };
  readonly FilterMode: { readonly Nearest: number };
  readonly MipmapMode: { readonly None: number };
}

let cachedAtlasDeps: SkiaAtlasDeps | null | undefined;
function getSkiaAtlasDeps(): SkiaAtlasDeps | null {
  if (cachedAtlasDeps !== undefined) return cachedAtlasDeps;
  if (!isSkiaGpuAvailable()) {
    cachedAtlasDeps = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-skia') as Partial<SkiaAtlasDeps>;
    if (mod.Canvas && mod.Atlas && mod.useImage && mod.Skia && mod.FilterMode && mod.MipmapMode) {
      cachedAtlasDeps = mod as SkiaAtlasDeps;
      return cachedAtlasDeps;
    }
  } catch {
    cachedAtlasDeps = null;
  }
  cachedAtlasDeps = null;
  return null;
}

function SkiaAtlasBurst({
  deps,
  source,
  frameCount,
  durationMs,
  size,
  onComplete,
  style,
  testID,
}: {
  readonly deps: SkiaAtlasDeps;
  readonly source: number;
  readonly frameCount: number;
  readonly durationMs: number;
  readonly size: number;
  readonly onComplete: () => void;
  readonly style?: ViewStyle;
  readonly testID?: string;
}): React.JSX.Element | null {
  const image = deps.useImage(source);
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(
      1,
      { duration: durationMs, easing: Easing.linear },
      (finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(onComplete);
        }
      }
    );
  }, [durationMs, onComplete, progress, source]);

  const sprites = useDerivedValue(() => {
    const idx = Math.min(frameCount - 1, Math.max(0, Math.floor(progress.value * frameCount)));
    return [deps.Skia.XYWHRect(idx * CELL_PX, 0, CELL_PX, CELL_PX)];
  }, [frameCount, progress]);

  const transforms = useDerivedValue(() => {
    const scale = Math.max(1, Math.round(size / CELL_PX) || size / CELL_PX);
    const drawOffset = (size - CELL_PX * scale) * 0.5;
    return [deps.Skia.RSXform(scale, 0, drawOffset, drawOffset)];
  }, [size]);

  if (!image) return null;

  const { Canvas, Atlas, FilterMode, MipmapMode } = deps;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.slot, { width: size, height: size }, style]}
    >
      <Canvas style={{ width: size, height: size }} pointerEvents="none">
        <Atlas
          image={image}
          sprites={sprites}
          transforms={transforms}
          sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
        />
      </Canvas>
    </View>
  );
}

export interface EarnedVfxBurstProps {
  /** Incrementing trigger token fires one crisp 3-tier sprite burst (`<= 550 ms`). */
  readonly triggerCount: number;
  /** Tier 1 (`~280 ms` lift-block glint), Tier 2 (`~480 ms` PR parry), Tier 3 (`~550 ms` lock). */
  readonly tier?: VfxTier;
  /** Display size in dp; renders exact `48`/`96` dp integer nearest-neighbor steps cleanly. */
  readonly size?: number;
  readonly style?: ViewStyle;
  readonly testID?: string;
}

/**
 * 3-Tier Earned Sakuga / PixelFX Engine (`AGENTS.md` §5 & §6):
 * Uses Skia v3 `<Atlas>` + `FilterMode.Nearest` with 0 React re-renders per frame on native devices,
 * clean frame-clipped fallback on Web/Jest, and disabled completely under `useReducedMotion()`.
 */
export function EarnedVfxBurst({
  triggerCount,
  tier = 2,
  size = 48,
  style,
  testID,
}: EarnedVfxBurstProps): React.JSX.Element | null {
  const { mode, motion } = useTheme();
  const reducedMotion = useReducedMotion();
  const [activeSeq, setActiveSeq] = useState<number | null>(null);
  const [fallbackFrame, setFallbackFrame] = useState<number | null>(null);
  const lastTriggerRef = useRef(triggerCount);

  const spec = TIER_SPECS[tier];
  const durationMs =
    tier === 1
      ? motion.durationMs.vfxTier1
      : tier === 3
        ? motion.durationMs.vfxTier3
        : motion.durationMs.vfxTier2;
  const skiaDeps = getSkiaAtlasDeps();

  useEffect(() => {
    if (triggerCount <= lastTriggerRef.current) {
      lastTriggerRef.current = triggerCount;
      return;
    }
    lastTriggerRef.current = triggerCount;
    if (reducedMotion) {
      setActiveSeq(null);
      setFallbackFrame(null);
      return;
    }

    setActiveSeq(triggerCount);
    if (skiaDeps) {
      return undefined;
    }

    setFallbackFrame(0);
    const stepMs = Math.max(16, Math.round(durationMs / spec.frames));
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    for (let i = 1; i < spec.frames; i++) {
      timers.push(setTimeout(() => setFallbackFrame(i), stepMs * i));
    }
    timers.push(
      setTimeout(() => {
        setFallbackFrame(null);
        setActiveSeq(null);
      }, stepMs * spec.frames)
    );

    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [triggerCount, reducedMotion, skiaDeps, durationMs, spec.frames]);

  if (activeSeq === null || reducedMotion) {
    return null;
  }

  const sheetSource = mode === 'dark' ? spec.dark : spec.light;

  if (skiaDeps) {
    return (
      <SkiaAtlasBurst
        key={`atlas-${tier}-${activeSeq}`}
        deps={skiaDeps}
        source={sheetSource}
        frameCount={spec.frames}
        durationMs={durationMs}
        size={size}
        onComplete={() => setActiveSeq(null)}
        style={style}
        testID={testID}
      />
    );
  }

  if (fallbackFrame === null) return null;

  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.slot, { width: size, height: size }, style]}
    >
      <Image
        source={sheetSource}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          top: 0,
          start: -fallbackFrame * size,
          width: size * spec.frames,
          height: size,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

// Keep Animated module import referenced safely for Reanimated v4 plugin compatibility
void Animated;
