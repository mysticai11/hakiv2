import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  formatLoadNumber,
  formatLoadWithUnit,
  formatRest,
  plural,
  unitToKg,
} from '../domain/formatters';
import type { EquipmentType, SetType, WeightUnit } from '../domain/types';
import { deriveLoggerExerciseViewState } from '../domain/workout/loggerTransitions';
import {
  AnimatedProgressRing,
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
import { KineticEquipmentRig } from './KineticEquipmentRig';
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
  readonly equipment?: EquipmentType;
  readonly bilateralDumbbell?: boolean;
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
  /** When hosted inside ActiveWorkoutScreen (which renders the unified sticky header), hide the duplicate session title row. */
  readonly hideHeaderMeta?: boolean;
  readonly pocketGuardLocked?: boolean;
  readonly onUnlockPocketGuard?: () => void;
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
  readonly setupPin?: string | null;
  readonly onSaveSetupPin?: (text: string) => void;
}

const RIR_VALUES = [0, 1, 2, 3, 4] as const;

const RIR_DESCRIPTIONS: Readonly<Record<number, string>> = {
  0: 'Failure',
  1: '1 left in tank',
  2: 'Solid control',
  3: 'Moderate effort',
  4: 'Warm crisp speed',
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
  const { palette, fonts, typeScale, radii, spacing } = useTheme();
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
        { translateY: -focusSpring.value * 1 },
        { scale: popScale.value * (1 + focusSpring.value * 0.015) },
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
    <Animated.View
      style={pillAnimStyle}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && w !== pillWidth) setPillWidth(w);
      }}
    >
      <Press
        testID={`logger-set-pill-${index}`}
        accessibilityRole="tab"
        accessibilityLabel={`Set ${index + 1}${setItem.isCompleted ? ' completed' : ''}`}
        accessibilityState={{ selected: isCurrent }}
        haptics={false}
        onPress={onSelect}
        style={[
          styles.setPill,
          {
            minHeight: 40,
            paddingHorizontal: spacing.md,
            borderRadius: radii.md,
            borderWidth: 1,
            overflow: 'hidden',
            backgroundColor: isCurrent ? palette.surfaceElevated : palette.well,
            borderColor: isCurrent
              ? palette.inkPrimary
              : setItem.isCompleted
                ? palette.sage
                : palette.wellBorder,
            borderTopColor: isCurrent ? palette.bevelTop : undefined,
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
                  ? palette.inkPrimary
                  : palette.inkSecondary,
              fontFamily: isCurrent ? fonts.monoBold : fonts.monoMedium,
              fontSize: typeScale.monoMeta.fontSize,
            },
          ]}
        >
          {`${prefix}S${index + 1}${tag}`}
        </Text>
      </Press>
    </Animated.View>
  );
}

