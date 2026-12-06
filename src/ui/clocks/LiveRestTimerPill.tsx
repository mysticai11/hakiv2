import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Line as SvgLine, Path as SvgPath } from 'react-native-svg';
import { formatRest } from '../../domain/formatters';
import { computeRestTimerSnapshot } from '../../domain/timers';
import { isSkiaGpuAvailable } from '../../graphics/skiaGuard';
import { playRestCompleteCue } from '../../native/audio';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const RING_SIZE = 38;
const RING_STROKE = 3.5;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2 - 2.5;
const TICK_COUNT = 12;

function describeChronographArc(
  cx: number,
  cy: number,
  radius: number,
  fraction: number
): string {
  const clamped = Math.max(0, Math.min(1, fraction));
  if (clamped <= 0) return '';
  if (clamped >= 0.999) {
    return `M ${cx} ${cy - radius} A ${radius} ${radius} 0 1 1 ${cx - 0.01} ${cy - radius}`;
  }
  const startRad = -Math.PI / 2;
  const endRad = startRad + clamped * Math.PI * 2;
  const sx = cx + radius * Math.cos(startRad);
  const sy = cy + radius * Math.sin(startRad);
  const ex = cx + radius * Math.cos(endRad);
  const ey = cy + radius * Math.sin(endRad);
  const largeArc = clamped > 0.5 ? 1 : 0;
  return `M ${sx} ${sy} A ${radius} ${radius} 0 ${largeArc} 1 ${ex} ${ey}`;
}

function SkiaChronographDial({
  fraction,
  accentColor,
  trackColor,
  tickColor,
}: {
  readonly fraction: number;
  readonly accentColor: string;
  readonly trackColor: string;
  readonly tickColor: string;
}): React.JSX.Element {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const skiaMod = require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  const { Canvas, Circle: SkiaCircle, Line, Path, Skia, vec } = skiaMod;

  const cx = RING_SIZE / 2;
  const cy = RING_SIZE / 2;

  const arcPath = useMemo(() => {
    const d = describeChronographArc(cx, cy, RING_RADIUS, Math.max(0.01, fraction));
    return d ? Skia.Path.MakeFromSVGString(d) : null;
  }, [Skia, cx, cy, fraction]);

  useEffect(() => {
    return () => {
      arcPath?.dispose?.();
    };
  }, [arcPath]);

  const ticks = useMemo(() => {
    const outerR = RING_SIZE / 2 - 0.5;
    const innerR = outerR - 2.5;
    return Array.from({ length: TICK_COUNT }, (_, idx) => {
      const rad = (idx / TICK_COUNT) * Math.PI * 2 - Math.PI / 2;
      return {
        idx,
        p1: vec(cx + innerR * Math.cos(rad), cy + innerR * Math.sin(rad)),
        p2: vec(cx + outerR * Math.cos(rad), cy + outerR * Math.sin(rad)),
      };
    });
  }, [cx, cy, vec]);

  return (
    <Canvas style={{ width: RING_SIZE, height: RING_SIZE }}>
      {ticks.map((t) => (
        <Line key={t.idx} p1={t.p1} p2={t.p2} color={tickColor} strokeWidth={1} />
      ))}
      <SkiaCircle cx={cx} cy={cy} r={RING_RADIUS} color={trackColor} style="stroke" strokeWidth={RING_STROKE} />
      {fraction > 0 && arcPath && (
        <Path
          path={arcPath}
          color={accentColor}
          style="stroke"
          strokeWidth={RING_STROKE}
          strokeCap="round"
        />
      )}
    </Canvas>
  );
}

