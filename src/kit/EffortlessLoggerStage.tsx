import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  formatLoadNumber,
  formatLoadWithUnit,
  formatRest,
  plural,
  unitToKg,
} from '../domain/formatters';
import type { SetType, WeightUnit } from '../domain/types';
import { deriveLoggerExerciseViewState } from '../domain/workout/loggerTransitions';
import {
  AnimatedProgressRing,
  LIST_LAYOUT_SPRING,
  Press,
  RollingNumber,
  dur,
  ease,
  formatClock,
  haptic,
  press,
  spring,
  stepLoadWithClamp,
  useHoldRepeat,
} from '../motion';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';
import { BottomMagneticQueueDeck } from './BottomMagneticQueueDeck';
import { MoreDotsIcon } from './Icons';
import { SlidingTrackSelector } from './SlidingTrackSelector';
import { TactileButton } from './TactileButton';
import { useToast } from './ToastSnackbar';

export interface LoggerSetDraft {
  readonly id: string;
  readonly weightKg: number | null;
  readonly reps: number;
  readonly rir: number;
  readonly setType: SetType;
  readonly isCompleted: boolean;
}

export interface LoggerExerciseDraft {
  readonly id: string;
  readonly exerciseId: string;
  readonly name: string;
  readonly muscleGroup: string;
  readonly bodyweight?: boolean;
  readonly lastWeightKg: number | null;
  readonly lastReps: number;
  readonly targetWeightKg: number | null;
  readonly targetReps: number;
  readonly defaultRestSec: number;
  readonly sets: readonly LoggerSetDraft[];
}

export interface LogSetOverrides {
  readonly weightKg?: number | null;
  readonly reps?: number;
}

export interface EffortlessLoggerStageProps {
  readonly sessionTitle: string;
  readonly unit: WeightUnit;
  readonly weightStepKg?: number;
  readonly exercises: readonly LoggerExerciseDraft[];
  readonly activeExerciseIndex: number;
  readonly activeSetIndex: number;
  readonly restRemainingSec: number;
  readonly restTotalSec: number;
  readonly canUndoLastLog: boolean;
  readonly onSelectSet: (exerciseIdx: number, setIdx: number) => void;
  readonly onSelectExercise?: (exerciseIdx: number) => void;
  readonly onSwapExercise?: (exerciseIdx: number) => void;
  readonly onAddSet: (exerciseIdx: number) => void;
  readonly onChangeWeightKg: (exerciseIdx: number, setIdx: number, nextKg: number | null) => void;
  readonly onChangeReps: (exerciseIdx: number, setIdx: number, nextReps: number) => void;
  readonly onChangeRir: (exerciseIdx: number, setIdx: number, nextRir: number) => void;
  readonly onLogActiveSet: (overrides?: LogSetOverrides) => void;
  readonly onUndoLastLog: (boundSetId?: string) => void;
  readonly onAddRestSeconds: (deltaSec: number) => void;
  readonly onSkipRest: () => void;
  readonly onOpenLiftMenu?: () => void;
  readonly onAddFirstExercise?: () => void;
  readonly prescriptionHint?: string | null;
  readonly loadModeLabel?: string | null;
  readonly onCycleLoadMode?: () => void;
  readonly exerciseNote?: string | null;
  readonly supersetBadge?: string | null;
}

const RIR_VALUES = [0, 1, 2, 3, 4] as const;

const RIR_DESCRIPTIONS: Readonly<Record<number, string>> = {
  0: 'Max effort',
  1: '1 left in tank',
  2: 'Solid control',
  3: 'Moderate effort',
  4: 'Warm / crisp speed',
};

