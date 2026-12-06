import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, {
  Circle as SvgCircle,
  Defs,
  Line as SvgLine,
  LinearGradient as SvgLinearGradient,
  Path as SvgPath,
  Stop,
} from 'react-native-svg';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { isSkiaGpuAvailable } from '../skiaGuard';

export interface SparklinePoint {
  readonly dateKey: string;
  readonly value: number;
  readonly formattedValue: string;
  readonly formattedDate: string;
}

export interface SkiaTrendSparklineProps {
  readonly points: readonly SparklinePoint[];
  readonly height?: number;
}

interface CoordPoint {
  readonly x: number;
  readonly y: number;
}

function buildMonotonePath(coords: readonly CoordPoint[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) {
    const pt = coords[0]!;
    return `M ${pt.x} ${pt.y}`;
  }
  const segments: string[] = [`M ${coords[0]!.x} ${coords[0]!.y}`];
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i]!;
    const p1 = coords[i + 1]!;
    const midX = (p0.x + p1.x) / 2;
    segments.push(`C ${midX} ${p0.y}, ${midX} ${p1.y}, ${p1.x} ${p1.y}`);
  }
  return segments.join(' ');
}

function SkiaCurveCanvas({
  width,
  height,
  lineD,
  areaD,
  activeCoord,
  accentColor,
  areaStartColor,
  guideColor,
  surfaceColor,
}: {
  readonly width: number;
  readonly height: number;
  readonly lineD: string;
  readonly areaD: string;
  readonly activeCoord: CoordPoint | null;
  readonly accentColor: string;
  readonly areaStartColor: string;
  readonly guideColor: string;
  readonly surfaceColor: string;
}): React.JSX.Element {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const { Canvas, Circle, LinearGradient, Line, Path, Skia, vec } = skiaMod;

  const skiaPaths = useMemo(() => {
    const linePath = lineD ? Skia.Path.MakeFromSVGString(lineD) : null;
    const areaPath = areaD ? Skia.Path.MakeFromSVGString(areaD) : null;
    return { linePath, areaPath };
  }, [Skia, lineD, areaD]);

  useEffect(() => {
    return () => {
      skiaPaths.linePath?.dispose?.();
      skiaPaths.areaPath?.dispose?.();
    };
  }, [skiaPaths]);

  return (
    <Canvas style={{ width, height }}>
      {skiaPaths.areaPath && (
        <Path path={skiaPaths.areaPath} style="fill">
          <LinearGradient
            start={vec(0, 4)}
            end={vec(0, height)}
            colors={[areaStartColor, 'transparent']}
          />
        </Path>
      )}
      {skiaPaths.linePath && (
        <Path
          path={skiaPaths.linePath}
          color={accentColor}
          style="stroke"
          strokeWidth={2.5}
          strokeCap="round"
          strokeJoin="round"
        />
      )}
      {activeCoord && (
        <>
          <Line
            p1={vec(activeCoord.x, 4)}
            p2={vec(activeCoord.x, height - 4)}
            color={guideColor}
            strokeWidth={1}
          />
          <Circle cx={activeCoord.x} cy={activeCoord.y} r={5.5} color={surfaceColor} />
          <Circle cx={activeCoord.x} cy={activeCoord.y} r={4} color={accentColor} />
        </>
      )}
    </Canvas>
  );
}

/**
 * Interactive Scrubbable Trend Sparkline (`Skia` on GPU devices, `react-native-svg` fallback).
 * Supports Pan + Tap scrubbing across weigh-in entries with tactile haptics & live tabular readout.
 */