function TimerActionButton({
  label,
  accessibilityLabel,
  textColor,
  backgroundColor,
  isEmphasized = false,
  onPress,
}: {
  readonly label: string;
  readonly accessibilityLabel: string;
  readonly textColor: string;
  readonly backgroundColor: string;
  readonly isEmphasized?: boolean;
  readonly onPress: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        if (!reducedMotion) {
          scale.value = withSpring(0.95, tokens.motion.spring.snappy);
        }
      }}
      onPressOut={() => {
        if (!reducedMotion) {
          scale.value = withSpring(1, tokens.motion.spring.snappy);
        }
      }}
      onPress={onPress}
      style={[
        styles.actionBtn,
        animStyle,
        {
          backgroundColor,
          borderRadius: tokens.radius.pill,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.25}
        style={[
          styles.actionText,
          {
            color: textColor,
            fontFamily: isEmphasized
              ? tokens.typography.family.heading
              : tokens.typography.family.monoBold,
            fontWeight: isEmphasized
              ? tokens.typography.weight.bold
              : tokens.typography.weight.semibold,
          },
        ]}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

/**
 * Isolated Compact Active Rest-Timer Floating Capsule:
 * - Circular progress ring + large tabular countdown (`20 sp` JetBrainsMono-Bold).
 * - Full >= 44 dp spring-animated `−15s`, `+15s`, and `Skip`/`Dismiss` buttons.
 * - Subscribes solely to persisted `restTimer` timestamp state + `AppState` foreground resync.
 */
export const LiveRestTimerPill = React.memo(function LiveRestTimerPill(): React.JSX.Element | null {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);

  const [snapshot, setSnapshot] = useState(() => computeRestTimerSnapshot(restTimer, Date.now()));
  const firedExpiryRef = useRef<number | null>(null);

  useEffect(() => {
    const sync = (): void => {
      const next = computeRestTimerSnapshot(restTimer, Date.now());
      setSnapshot(next);
      if (next.status === 'expired' && next.endsAtMs !== null && firedExpiryRef.current !== next.endsAtMs) {
        firedExpiryRef.current = next.endsAtMs;
        haptics.restComplete();
        void playRestCompleteCue();
      }
    };

    sync();
    if (restTimer.acknowledged || restTimer.endsAtMs === null) return undefined;

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });

    const id = setInterval(sync, 500);
    return () => {
      clearInterval(id);
      appSub.remove();
    };
  }, [restTimer]);

  const useSkia = isSkiaGpuAvailable();
  const isExpired = snapshot.status === 'expired';
  const progressFraction = isExpired
    ? 1
    : Math.max(0, Math.min(1, snapshot.progressPct / 100));
  const arcD = useMemo(
    () => describeChronographArc(RING_SIZE / 2, RING_SIZE / 2, RING_RADIUS, progressFraction),
    [progressFraction]
  );

  if (snapshot.status === 'idle') return null;

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.springify()}
      exiting={reducedMotion ? undefined : FadeOutDown.springify()}
      accessibilityRole="alert"
      style={[
        styles.pill,
        {
          backgroundColor: tokens.color.bg.dock,
          borderRadius: tokens.radius.card,
          boxShadow: tokens.shadow.surface,
          borderColor: isExpired ? tokens.color.accent.emberBorder : tokens.color.border.hairline,
        },
      ]}
    >
      <View style={styles.contentRow}>
        <View style={styles.leftMeta}>
          <View style={styles.ringWrap}>
            {useSkia ? (
              <SkiaChronographDial
                fraction={progressFraction}
                accentColor={tokens.color.accent.ember}
                trackColor={tokens.color.bg.surface2}
                tickColor={tokens.color.text.muted}
              />
            ) : (
              <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
                {Array.from({ length: TICK_COUNT }, (_, idx) => {
                  const rad = (idx / TICK_COUNT) * Math.PI * 2 - Math.PI / 2;
                  const outerR = RING_SIZE / 2 - 0.5;
                  const innerR = outerR - 2.5;
                  const cx = RING_SIZE / 2;
                  const cy = RING_SIZE / 2;
                  return (
                    <SvgLine
                      key={idx}
                      x1={cx + innerR * Math.cos(rad)}
                      y1={cy + innerR * Math.sin(rad)}
                      x2={cx + outerR * Math.cos(rad)}
                      y2={cy + outerR * Math.sin(rad)}
                      stroke={tokens.color.text.muted}
                      strokeWidth={1}
                    />
                  );
                })}
                <Circle
                  cx={RING_SIZE / 2}
                  cy={RING_SIZE / 2}
                  r={RING_RADIUS}
                  stroke={tokens.color.bg.surface2}
                  strokeWidth={RING_STROKE}
                  fill="none"
                />
                {arcD ? (
                  <SvgPath
                    d={arcD}
                    stroke={tokens.color.accent.ember}
                    strokeWidth={RING_STROKE}
                    strokeLinecap="round"
                    fill="none"
                  />
                ) : null}
              </Svg>
            )}
          </View>
          <View style={styles.timeStack}>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: isExpired ? tokens.color.accent.ember : tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.body,
                  fontSize: tokens.typography.size.caption,
                },
              ]}
            >
              {isExpired ? 'Rest complete' : 'Rest'}
            </Text>
            {!isExpired && (
              <Text
                maxFontSizeMultiplier={1.25}
                style={[
                  styles.countdown,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.cell,
                    fontFamily: tokens.typography.family.monoBold,
                  },
                ]}
              >
                {formatRest(snapshot.remainingSeconds)}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.actions}>
          {!isExpired && (
            <>
              <TimerActionButton
                label="−15s"
                accessibilityLabel="Subtract 15 seconds"
                textColor={tokens.color.text.secondary}
                backgroundColor={tokens.color.bg.surface2}
                onPress={() => {
                  haptics.lightTick();
                  void adjustRest(-15);
                }}
              />
              <TimerActionButton
                label="+15s"
                accessibilityLabel="Add 15 seconds"
                textColor={tokens.color.text.secondary}
                backgroundColor={tokens.color.bg.surface2}
                onPress={() => {
                  haptics.lightTick();
                  void adjustRest(15);
                }}
              />
            </>
          )}

          <TimerActionButton
            label={isExpired ? 'Dismiss' : 'Skip'}
            accessibilityLabel={isExpired ? 'Dismiss rest notification' : 'Skip rest timer'}
            textColor={tokens.color.text.primary}
            backgroundColor={isExpired ? tokens.color.accent.emberTint : tokens.color.bg.surface2}
            isEmphasized
            onPress={() => {
              haptics.lightTick();
              void dismissRest();
            }}
          />
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  pill: {
    marginHorizontal: 14,
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  contentRow: {
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeStack: {
    gap: 1,
  },
  label: {
    includeFontPadding: false,
  },
  countdown: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    minWidth: 48,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  actionText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