function AnimatedSetPill({
  setItem,
  index,
  isCurrent,
  reducedMotion,
  onSelect,
}: {
  readonly setItem: LoggerSetDraft;
  readonly index: number;
  readonly isCurrent: boolean;
  readonly reducedMotion: boolean;
  readonly onSelect: () => void;
}): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const focusSpring = useSharedValue(isCurrent ? 1 : 0);
  const popScale = useSharedValue(1);
  const fillSweep = useSharedValue(setItem.isCompleted ? 1 : 0);
  const [pillWidth, setPillWidth] = useState(0);
  const prevCompletedRef = useRef(setItem.isCompleted);

  useEffect(() => {
    if (reducedMotion) {
      focusSpring.value = isCurrent ? 1 : 0;
      return;
    }
    focusSpring.value = withSpring(isCurrent ? 1 : 0, spring.switch);
  }, [focusSpring, isCurrent, reducedMotion]);

  useEffect(() => {
    const justCompleted = !prevCompletedRef.current && setItem.isCompleted;
    prevCompletedRef.current = setItem.isCompleted;
    if (setItem.isCompleted) {
      if (reducedMotion) {
        fillSweep.value = 1;
      } else if (justCompleted) {
        fillSweep.value = 0;
        fillSweep.value = withTiming(1, { duration: dur.base, easing: ease.out });
        popScale.value = withSequence(
          withSpring(1.06, spring.detent),
          withSpring(1, spring.settle)
        );
      } else {
        fillSweep.value = 1;
      }
    } else {
      fillSweep.value = reducedMotion ? 0 : withTiming(0, { duration: dur.fast, easing: ease.out });
    }
  }, [fillSweep, popScale, reducedMotion, setItem.isCompleted]);

  const pillAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [
        { translateY: -focusSpring.value * 1.5 },
        { scale: popScale.value * (1 + focusSpring.value * 0.02) },
      ],
    };
  }, [reducedMotion]);

  const fillSweepStyle = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, fillSweep.value));
    if (pillWidth <= 0) {
      return {
        opacity: p > 0.01 ? 1 : 0,
        transform: [{ scaleX: Math.max(0.001, p) }],
      };
    }
    const tx = -((1 - p) * pillWidth) / 2;
    return {
      opacity: p > 0.01 ? 1 : 0,
      transform: [{ translateX: tx }, { scaleX: Math.max(0.001, p) }],
    };
  }, [pillWidth]);

  const prefix = setItem.isCompleted ? '✓ ' : '';
  const tag =
    setItem.setType === 'warmup'
      ? ' WU'
      : setItem.setType === 'drop'
        ? ' Drop'
        : setItem.setType === 'failure'
          ? ' Fail'
          : '';

  return (
    <Animated.View style={pillAnimStyle}>
      <Press
        testID={`logger-set-pill-${index}`}
        accessibilityRole="tab"
        accessibilityLabel={`Set ${index + 1}${setItem.isCompleted ? ' completed' : ''}`}
        accessibilityState={{ selected: isCurrent }}
        haptics={false}
        onPress={onSelect}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && w !== pillWidth) setPillWidth(w);
        }}
        style={[
          styles.setPill,
          {
            minHeight: targets.min,
            paddingHorizontal: spacing.md,
            borderRadius: radii.pill,
            borderWidth: 1,
            overflow: 'hidden',
            backgroundColor: isCurrent ? palette.accentSoft : palette.well,
            borderColor: isCurrent
              ? palette.accent
              : setItem.isCompleted
                ? palette.sage
                : palette.wellBorder,
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: palette.sageSoft },
            fillSweepStyle,
          ]}
        />
        <Text
          style={[
            styles.tabnum,
            {
              color: setItem.isCompleted
                ? palette.sage
                : isCurrent
                  ? palette.accent
                  : palette.inkSecondary,
              fontFamily: isCurrent ? fonts.monoBold : fonts.monoMedium,
              fontSize: typeScale.monoMeta.fontSize,
            },
          ]}
        >
          {`${prefix}Set ${index + 1}${tag}`}
        </Text>
      </Press>
    </Animated.View>
  );
}

/**
 * Compact 120Hz Active Workout Logger (`A1–A5`, `A7`, `T2`, `B3`, `B9`):
 * - Fits cleanly on `360 × 640 dp` displays with zero forced scroll or title clipping (`A3`).
 * - Single-source `deriveLoggerExerciseViewState` drives pills, CTA, and inline `"Next exercise ->"` (`A2`, `A4`).
 * - Fixed `48 dp` Rest Pill with inset `40 dp` `+30s` and `×` buttons + `RollingNumber` (`A5`).
 * - `RollingNumber` + `useHoldRepeat` + `stepLoad` + single-layer `<Rail>` (`A7`, `T10`).
 * - Anchors root `ToastSnackbar` strictly `8 dp` above `lane3` (`A1`) with exercise-bound em-dash Undo (`A2`).
 * - Hosts the thumb-zone `BottomMagneticQueueDeck` inside `lane3` with subtle background recess.
 */
