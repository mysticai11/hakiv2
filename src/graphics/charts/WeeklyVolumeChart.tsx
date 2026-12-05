import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { formatChartDate, formatTonnage } from '../../domain/formatters';
import type { WeightUnit } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { ChartLowData } from '../../ui/primitives/ChartLowData';

export interface ChartDataPoint {
  readonly id: string;
  readonly dateKey: string;
  readonly value: number;
  readonly label?: string;
}

export interface WeeklyVolumeChartProps {
  readonly title: string;
  readonly points: readonly ChartDataPoint[];
  readonly unit: WeightUnit;
  readonly minRequired?: number;
  readonly valueFormatter?: (value: number) => string;
  readonly height?: number;
}

function computeNiceAxis(maxRaw: number): { readonly max: number; readonly ticks: readonly number[] } {
  const safeMax = Math.max(1, maxRaw);
  const magnitude = Math.pow(10, Math.floor(Math.log10(safeMax)));
  const normalized = safeMax / magnitude;
  const niceFactor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const max = Math.ceil((safeMax / (niceFactor * magnitude / 4))) * (niceFactor * magnitude / 4);
  const roundedMax = Math.max(4, Math.ceil(max));
  return {
    max: roundedMax,
    ticks: [roundedMax, Math.round(roundedMax / 2), 0],
  };
}

/**
 * Interactive Trend Chart with Horizontal Gesture-Locked Scrubbing:
 * - Enforces `<ChartLowData />` below `minRequired` (default 3 for volume, 2 for body/exercise).
 * - Bright Y-axis ticks (`tokens.color.chart.axisText`, >= #71717A in dark mode) with rounded values.
 * - Permanent reserved scrub readout slot (`0 px` SVG shift when dragging).
 * - Horizontal pan gesture claims X-axis scrub (`activeOffsetX`) while failing cleanly on vertical scroll.
 */
