import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path as SvgPath } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { formatChartDate, formatTonnage } from '../../domain/formatters';
import type { WeightUnit } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { ChartLowData } from '../../ui/primitives/ChartLowData';
import { isSkiaGpuAvailable } from '../skiaGuard';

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
  readonly accentLine?: boolean;
  readonly displayMode?: 'trend' | 'weekly-bars';
}

function computeNiceAxis(
  minRaw: number,
  maxRaw: number,
  zeroBaseline: boolean
): { readonly min: number; readonly max: number; readonly ticks: readonly number[] } {
  const safeMax = Math.max(1, maxRaw);
  const safeMin = zeroBaseline ? 0 : Math.min(minRaw, safeMax);
  const span = Math.max(1, safeMax - safeMin);
  const magnitude = Math.pow(10, Math.floor(Math.log10(span)));
  const stepRaw = span / 3;
  const norm = stepRaw / magnitude;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = Math.max(0.5, niceNorm * magnitude);

  const min = zeroBaseline ? 0 : Math.floor(safeMin / step) * step;
  const max = Math.max(min + step * 3, Math.ceil(safeMax / step) * step);
  const midHigh = Math.round((min + ((max - min) * 2) / 3) * 10) / 10;
  const midLow = Math.round((min + (max - min) / 3) * 10) / 10;

  return {
    min,
    max,
    ticks: [max, midHigh, midLow, min],
  };
}

