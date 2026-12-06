import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Line as SvgLine, Path as SvgPath } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeProvider';
import { isSkiaGpuAvailable } from '../skiaGuard';

export interface WeeklyCadenceDialProps {
  readonly progress: number;
  readonly primaryValue: string;
  readonly label: string;
  readonly size?: number;
  readonly accentActive?: boolean;
}

const START_ANGLE_DEG = 150;
const SWEEP_ANGLE_DEG = 240;
const TICK_COUNT = 25;

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function describeArcSvg(
  cx: number,
  cy: number,
  radius: number,
  startDeg: number,
  endDeg: number
): string {
  const startRad = degToRad(startDeg);
  const endRad = degToRad(endDeg);
  const sx = cx + radius * Math.cos(startRad);
  const sy = cy + radius * Math.sin(startRad);
  const ex = cx + radius * Math.cos(endRad);
  const ey = cy + radius * Math.sin(endRad);
  const sweep = endDeg - startDeg;
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${sx} ${sy} A ${radius} ${radius} 0 ${largeArc} 1 ${ex} ${ey}`;
}

function SkiaDialCanvas({
  size,
  progress,
  accentColor,
  trackColor,
  tickColor,
  majorTickColor,
  strokeWidth,
}: {
  readonly size: number;
  readonly progress: number;
  readonly accentColor: string;
  readonly trackColor: string;
  readonly tickColor: string;
  readonly majorTickColor: string;
  readonly strokeWidth: number;
}): React.JSX.Element | null {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const animProgress = useSharedValue(progress);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, progress));
    if (reducedMotion) {
      animProgress.value = clamped;
    } else {
      animProgress.value = withSpring(clamped, tokens.motion.spring.smooth);
    }
  }, [progress, reducedMotion, animProgress, tokens.motion.spring.smooth]);

  const trimmedEnd = useDerivedValue(() =>
    Math.max(0.001, Math.min(1, animProgress.value))
  );

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const { Canvas, Line, Path, Skia, vec } = skiaMod;

  const arcPath = useMemo(() => {
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - strokeWidth - 7;
    const d = describeArcSvg(cx, cy, r, START_ANGLE_DEG, START_ANGLE_DEG + SWEEP_ANGLE_DEG);
    return Skia.Path.MakeFromSVGString(d);
  }, [Skia, size, strokeWidth]);

  useEffect(() => {
    return () => {
      arcPath?.dispose?.();
    };
  }, [arcPath]);

  const ticks = useMemo(() => {
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size / 2 - 1.5;
    return Array.from({ length: TICK_COUNT }, (_, idx) => {
      const ratio = idx / (TICK_COUNT - 1);
      const rad = degToRad(START_ANGLE_DEG + ratio * SWEEP_ANGLE_DEG);
      const isMajor = idx % 6 === 0;
      const innerR = outerR - (isMajor ? 5 : 3);
      return {
        idx,
        isMajor,
        p1: vec(cx + innerR * Math.cos(rad), cy + innerR * Math.sin(rad)),
        p2: vec(cx + outerR * Math.cos(rad), cy + outerR * Math.sin(rad)),
      };
    });
  }, [size, vec]);

  return (
    <Canvas style={{ width: size, height: size }}>
      {ticks.map((t) => (
        <Line
          key={t.idx}
          p1={t.p1}
          p2={t.p2}
          color={t.isMajor ? majorTickColor : tickColor}
          strokeWidth={t.isMajor ? 1.5 : 1}
        />
      ))}
      {arcPath && (
        <Path
          path={arcPath}
          color={trackColor}
          style="stroke"
          strokeWidth={strokeWidth}
          strokeCap="round"
        />
      )}
      {progress > 0 && arcPath && (
        <Path
          path={arcPath}
          color={accentColor}
          style="stroke"
          strokeWidth={strokeWidth}
          strokeCap="round"
          start={0}
          end={trimmedEnd}
        />
      )}
    </Canvas>
  );
}

/**
 * Calibrated Mechanical 240° Dial (`Skia` on GPU devices, `react-native-svg` fallback on Web/Jest).
 * Precision bezel ticks + spring-driven arc sweep + tabular numeric center readout.
 */
export const WeeklyCadenceDial = React.memo(function WeeklyCadenceDial({
  progress,
  primaryValue,
  label,
  size = 96,
  accentActive = true,
}: WeeklyCadenceDialProps): React.JSX.Element {
  const tokens = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const useSkia = isSkiaGpuAvailable();
  const strokeWidth = 6;
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - strokeWidth - 7;
  const outerR = size / 2 - 1.5;

  const trackD = useMemo(
    () => describeArcSvg(cx, cy, radius, START_ANGLE_DEG, START_ANGLE_DEG + SWEEP_ANGLE_DEG),
    [cx, cy, radius]
  );

  const activeEndDeg = START_ANGLE_DEG + SWEEP_ANGLE_DEG * clamped;
  const activeD = useMemo(
    () => (clamped > 0 ? describeArcSvg(cx, cy, radius, START_ANGLE_DEG, activeEndDeg) : ''),
    [cx, cy, radius, clamped, activeEndDeg]
  );

  const svgTicks = useMemo(() => {
    return Array.from({ length: TICK_COUNT }, (_, idx) => {
      const ratio = idx / (TICK_COUNT - 1);
      const rad = degToRad(START_ANGLE_DEG + ratio * SWEEP_ANGLE_DEG);
      const isMajor = idx % 6 === 0;
      const innerR = outerR - (isMajor ? 5 : 3);
      return {
        idx,
        isMajor,
        x1: cx + innerR * Math.cos(rad),
        y1: cy + innerR * Math.sin(rad),
        x2: cx + outerR * Math.cos(rad),
        y2: cy + outerR * Math.sin(rad),
      };
    });
  }, [cx, cy, outerR]);

  const accentColor = accentActive ? tokens.color.accent.ember : tokens.color.text.secondary;

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {useSkia ? (
        <SkiaDialCanvas
          size={size}
          progress={clamped}
          accentColor={accentColor}
          trackColor={tokens.color.bg.well}
          tickColor={tokens.color.border.hairline}
          majorTickColor={tokens.color.text.muted}
          strokeWidth={strokeWidth}
        />
      ) : (
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {svgTicks.map((t) => (
            <SvgLine
              key={t.idx}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke={t.isMajor ? tokens.color.text.muted : tokens.color.border.hairline}
              strokeWidth={t.isMajor ? 1.5 : 1}
            />
          ))}
          <SvgPath
            d={trackD}
            stroke={tokens.color.bg.well}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
          {clamped > 0 && (
            <SvgPath
              d={activeD}
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              fill="none"
            />
          )}
        </Svg>
      )}

      <View pointerEvents="none" style={styles.centerOverlay}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[
            styles.valueText,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.monoBold,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          {primaryValue}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.labelText,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.body,
            },
          ]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  centerOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  valueText: {
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  labelText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
  },
});
