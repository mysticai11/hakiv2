import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path as SvgPath, Rect, Text as SvgText } from 'react-native-svg';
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
  const padTop = 18;
  const renderedHeight = displayMode === 'trend' ? height + 24 : height;
  const padBottom = displayMode === 'trend' ? 46 : 30;
  const plotW = Math.max(120, chartWidth - padStart - padEnd);
  const plotH = Math.max(84, renderedHeight - padTop - padBottom);

  const { axis, coords, linePath, areaPath } = useMemo(() => {
    if (points.length === 0) {
      return {
        axis: { min: 0, max: 100, ticks: [100, 66, 33, 0] },
        coords: [] as Array<{ x: number; y: number }>,
        linePath: '',
        areaPath: '',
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
    const bottomY = r1(padTop + plotH);
    const area =
      pts.length >= 2
        ? `${line} L ${r1(pts[pts.length - 1]!.x)} ${bottomY} L ${r1(pts[0]!.x)} ${bottomY} Z`
        : '';

    return { axis: nice, coords: pts, linePath: line, areaPath: area };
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

  // Instant 1-finger horizontal scrub while vertical page scrolling takes priority
  const scrubGesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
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
  const readoutDate = displayPoint ? formatChartDate(displayPoint.dateKey) : null;
  const readoutValue = displayPoint ? formatVal(displayPoint.value) : null;
  const readoutBadge =
    displayMode === 'weekly-bars'
      ? (displayPoint?.value ?? 0) >= 12
        ? 'On target'
        : 'This week'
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
      const skArea = areaPath ? Skia.Path.MakeFromSVGString(areaPath) : null;
      const span = Math.max(0.001, axis.max - axis.min);

      return (
        <Canvas style={{ width: chartWidth, height: renderedHeight }}>
          {/* 4 horizontal 0.75dp hairline gridlines */}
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

          {/* Subtle tonal wash below progression line */}
          {skArea && (
            <SkPath
              path={skArea}
              color={tokens.color.accent.emberTint}
              opacity={0.45}
            />
          )}

          {/* Crisp 2.4 dp trajectory stroke */}
          {skLine && (
            <SkPath
              path={skLine}
              color={strokeColor}
              style="stroke"
              strokeWidth={2.4}
              strokeCap="round"
              strokeJoin="round"
            />
          )}

          {/* Subtle anchor nodes along series */}
          {coords.map((pt, idx) => (
            <SkCircle
              key={`nd_${idx}`}
              cx={pt.x}
              cy={pt.y}
              r={2.5}
              color={tokens.color.bg.surface2}
            />
          ))}

          {/* Latest 7 dp Ember LED dot (idle) */}
          {latestCoord && !activeCoord && (
            <SkCircle
              cx={latestCoord.x}
              cy={latestCoord.y}
              r={3.5}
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
        {displayMode === 'weekly-bars' ? (() => {
          const barCount = Math.max(1, points.length);
          const barTop = 22;
          const barBottomPad = 28;
          const barPlotH = Math.max(70, height - barTop - barBottomPad);
          const barAreaW = Math.max(160, chartWidth - 28);
          const maxBarVal = Math.max(20, ...points.map((entry) => entry.value));
          const niceBarMax = Math.ceil(maxBarVal / 4) * 4;
          const bandTopVal = Math.min(niceBarMax, 18);
          const bandBotVal = 10;
          const yForVal = (v: number): number =>
            barTop + barPlotH * (1 - Math.max(0, Math.min(1, v / niceBarMax)));
          const targetBandTop = yForVal(bandTopVal);
          const targetBandHeight = Math.max(8, yForVal(bandBotVal) - targetBandTop);
          const colStep = barAreaW / barCount;
          const barW = Math.min(22, Math.max(12, Math.floor(colStep * 0.48)));

          return (
            <View style={[styles.barChartWrap, { height }]}>
              <Svg width={chartWidth} height={height}>
                {/* Subtle shaded MEV-MAV target zone (10-18 sets) */}
                <Rect
                  x={14}
                  y={targetBandTop}
                  width={barAreaW}
                  height={targetBandHeight}
                  rx={6}
                  fill={tokens.color.accent.emberTint}
                  opacity={0.55}
                />
                <Line
                  x1={14}
                  x2={14 + barAreaW}
                  y1={yForVal(12)}
                  y2={yForVal(12)}
                  stroke={tokens.color.accent.emberBorder}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                {/* Baseline floor */}
                <Line
                  x1={14}
                  x2={14 + barAreaW}
                  y1={barTop + barPlotH}
                  y2={barTop + barPlotH}
                  stroke={tokens.color.chart.gridLine}
                  strokeWidth={1}
                />

                {points.map((point, index) => {
                  const cx = 14 + colStep * index + colStep / 2;
                  const bx = cx - barW / 2;
                  const hasData = point.value > 0;
                  const active = index === points.length - 1;
                  const bh = hasData
                    ? Math.max(8, (point.value / niceBarMax) * barPlotH)
                    : 4;
                  const by = barTop + barPlotH - bh;
                  const fillColor = hasData
                    ? active
                      ? tokens.color.accent.ember
                      : tokens.color.text.secondary
                    : tokens.color.border.control;

                  return (
                    <React.Fragment key={point.id}>
                      <Rect
                        x={bx}
                        y={by}
                        width={barW}
                        height={bh}
                        rx={hasData ? 6 : 2}
                        fill={fillColor}
                        opacity={hasData ? 1 : 0.45}
                      />
                      {hasData && (
                        <SvgText
                          x={cx}
                          y={Math.max(12, by - 5)}
                          fill={active ? tokens.color.accent.ember : tokens.color.text.primary}
                          fontSize={11}
                          fontWeight="700"
                          textAnchor="middle"
                        >
                          {Math.round(point.value)}
                        </SvgText>
                      )}
                      <SvgText
                        x={cx}
                        y={height - 8}
                        fill={active ? tokens.color.text.primary : tokens.color.text.muted}
                        fontSize={10.5}
                        fontWeight={active ? '700' : '500'}
                        textAnchor="middle"
                      >
                        {formatChartDate(point.dateKey)}
                      </SvgText>
                    </React.Fragment>
                  );
                })}
              </Svg>
            </View>
          );
        })() : (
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

                {/* Tonal area wash beneath line */}
                {areaPath ? (
                  <SvgPath
                    d={areaPath}
                    fill={tokens.color.accent.emberTint}
                    opacity={0.45}
                  />
                ) : null}

                {/* Crisp 2.4 dp trajectory line */}
                {linePath ? (
                  <SvgPath
                    d={linePath}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}

                {coords.map((pt, idx) => (
                  <Circle
                    key={`nd_${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={2.5}
                    fill={tokens.color.bg.surface2}
                  />
                ))}

                {/* Single 7 dp Ember LED dot on latest point when idle */}
                {latestCoord && !activeCoord && (
                  <Circle
                    cx={latestCoord.x}
                    cy={latestCoord.y}
                    r={3.5}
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
  barChartWrap: {
    width: '100%',
    justifyContent: 'center',
  },
});