/**
 * 1-to-1 Machined Active Workout Logger Stage:
 * - Slim 38dp docked rest bar with -15s / +30s / × controls (zero title reflow)
 * - Compact lift title + setup pin + horizontal progressive set chips
 * - Always-visible 2.5D KineticEquipmentRig
 * - Side-by-side machined Load & Reps wheel cards (vertical drag flywheel + direct tap-to-type + >=48dp steppers)
 * - Effort RIR rail (`Failure` at 0) + clipped horizontal exercise transition
 * - Pinned opaque bottom dock with Tier-1 ivory Log Set CTA + concentric BottomMagneticQueueDeck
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
  hideHeaderMeta = false,
  pocketGuardLocked: controlledPocketGuardLocked,
  onUnlockPocketGuard,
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
  setupPin,
  onSaveSetupPin,
}: EffortlessLoggerStageProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const { showToast, setToastAnchor, dismissIfExerciseChanged } = useToast();

  const weightInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const repsInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [editingWeight, setEditingWeight] = useState<string | null>(null);
  const [editingReps, setEditingReps] = useState<string | null>(null);
  const [weightFocused, setWeightFocused] = useState(false);
  const [repsFocused, setRepsFocused] = useState(false);
  const [rigImpulseKey, setRigImpulseKey] = useState(0);
  const [editingSetupPin, setEditingSetupPin] = useState(false);
  const [setupPinDraft, setSetupPinDraft] = useState(setupPin ?? '');
  const [localPocketGuardLocked, setLocalPocketGuardLocked] = useState(false);
  const pocketGuardLocked = controlledPocketGuardLocked ?? localPocketGuardLocked;
  const unlockPocketGuard = () => {
    setLocalPocketGuardLocked(false);
    onUnlockPocketGuard?.();
  };

  const weightShakeX = useSharedValue(0);
  const weightWheelY = useSharedValue(0);
  const repsWheelY = useSharedValue(0);

  useEffect(() => {
    setSetupPinDraft(setupPin ?? '');
    setEditingSetupPin(false);
  }, [setupPin, activeExerciseIndex]);

  const editingWeightRef = useRef<string | null>(null);
  const editingRepsRef = useRef<string | null>(null);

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

  useEffect(() => {
    setToastAnchor('logger');
    return () => {
      setToastAnchor('tabs');
    };
  }, [setToastAnchor]);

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
      const next = Math.max(1, Math.min(200, latestRepsRef.current + dir));
      const clamped = next === latestRepsRef.current || next === 1 || next === 200;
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
      canStep: () => latestRepsRef.current < 200,
      onBoundaryHit: () => haptic.tick(),
    }
  );

  // Vertical flywheel drag gestures on Load & Reps wheels (strict tap-vs-drag guard)
  const weightDetents = useSharedValue(0);
  const weightWheelPan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Platform.OS !== 'web' && !weightFocused)
        .activeOffsetY([-10, 10])
        .failOffsetX([-16, 16])
        .onBegin(() => {
          'worklet';
          weightDetents.value = 0;
        })
        .onUpdate((e) => {
          'worklet';
          const detents = Math.trunc(-e.translationY / 22);
          weightWheelY.value = Math.max(-7, Math.min(7, e.translationY * 0.16));
          if (detents !== weightDetents.value) {
            const delta = detents - weightDetents.value;
            weightDetents.value = detents;
            const dir: 1 | -1 = delta > 0 ? 1 : -1;
            scheduleOnRN(stepWeightBy, dir);
          }
        })
        .onFinalize(() => {
          'worklet';
          weightWheelY.value = reducedMotion ? 0 : withSpring(0, spring.plate);
        }),
    [reducedMotion, stepWeightBy, weightDetents, weightFocused, weightWheelY]
  );

  const repsDetents = useSharedValue(0);
  const repsWheelPan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Platform.OS !== 'web' && !repsFocused)
        .activeOffsetY([-10, 10])
        .failOffsetX([-16, 16])
        .onBegin(() => {
          'worklet';
          repsDetents.value = 0;
        })
        .onUpdate((e) => {
          'worklet';
          const detents = Math.trunc(-e.translationY / 22);
          repsWheelY.value = Math.max(-7, Math.min(7, e.translationY * 0.16));
          if (detents !== repsDetents.value) {
            const delta = detents - repsDetents.value;
            repsDetents.value = detents;
            const dir: 1 | -1 = delta > 0 ? 1 : -1;
            scheduleOnRN(stepRepsBy, dir);
          }
        })
        .onFinalize(() => {
          'worklet';
          repsWheelY.value = reducedMotion ? 0 : withSpring(0, spring.plate);
        }),
    [reducedMotion, repsDetents, repsFocused, repsWheelY, stepRepsBy]
  );

  const stageTransformStyle = useAnimatedStyle(() => {
    const recessScale = reducedMotion ? 1 : 1 - queueDeckProgress.value * 0.03;
    const recessOpacity = reducedMotion ? 1 : 1 - queueDeckProgress.value * 0.14;
    const slideX = reducedMotion ? 0 : (1 - exEnterProgress.value) * 32 * exEnterDir.value;
    const enterOpacity = reducedMotion ? 1 : 0.3 + exEnterProgress.value * 0.7;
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
        { translateY: (1 - nextCardProgress.value) * 16 },
        { scale: 0.96 + nextCardProgress.value * 0.04 },
      ],
    };
  }, [reducedMotion]);

  const weightCardAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [{ translateY: stepperRecoilY.value }, { translateX: weightShakeX.value }],
    };
  }, [reducedMotion]);

  const repsCardAnimStyle = useAnimatedStyle(() => {
    if (reducedMotion) return {};
    return {
      transform: [{ translateY: stepperRecoilY.value }],
    };
  }, [reducedMotion]);

  const weightWheelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: weightWheelY.value }],
  }));

  const repsWheelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: repsWheelY.value }],
  }));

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
  const isRestUrgent = restActive && restRemainingSec <= 10;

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
      const clamped = Math.max(1, Math.min(200, parsed));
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

  const weightWheelContent = (
    <Animated.View style={[styles.wheelDisplay, weightWheelStyle]}>
      {!weightFocused ? (
        <View pointerEvents="none" style={styles.rollingOverlay}>
          <RollingNumber
            value={weightDisplayStr}
            numeric={activeSet.weightKg ?? 0}
            lineHeight={38}
            textStyle={{
              color:
                activeSet.weightKg === null && !isBodyweightExercise
                  ? palette.inkTertiary
                  : palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: 32,
              fontVariant: ['tabular-nums'],
            }}
          />
        </View>
      ) : null}
      <TextInput
        ref={weightInputRef}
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
          styles.wheelInput,
          {
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: 32,
            lineHeight: 38,
            opacity: weightFocused ? 1 : 0,
          },
        ]}
      />
    </Animated.View>
  );

  const repsWheelContent = (
    <Animated.View style={[styles.wheelDisplay, repsWheelStyle]}>
      {!repsFocused ? (
        <View pointerEvents="none" style={styles.rollingOverlay}>
          <RollingNumber
            value={String(activeSet.reps)}
            numeric={activeSet.reps}
            lineHeight={38}
            textStyle={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: 32,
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
          styles.wheelInput,
          {
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: 32,
            lineHeight: 38,
            opacity: repsFocused ? 1 : 0,
          },
        ]}
      />
    </Animated.View>
  );

  return (
    <View style={styles.root}>
      {/* Slim Single-Line Docked Rest Strip (or compact header bar when rendered standalone) */}
      <View
        testID="rest-timer-lane"
        style={[
          styles.restStrip,
          {
            backgroundColor: restActive ? palette.well : palette.ground,
            borderBottomColor: palette.hairline,
            paddingHorizontal: spacing.xl,
          },
        ]}
      >
        <View style={styles.restLeft}>
          {!hideHeaderMeta ? (
            <Text
              numberOfLines={1}
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.meta.fontSize,
                marginEnd: spacing.sm,
                maxWidth: '46%',
              }}
            >
              {sessionTitle}
            </Text>
          ) : null}
          <AnimatedProgressRing
            progress={restActive ? restRatio : 0}
            size={15}
            strokeWidth={1.8}
            color={isRestUrgent ? palette.danger : palette.sage}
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
                color: restActive
                  ? isRestUrgent
                    ? palette.danger
                    : palette.inkPrimary
                  : palette.inkTertiary,
                fontFamily: fonts.monoBold,
                fontSize: typeScale.monoMeta.fontSize,
              },
            ]}
          />
          {!restActive ? (
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              rest target
            </Text>
          ) : null}
        </View>

        {restActive ? (
          <View style={styles.restActionsRow}>
            <Press
              testID="rest-sub-15-btn"
              accessibilityRole="button"
              accessibilityLabel="Subtract 15 seconds rest"
              hitSlop={6}
              haptics={false}
              onPress={() => {
                haptic.tick();
                onAddRestSeconds(-15);
              }}
              style={[
                styles.restActionChip,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  paddingHorizontal: spacing.xs,
                },
              ]}
            >
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoMedium, fontSize: 11 }}>
                -15s
              </Text>
            </Press>
            <Press
              testID="rest-add-30-btn"
              accessibilityRole="button"
              accessibilityLabel="Add 30 seconds rest"
              hitSlop={6}
              haptics={false}
              onPress={() => {
                haptic.light();
                onAddRestSeconds(30);
              }}
              style={[
                styles.restActionChip,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  paddingHorizontal: spacing.xs,
                },
              ]}
            >
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 11 }}>
                +30s
              </Text>
            </Press>
            <Press
              testID="rest-skip-btn"
              accessibilityRole="button"
              accessibilityLabel="Skip active rest timer"
              hitSlop={6}
              haptics={false}
              onPress={() => {
                haptic.tick();
                onSkipRest();
              }}
              style={[
                styles.restActionChip,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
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
        ) : (
          <Text
            style={[
              styles.tabnum,
              {
                color: palette.inkTertiary,
                fontFamily: fonts.monoRegular,
                fontSize: typeScale.monoMicro.fontSize,
              },
            ]}
          >
            {`Exercise ${safeExIdx + 1} of ${exercises.length}`}
          </Text>
        )}
      </View>

      {/* Main Above-the-Fold Focus Stage (Clipped horizontal slide — zero double-exposure) */}
      <View style={styles.stageClip}>
        <ScrollView
          style={styles.scrollStage}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xs,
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
                    {
                      minHeight: 40,
                      borderRadius: radii.md,
                      backgroundColor: palette.surface,
                      borderColor: palette.hairlineStrong,
                      borderTopColor: palette.bevelTop,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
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

            {/* Last / Target Row + Optional Setup Pin */}
            <View style={[styles.targetRow, { marginTop: 2, gap: spacing.md }]}>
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
                        minHeight: 34,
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
                    numberOfLines={1}
                    style={{
                      color: palette.sage,
                      fontFamily: fonts.sansMedium,
                      fontSize: typeScale.monoMicro.fontSize,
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
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`Note: ${exerciseNote}`}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Inline 1-line Setup Pin */}
            {onSaveSetupPin ? (
              editingSetupPin ? (
                <View style={{ marginTop: spacing.xxs }}>
                  <TextInput
                    testID="logger-setup-pin-input"
                    accessibilityLabel="Machine setup pin or cue"
                    accessibilityHint="Enter seat notch, cable height, or grip note"
                    value={setupPinDraft}
                    onChangeText={setSetupPinDraft}
                    placeholder="Add machine pin, seat notch, grip cue…"
                    placeholderTextColor={palette.inkTertiary}
                    autoFocus
                    maxLength={96}
                    returnKeyType="done"
                    onBlur={() => {
                      setEditingSetupPin(false);
                      onSaveSetupPin(setupPinDraft.trim());
                    }}
                    onSubmitEditing={() => {
                      setEditingSetupPin(false);
                      onSaveSetupPin(setupPinDraft.trim());
                    }}
                    style={[
                      styles.setupPinInput,
                      {
                        backgroundColor: palette.well,
                        borderColor: palette.accentBorder,
                        borderRadius: radii.sm,
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansRegular,
                        fontSize: typeScale.meta.fontSize,
                      },
                    ]}
                  />
                </View>
              ) : (
                <Press
                  testID="logger-setup-pin-pill"
                  accessibilityRole="button"
                  accessibilityLabel={setupPin ? `Edit setup pin: ${setupPin}` : 'Add setup pin cue'}
                  onPress={() => {
                    haptic.tick();
                    setEditingSetupPin(true);
                  }}
                  style={[
                    styles.setupPinPill,
                    {
                      marginTop: spacing.xxs,
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.sm,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: setupPin ? palette.inkSecondary : palette.inkTertiary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {setupPin ? `Setup: ${setupPin}` : '+ Pin seat / bench / cable setup'}
                  </Text>
                </Press>
              )
            ) : null}

            {/* Horizontal Progressive Set Pills */}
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
                    minHeight: 40,
                    paddingHorizontal: spacing.md,
                    borderRadius: radii.md,
                    borderColor: palette.hairlineStrong,
                    backgroundColor: 'transparent',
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
                  + Set
                </Text>
              </Press>
            </ScrollView>

            {/* Always-Visible 2.5D Coupled-Physics Equipment Rig */}
            <View style={{ marginBottom: spacing.xs }}>
              <KineticEquipmentRig
                exercise={{
                  id: activeExercise.exerciseId,
                  name: activeExercise.name,
                  equipment: activeExercise.equipment,
                  bodyweight: activeExercise.bodyweight,
                  bilateralDumbbell: activeExercise.bilateralDumbbell,
                }}
                weightKg={activeSet.weightKg}
                unit={unit}
                impulseKey={rigImpulseKey}
              />
            </View>

            {/* Side-by-Side Machined Load & Reps Flywheel Cards (Above the Fold) */}
            <View style={styles.dualStepperGrid}>
              {/* LOAD CARD */}
              <Animated.View
                style={[
                  styles.dualCard,
                  weightFocused ? elevation.floating : elevation.surface,
                  {
                    backgroundColor: palette.surface,
                    borderColor: weightFocused ? palette.inkPrimary : palette.hairline,
                    borderTopColor: weightFocused ? palette.inkPrimary : palette.bevelTop,
                    borderRadius: radii.lg,
                  },
                  weightCardAnimStyle,
                ]}
              >
                <View style={styles.dualCardHeader}>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: 10.5,
                      letterSpacing: 0.6,
                    }}
                  >
                    {`LOAD (${unit.toUpperCase()})`}
                  </Text>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: 10.5,
                      },
                    ]}
                  >
                    {`±${formatLoadNumber(resolvedStepKg, unit)}`}
                  </Text>
                </View>

                {Platform.OS === 'web' ? (
                  weightWheelContent
                ) : (
                  <GestureDetector gesture={weightWheelPan}>{weightWheelContent}</GestureDetector>
                )}

                <View style={styles.dualKeycapRow}>
                  <Press
                    testID="weight-step-minus"
                    accessibilityRole="button"
                    accessibilityLabel="Decrease weight"
                    haptics={false}
                    depth={press.button}
                    onPressIn={weightMinusHold.start}
                    onPressOut={weightMinusHold.stop}
                    style={[
                      styles.dualKeycap,
                      {
                        minHeight: targets.stepper,
                        borderRadius: radii.md,
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.hairlineStrong,
                        borderTopColor: palette.bevelTop,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                      −
                    </Text>
                  </Press>
                  <Press
                    testID="weight-step-plus"
                    accessibilityRole="button"
                    accessibilityLabel="Increase weight"
                    haptics={false}
                    depth={press.button}
                    onPressIn={weightPlusHold.start}
                    onPressOut={weightPlusHold.stop}
                    style={[
                      styles.dualKeycap,
                      {
                        minHeight: targets.stepper,
                        borderRadius: radii.md,
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.hairlineStrong,
                        borderTopColor: palette.bevelTop,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                      +
                    </Text>
                  </Press>
                </View>
              </Animated.View>

              {/* REPS CARD */}
              <Animated.View
                style={[
                  styles.dualCard,
                  repsFocused ? elevation.floating : elevation.surface,
                  {
                    backgroundColor: palette.surface,
                    borderColor: repsFocused ? palette.inkPrimary : palette.hairline,
                    borderTopColor: repsFocused ? palette.inkPrimary : palette.bevelTop,
                    borderRadius: radii.lg,
                  },
                  repsCardAnimStyle,
                ]}
              >
                <View style={styles.dualCardHeader}>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: 10.5,
                      letterSpacing: 0.6,
                    }}
                  >
                    REPS
                  </Text>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: 10.5,
                      },
                    ]}
                  >
                    {`Goal ${activeExercise.targetReps}`}
                  </Text>
                </View>

                {Platform.OS === 'web' ? (
                  repsWheelContent
                ) : (
                  <GestureDetector gesture={repsWheelPan}>{repsWheelContent}</GestureDetector>
                )}

                <View style={styles.dualKeycapRow}>
                  <Press
                    testID="reps-step-minus"
                    accessibilityRole="button"
                    accessibilityLabel="Decrease reps"
                    haptics={false}
                    depth={press.button}
                    onPressIn={repsMinusHold.start}
                    onPressOut={repsMinusHold.stop}
                    style={[
                      styles.dualKeycap,
                      {
                        minHeight: targets.stepper,
                        borderRadius: radii.md,
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.hairlineStrong,
                        borderTopColor: palette.bevelTop,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                      −
                    </Text>
                  </Press>
                  <Press
                    testID="reps-step-plus"
                    accessibilityRole="button"
                    accessibilityLabel="Increase reps"
                    haptics={false}
                    depth={press.button}
                    onPressIn={repsPlusHold.start}
                    onPressOut={repsPlusHold.stop}
                    style={[
                      styles.dualKeycap,
                      {
                        minHeight: targets.stepper,
                        borderRadius: radii.md,
                        backgroundColor: palette.surfaceElevated,
                        borderColor: palette.hairlineStrong,
                        borderTopColor: palette.bevelTop,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: 22 }}>
                      +
                    </Text>
                  </Press>
                </View>
              </Animated.View>
            </View>

            {/* Gliding Effort Rail (`0..4` Reps left in tank) */}
            <View style={{ marginTop: spacing.xs, gap: 4 }}>
              <View style={styles.rirHead}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: 10.5,
                    letterSpacing: 0.6,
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
                variant="raised"
                selectedValue={String(activeSet.rir)}
                onChange={(val) => {
                  const parsed = Number.parseInt(val, 10);
                  if (Number.isFinite(parsed)) {
                    onChangeRir(safeExIdx, safeSetIdx, parsed);
                  }
                }}
                options={RIR_VALUES.map((val) => ({
                  value: String(val),
                  label: val === 0 ? '0 Fail' : String(val),
                  accessibilityLabel:
                    val === 0 ? 'Reps left in tank 0 Failure' : `Reps left in tank ${val}`,
                  testID: `rir-option-${val}`,
                }))}
              />
            </View>
          </Animated.View>
        </ScrollView>
      </View>

      {/* Inline "Next exercise ->" Card when final working set completes */}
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

      {/* Pinned Opaque Bottom Dock painted cleanly across insets.bottom */}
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
        <TactileButton
          testID="log-active-set-btn"
          label={primaryCtaLabel}
          secondaryMeta={primaryCtaMeta}
          variant="primary"
          disabled={!hasValidWeight}
          checkMorph={ctaMorphing}
          accessibilityHint={hasValidWeight ? 'Logs the active set' : `Enter weight in ${unit} first`}
          silentHaptic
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
              haptic.error();
              if (!reducedMotion) {
                weightShakeX.value = withSequence(
                  withTiming(-5, { duration: dur.hitStop }),
                  withTiming(5, { duration: dur.hitStop }),
                  withTiming(-4, { duration: dur.hitStop }),
                  withTiming(0, { duration: dur.hitStop })
                );
              }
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
            setRigImpulseKey((k) => k + 1);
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

        <BottomMagneticQueueDeck
          exercises={exercises}
          activeExerciseIndex={safeExIdx}
          onSelectExercise={handleSelectExercise}
          onSwapExercise={onSwapExercise}
          deckProgress={queueDeckProgress}
        />
      </View>

      {/* Ephemeral Pocket Guard Overlay (never persisted; clears cleanly on unlock) */}
      {pocketGuardLocked ? (
        <View
          testID="logger-pocket-guard-overlay"
          style={[styles.pocketGuardOverlay, { backgroundColor: palette.scrim }]}
        >
          <View
            style={[
              styles.pocketGuardCard,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
              },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize, letterSpacing: 1 }}>
              POCKET GUARD ACTIVE
            </Text>
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: 38 }]}>
              {restClockText}
            </Text>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize, textAlign: 'center' }}>
              Touch controls are locked to prevent pocket taps.
            </Text>
            <TactileButton
              testID="logger-pocket-guard-unlock-btn"
              label="Unlock Controls"
              variant="primary"
              onPress={() => {
                haptic.medium();
                unlockPocketGuard();
              }}
            />
          </View>
        </View>
      ) : null}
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
  restStrip: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    gap: 8,
  },
  restLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minWidth: 0,
  },
  restActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  restActionChip: {
    height: 28,
    minWidth: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageClip: {
    flex: 1,
    overflow: 'hidden',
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
  dualStepperGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  dualCard: {
    flex: 1,
    borderWidth: 1,
    padding: 10,
    gap: 6,
    overflow: 'hidden',
  },
  dualCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  wheelDisplay: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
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
  wheelInput: {
    minWidth: 84,
    textAlign: 'center',
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  dualKeycapRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dualKeycap: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    paddingVertical: 3,
  },
  setupPinInput: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 36,
  },
  setupPinPill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minHeight: 30,
    justifyContent: 'center',
  },
  pocketGuardOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  pocketGuardCard: {
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 12,
  },
});
