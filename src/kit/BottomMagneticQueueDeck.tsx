import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  AnimatedProgressBar,
  Press,
  RollingNumber,
  dur,
  ease,
  haptic,
  press,
  spring,
} from '../motion';
import { useTheme } from '../theme';
import type { LoggerExerciseDraft } from './EffortlessLoggerStage';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const MINI_CHECK_LENGTH = 18;

export interface BottomMagneticQueueDeckProps {
  readonly exercises: readonly LoggerExerciseDraft[];
  readonly activeExerciseIndex: number;
  readonly onSelectExercise: (exerciseIndex: number) => void;
  readonly onSwapExercise?: (exerciseIndex: number) => void;
  /** Shared 0..1 expansion progress so parent stage can subtly recess (`scale: 0.97`). */
  readonly deckProgress?: SharedValue<number>;
}

interface QueueLiftPillProps {
  readonly exercise: LoggerExerciseDraft;
  readonly index: number;
  readonly isActive: boolean;
  readonly done: boolean;
  readonly innerRadius: number;
  readonly reducedMotion: boolean;
  readonly onMeasure: (idx: number, x: number, width: number) => void;
  readonly onPress: () => void;
}

function QueueLiftPill({
  exercise,
  index,
  isActive,
  done,
  innerRadius,
  reducedMotion,
  onMeasure,
  onPress,
}: QueueLiftPillProps): React.JSX.Element {
  const { palette, fonts, typeScale, spacing } = useTheme();
  const popScale = useSharedValue(1);
  const checkDraw = useSharedValue(done ? 1 : 0);
  const prevDoneRef = useRef(done);
  const prevActiveRef = useRef(isActive);

  useEffect(() => {
    const justDone = !prevDoneRef.current && done;
    prevDoneRef.current = done;
    if (done) {
      if (reducedMotion) {
        checkDraw.value = 1;
      } else if (justDone) {
        checkDraw.value = 0;
        checkDraw.value = withTiming(1, { duration: dur.base, easing: ease.out });
        popScale.value = withSequence(
          withSpring(1.07, spring.detent),
          withSpring(1, spring.settle)
        );
      } else {
        checkDraw.value = 1;
      }
    } else {
      checkDraw.value = 0;
    }
  }, [checkDraw, done, popScale, reducedMotion]);

  useEffect(() => {
    const justActivated = !prevActiveRef.current && isActive;
    prevActiveRef.current = isActive;
    if (justActivated && !reducedMotion) {
      popScale.value = withSequence(
        withSpring(1.05, spring.detent),
        withSpring(1, spring.settle)
      );
    }
  }, [isActive, popScale, reducedMotion]);

  const pillAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [{ scale: popScale.value }],
    };
  }, [reducedMotion]);

  const checkAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: MINI_CHECK_LENGTH * (1 - checkDraw.value),
  }));

  const textColor = isActive ? palette.ctaInk : done ? palette.sage : palette.inkSecondary;

  return (
    <Animated.View
      onLayout={(e) => {
        onMeasure(index, e.nativeEvent.layout.x, e.nativeEvent.layout.width);
      }}
      style={pillAnimStyle}
    >
      <Press
        testID={`logger-queue-chip-${index}`}
        accessibilityRole="button"
        accessibilityLabel={`Switch to exercise ${index + 1}: ${exercise.name}${done ? ', completed' : isActive ? ', active' : ''}`}
        accessibilityState={{ selected: isActive }}
        depth={press.button}
        haptics={false}
        onPress={onPress}
        style={[
          styles.tickerChip,
          {
            minHeight: 36,
            backgroundColor: isActive
              ? palette.ctaFill
              : done
                ? palette.sageSoft
                : palette.surface,
            borderColor: isActive
              ? palette.ctaFill
              : done
                ? palette.sage
                : palette.hairline,
            borderRadius: innerRadius,
            paddingHorizontal: spacing.sm,
          },
        ]}
      >
        <View style={styles.tickerChipContent}>
          {done ? (
            <Svg width={13} height={13} viewBox="0 0 14 14" fill="none">
              <AnimatedPath
                d="M2.5 7.4L5.6 10.4L11.5 3.8"
                stroke={textColor}
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={MINI_CHECK_LENGTH}
                animatedProps={checkAnimatedProps}
              />
            </Svg>
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              styles.tabnum,
              {
                color: textColor,
                fontFamily: isActive ? fonts.sansSemiBold : fonts.sansMedium,
                fontSize: typeScale.monoMicro.fontSize,
                maxWidth: 132,
              },
            ]}
          >
            {done ? exercise.name : `${index + 1} ${exercise.name}`}
          </Text>
        </View>
      </Press>
    </Animated.View>
  );
}

