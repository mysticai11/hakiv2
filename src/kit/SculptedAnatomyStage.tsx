import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable, // motion-ignore: coordinate hit-test stage requires nativeEvent.locationX/Y
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import backDarkImg from '../../assets/anatomy/back_dark.png';
import backLightImg from '../../assets/anatomy/back_light.png';
import frontDarkImg from '../../assets/anatomy/front_dark.png';
import frontLightImg from '../../assets/anatomy/front_light.png';
import type { FatigueRegionId, RegionRecoveryState } from '../domain/fatigue';
import {
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../graphics/anatomy/anatomyVectors';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { Press, haptic } from '../motion';
import { haptics, triggerWorkletHaptic } from '../native/haptics';
import { getVolumetricAnatomyEffect, useTheme } from '../theme';
import { useAmbientSurface } from './AmbientSurfaceContext';

interface SkiaAnatomyDeps {
  readonly Canvas: React.ComponentType<{
    style?: object;
    pointerEvents?: 'none';
    children?: React.ReactNode;
  }>;
  readonly Image: React.ComponentType<{
    image: unknown;
    x: number;
    y: number;
    width: number;
    height: number;
    fit?: 'contain';
    children?: React.ReactNode;
  }>;
  readonly Mask?: React.ComponentType<{
    mode?: 'alpha' | 'luminance';
    mask: React.ReactNode;
    children?: React.ReactNode;
  }>;
  readonly Group?: React.ComponentType<{
    transform?: readonly object[];
    blendMode?: string;
    children?: React.ReactNode;
  }>;
  readonly Path?: React.ComponentType<{
    path: string;
    color?: string;
    opacity?: number;
    style?: 'fill' | 'stroke';
    strokeWidth?: number;
  }>;
  readonly RuntimeShader: React.ComponentType<{
    source: unknown;
    uniforms: unknown;
  }>;
  readonly useImage: (source: number) => unknown;
}

let cachedSkiaAnatomyDeps: SkiaAnatomyDeps | null | undefined;
function getSkiaAnatomyDeps(): SkiaAnatomyDeps | null {
  if (cachedSkiaAnatomyDeps !== undefined) return cachedSkiaAnatomyDeps;
  if (!isSkiaGpuAvailable()) {
    cachedSkiaAnatomyDeps = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-skia') as Partial<SkiaAnatomyDeps>;
    if (mod.Canvas && mod.Image && mod.RuntimeShader && mod.useImage) {
      cachedSkiaAnatomyDeps = mod as SkiaAnatomyDeps;
      return cachedSkiaAnatomyDeps;
    }
  } catch {
    cachedSkiaAnatomyDeps = null;
  }
  cachedSkiaAnatomyDeps = null;
  return null;
}

/**
 * Pure tap-vs-drag gate (`T14`):
 * Accepts muscle inspection only when total release displacement is strictly `< 6 dp`
 * and `>= 220 ms` has elapsed since any 3D pan spin finished.
 */
export function shouldAcceptAnatomyTap(params: {
  readonly start: { readonly x: number; readonly y: number } | null;
  readonly end: { readonly x: number; readonly y: number };
  readonly justDragged: boolean;
  readonly lastDragEndAtMs: number;
  readonly nowMs: number;
}): boolean {
  if (params.justDragged || params.nowMs - params.lastDragEndAtMs < 220) {
    return false;
  }
  if (!params.start) return true;
  const dist = Math.hypot(params.end.x - params.start.x, params.end.y - params.start.y);
  return dist < 6;
}

interface SkiaTintRegion {
  readonly id: string;
  readonly paths: readonly string[];
  readonly color: string;
  readonly opacity: number;
  readonly selected: boolean;
}

function VolumetricSkiaFigure({
  deps,
  source,
  effect,
  width,
  height,
  rotationDeg,
  isDark,
  highlightYNorm,
  tintRegions,
  accentColor,
}: {
  readonly deps: SkiaAnatomyDeps;
  readonly source: number;
  readonly effect: unknown;
  readonly width: number;
  readonly height: number;
  readonly rotationDeg: SharedValue<number>;
  readonly isDark: boolean;
  readonly highlightYNorm: number;
  readonly tintRegions: readonly SkiaTintRegion[];
  readonly accentColor: string;
}): React.JSX.Element | null {
  const skImage = deps.useImage(source);
  const uniforms = useDerivedValue(() => {
    const wrapped = ((rotationDeg.value % 360) + 360) % 360;
    const isBack = wrapped >= 90 && wrapped <= 270;
    const faceAngle = isBack ? wrapped - 180 : wrapped > 270 ? wrapped - 360 : wrapped;
    return {
      u_resolution: [Math.max(1, width), Math.max(1, height)],
      u_yawRad: (faceAngle * Math.PI) / 180,
      u_isDark: isDark ? 1.0 : 0.0,
      u_highlightY: Math.max(0.05, Math.min(0.95, highlightYNorm)),
      u_highlightMix: 0.85,
    };
  }, [width, height, isDark, highlightYNorm, rotationDeg]);

  if (!skImage) return null;
  const { Canvas, Image: SkImageNode, RuntimeShader, Mask, Group, Path: SkPath } = deps;
  const scaleX = width / ANATOMY_VIEWBOX_WIDTH;
  const scaleY = height / ANATOMY_VIEWBOX_HEIGHT;

  return (
    <Canvas style={{ position: 'absolute', width, height }} pointerEvents="none">
      <SkImageNode image={skImage} x={0} y={0} width={width} height={height} fit="contain">
        <RuntimeShader source={effect} uniforms={uniforms} />
      </SkImageNode>
      {Mask && Group && SkPath && tintRegions.length > 0 ? (
        <Mask
          mode="alpha"
          mask={<SkImageNode image={skImage} x={0} y={0} width={width} height={height} fit="contain" />}
        >
          <Group
            transform={[{ scaleX }, { scaleY }]}
            blendMode={isDark ? 'screen' : 'multiply'}
          >
            {tintRegions.map((reg) =>
              reg.paths.map((d, idx) => (
                <React.Fragment key={`${reg.id}-${idx}`}>
                  {reg.opacity > 0 ? (
                    <SkPath path={d} color={reg.color} opacity={reg.opacity} style="fill" />
                  ) : null}
                  {reg.selected ? (
                    <SkPath
                      path={d}
                      color={accentColor}
                      opacity={0.72}
                      style="stroke"
                      strokeWidth={1.1}
                    />
                  ) : null}
                </React.Fragment>
              ))
            )}
          </Group>
        </Mask>
      ) : null}
    </Canvas>
  );
}

const SCULPTED_FIGURES = {
  frontDark: frontDarkImg,
  frontLight: frontLightImg,
  backDark: backDarkImg,
  backLight: backLightImg,
} as const;

const decodedPlateCache = new Set<unknown>();

export interface SculptedAnatomyStageProps {
  readonly side: AnatomySide;
  readonly onChangeSide: (nextSide: AnatomySide) => void;
  readonly selectedRegionId: string;
  readonly focusSetsSummary: string;
  readonly focusRestSummary: string;
  readonly onInspectMuscle: (region: AnatomyRegionSpec) => void;
  /** Optional 14-region recovery state map powering the 3-state studio recovery tint. */
  readonly recoveryMap?: Readonly<Record<FatigueRegionId, RegionRecoveryState>>;
  /** Hides the built-in sub-header toggle (preferred for 3D turntable home stage). */
  readonly hideSubHeader?: boolean;
}

function resolveTappedRegion(
  normX: number,
  normY: number,
  regions: readonly AnatomyRegionSpec[]
): AnatomyRegionSpec | null {
  for (const region of regions) {
    for (const box of region.hitBoxes) {
      if (
        normX >= box.x &&
        normX <= box.x + box.w &&
        normY >= box.y &&
        normY <= box.y + box.h
      ) {
        return region;
      }
    }
  }
  let best: AnatomyRegionSpec | null = null;
  let bestDist = 52;
  for (const region of regions) {
    const dx = region.centroid.x - normX;
    const dy = region.centroid.y - normY;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = region;
    }
  }
  return best;
}

