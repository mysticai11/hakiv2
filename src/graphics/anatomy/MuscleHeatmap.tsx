import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, {
  Circle as SvgCircle,
  G,
  Line as SvgLine,
  Path as SvgPath,
  Text as SvgText,
} from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  getWeeklyMuscleTargets,
  type RegionRecoveryState,
  type RecoveryStatus,
} from '../../domain/fatigue';
import { formatMuscleLabel, formatRecoveryHours, formatSetCount } from '../../domain/formatters';
import { CANONICAL_MUSCLE_ORDER } from '../../domain/exercises/catalog';
import type {
  CanonicalMuscleId,
  ExerciseDefinition,
  MuscleTargetMap,
  WorkoutRecord,
} from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import type { HakiTokens } from '../../theme/tokens';
import { ForgedSurface } from '../../ui/primitives/ForgedSurface';
import { SegmentedControl } from '../../ui/primitives/SegmentedControl';
import { isSkiaGpuAvailable } from '../skiaGuard';
import {
  ANATOMY_ATLAS_GUIDES,
  ANATOMY_REGIONS,
  ANATOMY_SILHOUETTE_PATHS,
  ANATOMY_VIEWBOX_HEIGHT,
  ANATOMY_VIEWBOX_WIDTH,
  BACK_ANATOMY_REGIONS,
  buildAnatomy14Telemetry,
  FRONT_ANATOMY_REGIONS,
  getAnatomyHeatColor,
  getPrimaryAnatomyRegionForMuscle,
  hitTestAnatomyRegion,
  type AnatomyRegionId,
  type AnatomyRegionTelemetry,
  type AnatomySide,
} from './anatomyVectors';

export type AnatomyAtlasMode = 'volume' | 'recovery';

export interface MuscleHeatmapProps {
  readonly muscleSets: Readonly<Partial<Record<CanonicalMuscleId, number>>>;
  readonly targets?: MuscleTargetMap | null;
  readonly workouts?: readonly WorkoutRecord[];
  readonly customExercises?: readonly ExerciseDefinition[];
  readonly anchorDateKey?: string;
  readonly windowLabel?: string;
  readonly title?: string;
  readonly subtitle?: string;
  readonly compact?: boolean;
  /** Optional canonical muscle to auto-focus & auto-flip Front/Back (e.g., from Today 2×2 tile tap). */
  readonly focusedMuscle?: CanonicalMuscleId | null;
  /** Initial atlas mode (`volume` vs `recovery`). */
  readonly initialMode?: AnatomyAtlasMode;
  /** Live 14-region muscular recovery telemetry from `computeAnatomy14Recovery`. */
  readonly recoveryMap?: Readonly<Record<AnatomyRegionId, RegionRecoveryState>> | null;
}

const FLIP_HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 } as const;

function getRecoveryFillColor(status: RecoveryStatus, tokens: HakiTokens): string {
  switch (status) {
    case 'fatigued':
      return tokens.color.recovery.fatiguedFill;
    case 'recovering':
      return tokens.color.recovery.recoveringFill;
    case 'fresh':
      return tokens.color.recovery.freshFill;
  }
}

interface AnatomyFigureProps {
  readonly side: AnatomySide;
  readonly width: number;
  readonly height: number;
  readonly mode: AnatomyAtlasMode;
  readonly telemetry: Readonly<Record<AnatomyRegionId, AnatomyRegionTelemetry>>;
  readonly recoveryMap?: Readonly<Record<AnatomyRegionId, RegionRecoveryState>> | null;
  readonly selectedRegion: AnatomyRegionId | null;
  readonly onSelectRegion: (id: AnatomyRegionId | null) => void;
}