/**
 * Innovative Bottom Magnetic Queue Ticker & Pull-Up Deck (`A2`, Q2 Lock):
 * - Resting state: concentric recessed 44 dp thumb-zone kinetic ribbon anchored right inside the
 *   bottom action dock showing a rolling `— 1/6` queue counter pill + auto-centering completion pills.
 * - Upward pan gesture (or tap on the `— 1/6` pill) unfolds a spring-driven full session
 *   queue overlay with rubber-band over-pull, completion badges, 1-tap switching, and 1-tap Swap
 *   when gym equipment is occupied.
 */
export function BottomMagneticQueueDeck({
  exercises,
  activeExerciseIndex,
  onSelectExercise,
  onSwapExercise,
  deckProgress,
}: BottomMagneticQueueDeckProps): React.JSX.Element | null {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);

  const tickerScrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const stripWidthRef = useRef(0);
  const chipLayoutsRef = useRef<Record<number, { x: number; width: number }>>({});

  const openProgress = useSharedValue(0);
  const dragOffset = useSharedValue(0);
  const drawerHeight = Math.min(440, Math.round(windowHeight * 0.56));

  const centerChipAt = useCallback(
    (idx: number) => {
      const chip = chipLayoutsRef.current[idx];
      const viewportW = stripWidthRef.current;
      if (!chip || viewportW <= 0) return;
      const targetX = Math.max(0, chip.x + chip.width / 2 - viewportW / 2);
      tickerScrollRef.current?.scrollTo({ x: targetX, animated: !reducedMotion });
    },
    [reducedMotion]
  );

  useEffect(() => {
    centerChipAt(activeExerciseIndex);
  }, [activeExerciseIndex, centerChipAt]);

  const handleMeasureChip = useCallback(
    (idx: number, x: number, width: number) => {
      chipLayoutsRef.current[idx] = { x, width };
      if (idx === activeExerciseIndex && stripWidthRef.current > 0) {
        centerChipAt(idx);
      }
    },
    [activeExerciseIndex, centerChipAt]
  );

  const syncParentProgress = useCallback(
    (target: number) => {
      if (!deckProgress) return;
      deckProgress.value = reducedMotion ? target : withSpring(target, spring.settle);
    },
    [deckProgress, reducedMotion]
  );

  const openDeck = useCallback(() => {
    haptic.medium();
    setExpanded(true);
    dragOffset.value = 0;
    openProgress.value = reducedMotion ? 1 : withSpring(1, spring.sheet);
    syncParentProgress(1);
  }, [dragOffset, openProgress, reducedMotion, syncParentProgress]);

  const closeDeck = useCallback(
    (dismissVelocityY = 0) => {
      haptic.tick();
      if (reducedMotion) {
        dragOffset.value = 0;
        openProgress.value = 0;
        syncParentProgress(0);
        setExpanded(false);
        return;
      }
      const travel = Math.max(120, drawerHeight + 40);
      const currentProgress = Math.max(0, Math.min(1, openProgress.value - dragOffset.value / travel));
      dragOffset.value = 0;
      openProgress.value = currentProgress;
      const normalizedVelocity = -Math.max(0, dismissVelocityY) / travel;
      openProgress.value = withSpring(
        0,
        { ...spring.sheet, velocity: normalizedVelocity },
        (finished) => {
          'worklet';
          if (finished) {
            scheduleOnRN(setExpanded, false);
          }
        }
      );
      syncParentProgress(0);
    },
    [dragOffset, drawerHeight, openProgress, reducedMotion, syncParentProgress]
  );

  useEffect(() => {
    return () => {
      if (deckProgress) {
        deckProgress.value = 0;
      }
    };
  }, [deckProgress]);

  const pullUpGesture = React.useMemo(
    () =>
      Gesture.Pan()
        .enabled(Platform.OS !== 'web')
        .activeOffsetY([-14, 14])
        .failOffsetX([-12, 12])
        .onEnd((e) => {
          'worklet';
          if (e.translationY < -20 || e.velocityY < -240) {
            scheduleOnRN(openDeck);
          }
        }),
    [openDeck]
  );

  const dismissPanGesture = React.useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-8, 8])
        .onUpdate((e) => {
          'worklet';
          if (e.translationY < 0) {
            // Subtle logarithmic rubber-band resistance on over-pull upward
            const over = Math.abs(e.translationY);
            dragOffset.value = -(over / (1 + over * 0.045));
          } else {
            dragOffset.value = e.translationY;
          }
        })
        .onEnd((e) => {
          'worklet';
          if (e.translationY > 72 || e.velocityY > 420) {
            scheduleOnRN(closeDeck, e.velocityY);
          } else {
            dragOffset.value = reducedMotion ? 0 : withSpring(0, spring.settle);
          }
        }),
    [closeDeck, dragOffset, reducedMotion]
  );

  const scrimAnimStyle = useAnimatedStyle(() => ({
    opacity: openProgress.value * 0.72,
  }));

  const drawerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: (1 - openProgress.value) * (drawerHeight + 40) + dragOffset.value,
      },
    ],
  }));

  if (exercises.length <= 1) return null;

  const isExDone = (ex: LoggerExerciseDraft): boolean => {
    const working = ex.sets.filter((s) => s.setType !== 'warmup');
    return working.length > 0 && working.every((s) => s.isCompleted);
  };

  const completedCount = exercises.filter(isExDone).length;
  const trayPadding = 4;
  const concentricInnerRadius = Math.max(4, radii.md - trayPadding);

  const tickerContent = (
    <View
      testID="logger-queue-ticker"
      style={[
        styles.tickerShell,
        {
          backgroundColor: palette.well,
          borderColor: palette.wellBorder,
          borderRadius: radii.md,
          marginTop: spacing.xs,
          padding: trayPadding,
        },
      ]}
    >
      <Press
        testID="logger-queue-expand-btn"
        accessibilityRole="button"
        accessibilityLabel={`Open exercise queue. Exercise ${activeExerciseIndex + 1} of ${exercises.length}`}
        accessibilityHint="Swipe up or tap to unfold full workout queue and swap exercises"
        depth={press.button}
        haptics={false}
        onPress={openDeck}
        style={[
          styles.queueBadgeBtn,
          {
            minHeight: 36,
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.hairlineStrong,
            borderRadius: concentricInnerRadius,
            paddingHorizontal: spacing.xs,
          },
        ]}
      >
        <View style={[styles.microGrabber, { backgroundColor: palette.inkTertiary }]} />
        <View style={styles.counterCluster}>
          <RollingNumber
            value={String(activeExerciseIndex + 1)}
            numeric={activeExerciseIndex + 1}
            lineHeight={16}
            textStyle={[
              styles.tabnum,
              {
                color: palette.inkPrimary,
                fontFamily: fonts.monoBold,
                fontSize: typeScale.monoMicro.fontSize,
              },
            ]}
          />
          <Text
            style={[
              styles.tabnum,
              {
                color: palette.inkSecondary,
                fontFamily: fonts.monoBold,
                fontSize: typeScale.monoMicro.fontSize,
              },
            ]}
          >
            {`/${exercises.length}`}
          </Text>
        </View>
      </Press>

      <View
        style={styles.tickerStripWrap}
        onLayout={(e) => {
          stripWidthRef.current = e.nativeEvent.layout.width;
          centerChipAt(activeExerciseIndex);
        }}
      >
        <ScrollView
          ref={tickerScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          contentContainerStyle={{
            alignItems: 'center',
            gap: spacing.xs,
            paddingStart: spacing.xs,
            paddingEnd: spacing.xl,
          }}
        >
          {exercises.map((ex, idx) => (
            <QueueLiftPill
              key={ex.id}
              exercise={ex}
              index={idx}
              isActive={idx === activeExerciseIndex}
              done={isExDone(ex)}
              innerRadius={concentricInnerRadius}
              reducedMotion={reducedMotion}
              onMeasure={handleMeasureChip}
              onPress={() => {
                haptic.tick();
                onSelectExercise(idx);
              }}
            />
          ))}
        </ScrollView>

        {/* Right edge fade signaling horizontal scroll */}
        <Svg
          pointerEvents="none"
          width={28}
          height={36}
          style={styles.rightEdgeFade}
        >
          <Defs>
            <LinearGradient id="queueTickerFade" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={palette.well} stopOpacity="0" />
              <Stop offset="1" stopColor={palette.well} stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <Rect width="28" height="36" fill="url(#queueTickerFade)" />
        </Svg>
      </View>
    </View>
  );

  return (
    <>
      {/* Collapsed Magnetic Thumb-Zone Ticker (docked cleanly at the foot of lane3) */}
      {Platform.OS === 'web' ? tickerContent : <GestureDetector gesture={pullUpGesture}>{tickerContent}</GestureDetector>}

      {/* Unfolded Spring-Driven Bottom Magnetic Queue Deck */}
      {expanded ? (
        <View style={styles.overlayRoot} pointerEvents="box-none">
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: palette.scrim },
              scrimAnimStyle,
            ]}
          >
            <Press
              testID="logger-queue-backdrop"
              accessibilityRole="button"
              accessibilityLabel="Close exercise queue"
              scaleOnTap="none"
              haptics={false}
              onPress={closeDeck}
              style={StyleSheet.absoluteFill}
            >
              <View style={StyleSheet.absoluteFill} />
            </Press>
          </Animated.View>

          <Animated.View
            testID="logger-queue-deck-drawer"
            style={[
              styles.drawer,
              elevation.floating,
              {
                maxHeight: drawerHeight,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                borderTopLeftRadius: radii.sheet,
                borderTopRightRadius: radii.sheet,
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
              drawerAnimStyle,
            ]}
          >
            <View
              style={[
                styles.drawerHeader,
                {
                  borderBottomColor: palette.hairline,
                  paddingHorizontal: spacing.xl,
                  paddingTop: spacing.xs,
                  paddingBottom: spacing.sm,
                },
              ]}
            >
              <GestureDetector gesture={dismissPanGesture}>
                <View style={styles.grabberHitZone}>
                  <View style={[styles.sheetGrabber, { backgroundColor: palette.hairlineStrong }]} />
                </View>
              </GestureDetector>
              <View style={styles.drawerTitleRow}>
                <View>
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.sheetTitle.fontSize,
                      lineHeight: typeScale.sheetTitle.lineHeight,
                    }}
                  >
                    Session Queue
                  </Text>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkSecondary,
                        fontFamily: fonts.monoRegular,
                        fontSize: typeScale.monoMicro.fontSize,
                      },
                    ]}
                  >
                    {`${completedCount} of ${exercises.length} exercises done`}
                  </Text>
                </View>
                <Press
                  testID="logger-queue-close-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Close session queue"
                  onPress={closeDeck}
                  style={[
                    styles.closePill,
                    {
                      minHeight: targets.min,
                      paddingHorizontal: spacing.md,
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.sansSemiBold,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    Done
                  </Text>
                </Press>
              </View>
              <View style={{ width: '100%' }}>
                <AnimatedProgressBar
                  progress={exercises.length > 0 ? completedCount / exercises.length : 0}
                  tone="sage"
                  height={5}
                />
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingVertical: spacing.sm,
                gap: spacing.xs,
              }}
            >
              {exercises.map((ex, idx) => {
                const isActive = idx === activeExerciseIndex;
                const done = isExDone(ex);
                const doneSets = ex.sets.filter((s) => s.isCompleted).length;
                return (
                  <View key={ex.id}>
                    <View
                      style={[
                        styles.deckRow,
                        {
                          backgroundColor: isActive ? palette.surfaceElevated : palette.well,
                          borderColor: isActive
                            ? palette.accentBorder
                            : done
                              ? palette.sage
                              : palette.wellBorder,
                          borderRadius: radii.md,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs,
                          gap: spacing.sm,
                        },
                      ]}
                    >
                      <Press
                        testID={`logger-queue-row-${idx}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Focus ${ex.name}`}
                        accessibilityState={{ selected: isActive }}
                        depth={press.card}
                        haptics={false}
                        onPress={() => {
                          haptic.light();
                          onSelectExercise(idx);
                          closeDeck();
                        }}
                        style={styles.deckRowMain}
                      >
                        <View
                          style={[
                            styles.statusDot,
                            {
                              backgroundColor: done
                                ? palette.sage
                                : isActive
                                  ? palette.accent
                                  : palette.hairlineStrong,
                            },
                          ]}
                        />
                        <View style={styles.deckRowText}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: palette.inkPrimary,
                              fontFamily: isActive ? fonts.sansSemiBold : fonts.sansMedium,
                              fontSize: typeScale.body.fontSize,
                            }}
                          >
                            {ex.name}
                          </Text>
                          <Text
                            style={[
                              styles.tabnum,
                              {
                                color: done ? palette.sage : palette.inkSecondary,
                                fontFamily: fonts.monoRegular,
                                fontSize: typeScale.monoMicro.fontSize,
                              },
                            ]}
                          >
                            {done
                              ? `Complete   ${doneSets}/${ex.sets.length} sets`
                              : isActive
                                ? `Active   ${doneSets}/${ex.sets.length} sets`
                                : `Queued   ${doneSets}/${ex.sets.length} sets`}
                          </Text>
                        </View>
                      </Press>

                      {onSwapExercise ? (
                        <Press
                          testID={`logger-queue-swap-${idx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Swap ${ex.name}`}
                          depth={press.button}
                          haptics={false}
                          onPress={() => {
                            haptic.light();
                            closeDeck();
                            onSwapExercise(idx);
                          }}
                          style={[
                            styles.swapPill,
                            {
                              minHeight: targets.min,
                              paddingHorizontal: spacing.sm,
                              backgroundColor: palette.surface,
                              borderColor: palette.hairlineStrong,
                              borderRadius: radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: palette.inkPrimary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            Swap
                          </Text>
                        </Press>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tickerShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 44,
    overflow: 'hidden',
  },
  queueBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  counterCluster: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  microGrabber: {
    width: 10,
    height: 3,
    borderRadius: 99,
  },
  tickerStripWrap: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tickerChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickerChipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rightEdgeFade: {
    position: 'absolute',
    end: 0,
    top: 0,
    bottom: 0,
  },
  overlayRoot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
    zIndex: 9999,
    elevation: 9999,
  },
  drawer: {
    borderTopWidth: 1,
    borderStartWidth: 1,
    borderEndWidth: 1,
    overflow: 'hidden',
  },
  drawerHeader: {
    borderBottomWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  grabberHitZone: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  sheetGrabber: {
    width: 36,
    height: 4,
    borderRadius: 99,
  },
  drawerTitleRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closePill: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 54,
  },
  deckRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
  },
  deckRowText: {
    flex: 1,
    minWidth: 0,
  },
  swapPill: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
