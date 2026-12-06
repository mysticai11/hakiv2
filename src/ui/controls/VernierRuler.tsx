import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useAnimatedReaction,
  useSharedValue,
  withDecay,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  clampVernierValue,
  getVernierTickKind,
  snapVernierValue,
  valueToVernierStepIndex,
} from '../../domain/vernier';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';

export interface VernierRulerProps {
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Number of steps between major labelled ticks (e.g., 10 for 0.1->1.0, 5 for 1->5 min). */
  readonly majorEvery: number;
  /** Optional number of steps between mid-height ticks (e.g., 5 for 0.5 kg). */
  readonly midEvery?: number;
  /** Horizontal distance in dp between adjacent minor ticks (default 11). */
  readonly pxPerStep?: number;
  /** Ruler track height in dp (default 58). */
  readonly height?: number;
  /** Optional formatter for major tick labels (defaults to integer string). */
  readonly formatMajorLabel?: (tickValue: number) => string;
  readonly accessibilityLabel: string;
  readonly onChange: (nextValue: number) => void;
}

interface VisibleTick {
  readonly stepIdx: number;
  readonly x: number;
  readonly kind: 'major' | 'mid' | 'minor';
  readonly label: string | null;
}

/**
 * 120 Hz Hardware-Instrument Vernier Ruler (Braun / Leica tactile dial):
 * - Stationary `2 px` Ember center needle over a recessed `bg.well` calibrated tick scale.
 * - Strict horizontal pan lock (`activeOffsetX([-6, 6])` + `failOffsetY([-14, 14])`) inside
 *   `GestureHandlerRootView` so horizontal scrubbing inside `TrueSheet` NEVER drags the sheet.
 * - Reanimated inertial decay (`withDecay`) + crisp magnetic snap (`withSpring`) + `haptics.clockTick()`
 *   on every crossed step.
 */