export function EffortlessLoggerStage({
  sessionTitle,
  unit,
  weightStepKg: propWeightStepKg,
  exercises,
  activeExerciseIndex,
  activeSetIndex,
  restRemainingSec,
  restTotalSec,
  canUndoLastLog: _canUndoLastLog,
  onSelectSet,
  onSelectExercise,
  onSwapExercise,
  onAddSet,
  onChangeWeightKg,
  onChangeReps,
  onChangeRir,
  onLogActiveSet,
  onUndoLastLog,
  onAddRestSeconds,
  onSkipRest,
  onOpenLiftMenu,
  onAddFirstExercise,
  prescriptionHint,
  loadModeLabel,
  onCycleLoadMode,
  exerciseNote,
  supersetBadge,
}: EffortlessLoggerStageProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const { showToast, setToastAnchor, dismissIfExerciseChanged } = useToast();

  const repsInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [editingWeight, setEditingWeight] = useState<string | null>(null);
  const [editingReps, setEditingReps] = useState<string | null>(null);
  const [weightFocused, setWeightFocused] = useState(false);
  const [repsFocused, setRepsFocused] = useState(false);
  const editingWeightRef = useRef<string | null>(null);
  const editingRepsRef = useRef<string | null>(null);

  // Per-setId + 600ms idempotent log guard (`T2`)
  const lastLogGuardRef = useRef<{ setId: string; atMs: number }>({ setId: '', atMs: 0 });
  const onUndoLastLogRef = useRef(onUndoLastLog);
  onUndoLastLogRef.current = onUndoLastLog;

  const [ctaMorphing, setCtaMorphing] = useState(false);
  const ctaMorphTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueDeckProgress = useSharedValue(0);
  const exEnterProgress = useSharedValue(1);
  const exEnterDir = useSharedValue(1);
  const nextCardProgress = useSharedValue(0);
  const stepperRecoilY = useSharedValue(0);

  useEffect(() => {
    return () => {
      if (ctaMorphTimerRef.current) {
        clearTimeout(ctaMorphTimerRef.current);
      }
    };
  }, []);

  const setWeightDraft = (next: string | null) => {
    editingWeightRef.current = next;
    setEditingWeight(next);
  };

  const setRepsDraft = (next: string | null) => {
    editingRepsRef.current = next;
    setEditingReps(next);
  };

  const viewState = useMemo(
    () => deriveLoggerExerciseViewState(exercises, activeExerciseIndex, activeSetIndex),
    [exercises, activeExerciseIndex, activeSetIndex]
  );

  const safeExIdx = viewState?.activeExerciseIndex ?? 0;
  const safeSetIdx = viewState?.activeSetIndex ?? 0;
  const activeExercise = exercises[safeExIdx] ?? exercises[0];
  const activeSet = activeExercise?.sets[safeSetIdx] ?? activeExercise?.sets[0];
  const activeExerciseId = activeExercise?.id ?? null;

  const prevExIdxRef = useRef(safeExIdx);
  const exSlideDirRef = useRef<1 | -1>(1);
  if (safeExIdx !== prevExIdxRef.current) {
    exSlideDirRef.current = safeExIdx > prevExIdxRef.current ? 1 : -1;
    prevExIdxRef.current = safeExIdx;
  }

  const restRatio =
    restRemainingSec > 0 && restTotalSec > 0 ? Math.min(1, restRemainingSec / restTotalSec) : 0;

  // Reset toast anchor back to tabs when leaving the Logger (`A1`)
  useEffect(() => {
    setToastAnchor('logger');
    return () => {
      setToastAnchor('tabs');
    };
  }, [setToastAnchor]);

  // Immediately clear any exercise-bound Undo toast & trigger spring exercise arrival (`A2`)
  const prevExerciseIdRef = useRef<string | null>(activeExerciseId);
  useEffect(() => {
    dismissIfExerciseChanged(activeExerciseId);
    if (prevExerciseIdRef.current !== activeExerciseId) {
      prevExerciseIdRef.current = activeExerciseId;
      if (reducedMotion) {
        exEnterProgress.value = 1;
      } else {
        exEnterDir.value = exSlideDirRef.current;
        exEnterProgress.value = 0;
        exEnterProgress.value = withSpring(1, spring.screen);
      }
    }
  }, [activeExerciseId, dismissIfExerciseChanged, exEnterDir, exEnterProgress, reducedMotion]);

  const showNextExerciseCard = Boolean(
    viewState?.allWorkingSetsComplete && viewState?.nextExerciseTarget
  );
  useEffect(() => {
    if (showNextExerciseCard) {
      if (reducedMotion) {
        nextCardProgress.value = 1;
      } else {
        nextCardProgress.value = 0;
        nextCardProgress.value = withSpring(1, spring.cardExpand);
      }
    } else {
      nextCardProgress.value = 0;
    }
  }, [showNextExerciseCard, nextCardProgress, reducedMotion]);

  useEffect(() => {
    setWeightDraft(null);
    setRepsDraft(null);
    setWeightFocused(false);
    setRepsFocused(false);
  }, [safeExIdx, safeSetIdx]);

  // Keep latest values in refs so hold-repeat steppers never read stale closures
  const latestWeightKgRef = useRef<number | null>(activeSet?.weightKg ?? null);
  const latestRepsRef = useRef<number>(activeSet?.reps ?? 0);
  latestWeightKgRef.current = activeSet?.weightKg ?? null;
  latestRepsRef.current = activeSet?.reps ?? 0;

  const resolvedStepKg = propWeightStepKg ?? (unit === 'lb' ? unitToKg(5, 'lb') : 2.5);

  const stepWeightBy = useCallback(
    (dir: -1 | 1): boolean => {
      setWeightDraft(null);
      const { nextKg, clamped } = stepLoadWithClamp({
        currentKg: latestWeightKgRef.current,
        direction: dir,
        stepKg: resolvedStepKg,
        unit,
        maxKg: 600,
      });
      latestWeightKgRef.current = nextKg;
      onChangeWeightKg(safeExIdx, safeSetIdx, nextKg);
      haptic.tick();
      return clamped;
    },
    [onChangeWeightKg, resolvedStepKg, safeExIdx, safeSetIdx, unit]
  );

  const stepRepsBy = useCallback(
    (dir: -1 | 1): boolean => {
      setRepsDraft(null);
      const next = Math.max(1, Math.min(999, latestRepsRef.current + dir));
      const clamped = next === latestRepsRef.current || next === 1 || next === 999;
      latestRepsRef.current = next;
      onChangeReps(safeExIdx, safeSetIdx, next);
      haptic.tick();
      return clamped;
    },
    [onChangeReps, safeExIdx, safeSetIdx]
  );

  const weightMinusHold = useHoldRepeat(
    () => {
      stepWeightBy(-1);
    },
    {
      canStep: () => (latestWeightKgRef.current ?? 0) > 0,
      onBoundaryHit: () => haptic.tick(),
    }
  );
  const weightPlusHold = useHoldRepeat(
    () => {
      stepWeightBy(1);
    },
    {
      canStep: () => (latestWeightKgRef.current ?? 0) < 600,
      onBoundaryHit: () => haptic.tick(),
    }
  );
  const repsMinusHold = useHoldRepeat(
    () => {
      stepRepsBy(-1);
    },
    {
      canStep: () => latestRepsRef.current > 1,
      onBoundaryHit: () => haptic.tick(),
    }
  );
  const repsPlusHold = useHoldRepeat(
    () => {
      stepRepsBy(1);
    },
    {
      canStep: () => latestRepsRef.current < 999,
      onBoundaryHit: () => haptic.tick(),
    }
  );

  const stageTransformStyle = useAnimatedStyle(() => {
    const recessScale = reducedMotion ? 1 : 1 - queueDeckProgress.value * 0.03;
    const recessOpacity = reducedMotion ? 1 : 1 - queueDeckProgress.value * 0.14;
    const slideX = reducedMotion ? 0 : (1 - exEnterProgress.value) * 38 * exEnterDir.value;
    const enterOpacity = reducedMotion ? 1 : 0.25 + exEnterProgress.value * 0.75;
    return {
      opacity: recessOpacity * enterOpacity,
      transform: [{ translateX: slideX }, { scale: recessScale }],
    };
  }, [reducedMotion]);

  const nextCardStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      opacity: Math.min(1, nextCardProgress.value * 1.3),
      transform: [
        { translateY: (1 - nextCardProgress.value) * 20 },
        { scale: 0.96 + nextCardProgress.value * 0.04 },
      ],
    };
  }, [reducedMotion]);

  const stepperRecoilStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [{ translateY: stepperRecoilY.value }],
    };
  }, [reducedMotion]);

  if (!activeExercise || !activeSet || !viewState) {
    return (
      <View style={[styles.emptyWrap, { paddingHorizontal: spacing.xl, gap: spacing.md }]}>
        <Text
          style={{
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: typeScale.sheetTitle.fontSize,
            textAlign: 'center',
          }}
        >
          {sessionTitle}
        </Text>
        <Text
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.body.fontSize,
            textAlign: 'center',
          }}
        >
          Empty workout ready. Add your first exercise to start logging sets.
        </Text>
        {onAddFirstExercise ? (
          <TactileButton
            testID="logger-add-first-exercise-btn"
            label="+ Add First Exercise"
            variant="primary"
            onPress={onAddFirstExercise}
          />
        ) : null}
      </View>
    );
  }

  const isBodyweightExercise = Boolean(activeExercise.bodyweight);
  const formattedWeight =
    activeSet.weightKg === null
      ? ''
      : activeSet.weightKg === 0 && isBodyweightExercise
        ? ''
        : formatLoadNumber(activeSet.weightKg, unit);
  const weightDisplayStr =
    formattedWeight.length > 0 ? formattedWeight : isBodyweightExercise ? 'BW' : '—';

  const formatSetSummaryWeight = (weightKg: number | null, bodyweightEx: boolean): string => {
    if (weightKg === null) return bodyweightEx ? 'BW' : '—';
    if (weightKg === 0 && bodyweightEx) return 'BW';
    return formatLoadWithUnit(weightKg, unit);
  };
  const formattedLast = `${formatSetSummaryWeight(activeExercise.lastWeightKg, isBodyweightExercise)} × ${activeExercise.lastReps}`;
  const formattedTarget = `${formatSetSummaryWeight(activeExercise.targetWeightKg, isBodyweightExercise)} × ${activeExercise.targetReps}`;
  const deltaKg =
    activeExercise.targetWeightKg !== null && activeExercise.lastWeightKg !== null
      ? activeExercise.targetWeightKg - activeExercise.lastWeightKg
      : 0;
  const deltaPrefix = deltaKg > 0 ? '+' : '';
  const deltaLabel =
    deltaKg !== 0 ? ` (${deltaPrefix}${formatLoadNumber(deltaKg, unit)})` : '';

  const restActive = restRemainingSec > 0;
  const restClockText = formatClock(restActive ? restRemainingSec : activeExercise.defaultRestSec);

  const commitWeightText = (raw: string): number | null | undefined => {
    setWeightDraft(null);
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      onChangeWeightKg(safeExIdx, safeSetIdx, null);
      return null;
    }
    const parsed = Number.parseFloat(trimmed.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= 0) {
      const nextKg = unitToKg(parsed, unit);
      onChangeWeightKg(safeExIdx, safeSetIdx, nextKg);
      return nextKg;
    }
    return undefined;
  };

  const commitRepsText = (raw: string): number | undefined => {
    setRepsDraft(null);
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(1, Math.min(999, parsed));
      onChangeReps(safeExIdx, safeSetIdx, clamped);
      return clamped;
    }
    return undefined;
  };

  const parsedPendingWeight =
    editingWeight !== null && editingWeight.trim().length > 0
      ? Number.parseFloat(editingWeight.trim().replace(',', '.'))
      : null;
  const hasValidWeight =
    isBodyweightExercise ||
    activeSet.weightKg !== null ||
    (parsedPendingWeight !== null && Number.isFinite(parsedPendingWeight) && parsedPendingWeight >= 0);

  const primaryCtaLabel = viewState.primaryCtaLabel;
  const displayWeightSummary =
    formattedWeight.length > 0 ? formattedWeight : isBodyweightExercise ? 'BW' : 'Enter load';
  const primaryCtaMeta = `${displayWeightSummary} × ${activeSet.reps}   ${formatRest(activeExercise.defaultRestSec)}`;

  const handleSelectExercise = (idx: number) => {
    if (idx === safeExIdx) return;
    if (onSelectExercise) {
      onSelectExercise(idx);
    } else {
      const targetEx = exercises[idx];
      const firstUnlogged = targetEx?.sets.findIndex((s) => !s.isCompleted) ?? 0;
      onSelectSet(idx, firstUnlogged >= 0 ? firstUnlogged : 0);
    }
  };

  return (
    <View style={styles.root}>
      {/* LANE 1: Quiet Context + Fixed-Geometry 48dp Rest Pill (`A5`, `L4`) */}
      <View
        style={[
          styles.lane1,
          {
            backgroundColor: 'transparent',
            borderBottomColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.xxs,
            gap: spacing.sm,
          },
        ]}
      >
        <View style={styles.lane1Meta}>
          <Text
            numberOfLines={1}
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.body.fontSize,
            }}
          >
            {sessionTitle}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              styles.tabnum,
              {
                color: palette.inkSecondary,
                fontFamily: fonts.monoRegular,
                fontSize: typeScale.monoMicro.fontSize,
                marginTop: 1,
              },
            ]}
          >
            {`Exercise ${safeExIdx + 1} of ${exercises.length}`}
          </Text>
        </View>

        <View style={styles.lane1RightCluster}>
          <View
            testID="rest-timer-lane"
            style={[
              styles.restPill,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: restActive ? palette.accentBorder : palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
              },
            ]}
          >
            <AnimatedProgressRing
              progress={restActive ? restRatio : 0}
              size={16}
              strokeWidth={1.8}
              color={palette.accent}
              trackColor={palette.hairlineStrong}
              smoothTiming
            />
            <RollingNumber
              testID="rest-timer-readout"
              value={restClockText}
              numeric={restActive ? restRemainingSec : activeExercise.defaultRestSec}
              lineHeight={18}
              accessibilityLabel={`Rest timer ${restClockText}`}
              textStyle={[
                styles.tabnum,
                {
                  color: restActive ? palette.inkPrimary : palette.inkSecondary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            />
            {restActive ? (
              <View style={styles.restActionsRow}>
                <Press
                  testID="rest-add-30-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Add 30 seconds rest"
                  hitSlop={8}
                  haptics={false}
                  onPress={() => {
                    haptic.light();
                    onAddRestSeconds(30);
                  }}
                  style={[
                    styles.restActionChip,
                    {
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.hairline,
                      paddingHorizontal: spacing.xs,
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
                    +30s
                  </Text>
                </Press>
                <Press
                  testID="rest-skip-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Skip active rest timer"
                  hitSlop={8}
                  haptics={false}
                  onPress={() => {
                    haptic.tick();
                    onSkipRest();
                  }}
                  style={[
                    styles.restActionChip,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                    },
                  ]}
                >
                  <Svg width={12} height={12} viewBox="0 0 14 14" fill="none">
                    <Path
                      d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5"
                      stroke={palette.inkSecondary}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </Svg>
                </Press>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* LANE 2: Compact 640dp Focus Stage (Zero Auto-Scroll on Log `A3`) */}
      <ScrollView
        style={styles.scrollStage}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.sm,
          paddingBottom: spacing.sm,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={stageTransformStyle}>
          <View style={styles.titleRow}>
            <Text
              numberOfLines={2}
              style={{
                flex: 1,
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.liftTitle.fontSize,
                lineHeight: typeScale.liftTitle.lineHeight,
                letterSpacing: typeScale.liftTitle.letterSpacing,
              }}
            >
              {activeExercise.name}
            </Text>
            {onOpenLiftMenu ? (
              <Press
                testID="logger-lift-menu-btn"
                accessibilityRole="button"
                accessibilityLabel={`Open exercise menu for ${activeExercise.name}`}
                haptics={false}
                onPress={() => {
                  haptic.tick();
                  onOpenLiftMenu();
                }}
                style={[
                  styles.liftMenuBtn,
                  elevation.surface,
                  {
                    minHeight: targets.min,
                    borderRadius: radii.pill,
                    backgroundColor: palette.surface,
                    borderColor: palette.hairlineStrong,
                    borderTopColor: palette.bevelTop,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  <MoreDotsIcon size={14} color={palette.inkPrimary} />
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    Menu
                  </Text>
                </View>
              </Press>
            ) : null}
          </View>

          {supersetBadge || loadModeLabel || prescriptionHint || exerciseNote ? (
            <View style={[styles.badgeCluster, { marginTop: spacing.xxs, gap: spacing.xs }]}>
              {supersetBadge ? (
                <View
                  style={[
                    styles.metaTagPill,
                    {
                      backgroundColor: palette.sageSoft,
                      borderColor: palette.sage,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                >
                  <Text style={{ color: palette.sage, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    {supersetBadge}
                  </Text>
                </View>
              ) : null}
              {loadModeLabel && onCycleLoadMode ? (
                <Press
                  testID="logger-load-mode-pill"
                  accessibilityRole="button"
                  accessibilityLabel={`Load mode: ${loadModeLabel}. Tap to switch.`}
                  haptics={false}
                  onPress={() => {
                    haptic.tick();
                    onCycleLoadMode();
                  }}
                  style={[
                    styles.metaTagPill,
                    {
                      minHeight: targets.min,
                      backgroundColor: palette.accentSoft,
                      borderColor: palette.accentBorder,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                >
                  <Text style={{ color: palette.accent, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    {loadModeLabel}
                  </Text>
                </Press>
              ) : null}
              {prescriptionHint ? (
                <Text
                  numberOfLines={2}
                  style={{
                    color: palette.sage,
                    fontFamily: fonts.sansMedium,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  {prescriptionHint}
                </Text>
              ) : null}
              {exerciseNote ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  {`Note: ${exerciseNote}`}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={[styles.targetRow, { marginTop: spacing.xxs, gap: spacing.md }]}>
            <Text
              style={[
                styles.tabnum,
                {
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.meta.fontSize,
                },
              ]}
            >
              {`Last ${formattedLast}`}
            </Text>
            <Text
              style={[
                styles.tabnum,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.meta.fontSize,
                },
              ]}
            >
              {`Target ${formattedTarget}`}
            </Text>
            {deltaLabel ? (
              <Text
                style={[
                  styles.tabnum,
                  {
                    color: palette.sage,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMeta.fontSize,
                  },
                ]}
              >
                {deltaLabel}
              </Text>
            ) : null}
          </View>

          {/* Horizontal Set Pills (Single Source of Truth `A4`) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingVertical: spacing.xs,
              gap: spacing.xs,
            }}
          >
            {activeExercise.sets.map((s, idx) => (
              <AnimatedSetPill
                key={s.id}
                setItem={s}
                index={idx}
                isCurrent={idx === safeSetIdx}
                reducedMotion={reducedMotion}
                onSelect={() => {
                  haptic.tick();
                  onSelectSet(safeExIdx, idx);
                }}
              />
            ))}

            <Press
              testID="logger-add-set-btn"
              accessibilityRole="button"
              accessibilityLabel="Add one more set"
              haptics={false}
              onPress={() => {
                haptic.light();
                onAddSet(safeExIdx);
              }}
              style={[
                styles.addSetPill,
                {
                  minHeight: targets.min,
                  paddingHorizontal: spacing.md,
                  borderRadius: radii.pill,
                  borderColor: palette.hairlineStrong,
                  backgroundColor: palette.surface,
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
                + Add set
              </Text>
            </Press>
          </ScrollView>

          {/* Compact Weight Input Slab (48dp Hold-to-Step + RollingNumber + Sympathetic Recoil) */}
          <Animated.View layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}>
            <Animated.View
              style={[
                styles.inputSlab,
                weightFocused ? elevation.floating : elevation.raised,
                {
                  backgroundColor: palette.surface,
                  borderColor: weightFocused ? palette.accentBorder : palette.hairline,
                  borderTopColor: weightFocused ? palette.accent : palette.bevelTop,
                  borderRadius: radii.lg,
                  padding: spacing.sm,
                  gap: spacing.sm,
                },
                stepperRecoilStyle,
              ]}
            >
              <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
                <Defs>
                  <LinearGradient id="weightSlabGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.92" />
                    <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="0.98" />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" rx={radii.lg} fill="url(#weightSlabGrad)" />
              </Svg>
              <Press
                testID="weight-step-minus"
                accessibilityRole="button"
                accessibilityLabel="Decrease weight"
                haptics={false}
                depth={press.button}
                onPressIn={weightMinusHold.start}
                onPressOut={weightMinusHold.stop}
                style={[
                  styles.stepperBtn,
                  {
                    minHeight: targets.stepper,
                    minWidth: targets.stepper,
                    borderRadius: radii.md,
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.hairlineStrong,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                  −
                </Text>
              </Press>

              <View style={styles.inputCenter}>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                    letterSpacing: 0.4,
                  }}
                >
                  {`LOAD (${unit.toUpperCase()})`}
                </Text>
                <View style={styles.valueStack}>
                  {!weightFocused ? (
                    <View pointerEvents="none" style={styles.rollingOverlay}>
                      <RollingNumber
                        value={weightDisplayStr}
                        numeric={activeSet.weightKg ?? 0}
                        lineHeight={typeScale.statHero.lineHeight}
                        textStyle={{
                          color: activeSet.weightKg === null && !isBodyweightExercise ? palette.inkTertiary : palette.inkPrimary,
                          fontFamily: fonts.displayMedium,
                          fontSize: typeScale.statHero.fontSize,
                          fontVariant: ['tabular-nums'],
                        }}
                      />
                    </View>
                  ) : null}
                  <TextInput
                    testID="weight-input"
                    accessibilityLabel={`Weight in ${unit}`}
                    accessibilityHint={`Enter load in ${unit}`}
                    keyboardType="decimal-pad"
                    returnKeyType="next"
                    placeholder={isBodyweightExercise ? 'BW' : '—'}
                    placeholderTextColor={palette.inkTertiary}
                    value={editingWeight ?? formattedWeight}
                    onFocus={() => {
                      setWeightFocused(true);
                      setWeightDraft(formattedWeight);
                    }}
                    onChangeText={setWeightDraft}
                    onBlur={() => {
                      setWeightFocused(false);
                      const draft = editingWeightRef.current;
                      if (draft !== null) commitWeightText(draft);
                    }}
                    onSubmitEditing={() => {
                      setWeightFocused(false);
                      const draft = editingWeightRef.current;
                      if (draft !== null) commitWeightText(draft);
                      repsInputRef.current?.focus();
                    }}
                    caretHidden={!weightFocused}
                    style={[
                      styles.heroInput,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.displayMedium,
                        fontSize: typeScale.statHero.fontSize,
                        lineHeight: typeScale.statHero.lineHeight,
                        opacity: weightFocused ? 1 : 0,
                      },
                    ]}
                  />
                </View>
              </View>

              <Press
                testID="weight-step-plus"
                accessibilityRole="button"
                accessibilityLabel="Increase weight"
                haptics={false}
                depth={press.button}
                onPressIn={weightPlusHold.start}
                onPressOut={weightPlusHold.stop}
                style={[
                  styles.stepperBtn,
                  {
                    minHeight: targets.stepper,
                    minWidth: targets.stepper,
                    borderRadius: radii.md,
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.hairlineStrong,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                  +
                </Text>
              </Press>
            </Animated.View>
          </Animated.View>

          {/* Compact Reps Input Slab (48dp Hold-to-Step + RollingNumber + Sympathetic Recoil) */}
          <Animated.View
            layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
            style={{ marginTop: spacing.xs }}
          >
            <Animated.View
              style={[
                styles.inputSlab,
                repsFocused ? elevation.floating : elevation.raised,
                {
                  backgroundColor: palette.surface,
                  borderColor: repsFocused ? palette.accentBorder : palette.hairline,
                  borderTopColor: repsFocused ? palette.accent : palette.bevelTop,
                  borderRadius: radii.lg,
                  padding: spacing.sm,
                  gap: spacing.sm,
                },
                stepperRecoilStyle,
              ]}
            >
              <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
                <Defs>
                  <LinearGradient id="repsSlabGrad" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.92" />
                    <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="0.98" />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" rx={radii.lg} fill="url(#repsSlabGrad)" />
              </Svg>
              <Press
                testID="reps-step-minus"
                accessibilityRole="button"
                accessibilityLabel="Decrease reps"
                haptics={false}
                depth={press.button}
                onPressIn={repsMinusHold.start}
                onPressOut={repsMinusHold.stop}
                style={[
                  styles.stepperBtn,
                  {
                    minHeight: targets.stepper,
                    minWidth: targets.stepper,
                    borderRadius: radii.md,
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.hairlineStrong,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                  −
                </Text>
              </Press>

              <View style={styles.inputCenter}>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                    letterSpacing: 0.4,
                  }}
                >
                  REPS COMPLETED
                </Text>
                <View style={styles.valueStack}>
                  {!repsFocused ? (
                    <View pointerEvents="none" style={styles.rollingOverlay}>
                      <RollingNumber
                        value={String(activeSet.reps)}
                        numeric={activeSet.reps}
                        lineHeight={typeScale.statHero.lineHeight}
                        textStyle={{
                          color: palette.inkPrimary,
                          fontFamily: fonts.displayMedium,
                          fontSize: typeScale.statHero.fontSize,
                          fontVariant: ['tabular-nums'],
                        }}
                      />
                    </View>
                  ) : null}
                  <TextInput
                    ref={repsInputRef}
                    testID="reps-input"
                    accessibilityLabel="Reps completed"
                    accessibilityHint="Enter number of repetitions completed"
                    keyboardType="number-pad"
                    returnKeyType="done"
                    value={editingReps ?? String(activeSet.reps)}
                    onFocus={() => {
                      setRepsFocused(true);
                      setRepsDraft(String(activeSet.reps));
                    }}
                    onChangeText={setRepsDraft}
                    onBlur={() => {
                      setRepsFocused(false);
                      const draft = editingRepsRef.current;
                      if (draft !== null) commitRepsText(draft);
                    }}
                    onSubmitEditing={() => {
                      setRepsFocused(false);
                      const draft = editingRepsRef.current;
                      if (draft !== null) commitRepsText(draft);
                    }}
                    caretHidden={!repsFocused}
                    style={[
                      styles.heroInput,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.displayMedium,
                        fontSize: typeScale.statHero.fontSize,
                        lineHeight: typeScale.statHero.lineHeight,
                        opacity: repsFocused ? 1 : 0,
                      },
                    ]}
                  />
                </View>
              </View>

              <Press
                testID="reps-step-plus"
                accessibilityRole="button"
                accessibilityLabel="Increase reps"
                haptics={false}
                depth={press.button}
                onPressIn={repsPlusHold.start}
                onPressOut={repsPlusHold.stop}
                style={[
                  styles.stepperBtn,
                  {
                    minHeight: targets.stepper,
                    minWidth: targets.stepper,
                    borderRadius: radii.md,
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.hairlineStrong,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                  +
                </Text>
              </Press>
            </Animated.View>
          </Animated.View>

          {/* Single-Layer Gliding Effort Rail (`0..4` Reps left in tank, `A7`) */}
          <View style={{ marginTop: spacing.xs, gap: spacing.xxs }}>
            <View style={styles.rirHead}>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.monoRegular,
                  fontSize: typeScale.monoMicro.fontSize,
                  letterSpacing: 0.4,
                }}
              >
                REPS LEFT IN TANK
              </Text>
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                }}
              >
                {RIR_DESCRIPTIONS[activeSet.rir] ?? 'Solid control'}
              </Text>
            </View>

            <SlidingTrackSelector
              testID="rir-track-selector"
              variant="accent"
              selectedValue={String(activeSet.rir)}
              onChange={(val) => {
                const parsed = Number.parseInt(val, 10);
                if (Number.isFinite(parsed)) {
                  onChangeRir(safeExIdx, safeSetIdx, parsed);
                }
              }}
              options={RIR_VALUES.map((val) => ({
                value: String(val),
                label: String(val),
                accessibilityLabel: `Reps left in tank ${val}`,
                testID: `rir-option-${val}`,
              }))}
            />
          </View>
        </Animated.View>
      </ScrollView>

      {/* Inline "Next exercise ->" Card (`A2`, Q3 Lock — appears when final set completes) */}
      {viewState.allWorkingSetsComplete && viewState.nextExerciseTarget ? (
        <Animated.View
          style={[
            {
              paddingHorizontal: spacing.xl,
              paddingBottom: spacing.xs,
            },
            nextCardStyle,
          ]}
        >
          <Press
            testID="logger-next-exercise-btn"
            accessibilityRole="button"
            accessibilityLabel={`Next exercise: ${viewState.nextExerciseTarget.exerciseName}`}
            depth={press.card}
            haptics={false}
            onPress={() => {
              haptic.medium();
              const next = viewState.nextExerciseTarget;
              if (next) {
                onSelectSet(next.exerciseIndex, next.setIndex);
              }
            }}
            style={[
              styles.nextExerciseCard,
              elevation.surface,
              {
                backgroundColor: palette.sageSoft,
                borderColor: palette.sage,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                minHeight: targets.stepper,
              },
            ]}
          >
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                style={{
                  color: palette.sage,
                  fontFamily: fonts.monoBold,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                {`ALL ${plural(viewState.totalWorkingSetsCount, 'SET').toUpperCase()} COMPLETE`}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.body.fontSize,
                }}
              >
                {`Next exercise → ${viewState.nextExerciseTarget.exerciseName}`}
              </Text>
            </View>
            <Text
              style={{
                color: palette.sage,
                fontFamily: fonts.monoBold,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              Go →
            </Text>
          </Press>
        </Animated.View>
      ) : null}

      {/* LANE 3: Grounded 1-Tap Matte Log Action + Bottom Magnetic Queue Deck (`A1`, `B9`, Q2) */}
      <View
        testID="logger-action-bar"
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0) {
            setToastAnchor('logger', h);
          }
        }}
        style={[
          styles.lane3,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingBottom: Math.max(insets.bottom, spacing.sm),
            paddingTop: spacing.xs,
          },
        ]}
      >
        <Animated.View
          layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
          style={[styles.actionRow, { gap: spacing.sm }]}
        >
          <TactileButton
            testID="log-active-set-btn"
            label={primaryCtaLabel}
            secondaryMeta={primaryCtaMeta}
            variant="primary"
            checkMorph={ctaMorphing}
            disabled={!hasValidWeight}
            accessibilityHint={hasValidWeight ? 'Logs the active set' : `Enter weight in ${unit} first`}
            silentHaptic
            style={styles.logPrimaryBtn}
            onPress={() => {
              const now = Date.now();
              if (now - lastLogGuardRef.current.atMs < 600) {
                return;
              }
              const overrides: { weightKg?: number | null; reps?: number } = {};
              const pendingWeight = editingWeightRef.current;
              const pendingReps = editingRepsRef.current;
              if (pendingWeight !== null) {
                const committedKg = commitWeightText(pendingWeight);
                if (committedKg !== undefined) {
                  overrides.weightKg = committedKg;
                }
              }
              if (pendingReps !== null) {
                const committedReps = commitRepsText(pendingReps);
                if (committedReps !== undefined) {
                  overrides.reps = committedReps;
                }
              }
              const effectiveWeightKg =
                'weightKg' in overrides ? overrides.weightKg : activeSet.weightKg;
              if (!isBodyweightExercise && (effectiveWeightKg === null || effectiveWeightKg === undefined)) {
                haptics.warning();
                showToast({
                  message: `Enter a load in ${unit} before logging`,
                  tone: 'neutral',
                });
                return;
              }
              lastLogGuardRef.current = { setId: activeSet.id, atMs: now };
              if (overrides.reps === undefined && activeSet.reps <= 0) {
                overrides.reps = 1;
                onChangeReps(safeExIdx, safeSetIdx, 1);
              }
              const loggedSetNum = safeSetIdx + 1;
              const loggedSetId = activeSet.id;
              const loggedExerciseId = activeExercise.id;
              const loggedExerciseName = activeExercise.name;
              haptics.logSet();
              if (!reducedMotion) {
                setCtaMorphing(true);
                if (ctaMorphTimerRef.current) clearTimeout(ctaMorphTimerRef.current);
                ctaMorphTimerRef.current = setTimeout(() => {
                  setCtaMorphing(false);
                }, dur.base);
                stepperRecoilY.value = withSequence(
                  withSpring(2.5, spring.recoil),
                  withSpring(0, spring.settle)
                );
              }
              onLogActiveSet(
                'weightKg' in overrides || 'reps' in overrides ? overrides : undefined
              );
              showToast({
                message: `${loggedExerciseName} — Set ${loggedSetNum} logged`,
                actionLabel: 'Undo',
                tone: 'success',
                durationMs: 5000,
                exerciseId: loggedExerciseId,
                setId: loggedSetId,
                onAction: () => {
                  lastLogGuardRef.current = { setId: '', atMs: 0 };
                  onUndoLastLogRef.current(loggedSetId);
                },
              });
            }}
          />
        </Animated.View>

        <BottomMagneticQueueDeck
          exercises={exercises}
          activeExerciseIndex={safeExIdx}
          onSelectExercise={handleSelectExercise}
          onSwapExercise={onSwapExercise}
          deckProgress={queueDeckProgress}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lane1: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  lane1Meta: {
    flex: 1,
    minWidth: '44%',
  },
  lane1RightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  restPill: {
    height: 44,
    borderRadius: 22,
    padding: 4,
    paddingStart: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    overflow: 'hidden',
    flexShrink: 0,
  },
  restActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  restActionChip: {
    height: 34,
    minWidth: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollStage: {
    flex: 1,
  },
  targetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  setPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetPill: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  inputSlab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    overflow: 'hidden',
  },
  stepperBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueStack: {
    minHeight: 44,
    minWidth: 108,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rollingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInput: {
    minWidth: 96,
    textAlign: 'center',
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  rirHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  nextExerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 12,
  },
  lane3: {
    borderTopWidth: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logPrimaryBtn: {
    flex: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  liftMenuBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCluster: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  metaTagPill: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
});