function formatAxisTick(n: number): string {
  if (Math.abs(n) >= 1000) {
    return `${Math.round(n / 100) / 10}k`;
  }
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

/**
 * HAKI 2026 Precision Skia Trend Chart (`DESIGN_SYSTEM_2026.md` §7.2):
 * - Bare recessed `bg.well` plot bed (zero outer card border, zero gradient area fill, zero glow).
 * - Strictly 4 horizontal `0.75 dp` `border.hairline` gridlines (`60%` opacity), right-aligned `11 sp` mono Y-axis ticks.
 * - Bare `2 dp` crisp data line (`text.primary` or `accent.ember`) + single `6 dp` Ember LED dot on latest point.
 * - Permanent `48 dp` top readout strip (Date left + `24 sp` mono value right; `0 px` layout shift).
 * - Long-press `180 ms` horizontal pan scrub lock (`failOffsetY` preserves parent ScrollView) +
 *   `1 px` vertical crosshair + `8 dp` knockout ring + `haptics.clockTick()` per data-point snap.
 */
export function WeeklyVolumeChart({
  title,
  points,
  unit,
  minRequired = 3,
  valueFormatter,
  height = 176,
  accentLine = false,
  displayMode = 'trend',
}: WeeklyVolumeChartProps): React.JSX.Element {
  const tokens = useTheme();
  const [chartWidth, setChartWidth] = useState(300);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const useSkia = isSkiaGpuAvailable();

  const formatVal = (v: number): string =>
    valueFormatter ? valueFormatter(v) : formatTonnage(v, unit, { compactTonnes: true }).compact;

  const padStart = 12;
  const padEnd = 46; // right-aligned 11 sp mono Y-axis ticks
  const padTop = 14;
  const renderedHeight = displayMode === 'trend' ? height + 16 : height;
  const padBottom = displayMode === 'trend' ? 42 : 26;
  const plotW = Math.max(120, chartWidth - padStart - padEnd);
  const plotH = Math.max(84, renderedHeight - padTop - padBottom);

  const { axis, coords, linePath } = useMemo(() => {
    if (points.length === 0) {
      return {
        axis: { min: 0, max: 100, ticks: [100, 66, 33, 0] },
        coords: [] as Array<{ x: number; y: number }>,
        linePath: '',
      };
    }
    const vals = points.map((p) => p.value);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const zeroBaseline = minVal === 0 || maxVal - minVal > minVal * 0.45;
    const nice = computeNiceAxis(minVal, maxVal, zeroBaseline);
    const span = Math.max(0.001, nice.max - nice.min);
    const stepX = points.length > 1 ? plotW / (points.length - 1) : 0;

    const pts = points.map((p, idx) => {
      const x = padStart + (points.length > 1 ? idx * stepX : plotW / 2);
      const frac = Math.max(0, Math.min(1, (p.value - nice.min) / span));
      const y = padTop + plotH * (1 - frac);
      return { x, y };
    });

    const r1 = (n: number): number => Math.round(n * 10) / 10;
    const line = pts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${r1(pt.x)} ${r1(pt.y)}`)
      .join(' ');

    return { axis: nice, coords: pts, linePath: line };
  }, [points, plotW, plotH]);

  const updateScrubFromX = (rawX: number): void => {
    if (points.length === 0) return;
    const clampedX = Math.max(padStart, Math.min(padStart + plotW, rawX));
    const ratio = (clampedX - padStart) / Math.max(1, plotW);
    const nextIdx = Math.max(
      0,
      Math.min(points.length - 1, Math.round(ratio * (points.length - 1)))
    );
    setActiveIndex((prev) => {
      if (prev !== nextIdx) {
        haptics.clockTick();
      }
      return nextIdx;
    });
  };

  const clearScrub = (): void => {
    setActiveIndex(null);
  };

  // Gesture-locked horizontal scrubbing: 180 ms hold activates scrub while vertical scroll fails cleanly
  const scrubGesture = Gesture.Pan()
    .activateAfterLongPress(180)
    .failOffsetY([-14, 14])
    .onStart((e) => {
      scheduleOnRN(updateScrubFromX, e.x);
    })
    .onUpdate((e) => {
      scheduleOnRN(updateScrubFromX, e.x);
    })
    .onFinalize(() => {
      scheduleOnRN(clearScrub);
    });

  const latestPoint = points.length > 0 ? points[points.length - 1]! : null;
  const activePoint = activeIndex !== null ? points[activeIndex] ?? null : null;
  const activeCoord = activeIndex !== null ? coords[activeIndex] ?? null : null;
  const latestCoord = coords.length > 0 ? coords[coords.length - 1]! : null;

  const displayPoint = activePoint ?? latestPoint;
  const readoutDate = displayPoint
    ? formatChartDate(displayPoint.dateKey).toUpperCase()
    : null;
  const readoutValue = displayPoint ? formatVal(displayPoint.value) : null;
  const readoutBadge =
    displayMode === 'weekly-bars'
      ? (displayPoint?.value ?? 0) >= 12
        ? 'ON TARGET'
        : 'THIS WEEK'
      : displayPoint?.label ?? null;

  const strokeColor = accentLine
    ? tokens.color.accent.ember
    : tokens.color.chart.linePrimary;

  const handleLayout = (e: LayoutChangeEvent): void => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 60) setChartWidth(w);
  };

  const renderSkiaPlot = (): React.JSX.Element | null => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
      const { Canvas, Circle: SkCircle, Line: SkLine, Path: SkPath, Skia, vec } = skiaMod;
      const skLine = linePath ? Skia.Path.MakeFromSVGString(linePath) : null;
      const span = Math.max(0.001, axis.max - axis.min);

      return (
        <Canvas style={{ width: chartWidth, height: renderedHeight }}>
          {/* 4 horizontal 0.75dp hairline gridlines at 60% opacity */}
          {axis.ticks.map((tickVal, idx) => {
            const frac = (tickVal - axis.min) / span;
            const y = padTop + plotH * (1 - frac);
            return (
              <SkLine
                key={`g_${idx}`}
                p1={vec(padStart, y)}
                p2={vec(padStart + plotW, y)}
                color={tokens.color.chart.gridLine}
                strokeWidth={0.75}
              />
            );
          })}

          {/* Bare 2.2 dp crisp line (zero area gradient, zero glow) */}
          {skLine && (
            <SkPath
              path={skLine}
              color={strokeColor}
              style="stroke"
              strokeWidth={2.2}
              strokeCap="round"
              strokeJoin="round"
            />
          )}

          {/* Latest 6 dp Ember LED dot (idle) */}
          {latestCoord && !activeCoord && (
            <SkCircle
              cx={latestCoord.x}
              cy={latestCoord.y}
              r={3}
              color={tokens.color.accent.ember}
            />
          )}

          {/* Active vertical 1px crosshair + 8 dp knockout ring */}
          {activeCoord && (
            <>
              <SkLine
                p1={vec(activeCoord.x, padTop)}
                p2={vec(activeCoord.x, padTop + plotH)}
                color={tokens.color.border.control}
                strokeWidth={1}
              />
              <SkCircle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={4}
                color={tokens.color.bg.well}
              />
              <SkCircle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={4}
                color={tokens.color.accent.ember}
                style="stroke"
                strokeWidth={2}
              />
            </>
          )}
        </Canvas>
      );
    } catch {
      return null;
    }
  };

  const skiaPlot = useSkia ? renderSkiaPlot() : null;
  const span = Math.max(0.001, axis.max - axis.min);

  return (
    <ChartLowData
      title={title}
      currentCount={points.length}
      minRequired={minRequired}
      readoutDate={readoutDate}
      readoutValue={readoutValue}
      readoutBadge={readoutBadge}
      isScrubbing={activePoint !== null}
    >
      <View
        onLayout={handleLayout}
        style={[
          styles.plotBed,
          {
            backgroundColor: tokens.color.bg.well,
            borderRadius: tokens.radius.card,
            boxShadow: tokens.shadow.well,
          },
        ]}
      >
        {displayMode === 'weekly-bars' ? (
          <View style={[styles.barPlot, { height, width: '100%' }]}>
            {points.map((point, index) => {
              const maxValue = Math.max(1, ...points.map((entry) => entry.value));
              const ratio = Math.max(0, Math.min(1, point.value / maxValue));
              const active = index === points.length - 1;
              return (
                <View key={point.id} style={styles.barColumn}>
                  <View style={styles.barArea}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height:
                            point.value > 0
                              ? `${Math.max(8, ratio * 100)}%`
                              : 4,
                          backgroundColor:
                            point.value > 0
                              ? active
                                ? tokens.color.accent.ember
                                : tokens.color.text.muted
                              : tokens.color.border.hairline,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[
                      styles.barLabel,
                      {
                        color: active ? tokens.color.text.primary : tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {formatChartDate(point.dateKey)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : (
          <GestureDetector gesture={scrubGesture}>
            <View style={{ height: renderedHeight, width: '100%' }}>
              {skiaPlot ?? (
              <Svg width={chartWidth} height={renderedHeight}>
                {/* 4 horizontal 0.75 dp border.hairline gridlines */}
                {axis.ticks.map((tickVal, idx) => {
                  const frac = (tickVal - axis.min) / span;
                  const y = padTop + plotH * (1 - frac);
                  return (
                    <Line
                      key={`grid_${idx}`}
                      x1={padStart}
                      x2={padStart + plotW}
                      y1={y}
                      y2={y}
                      stroke={tokens.color.chart.gridLine}
                      strokeWidth={0.75}
                    />
                  );
                })}

                {/* Bare 2.2 dp crisp line (zero gradient fill, zero glow) */}
                {linePath ? (
                  <SvgPath
                    d={linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}

                {/* Single 6 dp Ember LED dot on latest point when idle */}
                {latestCoord && !activeCoord && (
                  <Circle
                    cx={latestCoord.x}
                    cy={latestCoord.y}
                    r={3}
                    fill={tokens.color.accent.ember}
                  />
                  )}

                {/* Active vertical 1px crosshair + 8 dp knockout ring */}
                {activeCoord && (
                  <>
                    <Line
                      x1={activeCoord.x}
                      x2={activeCoord.x}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke={tokens.color.border.control}
                      strokeWidth={1}
                    />
                    <Circle
                      cx={activeCoord.x}
                      cy={activeCoord.y}
                      r={4}
                      fill={tokens.color.bg.well}
                      stroke={tokens.color.accent.ember}
                      strokeWidth={2}
                    />
                  </>
                )}
              </Svg>
            )}

            {/* Right-aligned 11 sp mono Y-axis ticks */}
            {axis.ticks.map((tickVal, idx) => {
              const frac = (tickVal - axis.min) / span;
              const y = padTop + plotH * (1 - frac) - 6;
              return (
                <Text
                  key={`y_${idx}`}
                  numberOfLines={1}
                  style={[
                    styles.yTickRight,
                    {
                      top: y,
                      color: tokens.color.chart.axisText,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatAxisTick(tickVal)}
                </Text>
              );
            })}

            {/* X-axis start & end dates (disambiguated when multiple sessions fall on the same day) */}
            {points.length >= 2 && (() => {
              const firstDate = points[0]!.dateKey;
              const lastDate = points[points.length - 1]!.dateKey;
              const sameDay = firstDate === lastDate;
              const startLabel = sameDay
                ? `S1 · ${formatChartDate(firstDate)}`
                : formatChartDate(firstDate);
              const endLabel = sameDay
                ? `S${points.length} · ${formatChartDate(lastDate)}`
                : formatChartDate(lastDate);
              return (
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
                    {startLabel}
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
                    {endLabel}
                  </Text>
                </View>
              );
            })()}
            </View>
          </GestureDetector>
        )}
      </View>
    </ChartLowData>
  );
}

const styles = StyleSheet.create({
  plotBed: {
    width: '100%',
    overflow: 'hidden',
  },
  yTickRight: {
    position: 'absolute',
    right: 8,
    width: 34,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
    includeFontPadding: false,
  },
  xAxisRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  xTick: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  barPlot: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 10,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  barArea: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: 24,
    maxWidth: 28,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  barLabel: {
    width: '100%',
    textAlign: 'center',
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
