import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import sealClubDark from '../../assets/stamps/seal_club_dark.png';
import sealClubLight from '../../assets/stamps/seal_club_light.png';
import sealPlateDark from '../../assets/stamps/seal_plate_dark.png';
import sealPlateLight from '../../assets/stamps/seal_plate_light.png';
import sealPrDark from '../../assets/stamps/seal_pr_dark.png';
import sealPrLight from '../../assets/stamps/seal_pr_light.png';
import sealVaultDark from '../../assets/stamps/seal_vault_dark.png';
import sealVaultLight from '../../assets/stamps/seal_vault_light.png';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { useTheme } from '../theme';

export type ArchivalSealKind = 'pr' | 'plate' | 'club' | 'vault';

const STAMP_ASSETS: Readonly<Record<ArchivalSealKind, { readonly dark: number; readonly light: number }>> = {
  pr: { dark: sealPrDark, light: sealPrLight },
  plate: { dark: sealPlateDark, light: sealPlateLight },
  club: { dark: sealClubDark, light: sealClubLight },
  vault: { dark: sealVaultDark, light: sealVaultLight },
};

interface SkiaImageDeps {
  readonly Canvas: React.ComponentType<{
    style?: ViewStyle;
    pointerEvents?: 'none';
    children?: React.ReactNode;
  }>;
  readonly Image: React.ComponentType<{
    image: unknown;
    x: number;
    y: number;
    width: number;
    height: number;
    fit?: string;
    sampling?: { readonly filter: number; readonly mipmap: number };
  }>;
  readonly useImage: (source: number) => unknown;
  readonly FilterMode: { readonly Nearest: number };
  readonly MipmapMode: { readonly None: number };
}

let cachedImageDeps: SkiaImageDeps | null | undefined;
function getSkiaImageDeps(): SkiaImageDeps | null {
  if (cachedImageDeps !== undefined) return cachedImageDeps;
  if (!isSkiaGpuAvailable()) {
    cachedImageDeps = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-skia') as Partial<SkiaImageDeps>;
    if (mod.Canvas && mod.Image && mod.useImage && mod.FilterMode && mod.MipmapMode) {
      cachedImageDeps = mod as SkiaImageDeps;
      return cachedImageDeps;
    }
  } catch {
    cachedImageDeps = null;
  }
  cachedImageDeps = null;
  return null;
}

function SkiaPixelStamp({
  deps,
  source,
  size,
}: {
  readonly deps: SkiaImageDeps;
  readonly source: number;
  readonly size: number;
}): React.JSX.Element | null {
  const image = deps.useImage(source);
  if (!image) return null;
  const { Canvas, Image: SkiaImg, FilterMode, MipmapMode } = deps;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <SkiaImg
        image={image}
        x={0}
        y={0}
        width={size}
        height={size}
        fit="contain"
        sampling={{ filter: FilterMode.Nearest, mipmap: MipmapMode.None }}
      />
    </Canvas>
  );
}

export interface ArchivalPixelSealProps {
  readonly seal: ArchivalSealKind;
  readonly label?: string;
  /** Exact integer multiple of `16 px` source grid (`32` = `2x`, `48` = `3x`). */
  readonly size?: 32 | 48;
  readonly style?: ViewStyle;
  readonly testID?: string;
}

/**
 * Bespoke `16x16` pixel-foil archival seal (`AGENTS.md` §6):
 * Reserved strictly for `IronPassport`, shareable `FinishWorkout` PR summaries,
 * and Encrypted Vault seals (zero pixel badges in nav or logger chrome).
 */
export function ArchivalPixelSeal({
  seal,
  label,
  size = 32,
  style,
  testID,
}: ArchivalPixelSealProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const sheenX = useSharedValue(-size);

  useEffect(() => {
    if (reducedMotion) {
      sheenX.value = -size * 2;
      return;
    }
    sheenX.value = -size;
    sheenX.value = withRepeat(
      withSequence(
        withDelay(
          motion.durationMs.breath,
          withTiming(size * 1.6, {
            duration: motion.durationMs.foilSweep,
            easing: Easing.inOut(Easing.cubic),
          })
        ),
        withTiming(-size, { duration: motion.durationMs.instant })
      ),
      -1,
      false
    );
  }, [reducedMotion, size, sheenX, motion.durationMs.breath, motion.durationMs.foilSweep, motion.durationMs.instant]);

  const foilStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0 : 0.72,
    transform: [{ translateX: sheenX.value }, { rotate: '24deg' }],
  }));

  const asset = STAMP_ASSETS[seal][mode];
  const skiaDeps = getSkiaImageDeps();
  const frameSize = size + 12;

  return (
    <View testID={testID} style={[styles.wrap, { gap: spacing.xs }, style]}>
      <View
        style={[
          styles.recessedFrame,
          elevation.surface,
          {
            width: frameSize,
            height: frameSize,
            borderRadius: radii.sm,
            backgroundColor: palette.well,
            borderColor: palette.wellBorder,
            borderBottomColor: palette.bevelTop,
          },
        ]}
      >
        {skiaDeps ? (
          <SkiaPixelStamp deps={skiaDeps} source={asset} size={size} />
        ) : (
          <Image
            source={asset}
            resizeMode="contain"
            style={{ width: size, height: size }}
          />
        )}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.foilSweep,
            foilStyle,
            { backgroundColor: palette.foilSheen },
          ]}
        />
      </View>
      {label ? (
        <Text
          numberOfLines={1}
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.monoMedium,
            fontSize: typeScale.monoMicro.fontSize,
          }}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  recessedFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  foilSweep: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: 12,
  },
});
