import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, FadeIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polygon, Stop, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme';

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
          borderTopColor: palette.specularRim,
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

/**
 * Annotated line + shaded area chart with dashed baseline reference, start/peak value labels,
 * month/date markers, and zero ungrounded axes (`SKILL.md` High-Clarity Chart Standard).
 */
export function LineCurveChart({
  headline,
  points,
  referenceValue,
  referenceLabel,
  unitLabel,
  accessibilitySummary,
}: LineCurveChartProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const [chartWidth, setChartWidth] = useState(296);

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

    return { coords, lineD, areaD, refY };
  }, [points, referenceValue, chartWidth]);

  return (
    <Animated.View
      entering={
        reducedMotion ? undefined : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
      }
      accessible
      accessibilityLabel={accessibilitySummary}
      style={[
        styles.card,
        elevation.surface,
        {
          backgroundColor: palette.surface,
          borderColor: palette.hairline,
          borderTopColor: palette.specularRim,
          borderRadius: radii.lg,
          padding: spacing.lg,
        },
      ]}
    >
      <Text
        style={{
          color: palette.sage,
          fontFamily: fonts.sansMedium,
          fontSize: typeScale.meta.fontSize,
          marginBottom: spacing.xs,
        }}
      >
        {headline}
      </Text>

      <View onLayout={handleLayout}>
        {geometry ? (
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
            {geometry.areaD ? <Path d={geometry.areaD} fill="url(#lineCurveArea)" /> : null}
            {geometry.coords.length >= 2 ? (
              <Path d={geometry.lineD} stroke={palette.accent} strokeWidth={2.5} fill="none" />
            ) : null}
            {geometry.coords.map((c, idx) => {
              const isLast = idx === geometry.coords.length - 1;
              return (
                <Circle
                  key={`${c.pt.label}-${idx}`}
                  cx={c.x}
                  cy={c.y}
                  r={isLast ? 5 : 3.5}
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
        ) : null}
      </View>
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

/**
 * 12-axis Weekly Balance Radar with dashed balanced-target ring and accessible legend.
 */
export function SplitRadarChart({
  axes,
  accessibilitySummary,
}: SplitRadarChartProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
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
  const targetPointsAttr = polygonPoints
    .map((p) => `${cx + Math.cos(p.ang) * maxR * targetRatio},${cy + Math.sin(p.ang) * maxR * targetRatio}`)
    .join(' ');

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
          borderTopColor: palette.specularRim,
          borderRadius: radii.lg,
          padding: spacing.lg,
          alignItems: 'center',
        },
      ]}
    >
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
        <Polygon
          points={shapePointsAttr}
          fill={palette.accentSoft}
          stroke={palette.accent}
          strokeWidth={2}
        />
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

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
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
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
