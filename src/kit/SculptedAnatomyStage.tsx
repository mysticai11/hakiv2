import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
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
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';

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
  /** Hides the built-in sub-header when the parent screen docks Front|Back in its top bar. */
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
 * Full-bleed sculpted anatomical stage (`AGENTS.md` §6) pairing Surgical Crimson + Stone
 * muscle relief with 14-region tap detection, sliding toggle pill, and breathing muscle focus halo.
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
  const [stageSize, setStageSize] = useState({ width: 320, height: 380 });
  const [segWidth, setSegWidth] = useState(124);

  const sideProgress = useSharedValue(side === 'front' ? 0 : 1);
  const pulse = useSharedValue(0);

  useEffect(() => {
    sideProgress.value = withSpring(side === 'front' ? 0 : 1, motion.springs.switch);
  }, [side, sideProgress, motion.springs.switch]);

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

  const figureAspect = ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT;
  const maxFigHeight = Math.max(200, stageSize.height - 26);
  const figHeight = maxFigHeight;
  const figWidth = figHeight * figureAspect;
  const figOriginX = (stageSize.width - figWidth) * 0.5 - 10;
  const figOriginY = (stageSize.height - figHeight) * 0.5 - 4;

  const handleStagePress = (event: GestureResponderEvent) => {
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

  const haloStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0 : 0.42 * (1 - pulse.value * 0.55),
    transform: [{ scale: 1 + pulse.value * 0.28 }],
  }));

  return (
    <View style={styles.container}>
      {/* Active Region + Sliding Front | Back Switcher (when not hosted in outer header) */}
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
                backgroundColor: palette.surfaceSubtle,
                borderColor: palette.hairline,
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
                  hitSlop={6}
                  onPress={() => {
                    if (side !== targetSide) {
                      haptics.lightTick();
                      onChangeSide(targetSide);
                    }
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      minHeight: targets.min - 8,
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

      {/* Full-bleed Sculpted Anatomy Stage */}
      <Pressable
        testID="anatomy-tap-stage"
        accessibilityRole="button"
        accessibilityLabel={`Inspect ${activeRegion?.label ?? 'muscle group'}`}
        onLayout={handleLayout}
        onPress={handleStagePress}
        style={styles.stage}
      >
        <Animated.View
          key={`${mode}-${side}`}
          entering={reducedMotion ? undefined : FadeIn.duration(motion.durationMs.normal)}
          style={[styles.figureFrame, { transform: [{ translateX: -10 }, { translateY: -4 }] }]}
        >
          <Image
            source={figureSource}
            resizeMode="contain"
            style={{
              width: figWidth,
              height: figHeight,
            }}
          />
        </Animated.View>

        {/* Full-Figure Contact Ground Shadow (Zero Clipped Feet) + Single Elbow Leader */}
        <Svg
          pointerEvents="none"
          width={stageSize.width}
          height={stageSize.height}
          style={StyleSheet.absoluteFill}
        >
          <Ellipse
            cx={figOriginX + figWidth * 0.5}
            cy={figOriginY + figHeight - 3}
            rx={Math.max(28, figWidth * 0.24)}
            ry={4.5}
            fill={palette.surfaceSubtle}
          />
          <Circle cx={dotX} cy={dotY} r="3.6" fill={palette.accent} />
          <Path
            d={`M ${dotX} ${dotY} L ${elbowX} ${elbowY} L ${lineEndX} ${elbowY}`}
            stroke={palette.accent}
            strokeWidth="1.25"
            fill="none"
          />
        </Svg>

        {/* Breathing Telemetry Focus Halo on Selected Muscle */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseHalo,
            haloStyle,
            {
              left: dotX - 8,
              top: dotY - 8,
              borderColor: palette.accent,
            },
          ]}
        />

        {/* Quiet Single Elbow Telemetry Readout */}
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
      </Pressable>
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
});