export function VernierRuler({
  value,
  min,
  max,
  step,
  majorEvery,
  midEvery,
  pxPerStep = 11,
  height = 58,
  formatMajorLabel,
  accessibilityLabel,
  onChange,
}: VernierRulerProps): React.JSX.Element {
  const tokens = useTheme();
  const [trackWidth, setTrackWidth] = useState(320);

  const clampedValue = clampVernierValue(value, min, max);
  const totalSteps = Math.max(1, Math.round((max - min) / step));
  const maxOffsetPx = totalSteps * pxPerStep;

  // Shared offset in px from `min` (increases as value increases)
  const offsetPx = useSharedValue(((clampedValue - min) / step) * pxPerStep);
  const startOffsetPx = useSharedValue(offsetPx.value);
  const isDragging = useSharedValue(false);

  // Local display value drives crisp SVG tick rendering at display refresh rate
  const [displayOffsetPx, setDisplayOffsetPx] = useState(offsetPx.value);
  const lastEmittedStepRef = useRef<number>(valueToVernierStepIndex(clampedValue, min, step));

  // Sync external value changes (e.g., stepper buttons or inline input entry) smoothly
  useEffect(() => {
    if (isDragging.value) return;
    const targetPx = ((clampedValue - min) / step) * pxPerStep;
    lastEmittedStepRef.current = valueToVernierStepIndex(clampedValue, min, step);
    offsetPx.value = targetPx;
    setDisplayOffsetPx(targetPx);
  }, [clampedValue, min, step, pxPerStep, isDragging, offsetPx]);

  const emitFromOffset = useCallback(
    (px: number, fireHaptic: boolean) => {
      setDisplayOffsetPx(px);
      const rawValue = min + (px / pxPerStep) * step;
      const snapped = snapVernierValue(rawValue, min, max, step);
      const stepIdx = valueToVernierStepIndex(snapped, min, step);
      if (stepIdx !== lastEmittedStepRef.current) {
        lastEmittedStepRef.current = stepIdx;
        if (fireHaptic) {
          haptics.clockTick();
        }
        onChange(snapped);
      }
    },
    [min, max, step, pxPerStep, onChange]
  );

  useAnimatedReaction(
    () => offsetPx.value,
    (current, prev) => {
      if (prev === null || Math.abs(current - prev) < 0.25) return;
      scheduleOnRN(emitFromOffset, current, isDragging.value);
    },
    [emitFromOffset]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onBegin(() => {
          cancelAnimation(offsetPx);
          isDragging.value = true;
          startOffsetPx.value = offsetPx.value;
        })
        .onUpdate((e) => {
          // Dragging left (negative translationX) slides scale left -> higher value under needle
          const next = Math.max(0, Math.min(maxOffsetPx, startOffsetPx.value - e.translationX));
          offsetPx.value = next;
        })
        .onEnd((e) => {
          const velocityPx = -e.velocityX;
          if (Math.abs(velocityPx) > 120) {
            offsetPx.value = withDecay(
              {
                velocity: velocityPx,
                clamp: [0, maxOffsetPx],
                deceleration: 0.992,
              },
              (finished) => {
                if (finished) {
                  const snappedStep = Math.round(offsetPx.value / pxPerStep);
                  const snappedPx = Math.max(0, Math.min(maxOffsetPx, snappedStep * pxPerStep));
                  offsetPx.value = withSpring(snappedPx, {
                    stiffness: 420,
                    damping: 32,
                    mass: 0.6,
                  });
                  isDragging.value = false;
                }
              }
            );
          } else {
            const snappedStep = Math.round(offsetPx.value / pxPerStep);
            const snappedPx = Math.max(0, Math.min(maxOffsetPx, snappedStep * pxPerStep));
            offsetPx.value = withSpring(snappedPx, {
              stiffness: 420,
              damping: 32,
              mass: 0.6,
            });
            isDragging.value = false;
          }
        })
        .onFinalize(() => {
          isDragging.value = false;
        }),
    [maxOffsetPx, pxPerStep, offsetPx, startOffsetPx, isDragging]
  );

  const handleLayout = (e: LayoutChangeEvent): void => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 40 && w !== trackWidth) setTrackWidth(w);
  };

  // Compute only the ticks currently visible inside the viewport window
  const centerX = trackWidth / 2;
  const visibleTicks = useMemo<VisibleTick[]>(() => {
    const centerStep = displayOffsetPx / pxPerStep;
    const halfVisibleSteps = Math.ceil(trackWidth / 2 / pxPerStep) + 2;
    const startIdx = Math.max(0, Math.floor(centerStep - halfVisibleSteps));
    const endIdx = Math.min(totalSteps, Math.ceil(centerStep + halfVisibleSteps));

    const out: VisibleTick[] = [];
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const x = centerX + (idx * pxPerStep - displayOffsetPx);
      const kind = getVernierTickKind(idx, majorEvery, midEvery);
      let label: string | null = null;
      if (kind === 'major') {
        const tickVal = snapVernierValue(min + idx * step, min, max, step);
        label = formatMajorLabel ? formatMajorLabel(tickVal) : String(Math.round(tickVal));
      }
      out.push({ stepIdx: idx, x, kind, label });
    }
    return out;
  }, [
    displayOffsetPx,
    pxPerStep,
    trackWidth,
    totalSteps,
    centerX,
    majorEvery,
    midEvery,
    min,
    max,
    step,
    formatMajorLabel,
  ]);

  const tickBaselineY = height - 18;

  return (
    <GestureHandlerRootView style={styles.root}>
      <GestureDetector gesture={panGesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={accessibilityLabel}
          accessibilityValue={{
            min,
            max,
            now: clampedValue,
          }}
          onLayout={handleLayout}
          style={[
            styles.track,
            {
              height,
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.md,
              boxShadow: tokens.shadow.well,
            },
          ]}
        >
          {/* Calibrated Tick Scale */}
          <View style={[StyleSheet.absoluteFill, styles.pointerNone]}>
            <Svg width={trackWidth} height={height}>
              {visibleTicks.map((tick) => {
                const tickHeight =
                  tick.kind === 'major' ? 22 : tick.kind === 'mid' ? 15 : 10;
                const strokeWidth = tick.kind === 'major' ? 1.5 : 1;
                const distRatio = Math.min(1, Math.abs(tick.x - centerX) / (trackWidth * 0.52));
                const opacity = Math.max(0.18, 1 - distRatio * 0.78);
                const strokeColor =
                  tick.kind === 'major'
                    ? tokens.color.text.primary
                    : tick.kind === 'mid'
                      ? tokens.color.text.secondary
                      : tokens.color.border.control;

                return (
                  <Line
                    key={tick.stepIdx}
                    x1={tick.x}
                    y1={tickBaselineY - tickHeight}
                    x2={tick.x}
                    y2={tickBaselineY}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    opacity={opacity}
                  />
                );
              })}
            </Svg>
          </View>

          {/* Major Tick Numeric Labels */}
          <View style={[styles.labelsOverlay, styles.pointerNone]}>
            {visibleTicks.map((tick) => {
              if (!tick.label) return null;
              const distRatio = Math.min(1, Math.abs(tick.x - centerX) / (trackWidth * 0.48));
              const opacity = Math.max(0.15, 1 - distRatio * 0.82);
              return (
                <Text
                  key={`lbl_${tick.stepIdx}`}
                  style={[
                    styles.majorLabel,
                    {
                      left: tick.x - 22,
                      opacity,
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {tick.label}
                </Text>
              );
            })}
          </View>

          {/* Stationary Center Ember Needle (`2 px`) */}
          <View
            style={[
              styles.needle,
              styles.pointerNone,
              {
                left: centerX - 1,
                height: height - 20,
                backgroundColor: tokens.color.accent.ember,
              },
            ]}
          />
          <View
            style={[
              styles.needleCrown,
              styles.pointerNone,
              {
                left: centerX - 3,
                backgroundColor: tokens.color.accent.ember,
              },
            ]}
          />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  track: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  labelsOverlay: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    height: 14,
  },
  majorLabel: {
    position: 'absolute',
    width: 44,
    textAlign: 'center',
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  needle: {
    position: 'absolute',
    top: 4,
    width: 2,
    borderRadius: 1,
  },
  needleCrown: {
    position: 'absolute',
    top: 2,
    width: 6,
    height: 3,
    borderRadius: 1.5,
  },
  pointerNone: {
    pointerEvents: 'none',
  },
});