export const SkiaTrendSparkline = React.memo(function SkiaTrendSparkline({
  points,
  height = 84,
}: SkiaTrendSparklineProps): React.JSX.Element | null {
  const tokens = useTheme();
  const [containerWidth, setContainerWidth] = useState(280);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const lastIndexRef = useRef<number | null>(null);

  const padX = 10;
  const padTop = 10;
  const padBottom = 10;
  const plotW = Math.max(60, containerWidth - padX * 2);
  const plotH = Math.max(28, height - padTop - padBottom);

  const { coords, lineD, areaD } = useMemo(() => {
    if (points.length < 2) {
      return { coords: [] as CoordPoint[], lineD: '', areaD: '' };
    }
    const vals = points.map((p) => p.value);
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const range = Math.max(0.25, maxVal - minVal);
    const mapped: CoordPoint[] = points.map((p, idx) => {
      const x = padX + (idx / (points.length - 1)) * plotW;
      const y = padTop + (1 - (p.value - minVal) / range) * plotH;
      return { x, y };
    });
    const line = buildMonotonePath(mapped);
    const first = mapped[0]!;
    const last = mapped[mapped.length - 1]!;
    const area = `${line} L ${last.x} ${height} L ${first.x} ${height} Z`;
    return { coords: mapped, lineD: line, areaD: area };
  }, [points, plotW, plotH, height]);

  if (points.length < 2) return null;

  const activeIdx =
    scrubIndex !== null ? Math.max(0, Math.min(points.length - 1, scrubIndex)) : points.length - 1;
  const activePoint = points[activeIdx]!;
  const activeCoord = coords[activeIdx] ?? null;

  const updateScrubFromX = (x: number): void => {
    const clampedX = Math.max(padX, Math.min(padX + plotW, x));
    const ratio = (clampedX - padX) / plotW;
    const nextIdx = Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
    if (lastIndexRef.current !== nextIdx) {
      lastIndexRef.current = nextIdx;
      haptics.lightTick();
    }
    setScrubIndex(nextIdx);
  };

  const endScrub = (): void => {
    lastIndexRef.current = null;
    setScrubIndex(null);
  };

  const panGesture = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-18, 18])
    .onBegin((event) => {
      scheduleOnRN(updateScrubFromX, event.x);
    })
    .onUpdate((event) => {
      scheduleOnRN(updateScrubFromX, event.x);
    })
    .onFinalize(() => {
      scheduleOnRN(endScrub);
    });

  const tapGesture = Gesture.Tap().onEnd((event) => {
    scheduleOnRN(updateScrubFromX, event.x);
  });

  const composedGesture = Gesture.Race(panGesture, tapGesture);
  const useSkia = isSkiaGpuAvailable();

  return (
    <View style={styles.root}>
      <View style={styles.readoutRow}>
        <Text
          style={[
            styles.readoutValue,
            {
              color: scrubIndex !== null ? tokens.color.accent.ember : tokens.color.text.primary,
              fontFamily: tokens.typography.family.monoBold,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          {activePoint.formattedValue}
        </Text>
        <Text
          style={[
            styles.readoutDate,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.body,
            },
          ]}
        >
          {scrubIndex !== null ? activePoint.formattedDate : `${activePoint.formattedDate} · Drag to inspect`}
        </Text>
      </View>

      <GestureDetector gesture={composedGesture}>
        <View
          onLayout={(event) => {
            const w = event.nativeEvent.layout.width;
            if (Math.abs(w - containerWidth) > 2) {
              setContainerWidth(w);
            }
          }}
          style={[styles.canvasWrap, { height }]}
        >
          {useSkia ? (
            <SkiaCurveCanvas
              width={containerWidth}
              height={height}
              lineD={lineD}
              areaD={areaD}
              activeCoord={activeCoord}
              accentColor={tokens.color.accent.ember}
              areaStartColor={tokens.color.accent.emberTint}
              guideColor={tokens.color.border.control}
              surfaceColor={tokens.color.bg.surface1}
            />
          ) : (
            <Svg width={containerWidth} height={height} viewBox={`0 0 ${containerWidth} ${height}`}>
              <Defs>
                <SvgLinearGradient id="hakiTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={tokens.color.accent.ember} stopOpacity={0.22} />
                  <Stop offset="100%" stopColor={tokens.color.accent.ember} stopOpacity={0} />
                </SvgLinearGradient>
              </Defs>
              {areaD ? <SvgPath d={areaD} fill="url(#hakiTrendFill)" /> : null}
              {lineD ? (
                <SvgPath
                  d={lineD}
                  stroke={tokens.color.accent.ember}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ) : null}
              {activeCoord && (
                <>
                  <SvgLine
                    x1={activeCoord.x}
                    y1={4}
                    x2={activeCoord.x}
                    y2={height - 4}
                    stroke={tokens.color.border.control}
                    strokeWidth={1}
                  />
                  <SvgCircle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r={5}
                    fill={tokens.color.bg.surface1}
                    stroke={tokens.color.accent.ember}
                    strokeWidth={2.5}
                  />
                </>
              )}
            </Svg>
          )}
        </View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: 4,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  readoutValue: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  readoutDate: {
    fontSize: 12,
    includeFontPadding: false,
  },
  canvasWrap: {
    width: '100%',
    overflow: 'hidden',
  },
});