/**
 * Interactive 3D-turntable sculpted anatomical stage (`AGENTS.md` §6):
 * - Horizontal drag drives continuous `rotateY` with angular `withDecay` momentum +
 *   critically-damped `0°`/`180°` settle, crossing front <-> back seamlessly at 90 deg / 270 deg.
 * - Couples yaw directly into `AmbientSurfaceContext.spotXShared` for 120Hz specular light tracking.
 * - Complete head-to-toe figure inside width-clamped bounds, true dark contact shadow, cosine-faded
 *   elbow leader during rotation, zero middots, and an accessible `48 dp` `180°` button.
 */
export function SculptedAnatomyStage({
  side,
  onChangeSide,
  selectedRegionId,
  focusSetsSummary,
  focusRestSummary,
  onInspectMuscle,
  recoveryMap,
  hideSubHeader = false,
}: SculptedAnatomyStageProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const ambient = useAmbientSurface();
  const spotXShared = ambient.spotXShared;

  const [stageSize, setStageSize] = useState({ width: 320, height: 380 });
  const [segWidth, setSegWidth] = useState(124);

  const sideRef = useRef<AnatomySide>(side);
  const justDraggedRef = useRef(false);
  const lastDragEndAtRef = useRef(0);
  const pressStartRef = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rotationDeg = useSharedValue(side === 'front' ? 0 : 180);
  const dragStartAngle = useSharedValue(side === 'front' ? 0 : 180);
  const lastCrossingParity = useSharedValue(side === 'front' ? 0 : 1);
  const sideProgress = useSharedValue(side === 'front' ? 0 : 1);

  useEffect(() => {
    return () => {
      if (dragTimerRef.current !== null) {
        clearTimeout(dragTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    sideRef.current = side;
    sideProgress.value = withSpring(side === 'front' ? 0 : 1, motion.springs.switch);

    const currentDeg = rotationDeg.value;
    const normalized = ((currentDeg % 360) + 360) % 360;
    const currentIsFront = normalized < 90 || normalized > 270;
    const wantFront = side === 'front';

    if (currentIsFront !== wantFront) {
      const targetAngle = Math.round(currentDeg / 180) * 180 + 180;
      lastCrossingParity.value = wantFront ? 0 : 1;
      rotationDeg.value = reducedMotion
        ? targetAngle
        : withSpring(targetAngle, motion.springs.settle);
      if (spotXShared) {
        spotXShared.value = withSpring(0.5, motion.springs.settle);
      }
    }
  }, [
    side,
    sideProgress,
    rotationDeg,
    lastCrossingParity,
    reducedMotion,
    spotXShared,
    motion.springs.switch,
    motion.springs.settle,
  ]);

  const handleDragCrossSide = useCallback(
    (nextSide: AnatomySide) => {
      if (sideRef.current !== nextSide) {
        sideRef.current = nextSide;
        onChangeSide(nextSide);
      }
    },
    [onChangeSide]
  );

  const handleMarkDragEnd = useCallback(
    (finalSide: AnatomySide) => {
      justDraggedRef.current = true;
      lastDragEndAtRef.current = Date.now();
      if (dragTimerRef.current !== null) {
        clearTimeout(dragTimerRef.current);
      }
      dragTimerRef.current = setTimeout(() => {
        dragTimerRef.current = null;
        justDraggedRef.current = false;
      }, 220);
      if (sideRef.current !== finalSide) {
        sideRef.current = finalSide;
        onChangeSide(finalSide);
      }
    },
    [onChangeSide]
  );

  const sideRegions = useMemo(
    () => (side === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS),
    [side]
  );

  const activeRegion = useMemo(() => {
    return sideRegions.find((r) => r.id === selectedRegionId) ?? sideRegions[0];
  }, [sideRegions, selectedRegionId]);

  const figureSource =
    side === 'front'
      ? mode === 'dark'
        ? SCULPTED_FIGURES.frontDark
        : SCULPTED_FIGURES.frontLight
      : mode === 'dark'
        ? SCULPTED_FIGURES.backDark
        : SCULPTED_FIGURES.backLight;

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setStageSize({ width, height });
    }
  };

  // Width-clamped full head-to-toe figure sizing so narrow viewports never clip limbs or feet
  const figureAspect = ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT;
  const maxFigHeight = Math.max(200, stageSize.height - 26);
  const maxFigWidth = Math.max(120, stageSize.width * 0.72);
  const figWidth = Math.min(maxFigHeight * figureAspect, maxFigWidth);
  const figHeight = figWidth / figureAspect;
  const figOriginX = (stageSize.width - figWidth) * 0.5 - 10;
  const figOriginY = (stageSize.height - figHeight) * 0.5 - 4;

  const handleStagePressIn = (event: GestureResponderEvent) => {
    const px = event.nativeEvent?.pageX;
    const py = event.nativeEvent?.pageY;
    pressStartRef.current =
      typeof px === 'number' && typeof py === 'number' && Number.isFinite(px) && Number.isFinite(py)
        ? { x: px, y: py }
        : null;
  };

  const handleStagePress = (event: GestureResponderEvent) => {
    const start = pressStartRef.current;
    pressStartRef.current = null;
    const endX = typeof event.nativeEvent?.pageX === 'number' ? event.nativeEvent.pageX : start?.x ?? 0;
    const endY = typeof event.nativeEvent?.pageY === 'number' ? event.nativeEvent.pageY : start?.y ?? 0;
    const allowed = shouldAcceptAnatomyTap({
      start,
      end: { x: endX, y: endY },
      justDragged: justDraggedRef.current,
      lastDragEndAtMs: lastDragEndAtRef.current,
      nowMs: Date.now(),
    });
    if (!allowed) return;

    const lx = event.nativeEvent?.locationX ?? figOriginX + figWidth * 0.5;
    const ly = event.nativeEvent?.locationY ?? figOriginY + figHeight * 0.35;
    const normX = ((lx - figOriginX) / Math.max(1, figWidth)) * ANATOMY_VIEWBOX_WIDTH;
    const normY = ((ly - figOriginY) / Math.max(1, figHeight)) * ANATOMY_VIEWBOX_HEIGHT;
    const match = resolveTappedRegion(normX, normY, sideRegions) ?? activeRegion;
    if (match) {
      haptics.keyTap();
      onInspectMuscle(match);
    }
  };

  const handleRotate180 = () => {
    const nextSide: AnatomySide = side === 'front' ? 'back' : 'front';
    const nextAngle = Math.round(rotationDeg.value / 180) * 180 + 180;
    lastCrossingParity.value = nextSide === 'front' ? 0 : 1;
    rotationDeg.value = reducedMotion
      ? nextAngle
      : withSpring(nextAngle, motion.springs.settle);
    if (spotXShared && !reducedMotion) {
      spotXShared.value = withSequence(
        withTiming(0.68, { duration: motion.durationMs.fast }),
        withSpring(0.5, motion.springs.settle)
      );
    }
    haptics.lightTick();
    onChangeSide(nextSide);
  };

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!reducedMotion)
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onBegin(() => {
          dragStartAngle.value = rotationDeg.value;
        })
        .onUpdate((e) => {
          const nextAngle = dragStartAngle.value + e.translationX * 0.72;
          rotationDeg.value = nextAngle;
          const rad = (nextAngle * Math.PI) / 180;
          if (spotXShared) {
            spotXShared.value = 0.5 + Math.sin(rad) * 0.22;
          }
          const wrapped = ((nextAngle % 360) + 360) % 360;
          const parity = wrapped < 90 || wrapped > 270 ? 0 : 1;
          if (parity !== lastCrossingParity.value) {
            lastCrossingParity.value = parity;
            triggerWorkletHaptic('selection');
            scheduleOnRN(handleDragCrossSide, parity === 0 ? 'front' : 'back');
          }
        })
        .onEnd((e) => {
          const degVel = e.velocityX * 0.45;
          const projected = rotationDeg.value + degVel * 0.14;
          const snapDeg = Math.round(projected / 180) * 180;
          const wrappedHalf = ((Math.round(snapDeg / 180) % 2) + 2) % 2;
          const targetSide: AnatomySide = wrappedHalf === 0 ? 'front' : 'back';
          lastCrossingParity.value = wrappedHalf;

          if (Math.abs(e.velocityX) > 320) {
            rotationDeg.value = withDecay(
              { velocity: degVel, deceleration: 0.992, clamp: [snapDeg - 36, snapDeg + 36] },
              () => {
                'worklet';
                rotationDeg.value = withSpring(snapDeg, motion.springs.settle);
              }
            );
          } else {
            rotationDeg.value = withSpring(snapDeg, motion.springs.settle);
          }
          if (spotXShared) {
            spotXShared.value = withSpring(0.5, motion.springs.settle);
          }
          scheduleOnRN(handleMarkDragEnd, targetSide);
        }),
    [
      reducedMotion,
      dragStartAngle,
      rotationDeg,
      spotXShared,
      lastCrossingParity,
      motion.springs.settle,
      handleDragCrossSide,
      handleMarkDragEnd,
    ]
  );

  const anchorNormX = activeRegion
    ? Math.max(activeRegion.centroid.x, ANATOMY_VIEWBOX_WIDTH - activeRegion.centroid.x)
    : 146;
  const anchorNormY = activeRegion?.centroid.y ?? 126;
  const dotX = figOriginX + (anchorNormX / ANATOMY_VIEWBOX_WIDTH) * figWidth;
  const dotY = figOriginY + (anchorNormY / ANATOMY_VIEWBOX_HEIGHT) * figHeight;
  // B5: Clamp elbow connector & callout box strictly inside >= 24dp (spacing.xl) horizontal margins;
  // flip left when the anchor sits in the right half of the stage so labels never clip.
  const safeEdge = spacing.xl;
  const calloutMaxWidth = Math.min(126, Math.max(88, stageSize.width * 0.36));
  const flipLeft = dotX > stageSize.width * 0.52;
  const elbowY = Math.max(44, Math.min(stageSize.height - 84, dotY - 36));
  const elbowX = flipLeft
    ? Math.max(safeEdge + 40, Math.min(dotX - 24, stageSize.width - safeEdge - 40))
    : Math.min(stageSize.width - safeEdge - 40, Math.max(safeEdge + 40, dotX + 26));
  const lineEndX = flipLeft
    ? Math.max(safeEdge, elbowX - 44)
    : Math.min(stageSize.width - safeEdge, elbowX + 44);

  const pillWidth = Math.max(54, (segWidth - 4) * 0.5);
  const segSliderStyle = useAnimatedStyle(() => ({
    width: pillWidth,
    transform: [{ translateX: sideProgress.value * pillWidth }],
  }));

  const turntableStyle = useAnimatedStyle(() => {
    const wrapped = ((rotationDeg.value % 360) + 360) % 360;
    const isBack = wrapped >= 90 && wrapped <= 270;
    let faceAngle = isBack ? wrapped - 180 : wrapped > 270 ? wrapped - 360 : wrapped;
    if (reducedMotion) {
      faceAngle = 0;
    }
    const rad = (faceAngle * Math.PI) / 180;
    const foreshortenScale = 1 - (1 - Math.abs(Math.cos(rad))) * 0.06;
    return {
      transform: [
        { translateX: -10 },
        { translateY: -4 },
        { perspective: 950 },
        { rotateY: `${faceAngle}deg` },
        { scale: foreshortenScale },
      ],
    };
  });

  const groundShadowStyle = useAnimatedStyle(() => {
    const rad = (rotationDeg.value * Math.PI) / 180;
    const sx = reducedMotion ? 1 : 0.55 + 0.45 * Math.abs(Math.cos(rad));
    return {
      transform: [{ scaleX: sx }],
    };
  });

  const leaderFadeStyle = useAnimatedStyle(() => {
    if (reducedMotion) return { opacity: 1 };
    const rad = (rotationDeg.value * Math.PI) / 180;
    const fade = Math.pow(Math.abs(Math.cos(rad)), 3);
    return { opacity: fade };
  });

  const volumetricEffect = useMemo(() => {
    if (reducedMotion || !isSkiaGpuAvailable()) return null;
    return getVolumetricAnatomyEffect();
  }, [reducedMotion]);
  const skiaAnatomyDeps = volumetricEffect ? getSkiaAnatomyDeps() : null;
  const highlightYNorm = (activeRegion?.centroid.y ?? 126) / ANATOMY_VIEWBOX_HEIGHT;

  return (
    <View style={styles.container}>
      {!hideSubHeader ? (
        <View style={[styles.toggleRow, { paddingHorizontal: spacing.xl, gap: spacing.sm }]}>
          <Text
            numberOfLines={1}
            style={[
              styles.regionTitle,
              {
                color: palette.inkSecondary,
                fontFamily: fonts.sansMedium,
                fontSize: typeScale.meta.fontSize,
              },
            ]}
          >
            {activeRegion ? activeRegion.label : 'Anatomy'}
          </Text>
          <View
            onLayout={(e) => {
              if (e.nativeEvent.layout.width > 0) {
                setSegWidth(e.nativeEvent.layout.width);
              }
            }}
            style={[
              styles.segmentWrap,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.segmentThumb,
                elevation.surface,
                segSliderStyle,
                {
                  backgroundColor: palette.surface,
                  borderRadius: radii.pill,
                },
              ]}
            />
            {(['front', 'back'] as const).map((targetSide) => {
              const selected = side === targetSide;
              return (
                <Press
                  key={targetSide}
                  testID={`anatomy-side-${targetSide}`}
                  haptics={false}
                  accessibilityRole="tab"
                  accessibilityLabel={targetSide === 'front' ? 'Front anatomy view' : 'Back anatomy view'}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (side !== targetSide) {
                      haptic.tick();
                      onChangeSide(targetSide);
                    }
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      minHeight: targets.min,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.md,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: selected ? palette.inkPrimary : palette.inkSecondary,
                      fontFamily: selected ? fonts.sansSemiBold : fonts.sansMedium,
                      fontSize: typeScale.monoMeta.fontSize,
                    }}
                  >
                    {targetSide === 'front' ? 'Front' : 'Back'}
                  </Text>
                </Press>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Full-bleed 3D Turntable Anatomy Stage */}
      <View style={styles.stage}>
        <GestureDetector gesture={panGesture}>
          <Pressable
            testID="anatomy-tap-stage"
            accessibilityRole="button"
            accessibilityLabel={`Inspect ${activeRegion?.label ?? 'muscle group'}. Drag horizontally to rotate figure.`}
            onLayout={handleLayout}
            onPressIn={handleStagePressIn}
            onPress={handleStagePress}
            style={[StyleSheet.absoluteFill, styles.stageTapLayer]}
          >
            {/* True dark/warm floor contact shadow scaling cleanly during 3D spin */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.groundShadow,
                groundShadowStyle,
                {
                  start: figOriginX + figWidth * 0.24,
                  top: figOriginY + figHeight - 7,
                  width: Math.max(48, figWidth * 0.52),
                  height: 9,
                  borderRadius: radii.pill,
                  backgroundColor: palette.contactShadow,
                },
              ]}
            />

            <Animated.View style={[styles.figureFrame, turntableStyle]}>
              <Image
                source={figureSource}
                resizeMode="contain"
                onLoad={() => {
                  decodedPlateCache.add(figureSource);
                }}
                style={{
                  width: figWidth,
                  height: figHeight,
                }}
              />
              {(() => {
                const regionList = side === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;
                const tintRegions: SkiaTintRegion[] = [];
                for (const region of regionList) {
                  const rec = recoveryMap?.[region.id as FatigueRegionId];
                  const freshness = rec?.freshnessPct ?? 100;
                  const isSelected = region.id === activeRegion?.id;
                  const color =
                    freshness < 50
                      ? palette.muscleFatigued
                      : freshness < 85
                        ? palette.muscleRecovering
                        : 'none';
                  const opacity =
                    freshness < 50
                      ? mode === 'dark'
                        ? 0.56
                        : 0.44
                      : freshness < 85
                        ? mode === 'dark'
                          ? 0.44
                          : 0.32
                        : 0;
                  if (color !== 'none' || isSelected) {
                    tintRegions.push({
                      id: region.id,
                      paths: region.paths,
                      color: color === 'none' ? palette.accent : color,
                      opacity,
                      selected: isSelected,
                    });
                  }
                }

                const useSkiaMasked = Boolean(
                  skiaAnatomyDeps &&
                    skiaAnatomyDeps.Mask &&
                    skiaAnatomyDeps.Group &&
                    skiaAnatomyDeps.Path &&
                    volumetricEffect &&
                    !reducedMotion &&
                    typeof figureSource === 'number'
                );

                return (
                  <>
                    {skiaAnatomyDeps && volumetricEffect && !reducedMotion && typeof figureSource === 'number' ? (
                      <VolumetricSkiaFigure
                        deps={skiaAnatomyDeps}
                        source={figureSource}
                        effect={volumetricEffect}
                        width={figWidth}
                        height={figHeight}
                        rotationDeg={rotationDeg}
                        isDark={mode === 'dark'}
                        highlightYNorm={highlightYNorm}
                        tintRegions={tintRegions}
                        accentColor={palette.accent}
                      />
                    ) : null}

                    {!useSkiaMasked ? (
                      <Svg
                        pointerEvents="none"
                        width={figWidth}
                        height={figHeight}
                        viewBox={side === 'front' ? '20 13 200 456' : '22 14 196 476'}
                        style={StyleSheet.absoluteFill}
                      >
                        {tintRegions.map((reg) =>
                          reg.paths.map((d, idx) => (
                            <Path
                              key={`${reg.id}-${idx}`}
                              d={d}
                              fill={reg.opacity > 0 ? reg.color : 'none'}
                              fillOpacity={reg.opacity}
                              stroke={reg.selected ? palette.accent : 'none'}
                              strokeWidth={reg.selected ? 1.1 : 0}
                              strokeOpacity={reg.selected ? 0.68 : 0}
                            />
                          ))
                        )}
                      </Svg>
                    ) : null}
                  </>
                );
              })()}
            </Animated.View>

            {/* Cosine-Faded Monochrome/Ink Elbow Leader & Focus Halo (fades smoothly during 3D spin) */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, leaderFadeStyle]}>
              <Svg
                pointerEvents="none"
                width={stageSize.width}
                height={stageSize.height}
                style={StyleSheet.absoluteFill}
              >
                <Circle cx={dotX} cy={dotY} r="3.6" fill={palette.accent} />
                <Path
                  d={`M ${dotX} ${dotY} L ${elbowX} ${elbowY} L ${lineEndX} ${elbowY}`}
                  stroke={palette.accent}
                  strokeWidth="1.25"
                  fill="none"
                />
              </Svg>

              <View
                pointerEvents="none"
                style={[
                  styles.pulseHalo,
                  {
                    start: dotX - 8,
                    top: dotY - 8,
                    borderColor: palette.accent,
                    opacity: 0.36,
                  },
                ]}
              />

              <View
                pointerEvents="none"
                style={[
                  styles.calloutBox,
                  {
                    top: Math.max(8, elbowY - 36),
                    maxWidth: calloutMaxWidth,
                    ...(flipLeft
                      ? { start: safeEdge, alignItems: 'flex-start' }
                      : { end: safeEdge, alignItems: 'flex-end' }),
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.calloutSets,
                    {
                      color: palette.accent,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMeta.fontSize,
                    },
                  ]}
                >
                  {focusSetsSummary}
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.calloutRest,
                    {
                      color: palette.inkSecondary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                      marginTop: 2,
                    },
                  ]}
                >
                  {focusRestSummary}
                </Text>
              </View>
            </Animated.View>

            {/* Quiet Turntable Orientation Hint + 3-State Studio Recovery Legend */}
            <View pointerEvents="none" style={[styles.hintCorner, { start: spacing.xl, bottom: spacing.sm, gap: 3 }]}>
              <View style={styles.legendPair}>
                <View style={[styles.legendDotOpen, { borderColor: palette.inkSecondary, marginStart: 0 }]} />
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Fresh
                </Text>
                <View
                  style={[
                    styles.legendDotFilled,
                    { backgroundColor: palette.muscleRecovering, marginStart: 6 },
                  ]}
                />
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Recovering
                </Text>
                <View
                  style={[
                    styles.legendDotFilled,
                    { backgroundColor: palette.muscleFatigued, marginStart: 6 },
                  ]}
                />
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Worked
                </Text>
              </View>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoRegular,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                {side === 'front' ? 'FRONT   DRAG 3D' : 'BACK   DRAG 3D'}
              </Text>
            </View>
          </Pressable>
        </GestureDetector>

        <Press
          testID="anatomy-rotate-btn"
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel={
            side === 'front' ? 'Rotate figure to back view' : 'Rotate figure to front view'
          }
          hitSlop={6}
          onPress={handleRotate180}
          style={[
            styles.rotateBtn,
            elevation.raised,
            {
              end: spacing.xl,
              bottom: spacing.sm,
              minWidth: targets.stepper,
              minHeight: targets.stepper,
              borderRadius: radii.pill,
              backgroundColor: palette.surface,
              borderColor: palette.hairlineStrong,
              borderTopColor: palette.bevelTop,
              paddingHorizontal: spacing.sm,
            },
          ]}
        >
          <Svg width={16} height={16} viewBox="0 0 18 18" fill="none">
            <Path
              d="M14.5 9A5.5 5.5 0 1 1 12.8 5"
              stroke={palette.accent}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <Path
              d="M12.5 2.5V5.5H9.5"
              stroke={palette.accent}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
              marginStart: 4,
            }}
          >
            180°
          </Text>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  regionTitle: {
    flexShrink: 1,
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 2,
    position: 'relative',
  },
  segmentThumb: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    start: 2,
  },
  segmentBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    flex: 1,
    minHeight: 320,
    position: 'relative',
  },
  stageTapLayer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  groundShadow: {
    position: 'absolute',
  },
  figureFrame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseHalo: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 99,
    borderWidth: 1.4,
  },
  calloutBox: {
    position: 'absolute',
    alignItems: 'flex-end',
  },
  calloutSets: {
    fontVariant: ['tabular-nums'],
  },
  calloutRest: {
    fontVariant: ['tabular-nums'],
  },
  hintCorner: {
    position: 'absolute',
  },
  legendPair: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDotFilled: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  legendDotOpen: {
    width: 6,
    height: 6,
    borderRadius: 99,
    borderWidth: 1.2,
    marginStart: 4,
  },
  rotateBtn: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