function AnatomyFigure({
  side,
  width,
  height,
  mode,
  telemetry,
  recoveryMap,
  selectedRegion,
  onSelectRegion,
}: AnatomyFigureProps): React.JSX.Element {
  const tokens = useTheme();
  const regions = side === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;
  const silhouettes = ANATOMY_SILHOUETTE_PATHS[side];
  const guides = ANATOMY_ATLAS_GUIDES[side];
  const useSkia = isSkiaGpuAvailable();

  const resolveRegionFill = (regionId: AnatomyRegionId): string => {
    if (mode === 'recovery' && recoveryMap) {
      return getRecoveryFillColor(recoveryMap[regionId]?.status ?? 'fresh', tokens);
    }
    return getAnatomyHeatColor(telemetry[regionId].heatLevel, tokens);
  };

  const handlePress = (e: GestureResponderEvent): void => {
    const { locationX, locationY } = e.nativeEvent;
    const vx = (locationX / Math.max(1, width)) * ANATOMY_VIEWBOX_WIDTH;
    const vy = (locationY / Math.max(1, height)) * ANATOMY_VIEWBOX_HEIGHT;

    let hit: AnatomyRegionId | null = null;

    if (useSkia) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Skia } = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
        for (const region of regions) {
          for (const d of region.paths) {
            const p = Skia.Path.MakeFromSVGString(d);
            if (p) {
              const inside = p.contains(vx, vy);
              p.dispose?.();
              if (inside) {
                hit = region.id;
                break;
              }
            }
          }
          if (hit) break;
        }
      } catch {
        // Fall through to deterministic box tolerance hit-test
      }
    }

    if (!hit) {
      hit = hitTestAnatomyRegion(side, vx, vy, 12);
    }

    haptics.clockTick();
    if (!hit) {
      onSelectRegion(null);
      return;
    }
    onSelectRegion(selectedRegion === hit ? null : hit);
  };

  const renderSkiaCanvas = (): React.JSX.Element | null => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
      const { Canvas, Group, Path: SkiaPath, Skia } = skiaMod;
      const scaleX = width / ANATOMY_VIEWBOX_WIDTH;
      const scaleY = height / ANATOMY_VIEWBOX_HEIGHT;

      return (
        <Canvas style={{ width, height }}>
          <Group transform={[{ scaleX }, { scaleY }]}>
            {/* Outer human silhouette fill + 1.25 dp contour */}
            {silhouettes.map((d, idx) => {
              const skPath = Skia.Path.MakeFromSVGString(d);
              if (!skPath) return null;
              return (
                <Group key={`sil_${idx}`}>
                  <SkiaPath path={skPath} color={tokens.color.heat.level0} style="fill" />
                  <SkiaPath
                    path={skPath}
                    color={tokens.color.chart.anatomyOutline}
                    style="stroke"
                    strokeWidth={1.25}
                  />
                </Group>
              );
            })}

            {/* Subtle atlas landmark guides */}
            {guides.map((d, idx) => {
              const skPath = Skia.Path.MakeFromSVGString(d);
              if (!skPath) return null;
              return (
                <SkiaPath
                  key={`guide_${idx}`}
                  path={skPath}
                  color={tokens.color.chart.anatomyOutline}
                  style="stroke"
                  strokeWidth={0.5}
                  opacity={0.45}
                />
              );
            })}

            {/* Interactive muscle groups */}
            {regions.map((region) => {
              const fill = resolveRegionFill(region.id);
              const isSelected = selectedRegion === region.id;
              const isDimmed = selectedRegion !== null && !isSelected;

              return (
                <Group key={region.id} opacity={isDimmed ? 0.48 : 1}>
                  {region.paths.map((d, pIdx) => {
                    const skPath = Skia.Path.MakeFromSVGString(d);
                    if (!skPath) return null;
                    return (
                      <Group key={`${region.id}_${pIdx}`}>
                        <SkiaPath path={skPath} color={fill} style="fill" />
                        <SkiaPath
                          path={skPath}
                          color={
                            isSelected
                              ? tokens.color.accent.ember
                              : tokens.color.chart.anatomyOutline
                          }
                          style="stroke"
                          strokeWidth={isSelected ? 1.75 : 0.75}
                        />
                      </Group>
                    );
                  })}
                  {region.detailPaths.map((d, dIdx) => {
                    const skPath = Skia.Path.MakeFromSVGString(d);
                    if (!skPath) return null;
                    return (
                      <SkiaPath
                        key={`${region.id}_det_${dIdx}`}
                        path={skPath}
                        color={tokens.color.text.primary}
                        style="stroke"
                        strokeWidth={0.5}
                        opacity={0.14}
                      />
                    );
                  })}
                </Group>
              );
            })}
          </Group>
        </Canvas>
      );
    } catch {
      return null;
    }
  };

  const skiaNode = useSkia ? renderSkiaCanvas() : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${side === 'front' ? 'Front' : 'Back'} anatomical muscle diagram`}
      onPress={handlePress}
      style={[styles.figureTouchable, { width, height }]}
    >
      {skiaNode ?? (
        <Svg
          width={width}
          height={height}
          viewBox={`0 0 ${ANATOMY_VIEWBOX_WIDTH} ${ANATOMY_VIEWBOX_HEIGHT}`}
        >
          {/* Outer human silhouette */}
          {silhouettes.map((d, idx) => (
            <SvgPath
              key={`sil_${idx}`}
              d={d}
              fill={tokens.color.heat.level0}
              stroke={tokens.color.chart.anatomyOutline}
              strokeWidth={1.25}
              strokeLinejoin="round"
            />
          ))}

          {/* Subtle anatomical guides */}
          {guides.map((d, idx) => (
            <SvgPath
              key={`guide_${idx}`}
              d={d}
              fill="none"
              stroke={tokens.color.chart.anatomyOutline}
              strokeWidth={0.5}
              opacity={0.45}
            />
          ))}

          {/* Interactive 14-group muscles */}
          {regions.map((region) => {
            const fill = resolveRegionFill(region.id);
            const isSelected = selectedRegion === region.id;
            const isDimmed = selectedRegion !== null && !isSelected;

            return (
              <G key={region.id} opacity={isDimmed ? 0.48 : 1}>
                {region.paths.map((d, pIdx) => (
                  <SvgPath
                    key={`${region.id}_${pIdx}`}
                    d={d}
                    fill={fill}
                    stroke={
                      isSelected
                        ? tokens.color.accent.ember
                        : tokens.color.chart.anatomyOutline
                    }
                    strokeWidth={isSelected ? 1.75 : 0.75}
                    strokeLinejoin="round"
                  />
                ))}
                {region.detailPaths.map((d, dIdx) => (
                  <SvgPath
                    key={`${region.id}_det_${dIdx}`}
                    d={d}
                    fill="none"
                    stroke={tokens.color.text.primary}
                    strokeWidth={0.5}
                    opacity={0.14}
                  />
                ))}
              </G>
            );
          })}
        </Svg>
      )}
    </Pressable>
  );
}

export function RecoveryAnatomyPreview({
  recoveryMap,
  anchorDateKey,
  width = 54,
  height = 104,
}: {
  readonly recoveryMap: Readonly<Record<AnatomyRegionId, RegionRecoveryState>>;
  readonly anchorDateKey: string;
  readonly width?: number;
  readonly height?: number;
}): React.JSX.Element {
  const tokens = useTheme();
  const telemetry = useMemo(
    () =>
      buildAnatomy14Telemetry({
        muscleSets: {},
        targets: null,
        workouts: [],
        customExercises: [],
        anchorDateKey,
      }),
    [anchorDateKey]
  );
  const ignoreSelection = (): void => {};

  return (
    <View pointerEvents="none" style={styles.previewFigures}>
      {(['front', 'back'] as const).map((side) => (
        <View key={side} style={styles.previewFigure}>
          <AnatomyFigure
            side={side}
            width={width}
            height={height}
            mode="recovery"
            telemetry={telemetry}
            recoveryMap={recoveryMap}
            selectedRegion={null}
            onSelectRegion={ignoreSelection}
          />
          <Text
            style={[
              styles.sideCaption,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            {side.toUpperCase()}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * HAKI 2026 Iron Ledger 14-Group Sculpted Anatomy Atlas:
 * - Flat hairline-bordered surface with a compact muscle radar and side-by-side anatomy.
 * - Integrated top telemetry header (`CHEST · FRONT` over `6 / 8 sets · Today`, `0 px` layout shift)
 *   paired with a compact corner `Front / Back` flip control (`48 dp` effective hit zone).
 * - Auto-selects and auto-flips Front/Back when navigated from a `Today` 2×2 muscle tile.
 * - 5-step warm copper heat ramp (`0% → 100%`) at card bottom.
 */
export function MuscleHeatmap({
  muscleSets,
  targets,
  workouts,
  customExercises,
  anchorDateKey,
  windowLabel = '30D',
  compact = false,
  focusedMuscle = null,
  initialMode = 'volume',
  recoveryMap = null,
}: MuscleHeatmapProps): React.JSX.Element {
  const tokens = useTheme();
  const { width } = useWindowDimensions();
  const [side, setSide] = useState<AnatomySide>('front');
  const [atlasMode, setAtlasMode] = useState<AnatomyAtlasMode>(initialMode);
  const [atlasView, setAtlasView] = useState<'body' | 'radar'>('body');
  const [selectedRegion, setSelectedRegion] = useState<AnatomyRegionId | null>(null);
  const [showAllMuscles, setShowAllMuscles] = useState(false);

  const atlasViewSwipeGesture = useMemo(() => {
    const toggleAtlasViewFromSwipe = (direction: -1 | 1): void => {
      const next: 'body' | 'radar' = direction > 0 ? 'radar' : 'body';
      if (next === atlasView) return;
      haptics.clockTick();
      setAtlasView(next);
    };
    return Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (Math.abs(event.translationX) >= 48) {
          scheduleOnRN(toggleAtlasViewFromSwipe, event.translationX < 0 ? 1 : -1);
        }
      });
  }, [atlasView]);

  useEffect(() => {
    setAtlasMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (!focusedMuscle) return;
    const mapped = getPrimaryAnatomyRegionForMuscle(focusedMuscle);
    setSide(mapped.side);
    setSelectedRegion(mapped.regionId);
  }, [focusedMuscle]);

  const sideBySide = !compact || width >= 440;
  const hasRecoveryData = Boolean(recoveryMap);
  const effectiveMode: AnatomyAtlasMode =
    atlasMode === 'recovery' && hasRecoveryData ? 'recovery' : 'volume';

  const weeklyTargets = useMemo(
    () => getWeeklyMuscleTargets(targets),
    [targets]
  );
  const telemetry = useMemo(
    () =>
      buildAnatomy14Telemetry({
        muscleSets,
        targets: weeklyTargets,
        workouts,
        customExercises,
        anchorDateKey,
      }),
    [muscleSets, weeklyTargets, workouts, customExercises, anchorDateKey]
  );

  const recoveryByMuscle = useMemo(() => {
    const result = {} as Record<
      CanonicalMuscleId,
      { freshnessPct: number; status: RecoveryStatus; hoursRemaining: number }
    >;
    for (const muscle of CANONICAL_MUSCLE_ORDER) {
      const regions = Object.values(recoveryMap ?? {}).filter(
        (region) => region.canonicalMuscle === muscle
      );
      const leastFresh = regions.reduce<RegionRecoveryState | null>(
        (current, region) =>
          current === null || region.freshnessPct < current.freshnessPct
            ? region
            : current,
        null
      );
      result[muscle] = {
        freshnessPct: leastFresh?.freshnessPct ?? 100,
        status: leastFresh?.status ?? 'fresh',
        hoursRemaining: regions.reduce(
          (hours, region) => Math.max(hours, region.hoursRemaining),
          0
        ),
      };
    }
    return result;
  }, [recoveryMap]);

  const totalWorkingSets = useMemo(
    () =>
      Object.values(muscleSets).reduce((sum, n) => sum + (Number.isFinite(n) ? Number(n) : 0), 0),
    [muscleSets]
  );

  const avgFreshnessPct = useMemo(() => {
    if (!recoveryMap) return 100;
    const vals = Object.values(recoveryMap);
    if (vals.length === 0) return 100;
    const sum = vals.reduce((acc, r) => acc + r.freshnessPct, 0);
    return Math.round(sum / vals.length);
  }, [recoveryMap]);

  const selectedInfo = selectedRegion ? telemetry[selectedRegion] : null;
  const selectedRecovery = selectedRegion && recoveryMap ? recoveryMap[selectedRegion] : null;
  const selectedSpec = selectedRegion
    ? ANATOMY_REGIONS.find((r) => r.id === selectedRegion) ?? null
    : null;

  const topTitle =
    effectiveMode === 'recovery'
      ? selectedSpec
        ? selectedSpec.label
        : 'Muscle recovery'
      : selectedSpec
        ? selectedSpec.label
        : `Muscle atlas · ${windowLabel}`;

  const topStatusPill = useMemo(() => {
    if (effectiveMode === 'recovery') {
      if (!selectedRecovery) {
        return `${avgFreshnessPct}% avg fresh`;
      }
      return `${selectedRecovery.freshnessPct}% fresh`;
    }
    if (!selectedInfo) {
      return formatSetCount(totalWorkingSets);
    }
    return selectedInfo.target > 0
      ? `${selectedInfo.sets}/${selectedInfo.target} sets`
      : formatSetCount(selectedInfo.sets);
  }, [effectiveMode, selectedRecovery, avgFreshnessPct, selectedInfo, totalWorkingSets]);

  const figureWidth = compact ? 128 : sideBySide ? 124 : 188;
  const figureHeight = Math.round((figureWidth * ANATOMY_VIEWBOX_HEIGHT) / ANATOMY_VIEWBOX_WIDTH);
  const radarValues = CANONICAL_MUSCLE_ORDER.map((muscle, index) => {
    const sets = muscleSets[muscle] ?? 0;
    const target = weeklyTargets[muscle];
    const recoveryPct = recoveryByMuscle[muscle].freshnessPct;
    const value =
      effectiveMode === 'recovery'
        ? recoveryPct / 100
        : Math.min(1, sets / target);
    const angle = (Math.PI * 2 * index) / CANONICAL_MUSCLE_ORDER.length - Math.PI / 2;
    return {
      muscle,
      sets,
      target,
      value,
      x: 160 + Math.cos(angle) * value * 72,
      y: 136 + Math.sin(angle) * value * 72,
      axisX: 160 + Math.cos(angle) * 72,
      axisY: 136 + Math.sin(angle) * 72,
      labelX: 160 + Math.cos(angle) * 94,
      labelY: 136 + Math.sin(angle) * 94,
      label: ({
        chest: 'Chest',
        back: 'Back',
        shoulders: 'Delts',
        quads: 'Quads',
        hamstrings: 'Hams',
        glutes: 'Glutes',
        biceps: 'Biceps',
        triceps: 'Triceps',
        calves: 'Calves',
        core: 'Core',
      } as const)[muscle],
      textAnchor: (
        Math.cos(angle) > 0.35 ? 'start' : Math.cos(angle) < -0.35 ? 'end' : 'middle'
      ) as 'start' | 'middle' | 'end',
    };
  });
  const radarPath =
    radarValues.length > 0
      ? `${radarValues.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')} Z`
      : '';

  const orderedMuscles = useMemo(() => {
    const list = [...CANONICAL_MUSCLE_ORDER];
    if (effectiveMode === 'recovery') {
      return list.sort(
        (a, b) => recoveryByMuscle[a].freshnessPct - recoveryByMuscle[b].freshnessPct
      );
    }
    return list.sort((a, b) => (muscleSets[b] ?? 0) - (muscleSets[a] ?? 0));
  }, [effectiveMode, recoveryByMuscle, muscleSets]);

  const visibleMuscles = showAllMuscles ? orderedMuscles : orderedMuscles.slice(0, 6);

  return (
    <View style={styles.atlasStack}>
      <ForgedSurface
        variant="surface1"
        radius={tokens.radius.hero}
        style={styles.forgedCard}
      >
      {/* Integrated Top Title + Status Pill + Spring Controls */}
      <View style={styles.topHeaderRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            selectedRegion ? 'Clear selected muscle focus' : 'Tap any muscle group to inspect'
          }
          onPress={() => {
            if (selectedRegion) {
              haptics.lightTick();
              setSelectedRegion(null);
            }
          }}
          style={styles.headerTitleRow}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.headlineValue,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            {topTitle}
          </Text>
          <View
            style={[
              styles.statusPillBadge,
              {
                backgroundColor: tokens.color.accent.emberTint,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.statusPillText,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {topStatusPill}
            </Text>
          </View>
        </Pressable>

        <View style={styles.headerControlsRow}>
          <View style={styles.viewSegWrap}>
            <SegmentedControl<'body' | 'radar'>
              compact
              accessibilityLabel="Anatomy view mode"
              value={atlasView}
              onChange={setAtlasView}
              options={[
                { value: 'body', label: 'Body' },
                { value: 'radar', label: 'Radar' },
              ]}
            />
          </View>
          {hasRecoveryData && (
            <View style={styles.modeSegWrap}>
              <SegmentedControl<'volume' | 'recovery'>
                compact
                accessibilityLabel="Atlas metric mode"
                value={effectiveMode}
                onChange={setAtlasMode}
                options={[
                  { value: 'volume', label: 'Vol' },
                  { value: 'recovery', label: 'Rec' },
                ]}
              />
            </View>
          )}

          {atlasView === 'radar' ? null : !sideBySide ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Switch to ${side === 'front' ? 'Back' : 'Front'} view`}
              hitSlop={FLIP_HIT_SLOP}
              onPress={() => {
                haptics.lightTick();
                const next: AnatomySide = side === 'front' ? 'back' : 'front';
                setSide(next);
                if (selectedSpec && selectedSpec.side !== next) {
                  setSelectedRegion(null);
                }
              }}
              style={({ pressed }) => [
                styles.flipBtn,
                {
                  backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: tokens.color.border.hairline,
                },
              ]}
            >
              <Text
                style={[
                  styles.flipBtnText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                {side === 'front' ? 'Front ⇄' : 'Back ⇄'}
              </Text>
            </Pressable>
          ) : selectedRegion ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset selected muscle"
              hitSlop={FLIP_HIT_SLOP}
              onPress={() => {
                haptics.lightTick();
                setSelectedRegion(null);
              }}
              style={({ pressed }) => [
                styles.flipBtn,
                {
                  backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                  borderRadius: tokens.radius.sm,
                  borderWidth: 1,
                  borderColor: tokens.color.border.hairline,
                },
              ]}
            >
              <Text
                style={[
                  styles.flipBtnText,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Reset
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Recessed Diagram Well (swipe horizontally to toggle Body <-> Radar) */}
      <GestureDetector gesture={atlasViewSwipeGesture}>
        <View
          style={[
            styles.diagramBed,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.card,
              borderWidth: 1,
              borderColor: tokens.color.border.hairline,
            },
          ]}
        >
        {atlasView === 'radar' ? (
          <Svg
            width="100%"
            height={284}
            viewBox="-18 -12 356 296"
            accessibilityLabel={`Ten-muscle ${effectiveMode} radar`}
          >
            {[18, 36, 54, 72].map((radius) => (
              <SvgCircle
                key={`ring-${radius}`}
                cx={160}
                cy={136}
                r={radius}
                fill="none"
                stroke={tokens.color.chart.gridLine}
                strokeWidth={1}
              />
            ))}
            {radarValues.map((point) => (
              <SvgLine
                key={`axis-${point.muscle}`}
                x1={160}
                y1={136}
                x2={point.axisX}
                y2={point.axisY}
                stroke={tokens.color.chart.gridLine}
                strokeWidth={1}
              />
            ))}
            <SvgPath
              d={radarPath}
              fill={tokens.color.accent.emberTint}
              stroke={tokens.color.accent.ember}
              strokeWidth={2}
              strokeLinejoin="round"
            />
            {radarValues.map((point) => (
              <React.Fragment key={`label-${point.muscle}`}>
                <SvgCircle
                  cx={point.x}
                  cy={point.y}
                  r={3}
                  fill={tokens.color.accent.ember}
                />
                <SvgText
                  x={point.labelX}
                  y={point.labelY}
                  fill={tokens.color.text.secondary}
                  fontSize={11}
                  fontWeight="600"
                  textAnchor={point.textAnchor}
                  alignmentBaseline="middle"
                >
                  {point.label}
                </SvgText>
              </React.Fragment>
            ))}
          </Svg>
        ) : sideBySide ? (
          <View style={styles.dualRow}>
            <View style={styles.dualCol}>
              <Text
                style={[
                  styles.sideCaption,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                FRONT
              </Text>
              <AnatomyFigure
                side="front"
                width={figureWidth}
                height={figureHeight}
                mode={effectiveMode}
                telemetry={telemetry}
                recoveryMap={recoveryMap}
                selectedRegion={selectedRegion}
                onSelectRegion={setSelectedRegion}
              />
            </View>
            <View style={styles.dualCol}>
              <Text
                style={[
                  styles.sideCaption,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                BACK
              </Text>
              <AnatomyFigure
                side="back"
                width={figureWidth}
                height={figureHeight}
                mode={effectiveMode}
                telemetry={telemetry}
                recoveryMap={recoveryMap}
                selectedRegion={selectedRegion}
                onSelectRegion={setSelectedRegion}
              />
            </View>
          </View>
        ) : (
          <AnatomyFigure
            side={side}
            width={figureWidth}
            height={figureHeight}
            mode={effectiveMode}
            telemetry={telemetry}
            recoveryMap={recoveryMap}
            selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion}
          />
        )}
        </View>
      </GestureDetector>

      {/* Bottom Legend Bar (5-Step Volume Heat OR 3-State Recovery) */}
      {effectiveMode === 'recovery' ? (
        <View
          style={styles.recoveryLegendRow}
          accessibilityLabel="Muscle recovery legend: Fresh, Recovering, Fatigued"
        >
          {(
            [
              { label: 'Fresh', color: tokens.color.recovery.freshFill, textColor: tokens.color.recovery.freshText },
              { label: 'Recovering', color: tokens.color.recovery.recoveringFill, textColor: tokens.color.recovery.recoveringText },
              { label: 'Fatigued', color: tokens.color.recovery.fatiguedFill, textColor: tokens.color.recovery.fatiguedText },
            ] as const
          ).map((item) => (
            <View key={item.label} style={styles.recoveryLegendItem}>
              <View style={[styles.recoverySwatch, { backgroundColor: item.color }]} />
              <Text
                style={[
                  styles.legendLabel,
                  {
                    color: item.textColor,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View
          style={styles.legendRow}
          accessibilityLabel="Muscle volume intensity legend from 0 percent to 100 percent"
        >
          <Text
            style={[
              styles.legendLabel,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          >
            0%
          </Text>
          <View style={styles.scaleTrack}>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <View
                key={lvl}
                style={[
                  styles.scaleSegment,
                  {
                    backgroundColor: getAnatomyHeatColor(lvl, tokens),
                  },
                ]}
              />
            ))}
          </View>
          <Text
            style={[
              styles.legendLabel,
              {
                color: tokens.color.accent.ember,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            100%
          </Text>
        </View>
      )}

      {/* Selected-Muscle Inspector Strip */}
      <View
        style={[
          styles.inspectorStrip,
          {
            backgroundColor: tokens.color.bg.well,
            borderRadius: tokens.radius.md,
          },
        ]}
      >
        {selectedSpec && (selectedInfo || selectedRecovery) ? (
          <>
            <View style={styles.inspectorTopRow}>
              <Text
                style={[
                  styles.inspectorName,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {selectedSpec.label}
              </Text>
              <Text
                style={[
                  styles.inspectorMeta,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                {effectiveMode === 'recovery' && selectedRecovery
                  ? `${selectedRecovery.freshnessPct}% fresh · ${formatRecoveryHours(selectedRecovery.hoursRemaining)}`
                  : selectedInfo
                    ? `${selectedInfo.sets}${selectedInfo.target > 0 ? ` / ${selectedInfo.target}` : ''} sets`
                    : ''}
              </Text>
            </View>
            <View style={[styles.muscleProgressTrack, { backgroundColor: tokens.color.bg.surface2 }]}>
              <View
                style={[
                  styles.muscleProgressFill,
                  {
                    width: `${
                      effectiveMode === 'recovery' && selectedRecovery
                        ? selectedRecovery.freshnessPct
                        : selectedInfo && selectedInfo.target > 0
                          ? Math.min(100, Math.round((selectedInfo.sets / selectedInfo.target) * 100))
                          : 0
                    }%`,
                    backgroundColor:
                      effectiveMode === 'recovery' && selectedRecovery
                        ? getRecoveryFillColor(selectedRecovery.status, tokens)
                        : tokens.color.accent.ember,
                  },
                ]}
              />
            </View>
          </>
        ) : (
          <Text
            style={[
              styles.inspectorHint,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          >
            Tap any muscle zone above to inspect sets vs MAV and recovery time
          </Text>
        )}
      </View>
      </ForgedSurface>

      {/* Separate Muscle Breakdown Card (top 6 active muscles + expand toggle) */}
      <View
        style={[
          styles.breakdownCard,
          {
            backgroundColor: tokens.color.bg.surface1,
            borderColor: tokens.color.border.hairline,
            borderRadius: tokens.radius.card,
          },
        ]}
      >
        <View style={styles.breakdownHeader}>
          <Text
            style={[
              styles.kickerText,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            {effectiveMode === 'recovery' ? 'Muscle recovery' : 'Muscle breakdown'}
          </Text>
          <Text
            style={[
              styles.breakdownMeta,
              {
                color: tokens.color.text.muted,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          >
            {showAllMuscles
              ? `${orderedMuscles.length} groups`
              : `Top ${visibleMuscles.length} of ${orderedMuscles.length}`}
          </Text>
        </View>

        <View style={styles.muscleProgressGrid}>
          {visibleMuscles.map((muscle) => {
            const sets = muscleSets[muscle] ?? 0;
            const target = weeklyTargets[muscle];
            const recovery = recoveryByMuscle[muscle];
            const progress =
              effectiveMode === 'recovery'
                ? recovery.freshnessPct
                : Math.min(100, Math.round((sets / target) * 100));
            const summary =
              effectiveMode === 'recovery'
                ? recovery.hoursRemaining > 0
                  ? `${recovery.freshnessPct}% (~${recovery.hoursRemaining}h)`
                  : `${recovery.freshnessPct}% (ready)`
                : `${sets}/${target}`;
            const fillColor =
              effectiveMode === 'recovery'
                ? getRecoveryFillColor(recovery.status, tokens)
                : tokens.color.accent.ember;
            return (
              <View key={`progress-${muscle}`} style={styles.muscleProgressItem}>
                <View style={styles.muscleProgressLabelRow}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.muscleProgressName,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.body,
                      },
                    ]}
                  >
                    {formatMuscleLabel(muscle)}
                  </Text>
                  <Text
                    style={[
                      styles.muscleProgressCount,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.body,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {summary}
                  </Text>
                </View>
                <View style={[styles.muscleProgressTrack, { backgroundColor: tokens.color.bg.surface2 }]}>
                  <View
                    style={[
                      styles.muscleProgressFill,
                      {
                        width: `${progress}%`,
                        backgroundColor: fillColor,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showAllMuscles ? 'Show top 6 muscles' : `Show all ${orderedMuscles.length} muscles`
          }
          onPress={() => {
            haptics.lightTick();
            setShowAllMuscles((prev) => !prev);
          }}
          style={[
            styles.expandToggleBtn,
            { borderTopColor: tokens.color.border.hairline },
          ]}
        >
          <Text
            style={[
              styles.expandToggleText,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            {showAllMuscles ? 'Show fewer muscles' : `Show all ${orderedMuscles.length} muscles`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewFigures: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    width: '100%',
  },
  previewFigure: {
    alignItems: 'center',
    gap: 1,
  },
  atlasStack: {
    gap: 14,
  },
  forgedCard: {
    padding: 16,
    gap: 14,
  },
  breakdownCard: {
    padding: 16,
    borderWidth: 1,
    gap: 12,
  },
  breakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  breakdownMeta: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  expandToggleBtn: {
    minHeight: 44,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandToggleText: {
    fontSize: 11.5,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  topHeaderRow: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusPillBadge: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  statusPillText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  viewSegWrap: {
    flex: 1,
    minWidth: 126,
  },
  modeSegWrap: {
    minWidth: 104,
  },
  kickerText: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  headlineValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  inspectorStrip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  inspectorTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inspectorName: {
    fontSize: 13.5,
    includeFontPadding: false,
  },
  inspectorMeta: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  inspectorHint: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    includeFontPadding: false,
  },
  flipBtn: {
    height: 36,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipBtnText: {
    fontSize: 12.5,
    includeFontPadding: false,
  },
  diagramBed: {
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    gap: 8,
  },
  dualCol: {
    alignItems: 'center',
    gap: 6,
  },
  sideCaption: {
    fontSize: 10,
    letterSpacing: 1.0,
    includeFontPadding: false,
  },
  figureTouchable: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 2,
  },
  legendLabel: {
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  scaleTrack: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  scaleSegment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  headerControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    flexWrap: 'wrap',
  },
  muscleProgressGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    columnGap: 12,
  },
  muscleProgressItem: {
    width: '47%',
    gap: 5,
  },
  muscleProgressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  muscleProgressName: {
    flex: 1,
    fontSize: 11,
  },
  muscleProgressCount: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  muscleProgressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  muscleProgressFill: {
    height: '100%',
    borderRadius: 2,
  },
  modePill: {
    flexDirection: 'row',
    padding: 3,
    gap: 2,
  },
  modePillBtn: {
    height: 30,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillText: {
    fontSize: 11,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  recoveryLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 4,
  },
  recoveryLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recoverySwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
});
