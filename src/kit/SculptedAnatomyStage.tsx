import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../graphics/anatomy/anatomyVectors';
import backDarkImg from '../../assets/anatomy/back_dark.png';
import backLightImg from '../../assets/anatomy/back_light.png';
import frontDarkImg from '../../assets/anatomy/front_dark.png';
import frontLightImg from '../../assets/anatomy/front_light.png';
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
 * Full-bleed sculpted anatomical stage (`AGENTS.md` §6) pairing the owner's lossless
 * Dark/Light muscle relief imagery with 14-region hitbox accuracy and 1 quiet elbow leader.
 */
export function SculptedAnatomyStage({
  side,
  onChangeSide,
  selectedRegionId,
  focusSetsSummary,
  focusRestSummary,
  onInspectMuscle,
}: SculptedAnatomyStageProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const [stageSize, setStageSize] = useState({ width: 320, height: 380 });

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

  // Compute proportional rendered box for figure inside stage
  const figureAspect = ANATOMY_VIEWBOX_WIDTH / ANATOMY_VIEWBOX_HEIGHT;
  const maxFigHeight = Math.max(220, stageSize.height - 16);
  const figHeight = maxFigHeight;
  const figWidth = figHeight * figureAspect;
  const figOriginX = (stageSize.width - figWidth) * 0.5;
  const figOriginY = (stageSize.height - figHeight) * 0.5;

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

  // Elbow leader coordinates targeting active region's right-side symmetrical locus
  const anchorNormX = activeRegion
    ? Math.max(activeRegion.centroid.x, ANATOMY_VIEWBOX_WIDTH - activeRegion.centroid.x)
    : 146;
  const anchorNormY = activeRegion?.centroid.y ?? 126;
  const dotX = figOriginX + (anchorNormX / ANATOMY_VIEWBOX_WIDTH) * figWidth;
  const dotY = figOriginY + (anchorNormY / ANATOMY_VIEWBOX_HEIGHT) * figHeight;
  const elbowX = Math.min(stageSize.width - 108, dotX + 34);
  const elbowY = Math.max(44, dotY - 42);
  const lineEndX = Math.max(elbowX + 54, stageSize.width - 14);

  return (
    <View style={styles.container}>
      {/* Top-right quiet Front | Back toggle */}
      <View style={[styles.toggleRow, { paddingHorizontal: spacing.xl }]}>
        <Text
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.sansMedium,
            fontSize: typeScale.meta.fontSize,
          }}
        >
          {activeRegion ? activeRegion.label : 'Anatomy'}
        </Text>
        <View
          style={[
            styles.segmentWrap,
            {
              backgroundColor: palette.surfaceSubtle,
              borderColor: palette.hairline,
              borderRadius: radii.pill,
            },
          ]}
        >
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
                    backgroundColor: selected ? palette.surface : 'transparent',
                  },
                ]}
              >
                <Text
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

      {/* Full-bleed Sculpted Anatomy Stage */}
      <Pressable
        testID="anatomy-tap-stage"
        accessibilityRole="button"
        accessibilityLabel={`Inspect ${activeRegion?.label ?? 'muscle group'}`}
        onLayout={handleLayout}
        onPress={handleStagePress}
        style={styles.stage}
      >
        <Image
          source={figureSource}
          resizeMode="contain"
          style={{
            width: figWidth,
            height: figHeight,
          }}
        />

        {/* Subtle bottom atmospheric dissolve into Warm Obsidian / Museum Paper */}
        <Svg
          pointerEvents="none"
          width={stageSize.width}
          height={stageSize.height}
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <LinearGradient id="anatomyGroundFade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={palette.ground} stopOpacity="0" />
              <Stop offset="0.72" stopColor={palette.ground} stopOpacity="0" />
              <Stop offset="0.98" stopColor={palette.ground} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect
            x="0"
            y="0"
            width={stageSize.width}
            height={stageSize.height}
            fill="url(#anatomyGroundFade)"
          />
          <Circle cx={dotX} cy={dotY} r="3.5" fill={palette.accent} />
          <Path
            d={`M ${dotX} ${dotY} L ${elbowX} ${elbowY} L ${lineEndX} ${elbowY}`}
            stroke={palette.accent}
            strokeWidth="1.2"
            fill="none"
          />
        </Svg>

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
                marginTop: spacing.xxs / 2,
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
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 2,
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
