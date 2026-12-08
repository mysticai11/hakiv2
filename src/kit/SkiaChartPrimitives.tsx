import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { isSkiaGpuAvailable } from '../graphics/skiaGuard';
import { AnimatedProgressBar, spring, stagger } from '../motion';
import { triggerWorkletHaptic } from '../native/haptics';
import { useTheme } from '../theme';

interface SkiaSvgPath {
  readonly isInterpolatable?: (other: SkiaSvgPath) => boolean;
}

interface SkiaChartModule {
  readonly Canvas: React.ComponentType<{
    style?: ViewStyle;
    pointerEvents?: 'none';
    children?: React.ReactNode;
  }>;
  readonly Path: React.ComponentType<{
    path: unknown;
    color?: string;
    style?: 'stroke' | 'fill';
    strokeWidth?: number;
    start?: number;
    end?: number;
    strokeCap?: 'round' | 'butt' | 'square';
    strokeJoin?: 'round' | 'miter' | 'bevel';
    opacity?: number;
  }>;
  readonly Circle: React.ComponentType<{
    cx: number;
    cy: number;
    r: number;
    color?: string;
  }>;
  readonly Line: React.ComponentType<{
    p1: { readonly x: number; readonly y: number };
    p2: { readonly x: number; readonly y: number };
    color?: string;
    strokeWidth?: number;
  }>;
  readonly Skia: {
    readonly Path: {
      readonly MakeFromSVGString: (d: string) => SkiaSvgPath | null;
    };
  };
  readonly interpolatePaths: (value: number, input: number[], output: readonly SkiaSvgPath[]) => unknown;
}

let cachedSkiaCharts: SkiaChartModule | null | undefined;
function getSkiaChartDeps(): SkiaChartModule | null {
  if (cachedSkiaCharts !== undefined) return cachedSkiaCharts;
  if (!isSkiaGpuAvailable()) {
    cachedSkiaCharts = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-skia') as Partial<SkiaChartModule>;
    if (
      mod.Canvas &&
      mod.Path &&
      mod.Circle &&
      mod.Line &&
      mod.Skia?.Path?.MakeFromSVGString &&
      mod.interpolatePaths
    ) {
      cachedSkiaCharts = mod as SkiaChartModule;
      return cachedSkiaCharts;
    }
  } catch {
    cachedSkiaCharts = null;
  }
  cachedSkiaCharts = null;
  return null;
}

export interface ChartPoint {
  readonly label: string;
  readonly value: number;
  readonly displayValue: string;
  readonly isHighlight?: boolean;
}

export interface ChartLowDataStateProps {
  readonly title: string;
  readonly message: string;
  readonly currentCount: number;
  readonly requiredCount: number;
}

/**
 * Calm low-data placeholder shown before charts have enough history (`AGENTS.md` §3).
 */
