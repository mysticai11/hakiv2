import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDecay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import backDarkImg from '../../assets/anatomy/back_dark.png';
import backLightImg from '../../assets/anatomy/back_light.png';
import frontDarkImg from '../../assets/anatomy/front_dark.png';
import frontLightImg from '../../assets/anatomy/front_light.png';
import {
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../graphics/anatomy/anatomyVectors';
import { haptics, triggerWorkletHaptic } from '../native/haptics';
import { useTheme } from '../theme';
import { useAmbientSurface } from './AmbientSurfaceContext';

const SCULPTED_FIGURES = {
  frontDark: frontDarkImg,
  frontLight: frontLightImg,
  backDark: backDarkImg,
  backLight: backLightImg,
} as const;

export interface SculptedAnatomyStageProps {
  readonly side: AnatomySide;
  readonly onChangeSide: (nextSide: AnatomySide) => void;
  readonly selectedRegionId: string;
  readonly focusSetsSummary: string;
  readonly focusRestSummary: string;
  readonly onInspectMuscle: (region: AnatomyRegionSpec) => void;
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
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rotationDeg = useSharedValue(side === 'front' ? 0 : 180);
  const dragStartAngle = useSharedValue(side === 'front' ? 0 : 180);
  const lastCrossingParity = useSharedValue(side === 'front' ? 0 : 1);
  const sideProgress = useSharedValue(side === 'front' ? 0 : 1);
  const pulse = useSharedValue(0);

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

  useEffect(() => {
    if (reducedMotion) {
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, {
          duration: motion.durationMs.breath,
          easing: Easing.inOut(Easing.sin),
        }),
        withTiming(0, {
          duration: motion.durationMs.breath,
          easing: Easing.inOut(Easing.sin),
        })
      ),
      -1,
      false
    );
  }, [reducedMotion, pulse, motion.durationMs.breath]);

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
      if (dragTimerRef.current !== null) {
        clearTimeout(dragTimerRef.current);
      }
      dragTimerRef.current = setTimeout(() => {
        dragTimerRef.current = null;
        justDraggedRef.current = false;
      }, motion.durationMs.fast);
      if (sideRef.current !== finalSide) {
        sideRef.current = finalSide;
        onChangeSide(finalSide);
      }
    },
    [onChangeSide, motion.durationMs.fast]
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

  const handleStagePress = (event: GestureResponderEvent) => {
    if (justDraggedRef.current) return;
    const lx = event.nativeEvent.locationX;
    const ly = event.nativeEvent.locationY;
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
        .activeOffsetX([-10, 10])
        .failOffsetY([-22, 22])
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
  const elbowX = Math.min(stageSize.width - 104, dotX + 32);
  const elbowY = Math.max(44, dotY - 40);
  const lineEndX = Math.max(elbowX + 52, stageSize.width - 14);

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

  const haloStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0 : 0.42 * (1 - pulse.value * 0.55),
    transform: [{ scale: 1 + pulse.value * 0.28 }],
  }));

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
                <Pressable
                  key={targetSide}
                  testID={`anatomy-side-${targetSide}`}
                  accessibilityRole="tab"
                  accessibilityLabel={targetSide === 'front' ? 'Front anatomy view' : 'Back anatomy view'}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (side !== targetSide) {
                      haptics.lightTick();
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
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Full-bleed 3D Turntable Anatomy Stage */}
      <GestureDetector gesture={panGesture}>
        <Pressable
          testID="anatomy-tap-stage"
          accessibilityRole="button"
          accessibilityLabel={`Inspect ${activeRegion?.label ?? 'muscle group'}. Drag horizontally to rotate figure.`}
          onLayout={handleLayout}
          onPress={handleStagePress}
          style={styles.stage}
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
              style={{
                width: figWidth,
                height: figHeight,
              }}
            />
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

            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseHalo,
                haloStyle,
                {
                  start: dotX - 8,
                  top: dotY - 8,
                  borderColor: palette.accent,
                },
              ]}
            />

            <View
              pointerEvents="none"
              style={[
                styles.calloutBox,
                {
                  top: Math.max(8, elbowY - 38),
                  end: 14,
                },
              ]}
            >
              <Text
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

          {/* Quiet Turntable Orientation Hint + Accessible 180 deg Orbit Button */}
          <View pointerEvents="none" style={[styles.hintCorner, { start: 6, bottom: 6 }]}>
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

          <Pressable
            testID="anatomy-rotate-btn"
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
                end: 6,
                bottom: 4,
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
          </Pressable>
        </Pressable>
      </GestureDetector>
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
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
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
  rotateBtn: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