export function WeeklyVolumeChart({
  title,
  points,
  unit,
  minRequired = 3,
  valueFormatter,
  height = 172,
}: WeeklyVolumeChartProps): React.JSX.Element {
  const tokens = useTheme();
  const [chartWidth, setChartWidth] = useState(300);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const formatVal = (v: number): string =>
    valueFormatter ? valueFormatter(v) : formatTonnage(v, unit, { compactTonnes: true }).compact;

  const padStart = 46;
  const padEnd = 12;
  const padTop = 14;
  const padBottom = 26;
  const plotW = Math.max(120, chartWidth - padStart - padEnd);
  const plotH = Math.max(80, height - padTop - padBottom);

  const { axis, coords, linePath, areaPath } = useMemo(() => {
    if (points.length === 0) {
      return {
        axis: { max: 100, ticks: [100, 50, 0] },
        coords: [] as Array<{ x: number; y: number }>,
        linePath: '',
        areaPath: '',
      };
    }
    const maxVal = Math.max(...points.map((p) => p.value), 1);
    const nice = computeNiceAxis(maxVal);
    const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;

    const pts = points.map((p, idx) => {
      const x = padStart + (points.length > 1 ? idx * stepX : plotW / 2);
      const frac = Math.max(0, Math.min(1, p.value / nice.max));
      const y = padTop + plotH * (1 - frac);
      return { x, y };
    });

    const r1 = (n: number): number => Math.round(n * 10) / 10;
    const line = pts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${r1(pt.x)} ${r1(pt.y)}`)
      .join(' ');
    const baseY = r1(padTop + plotH);
    const area =
      pts.length > 1
        ? `${line} L ${r1(pts[pts.length - 1]!.x)} ${baseY} L ${r1(pts[0]!.x)} ${baseY} Z`
        : '';

    return { axis: nice, coords: pts, linePath: line, areaPath: area };
  }, [points, plotW, plotH]);

  const updateScrubFromX = (rawX: number): void => {
    if (points.length === 0) return;
    const clampedX = Math.max(padStart, Math.min(padStart + plotW, rawX));
    const ratio = (clampedX - padStart) / Math.max(1, plotW);
    const nextIdx = Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
    setActiveIndex((prev) => {
      if (prev !== nextIdx) {
        haptics.lightTick();
      }
      return nextIdx;
    });
  };

  const clearScrub = (): void => {
    setActiveIndex(null);
  };

  const scrubGesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onBegin((e) => {
      scheduleOnRN(updateScrubFromX, e.x);
    })
    .onUpdate((e) => {
      scheduleOnRN(updateScrubFromX, e.x);
    })
    .onFinalize(() => {
      scheduleOnRN(clearScrub);
    });

  const activePoint = activeIndex !== null ? points[activeIndex] ?? null : null;
  const activeCoord = activeIndex !== null ? coords[activeIndex] ?? null : null;

  const scrubReadout = activePoint
    ? `${formatChartDate(activePoint.dateKey)} · ${formatVal(activePoint.value)}`
    : points.length > 0
      ? `Latest · ${formatVal(points[points.length - 1]!.value)}`
      : undefined;

  const handleLayout = (e: LayoutChangeEvent): void => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 60) setChartWidth(w);
  };

  return (
    <ChartLowData
      title={title}
      currentCount={points.length}
      minRequired={minRequired}
      scrubReadout={scrubReadout}
    >
      <View onLayout={handleLayout} style={styles.chartWrap}>
        <GestureDetector gesture={scrubGesture}>
          <View style={{ height, width: '100%' }}>
            <Svg width={chartWidth} height={height}>
              <Defs>
                <LinearGradient id="hakiAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={tokens.color.chart.linePrimary} stopOpacity="0.28" />
                  <Stop offset="100%" stopColor={tokens.color.chart.linePrimary} stopOpacity="0.02" />
                </LinearGradient>
              </Defs>

              {/* Horizontal Gridlines */}
              {axis.ticks.map((tickVal, idx) => {
                const frac = tickVal / Math.max(1, axis.max);
                const y = padTop + plotH * (1 - frac);
                return (
                  <Line
                    key={`grid_${idx}`}
                    x1={padStart}
                    x2={padStart + plotW}
                    y1={y}
                    y2={y}
                    stroke={tokens.color.chart.gridLine}
                    strokeWidth={1}
                    strokeDasharray={idx === 2 ? undefined : '3 3'}
                  />
                );
              })}

              {/* Area fill + primary line */}
              {areaPath ? <Path d={areaPath} fill="url(#hakiAreaGrad)" /> : null}
              {linePath ? (
                <Path
                  d={linePath}
                  fill="none"
                  stroke={tokens.color.chart.linePrimary}
                  strokeWidth={2.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Data points */}
              {coords.map((pt, idx) => (
                <Circle
                  key={points[idx]!.id}
                  cx={pt.x}
                  cy={pt.y}
                  r={activeIndex === idx ? 5.5 : 3}
                  fill={
                    activeIndex === idx
                      ? tokens.color.text.primary
                      : tokens.color.chart.linePrimary
                  }
                  stroke={tokens.color.bg.card}
                  strokeWidth={1.5}
                />
              ))}

              {/* Active vertical scrub crosshair */}
              {activeCoord && (
                <Line
                  x1={activeCoord.x}
                  x2={activeCoord.x}
                  y1={padTop}
                  y2={padTop + plotH}
                  stroke={tokens.color.border.strong}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              )}
            </Svg>

            {/* Bright Y-axis tabular tick labels */}
            {axis.ticks.map((tickVal, idx) => {
              const frac = tickVal / Math.max(1, axis.max);
              const y = padTop + plotH * (1 - frac) - 7;
              return (
                <Text
                  key={`y_${idx}`}
                  numberOfLines={1}
                  style={[
                    styles.yTick,
                    {
                      top: y,
                      color: tokens.color.chart.axisText,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {tickVal >= 1000 ? `${Math.round(tickVal / 100) / 10}k` : String(tickVal)}
                </Text>
              );
            })}

            {/* X-axis start & end dates */}
            {points.length >= 2 && (
              <View style={[styles.xAxisRow, { paddingStart: padStart, paddingEnd: padEnd }]}>
                <Text
                  style={[
                    styles.xTick,
                    {
                      color: tokens.color.chart.axisText,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatChartDate(points[0]!.dateKey)}
                </Text>
                <Text
                  style={[
                    styles.xTick,
                    {
                      color: tokens.color.chart.axisText,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatChartDate(points[points.length - 1]!.dateKey)}
                </Text>
              </View>
            )}
          </View>
        </GestureDetector>
      </View>
    </ChartLowData>
  );
}

const styles = StyleSheet.create({
  chartWrap: {
    width: '100%',
  },
  yTick: {
    position: 'absolute',
    left: 0,
    width: 40,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  xAxisRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  xTick: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