export function ChartLowDataState({
  title,
  message,
  currentCount,
  requiredCount,
}: ChartLowDataStateProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${message}`}
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
      ]}
    >
      <Text
        style={{
          color: palette.inkPrimary,
          fontFamily: fonts.sansSemiBold,
          fontSize: typeScale.rowTitle.fontSize,
        }}
      >
        {title}
      </Text>
      <Text
        style={{
          color: palette.inkSecondary,
          fontFamily: fonts.sansRegular,
          fontSize: typeScale.body.fontSize,
          marginTop: spacing.xs,
        }}
      >
        {message}
      </Text>
      <Text
        style={[
          styles.tabnum,
          {
            color: palette.inkTertiary,
            fontFamily: fonts.monoRegular,
            fontSize: typeScale.monoMicro.fontSize,
            marginTop: spacing.sm,
          },
        ]}
      >
        {`${currentCount} of ${requiredCount} logged entries ready`}
      </Text>
    </View>
  );
}

export interface LineCurveChartProps {
  readonly headline: string;
  readonly points: readonly ChartPoint[];
  readonly referenceValue?: number | null;
  readonly referenceLabel?: string;
  readonly unitLabel: string;
  readonly accessibilitySummary: string;
}

function SkiaLineLayer({
  deps,
  width,
  height,
  lineD,
  areaD,
  lineColor,
  areaColor,
  reducedMotion,
}: {
  readonly deps: SkiaChartModule;
  readonly width: number;
  readonly height: number;
  readonly lineD: string;
  readonly areaD: string;
  readonly lineColor: string;
  readonly areaColor: string;
  readonly reducedMotion: boolean;
}): React.JSX.Element | null {
  const reveal = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      reveal.value = 1;
      return;
    }
    reveal.value = 0;
    reveal.value = withSpring(1, spring.progress);
  }, [lineD, reducedMotion, reveal]);

  const skLine = useMemo(() => deps.Skia.Path.MakeFromSVGString(lineD), [deps, lineD]);
  const skArea = useMemo(
    () => (areaD ? deps.Skia.Path.MakeFromSVGString(areaD) : null),
    [deps, areaD]
  );

  if (!skLine) return null;
  const { Canvas, Path: SkPathNode } = deps;

  return (
    <Canvas style={{ position: 'absolute', top: 0, start: 0, width, height }} pointerEvents="none">
      {skArea ? <SkPathNode path={skArea} color={areaColor} style="fill" opacity={0.45} /> : null}
      <SkPathNode
        path={skLine}
        color={lineColor}
        style="stroke"
        strokeWidth={2.5}
        strokeCap="round"
        strokeJoin="round"
        start={0}
        end={reveal as unknown as number}
      />
    </Canvas>
  );
}

/**
 * Interactive annotated line + shaded area chart with Reanimated draw reveal, touch scrub crosshair,
 * live `triggerWorkletHaptic('selection')`, dashed baseline reference, and fixed-height scrub strip.
 */
export function LineCurveChart({
  headline,
  points,
  referenceValue,
  referenceLabel,
  unitLabel,
  accessibilitySummary,
}: LineCurveChartProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const [chartWidth, setChartWidth] = useState(296);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const lastScrubShared = useSharedValue(-1);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 120) setChartWidth(w);
  };

  const plotHeight = 146;
  const padX = 22;
  const padTop = 24;
  const padBot = 26;

  const geometry = useMemo(() => {
    if (points.length === 0) return null;
    const allVals = points.map((p) => p.value);
    if (referenceValue !== null && referenceValue !== undefined && Number.isFinite(referenceValue)) {
      allVals.push(referenceValue);
    }
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const span = Math.max(1, maxVal - minVal);
    const innerW = Math.max(40, chartWidth - padX * 2);
    const innerH = plotHeight - padTop - padBot;

    const coords = points.map((pt, i) => {
      const x =
        points.length === 1 ? padX + innerW * 0.5 : padX + (i / (points.length - 1)) * innerW;
      const y = padTop + (1 - (pt.value - minVal) / span) * innerH;
      return { x, y, pt };
    });

    const lineD = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaD =
      coords.length >= 2
        ? `${lineD} L ${coords[coords.length - 1]!.x} ${plotHeight - padBot} L ${coords[0]!.x} ${plotHeight - padBot} Z`
        : '';
    const refY =
      referenceValue !== null && referenceValue !== undefined && Number.isFinite(referenceValue)
        ? padTop + (1 - (referenceValue - minVal) / span) * innerH
        : null;

    return { coords, lineD, areaD, refY, innerW };
  }, [points, referenceValue, chartWidth]);

  const updateScrubFromWorklet = useCallback((idx: number | null) => {
    setScrubIndex(idx);
  }, []);

  const panGesture = useMemo(() => {
    const count = points.length;
    const innerW = Math.max(40, chartWidth - padX * 2);
    return Gesture.Pan()
      .enabled(count >= 2)
      .activeOffsetX([-6, 6])
      .failOffsetY([-12, 12])
      .onUpdate((e) => {
        if (e.x < 16 || e.x > chartWidth - 16) {
          return;
        }
        const t = Math.max(0, Math.min(1, (e.x - padX) / innerW));
        const nearest = Math.round(t * (count - 1));
        if (nearest !== lastScrubShared.value) {
          lastScrubShared.value = nearest;
          triggerWorkletHaptic('selection');
          scheduleOnRN(updateScrubFromWorklet, nearest);
        }
      })
      .onFinalize(() => {
        lastScrubShared.value = -1;
        scheduleOnRN(updateScrubFromWorklet, null);
      });
  }, [points.length, chartWidth, lastScrubShared, updateScrubFromWorklet]);

  const skiaDeps = getSkiaChartDeps();
  const scrubbedCoord =
    scrubIndex !== null && geometry ? geometry.coords[scrubIndex] ?? null : null;

  return (
    <Animated.View
      entering={
        reducedMotion
          ? undefined
          : FadeInDown.springify()
              .damping(spring.screen.damping)
              .stiffness(spring.screen.stiffness)
              .mass(spring.screen.mass)
      }
      accessible
      accessibilityLabel={accessibilitySummary}
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
      ]}
    >
      <View style={styles.headlineRow}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: palette.sage,
            fontFamily: fonts.sansMedium,
            fontSize: typeScale.meta.fontSize,
          }}
        >
          {headline}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.tabnum,
            {
              color: scrubbedCoord ? palette.accent : palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
              minHeight: 18,
            },
          ]}
        >
          {scrubbedCoord ? `${scrubbedCoord.pt.label}  ${scrubbedCoord.pt.displayValue} ${unitLabel}` : ''}
        </Text>
      </View>

      <GestureDetector gesture={panGesture}>
        <View
          onLayout={handleLayout}
          style={{ marginTop: spacing.xs, marginHorizontal: spacing.sm, position: 'relative' }}
        >
          {geometry ? (
            <>
              <Svg width={chartWidth} height={plotHeight}>
                <Defs>
                  <LinearGradient id="lineCurveArea" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={palette.accent} stopOpacity="0.22" />
                    <Stop offset="1" stopColor={palette.accent} stopOpacity="0" />
                  </LinearGradient>
                </Defs>
                <Line
                  x1={padX}
                  y1={plotHeight - padBot}
                  x2={chartWidth - padX}
                  y2={plotHeight - padBot}
                  stroke={palette.hairline}
                  strokeWidth={1}
                />
                {geometry.refY !== null ? (
                  <>
                    <Line
                      x1={padX}
                      y1={geometry.refY}
                      x2={chartWidth - padX}
                      y2={geometry.refY}
                      stroke={palette.hairlineStrong}
                      strokeDasharray="5 4"
                      strokeWidth={1}
                    />
                    {referenceLabel ? (
                      <SvgText
                        x={padX + 2}
                        y={Math.max(12, geometry.refY - 6)}
                        fill={palette.inkTertiary}
                        fontSize={10}
                        fontFamily={fonts.monoRegular}
                      >
                        {referenceLabel}
                      </SvgText>
                    ) : null}
                  </>
                ) : null}
                {!skiaDeps && geometry.areaD ? (
                  <Path d={geometry.areaD} fill="url(#lineCurveArea)" />
                ) : null}
                {!skiaDeps && geometry.coords.length >= 2 ? (
                  <Path d={geometry.lineD} stroke={palette.accent} strokeWidth={2.5} fill="none" />
                ) : null}
                {scrubbedCoord ? (
                  <Line
                    x1={scrubbedCoord.x}
                    y1={padTop - 4}
                    x2={scrubbedCoord.x}
                    y2={plotHeight - padBot}
                    stroke={palette.accent}
                    strokeDasharray="3 3"
                    strokeWidth={1.2}
                  />
                ) : null}
                {geometry.coords.map((c, idx) => {
                  const isLast = idx === geometry.coords.length - 1;
                  const isActive = idx === scrubIndex;
                  return (
                    <Circle
                      key={`${c.pt.label}-${idx}`}
                      cx={c.x}
                      cy={c.y}
                      r={isActive ? 6 : isLast ? 5 : 3.5}
                      fill={isLast ? palette.sage : palette.accent}
                    />
                  );
                })}
                {geometry.coords.length >= 1 ? (
                  <SvgText
                    x={geometry.coords[0]!.x}
                    y={Math.max(12, geometry.coords[0]!.y - 10)}
                    fill={palette.inkSecondary}
                    fontSize={10}
                    textAnchor="middle"
                    fontFamily={fonts.monoMedium}
                  >
                    {geometry.coords[0]!.pt.displayValue}
                  </SvgText>
                ) : null}
                {geometry.coords.length >= 2 ? (
                  <SvgText
                    x={geometry.coords[geometry.coords.length - 1]!.x - 6}
                    y={Math.max(12, geometry.coords[geometry.coords.length - 1]!.y - 10)}
                    fill={palette.sage}
                    fontSize={11}
                    textAnchor="end"
                    fontFamily={fonts.monoMedium}
                  >
                    {`${geometry.coords[geometry.coords.length - 1]!.pt.displayValue} ${unitLabel}`}
                  </SvgText>
                ) : null}
                {geometry.coords.length >= 1 ? (
                  <SvgText
                    x={padX}
                    y={plotHeight - 6}
                    fill={palette.inkTertiary}
                    fontSize={10}
                    fontFamily={fonts.monoRegular}
                  >
                    {geometry.coords[0]!.pt.label}
                  </SvgText>
                ) : null}
                {geometry.coords.length >= 2 ? (
                  <SvgText
                    x={chartWidth - padX}
                    y={plotHeight - 6}
                    fill={palette.inkTertiary}
                    fontSize={10}
                    textAnchor="end"
                    fontFamily={fonts.monoRegular}
                  >
                    {geometry.coords[geometry.coords.length - 1]!.pt.label}
                  </SvgText>
                ) : null}
              </Svg>
              {skiaDeps && geometry.coords.length >= 2 ? (
                <SkiaLineLayer
                  deps={skiaDeps}
                  width={chartWidth}
                  height={plotHeight}
                  lineD={geometry.lineD}
                  areaD={geometry.areaD}
                  lineColor={palette.accent}
                  areaColor={palette.accentSoft}
                  reducedMotion={reducedMotion}
                />
              ) : null}
            </>
          ) : null}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export interface SplitRadarAxis {
  readonly label: string;
  /** 0..1.5 normalized score where ~1.0 is target balance. */
  readonly score: number;
  readonly isLow: boolean;
}

export interface SplitRadarChartProps {
  readonly axes: readonly SplitRadarAxis[];
  readonly accessibilitySummary: string;
}

function SkiaRadarMorphLayer({
  deps,
  size,
  pathD,
  strokeColor,
  fillColor,
  reducedMotion,
}: {
  readonly deps: SkiaChartModule;
  readonly size: number;
  readonly pathD: string;
  readonly strokeColor: string;
  readonly fillColor: string;
  readonly reducedMotion: boolean;
}): React.JSX.Element | null {
  const [morphPair, setMorphPair] = useState<{ readonly prev: string; readonly next: string }>(() => ({
    prev: pathD,
    next: pathD,
  }));
  const morphProgress = useSharedValue(1);

  useEffect(() => {
    setMorphPair((curr) => (curr.next === pathD ? curr : { prev: curr.next, next: pathD }));
    if (reducedMotion) {
      morphProgress.value = 1;
      return;
    }
    morphProgress.value = 0;
    morphProgress.value = withSpring(1, spring.glide);
  }, [pathD, morphProgress, reducedMotion]);

  const { Canvas, Path: SkPathNode, Skia, interpolatePaths } = deps;
  const prevSkPath = useMemo(() => Skia.Path.MakeFromSVGString(morphPair.prev), [Skia, morphPair.prev]);
  const nextSkPath = useMemo(() => Skia.Path.MakeFromSVGString(morphPair.next), [Skia, morphPair.next]);

  const morphedPath = useDerivedValue(() => {
    if (!prevSkPath || !nextSkPath) return nextSkPath;
    if (
      typeof prevSkPath.isInterpolatable === 'function' &&
      !prevSkPath.isInterpolatable(nextSkPath)
    ) {
      return nextSkPath;
    }
    return interpolatePaths(morphProgress.value, [0, 1], [prevSkPath, nextSkPath]);
  }, [interpolatePaths, prevSkPath, nextSkPath, morphProgress]);

  if (!nextSkPath) return null;

  return (
    <Canvas style={{ position: 'absolute', top: 0, start: 0, width: size, height: size }} pointerEvents="none">
      <SkPathNode path={morphedPath} color={fillColor} style="fill" opacity={0.5} />
      <SkPathNode
        path={morphedPath}
        color={strokeColor}
        style="stroke"
        strokeWidth={2}
        strokeJoin="round"
      />
    </Canvas>
  );
}

/**
 * 12-axis Weekly Balance Radar with smooth Skia `interpolatePaths` morphing,
 * dashed balanced-target ring, and accessible legend.
 */
export function SplitRadarChart({
  axes,
  accessibilitySummary,
}: SplitRadarChartProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const size = 276;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const targetRatio = 0.72;

  const polygonPoints = useMemo(() => {
    const count = Math.max(3, axes.length);
    return axes.map((axis, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / count;
      const clamped = Math.min(1.15, Math.max(0.1, axis.score)) / 1.15;
      const px = cx + Math.cos(ang) * maxR * clamped;
      const py = cy + Math.sin(ang) * maxR * clamped;
      const tx = cx + Math.cos(ang) * (maxR + 24);
      const ty = cy + Math.sin(ang) * (maxR + 18);
      return { axis, px, py, tx, ty, ang };
    });
  }, [axes, cx, cy]);

  const shapePointsAttr = polygonPoints.map((p) => `${p.px},${p.py}`).join(' ');
  const shapePathD =
    polygonPoints.length >= 3
      ? `${polygonPoints.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.px} ${p.py}`).join(' ')} Z`
      : '';
  const targetPointsAttr = polygonPoints
    .map((p) => `${cx + Math.cos(p.ang) * maxR * targetRatio},${cy + Math.sin(p.ang) * maxR * targetRatio}`)
    .join(' ');
  const skiaDeps = getSkiaChartDeps();

  return (
    <View
      accessible
      accessibilityLabel={accessibilitySummary}
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.lg,
          alignItems: 'center',
        },
      ]}
    >
      <View style={{ width: size, height: size, position: 'relative' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {[0.33, 0.66, 1].map((ring) => (
            <Polygon
              key={ring}
              points={polygonPoints
                .map((p) => `${cx + Math.cos(p.ang) * maxR * ring},${cy + Math.sin(p.ang) * maxR * ring}`)
                .join(' ')}
              stroke={ring === 1 ? palette.hairlineStrong : palette.hairline}
              strokeWidth={1}
              fill="none"
            />
          ))}
          <Polygon
            points={targetPointsAttr}
            stroke={palette.inkTertiary}
            strokeDasharray="4 4"
            strokeWidth={1.2}
            fill="none"
          />
          {polygonPoints.map((p) => (
            <Line
              key={`spoke-${p.axis.label}`}
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(p.ang) * maxR}
              y2={cy + Math.sin(p.ang) * maxR}
              stroke={palette.hairline}
              strokeWidth={1}
            />
          ))}
          {!skiaDeps && shapePointsAttr ? (
            <Polygon
              points={shapePointsAttr}
              fill={palette.accentSoft}
              stroke={palette.accent}
              strokeWidth={2}
            />
          ) : null}
          {polygonPoints.map((p) => (
            <Circle
              key={`node-${p.axis.label}`}
              cx={p.px}
              cy={p.py}
              r={3.2}
              fill={p.axis.isLow ? palette.accent : palette.sage}
            />
          ))}
          {polygonPoints.map((p) => (
            <SvgText
              key={`lbl-${p.axis.label}`}
              x={p.tx}
              y={p.ty + 3}
              fontSize={9.5}
              textAnchor="middle"
              fill={p.axis.isLow ? palette.accent : palette.inkSecondary}
              fontFamily={p.axis.isLow ? fonts.sansSemiBold : fonts.sansRegular}
            >
              {p.axis.label}
            </SvgText>
          ))}
        </Svg>
        {skiaDeps && shapePathD ? (
          <SkiaRadarMorphLayer
            deps={skiaDeps}
            size={size}
            pathD={shapePathD}
            strokeColor={palette.accent}
            fillColor={palette.accentSoft}
            reducedMotion={reducedMotion}
          />
        ) : null}
      </View>

      <View
        style={[
          styles.legendRow,
          { borderTopColor: palette.hairline, marginTop: spacing.xs, paddingTop: spacing.sm, gap: spacing.md },
        ]}
      >
        <View style={[styles.legendItem, { gap: spacing.xxs }]}>
          <View style={[styles.dot, { backgroundColor: palette.sage }]} />
          <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.monoMicro.fontSize }}>
            On target
          </Text>
        </View>
        <View style={[styles.legendItem, { gap: spacing.xxs }]}>
          <View style={[styles.dot, { backgroundColor: palette.accent }]} />
          <Text style={{ color: palette.accent, fontFamily: fonts.sansMedium, fontSize: typeScale.monoMicro.fontSize }}>
            Needs sets
          </Text>
        </View>
        <View style={[styles.legendItem, { gap: spacing.xxs }]}>
          <View style={[styles.dashSample, { borderColor: palette.inkTertiary }]} />
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.sansRegular, fontSize: typeScale.monoMicro.fontSize }}>
            Target balance
          </Text>
        </View>
      </View>
    </View>
  );
}

export interface WeightConeSample {
  readonly label: string;
  readonly rawValue: number;
  readonly trendValue: number;
  readonly coneLow: number;
  readonly coneHigh: number;
  readonly displayTrend: string;
}

export interface WeightConeChartProps {
  readonly headline: string;
  readonly samples: readonly WeightConeSample[];
  readonly goalValue?: number | null;
  readonly goalLabel?: string;
  readonly unitLabel: string;
  readonly accessibilitySummary: string;
}

/**
 * 12-week bodyweight smoothed EWMA trend + uncertainty wedge cone + goal hairline,
 * upgraded with interactive touch-scrub crosshair, live worklet haptic detents, and Skia draw reveal.
 */
export function WeightConeChart({
  headline,
  samples,
  goalValue,
  goalLabel,
  unitLabel,
  accessibilitySummary,
}: WeightConeChartProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const [chartWidth, setChartWidth] = useState(296);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const lastScrubShared = useSharedValue(-1);

  const plotHeight = 156;
  const padX = 22;
  const padTop = 24;
  const padBot = 26;

  const updateScrubFromWorklet = useCallback((idx: number | null) => {
    setScrubIndex(idx);
  }, []);

  const panGesture = useMemo(() => {
    const count = samples.length;
    const innerW = Math.max(40, chartWidth - padX * 2);
    return Gesture.Pan()
      .enabled(count >= 3)
      .activeOffsetX([-6, 6])
      .failOffsetY([-12, 12])
      .onUpdate((e) => {
        if (e.x < 16 || e.x > chartWidth - 16) return;
        const t = Math.max(0, Math.min(1, (e.x - padX) / innerW));
        const nearest = Math.round(t * (count - 1));
        if (nearest !== lastScrubShared.value) {
          lastScrubShared.value = nearest;
          triggerWorkletHaptic('selection');
          scheduleOnRN(updateScrubFromWorklet, nearest);
        }
      })
      .onFinalize(() => {
        lastScrubShared.value = -1;
        scheduleOnRN(updateScrubFromWorklet, null);
      });
  }, [samples.length, chartWidth, lastScrubShared, updateScrubFromWorklet]);

  if (samples.length < 3) {
    return (
      <ChartLowDataState
        title="Smoothed Weight Trend"
        message="Log at least 3 weigh-ins to reveal your smoothed trend and outlook cone."
        currentCount={samples.length}
        requiredCount={3}
      />
    );
  }

  const allVals = samples.flatMap((s) => [s.rawValue, s.trendValue, s.coneLow, s.coneHigh]);
  if (goalValue !== null && goalValue !== undefined && Number.isFinite(goalValue)) {
    allVals.push(goalValue);
  }
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const span = Math.max(0.5, maxVal - minVal);
  const innerW = Math.max(40, chartWidth - padX * 2);
  const innerH = plotHeight - padTop - padBot;

  const toX = (i: number) => padX + (i / Math.max(1, samples.length - 1)) * innerW;
  const toY = (v: number) => padTop + (1 - (v - minVal) / span) * innerH;

  const trendD = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(s.trendValue)}`)
    .join(' ');

  const upperCone = samples.map((s, i) => `${toX(i)},${toY(s.coneHigh)}`);
  const lowerCone = [...samples]
    .reverse()
    .map((s, i) => `${toX(samples.length - 1 - i)},${toY(s.coneLow)}`);
  const conePointsAttr = [...upperCone, ...lowerCone].join(' ');

  const goalY =
    goalValue !== null && goalValue !== undefined && Number.isFinite(goalValue)
      ? toY(goalValue)
      : null;

  const last = samples[samples.length - 1]!;
  const scrubbedSample = scrubIndex !== null ? samples[scrubIndex] ?? null : null;
  const skiaDeps = getSkiaChartDeps();

  return (
    <Animated.View
      entering={
        reducedMotion
          ? undefined
          : FadeInDown.springify()
              .damping(spring.screen.damping)
              .stiffness(spring.screen.stiffness)
              .mass(spring.screen.mass)
      }
      onLayout={(e) => {
        if (e.nativeEvent.layout.width > 120) setChartWidth(e.nativeEvent.layout.width);
      }}
      accessible
      accessibilityLabel={accessibilitySummary}
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
      ]}
    >
      <View style={[styles.headlineRow, { marginBottom: spacing.xs }]}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            color: palette.sage,
            fontFamily: fonts.sansMedium,
            fontSize: typeScale.meta.fontSize,
          }}
        >
          {headline}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.tabnum,
            {
              color: scrubbedSample ? palette.accent : palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
              minHeight: 18,
            },
          ]}
        >
          {scrubbedSample
            ? `${scrubbedSample.label}  ${scrubbedSample.displayTrend} ${unitLabel}`
            : ''}
        </Text>
      </View>

      <GestureDetector gesture={panGesture}>
        <View style={{ position: 'relative' }}>
          <Svg width={chartWidth} height={plotHeight}>
            <Polygon points={conePointsAttr} fill={palette.accentSoft} />
            {goalY !== null ? (
              <>
                <Line
                  x1={padX}
                  y1={goalY}
                  x2={chartWidth - padX}
                  y2={goalY}
                  stroke={palette.sage}
                  strokeDasharray="5 4"
                  strokeWidth={1.2}
                />
                {goalLabel ? (
                  <SvgText
                    x={padX + 2}
                    y={Math.max(12, goalY - 6)}
                    fill={palette.sage}
                    fontSize={10}
                    fontFamily={fonts.monoRegular}
                  >
                    {goalLabel}
                  </SvgText>
                ) : null}
              </>
            ) : null}
            {!skiaDeps ? (
              <Path d={trendD} stroke={palette.accent} strokeWidth={2.5} fill="none" />
            ) : null}
            {scrubIndex !== null && scrubbedSample ? (
              <Line
                x1={toX(scrubIndex)}
                y1={padTop - 4}
                x2={toX(scrubIndex)}
                y2={plotHeight - padBot}
                stroke={palette.accent}
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
            ) : null}
            {samples.map((s, idx) => {
              const isScrubbed = idx === scrubIndex;
              return (
                <Circle
                  key={`wt-${s.label}-${idx}`}
                  cx={toX(idx)}
                  cy={toY(isScrubbed ? s.trendValue : s.rawValue)}
                  r={isScrubbed ? 5.5 : 2.8}
                  fill={isScrubbed ? palette.accent : palette.inkTertiary}
                />
              );
            })}
            <Circle
              cx={toX(samples.length - 1)}
              cy={toY(last.trendValue)}
              r={4.8}
              fill={palette.sage}
            />
            <SvgText
              x={chartWidth - padX}
              y={Math.max(12, toY(last.trendValue) - 10)}
              fill={palette.sage}
              fontSize={11}
              textAnchor="end"
              fontFamily={fonts.monoMedium}
            >
              {`${last.displayTrend} ${unitLabel}`}
            </SvgText>
            <SvgText
              x={padX}
              y={plotHeight - 6}
              fill={palette.inkTertiary}
              fontSize={10}
              fontFamily={fonts.monoRegular}
            >
              {samples[0]!.label}
            </SvgText>
            <SvgText
              x={chartWidth - padX}
              y={plotHeight - 6}
              fill={palette.inkTertiary}
              fontSize={10}
              textAnchor="end"
              fontFamily={fonts.monoRegular}
            >
              {last.label}
            </SvgText>
          </Svg>
          {skiaDeps ? (
            <SkiaLineLayer
              deps={skiaDeps}
              width={chartWidth}
              height={plotHeight}
              lineD={trendD}
              areaD=""
              lineColor={palette.accent}
              areaColor={palette.accentSoft}
              reducedMotion={reducedMotion}
            />
          ) : null}
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export interface RestIntervalBar {
  readonly label: string;
  readonly restSeconds: number;
  readonly isExtended?: boolean;
}

export interface RestPacingStripProps {
  readonly title: string;
  readonly intervals: readonly RestIntervalBar[];
}

/**
 * Compact 3-plane recessed rest-interval pacing bar strip with staggered spring fills
 * for Workout Review & Finish summaries.
 */
export function RestPacingStrip({ title, intervals }: RestPacingStripProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const maxSec = Math.max(60, ...intervals.map((i) => i.restSeconds));

  return (
    <View
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.bevelTop,
          borderRadius: radii.lg,
          padding: spacing.md,
          gap: spacing.xs,
        },
      ]}
    >
      <Text
        style={{
          color: palette.inkSecondary,
          fontFamily: fonts.sansMedium,
          fontSize: typeScale.meta.fontSize,
        }}
      >
        {title}
      </Text>
      <View
        style={[
          styles.pacingWell,
          {
            backgroundColor: palette.well,
            borderColor: palette.wellBorder,
            borderRadius: radii.sm,
            padding: spacing.xs,
            gap: 6,
          },
        ]}
      >
        {intervals.length === 0 ? (
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoRegular,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            No timed rest intervals recorded yet
          </Text>
        ) : (
          intervals.map((item, idx) => {
            const ratio = Math.max(0.12, Math.min(1, item.restSeconds / maxSec));
            return (
              <View key={`rest-${idx}`} style={styles.pacingCol}>
                <View style={styles.pacingTrack}>
                  <AnimatedProgressBar
                    progress={ratio}
                    tone={item.isExtended ? 'accent' : 'sage'}
                    height={8}
                    delay={stagger.delayFor(idx, stagger.fastStep)}
                  />
                </View>
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                    },
                  ]}
                >
                  {`${item.label} ${item.restSeconds}s`}
                </Text>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  legendRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 99,
  },
  dashSample: {
    width: 14,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
  },
  pacingWell: {
    borderWidth: 1,
    gap: 6,
  },
  pacingCol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pacingTrack: {
    flex: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
