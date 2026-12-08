import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInRight,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { stepLoadInDisplayUnit } from '../domain/core/load';
import {
  formatElapsedClock,
  formatLoadNumber,
  formatLoadWithUnit,
  formatRest,
  unitToKg,
} from '../domain/formatters';
import type { SetType, WeightUnit, WorkoutExercise } from '../domain/types';
import { findNextAutoAdvanceTarget } from '../domain/workout/loggerTransitions';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';
import { useAmbientSurface } from './AmbientSurfaceContext';
import { EarnedVfxBurst } from './EarnedVfxBurst';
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
  readonly onAddSet: (exerciseIdx: number) => void;
  readonly onChangeWeightKg: (exerciseIdx: number, setIdx: number, nextKg: number | null) => void;
  readonly onChangeReps: (exerciseIdx: number, setIdx: number, nextReps: number) => void;
  readonly onChangeRir: (exerciseIdx: number, setIdx: number, nextRir: number) => void;
  readonly onLogActiveSet: (overrides?: LogSetOverrides) => void;
  readonly onUndoLastLog: () => void;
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

/**
 * Effortless Auto-Jump Logger (`AGENTS.md` §6):
 * - Zero rolling weight wheels, zero spreadsheet tables, zero truncated labels.
 * - Reserved top inline Rest Timer lane (`>= 48 dp` controls, `>= 10 dp` deadzone, smooth arc).
 * - SlidingTrackSelector for effort (`0..4`), `snapToStepKg` hold-to-step, directional odometer,
 *   Tier-1 `<Atlas>` Sakuga + `40 ms` recoil + background ripple strictly on genuine completion.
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
  canUndoLastLog,
  onSelectSet,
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
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const ambient = useAmbientSurface();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const repsInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [editingWeight, setEditingWeight] = useState<string | null>(null);
  const [editingReps, setEditingReps] = useState<string | null>(null);
  const editingWeightRef = useRef<string | null>(null);
  const editingRepsRef = useRef<string | null>(null);
  const lastLogPressAtRef = useRef(0);
  const onUndoLastLogRef = useRef(onUndoLastLog);
  onUndoLastLogRef.current = onUndoLastLog;
  const [earnedBurstCount, setEarnedBurstCount] = useState(0);

  const setWeightDraft = (next: string | null) => {
    editingWeightRef.current = next;
    setEditingWeight(next);
  };

  const setRepsDraft = (next: string | null) => {
    editingRepsRef.current = next;
    setEditingReps(next);
  };

  const activeExercise = exercises[activeExerciseIndex] ?? exercises[0];
  const activeSet = activeExercise?.sets[activeSetIndex] ?? activeExercise?.sets[0];

  const currentWeightKg = activeSet?.weightKg ?? 0;
  const currentReps = activeSet?.reps ?? 0;

  const weightMountRef = useRef(true);
  const repsMountRef = useRef(true);
  const prevWeightRef = useRef(currentWeightKg);
  const prevRepsRef = useRef(currentReps);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const weightShiftY = useSharedValue(0);
  const weightOpacity = useSharedValue(1);
  const repsShiftY = useSharedValue(0);
  const repsOpacity = useSharedValue(1);
  const recoilY = useSharedValue(0);

  const ringCircumference = 2 * Math.PI * 6;
  const restRatio =
    restRemainingSec > 0 && restTotalSec > 0 ? Math.min(1, restRemainingSec / restTotalSec) : 0;

  useEffect(() => {
    setEditingWeight(null);
    setEditingReps(null);
  }, [activeExerciseIndex, activeSetIndex]);

  useEffect(() => {
    return () => {
      if (holdIntervalRef.current !== null) {
        clearInterval(holdIntervalRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const dir = currentWeightKg >= prevWeightRef.current ? 8 : -8;
    prevWeightRef.current = currentWeightKg;
    if (weightMountRef.current) {
      weightMountRef.current = false;
      return;
    }
    if (reducedMotion) return;
    weightShiftY.value = dir;
    weightOpacity.value = 0.35;
    weightShiftY.value = withTiming(0, {
      duration: motion.durationMs.digit,
      easing: Easing.out(Easing.cubic),
    });
    weightOpacity.value = withTiming(1, {
      duration: motion.durationMs.digit,
      easing: Easing.out(Easing.cubic),
    });
  }, [currentWeightKg, reducedMotion, weightShiftY, weightOpacity, motion.durationMs.digit]);

  useEffect(() => {
    const dir = currentReps >= prevRepsRef.current ? 8 : -8;
    prevRepsRef.current = currentReps;
    if (repsMountRef.current) {
      repsMountRef.current = false;
      return;
    }
    if (reducedMotion) return;
    repsShiftY.value = dir;
    repsOpacity.value = 0.35;
    repsShiftY.value = withTiming(0, {
      duration: motion.durationMs.digit,
      easing: Easing.out(Easing.cubic),
    });
    repsOpacity.value = withTiming(1, {
      duration: motion.durationMs.digit,
      easing: Easing.out(Easing.cubic),
    });
  }, [currentReps, reducedMotion, repsShiftY, repsOpacity, motion.durationMs.digit]);

  const weightAnimStyle = useAnimatedStyle(() => ({
    opacity: weightOpacity.value,
    transform: [{ translateY: weightShiftY.value }],
  }));

  const repsAnimStyle = useAnimatedStyle(() => ({
    opacity: repsOpacity.value,
    transform: [{ translateY: repsShiftY.value }],
  }));

  const stageRecoilStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: recoilY.value }],
  }));

  const autoAdvancePreview = useMemo(() => {
    if (!activeExercise) return 'Session complete';
    const adapted: WorkoutExercise[] = exercises.map((ex) => ({
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      primaryMuscle: 'chest',
      equipment: 'barbell',
      sets: ex.sets.map((s, idx) => ({
        id: s.id,
        setNumber: idx + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        rir: s.rir,
        setType: s.setType,
        isCompleted: s.isCompleted,
      })),
    }));
    const transition = findNextAutoAdvanceTarget(adapted, activeExerciseIndex, activeSetIndex);
    if (transition.action === 'clear_focus') {
      return 'Completes workout';
    }
    const targetEx = exercises[transition.exerciseIndex];
    const targetSet = targetEx?.sets[transition.setIndex];
    if (!targetEx || !targetSet) return 'Next set ready';
    const formatted = `${formatLoadWithUnit(targetSet.weightKg, unit)} × ${targetSet.reps}`;
    if (transition.exerciseIndex === activeExerciseIndex) {
      return `Set ${transition.setIndex + 1} (${formatted})`;
    }
    return `${targetEx.name} (${formatted})`;
  }, [exercises, activeExercise, activeExerciseIndex, activeSetIndex, unit]);

  if (!activeExercise || !activeSet) {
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

  const resolvedStepKg = propWeightStepKg ?? (unit === 'lb' ? unitToKg(5, 'lb') : 2.5);
  const isBodyweightLift = Boolean(activeExercise.bodyweight);
  const formattedWeight =
    activeSet.weightKg === null
      ? ''
      : activeSet.weightKg === 0 && isBodyweightLift
        ? ''
        : formatLoadNumber(activeSet.weightKg, unit);
  const formatSetSummaryWeight = (weightKg: number | null, bodyweightLift: boolean): string => {
    if (weightKg === null) return bodyweightLift ? 'BW' : '—';
    if (weightKg === 0 && bodyweightLift) return 'BW';
    return formatLoadWithUnit(weightKg, unit);
  };
  const formattedLast = `${formatSetSummaryWeight(activeExercise.lastWeightKg, isBodyweightLift)} × ${activeExercise.lastReps}`;
  const formattedTarget = `${formatSetSummaryWeight(activeExercise.targetWeightKg, isBodyweightLift)} × ${activeExercise.targetReps}`;
  const deltaKg =
    activeExercise.targetWeightKg !== null && activeExercise.lastWeightKg !== null
      ? activeExercise.targetWeightKg - activeExercise.lastWeightKg
      : 0;
  const deltaPrefix = deltaKg > 0 ? '+' : '';
  const deltaLabel =
    deltaKg !== 0 ? ` (${deltaPrefix}${formatLoadNumber(deltaKg, unit)})` : '';

  const restActive = restRemainingSec > 0;

  const stopHoldRepeat = () => {
    if (holdIntervalRef.current !== null) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  const startHoldRepeat = (stepFn: () => boolean) => {
    stopHoldRepeat();
    holdIntervalRef.current = setInterval(() => {
      haptics.clockTick();
      const clamped = stepFn();
      if (clamped) {
        stopHoldRepeat();
      }
    }, motion.durationMs.press);
  };

  const stepWeightBy = (dir: -1 | 1): boolean => {
    setWeightDraft(null);
    const baseKg = activeSet.weightKg ?? 0;
    const { nextKg, clamped } = stepLoadInDisplayUnit({
      currentKg: baseKg,
      direction: dir,
      stepKg: resolvedStepKg,
      unit,
      maxKg: 600,
    });
    onChangeWeightKg(activeExerciseIndex, activeSetIndex, nextKg);
    return clamped;
  };

  const stepRepsBy = (dir: -1 | 1): boolean => {
    setRepsDraft(null);
    const raw = activeSet.reps + dir;
    const next = Math.max(1, Math.min(999, raw));
    onChangeReps(activeExerciseIndex, activeSetIndex, next);
    return next === 1 || next === 999;
  };

  const commitWeightText = (raw: string): number | null | undefined => {
    setWeightDraft(null);
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      onChangeWeightKg(activeExerciseIndex, activeSetIndex, null);
      return null;
    }
    const parsed = Number.parseFloat(trimmed.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= 0) {
      const nextKg = unitToKg(parsed, unit);
      onChangeWeightKg(activeExerciseIndex, activeSetIndex, nextKg);
      return nextKg;
    }
    return undefined;
  };

  const commitRepsText = (raw: string): number | undefined => {
    setRepsDraft(null);
    const parsed = Number.parseInt(raw.trim(), 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(1, Math.min(999, parsed));
      onChangeReps(activeExerciseIndex, activeSetIndex, clamped);
      return clamped;
    }
    return undefined;
  };

  const parsedPendingWeight =
    editingWeight !== null && editingWeight.trim().length > 0
      ? Number.parseFloat(editingWeight.trim().replace(',', '.'))
      : null;
  const hasValidWeight =
    isBodyweightLift ||
    activeSet.weightKg !== null ||
    (parsedPendingWeight !== null && Number.isFinite(parsedPendingWeight) && parsedPendingWeight >= 0);

  const primaryCtaLabel = `Log Set ${activeSetIndex + 1}`;
  const displayWeightSummary =
    formattedWeight.length > 0 ? formattedWeight : isBodyweightLift ? 'BW' : 'Enter load';
  const primaryCtaMeta = canUndoLastLog
    ? `${displayWeightSummary} × ${activeSet.reps}`
    : `${displayWeightSummary} × ${activeSet.reps}   ${formatRest(activeExercise.defaultRestSec)}`;

  return (
    <View style={styles.root}>
      {/* LANE 1: Reserved Context + Non-Colliding >= 48dp Inline Rest Timer + Tier-1 Atlas Slot */}
      <View
        style={[
          styles.lane1,
          {
            backgroundColor: 'transparent',
            borderBottomColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.xs,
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
                marginTop: 2,
              },
            ]}
          >
            {`Lift ${activeExerciseIndex + 1} of ${exercises.length}`}
          </Text>
        </View>

        <View style={styles.lane1RightCluster}>
          <EarnedVfxBurst
            testID="logger-earned-vfx"
            tier={1}
            triggerCount={earnedBurstCount}
            size={48}
            style={{ marginEnd: spacing.xxs }}
          />
          <View
            testID="rest-timer-lane"
            style={[
              styles.restPill,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: restActive ? palette.accentBorder : palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.pill,
                minHeight: targets.stepper,
                minWidth: 96,
                paddingStart: spacing.sm,
                paddingEnd: restActive ? spacing.xs : spacing.sm,
                gap: spacing.sm,
              },
            ]}
          >
            <Svg width={16} height={16} viewBox="0 0 16 16" fill="none" style={{ transform: [{ rotate: '-90deg' }] }}>
              <Circle
                cx="8"
                cy="8"
                r="6"
                stroke={palette.hairlineStrong}
                strokeWidth="1.8"
              />
              {restActive ? (
                <Circle
                  cx="8"
                  cy="8"
                  r="6"
                  stroke={palette.accent}
                  strokeWidth="1.8"
                  strokeDasharray={[ringCircumference, ringCircumference]}
                  strokeDashoffset={ringCircumference * (1 - restRatio)}
                  strokeLinecap="round"
                />
              ) : null}
            </Svg>
            <Text
              testID="rest-timer-readout"
              style={[
                styles.tabnum,
                {
                  color: restActive ? palette.inkPrimary : palette.inkSecondary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            >
              {formatElapsedClock(restActive ? restRemainingSec : activeExercise.defaultRestSec)}
            </Text>
            {restActive ? (
              <View style={[styles.restActionsRow, { gap: spacing.sm }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add 30 seconds rest"
                  onPress={() => {
                    haptics.keyTap();
                    onAddRestSeconds(30);
                  }}
                  style={[
                    styles.restActionChip,
                    {
                      minHeight: targets.stepper,
                      minWidth: targets.stepper,
                      backgroundColor: palette.surfaceElevated,
                      borderColor: palette.hairline,
                      borderWidth: 1,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm,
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
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Skip active rest timer"
                  onPress={() => {
                    haptics.lightTick();
                    onSkipRest();
                  }}
                  style={[
                    styles.restActionChip,
                    {
                      minHeight: targets.stepper,
                      minWidth: targets.stepper,
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderWidth: 1,
                      borderRadius: radii.pill,
                    },
                  ]}
                >
                  <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
                    <Path
                      d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5"
                      stroke={palette.inkSecondary}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </Svg>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      {/* LANE 2: Calm 3-Plane Focus Stage with Directional Odometer & Magnetic RIR Track */}
      <ScrollView
        style={styles.scrollStage}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={activeExercise.id}
          entering={
            reducedMotion
              ? undefined
              : FadeInRight.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
          }
          style={stageRecoilStyle}
        >
          <View style={styles.titleRow}>
            <Text
              style={{
                flex: 1,
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.heroTitle.fontSize,
                lineHeight: typeScale.heroTitle.lineHeight,
                letterSpacing: typeScale.heroTitle.letterSpacing,
              }}
            >
              {activeExercise.name}
            </Text>
            {onOpenLiftMenu ? (
              <Pressable
                testID="logger-lift-menu-btn"
                accessibilityRole="button"
                accessibilityLabel={`Open lift menu for ${activeExercise.name}`}
                onPress={() => {
                  haptics.lightTick();
                  onOpenLiftMenu();
                }}
                style={[
                  styles.liftMenuBtn,
                  elevation.surface,
                  {
                    minHeight: targets.stepper,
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
              </Pressable>
            ) : null}
          </View>

          {supersetBadge || loadModeLabel || prescriptionHint || exerciseNote ? (
            <View style={[styles.badgeCluster, { marginTop: spacing.xs, gap: spacing.xs }]}>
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
                <Pressable
                  testID="logger-load-mode-pill"
                  accessibilityRole="button"
                  accessibilityLabel={`Load mode: ${loadModeLabel}. Tap to switch.`}
                  onPress={() => {
                    haptics.lightTick();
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
                </Pressable>
              ) : null}
              {prescriptionHint ? (
                <Text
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
                  numberOfLines={2}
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

          <View style={[styles.targetRow, { marginTop: spacing.xs, gap: spacing.md }]}>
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

          {/* Horizontal Set Pills (>= 44 dp touch height + Mineral Sage completion) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              paddingVertical: spacing.xs,
              gap: spacing.xs,
            }}
          >
            {activeExercise.sets.map((s, idx) => {
              const isCurrent = idx === activeSetIndex;
              return (
                <Pressable
                  key={s.id}
                  testID={`logger-set-pill-${idx}`}
                  accessibilityRole="tab"
                  accessibilityLabel={`Set ${idx + 1}${s.isCompleted ? ' completed' : ''}`}
                  accessibilityState={{ selected: isCurrent }}
                  onPress={() => {
                    haptics.lightTick();
                    onSelectSet(activeExerciseIndex, idx);
                  }}
                  style={[
                    styles.setPill,
                    {
                      minHeight: targets.min,
                      paddingHorizontal: spacing.md,
                      borderRadius: radii.pill,
                      borderWidth: 1,
                      backgroundColor: s.isCompleted
                        ? palette.sageSoft
                        : isCurrent
                          ? palette.accentSoft
                          : palette.well,
                      borderColor: isCurrent
                        ? palette.accent
                        : s.isCompleted
                          ? palette.sage
                          : palette.wellBorder,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: s.isCompleted
                          ? palette.sage
                          : isCurrent
                            ? palette.accent
                            : palette.inkSecondary,
                        fontFamily: isCurrent ? fonts.monoBold : fonts.monoMedium,
                        fontSize: typeScale.monoMeta.fontSize,
                      },
                    ]}
                  >
                    {(() => {
                      const prefix = s.isCompleted ? '✓ ' : '';
                      const tag =
                        s.setType === 'warmup'
                          ? ' WU'
                          : s.setType === 'drop'
                            ? ' Drop'
                            : s.setType === 'failure'
                              ? ' Fail'
                              : '';
                      return `${prefix}Set ${idx + 1}${tag}`;
                    })()}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              testID="logger-add-set-btn"
              accessibilityRole="button"
              accessibilityLabel="Add one more set"
              onPress={() => {
                haptics.keyTap();
                onAddSet(activeExerciseIndex);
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
            </Pressable>
          </ScrollView>

          {/* Hero Weight Input Slab (48dp Hold-to-Step + Directional Odometer + 3-Plane Bevel) */}
          <View
            style={[
              styles.inputSlab,
              elevation.raised,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
                padding: spacing.sm,
                gap: spacing.sm,
              },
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
            <TactileButton
              testID="weight-step-minus"
              label="−"
              variant="stepper"
              accessibilityLabel="Decrease weight"
              onPress={() => stepWeightBy(-1)}
              onLongPress={() => startHoldRepeat(() => stepWeightBy(-1))}
              onPressOut={stopHoldRepeat}
            />
            <Animated.View style={[styles.inputCenter, weightAnimStyle]}>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                {`Weight (${unit})`}
              </Text>
              <TextInput
                testID="weight-input"
                accessibilityLabel={`Weight in ${unit}`}
                accessibilityHint={`Enter load in ${unit}`}
                keyboardType="decimal-pad"
                returnKeyType="next"
                placeholder={isBodyweightLift ? 'BW' : '—'}
                placeholderTextColor={palette.inkTertiary}
                value={editingWeight ?? formattedWeight}
                onFocus={() => setWeightDraft(formattedWeight)}
                onChangeText={setWeightDraft}
                onBlur={() => {
                  const draft = editingWeightRef.current;
                  if (draft !== null) commitWeightText(draft);
                }}
                onSubmitEditing={() => {
                  const draft = editingWeightRef.current;
                  if (draft !== null) commitWeightText(draft);
                  repsInputRef.current?.focus();
                }}
                style={[
                  styles.heroInput,
                  {
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.numericHero.fontSize,
                  },
                ]}
              />
            </Animated.View>
            <TactileButton
              testID="weight-step-plus"
              label="+"
              variant="stepper"
              accessibilityLabel="Increase weight"
              onPress={() => stepWeightBy(1)}
              onLongPress={() => startHoldRepeat(() => stepWeightBy(1))}
              onPressOut={stopHoldRepeat}
            />
          </View>

          {/* Reps Input Slab */}
          <View
            style={[
              styles.inputSlab,
              elevation.raised,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
                padding: spacing.sm,
                gap: spacing.sm,
                marginTop: spacing.sm,
              },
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
            <TactileButton
              testID="reps-step-minus"
              label="−"
              variant="stepper"
              accessibilityLabel="Decrease reps"
              onPress={() => stepRepsBy(-1)}
              onLongPress={() => startHoldRepeat(() => stepRepsBy(-1))}
              onPressOut={stopHoldRepeat}
            />
            <Animated.View style={[styles.inputCenter, repsAnimStyle]}>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                Reps completed
              </Text>
              <TextInput
                ref={repsInputRef}
                testID="reps-input"
                accessibilityLabel="Reps completed"
                accessibilityHint="Enter number of repetitions completed"
                keyboardType="number-pad"
                returnKeyType="done"
                value={editingReps ?? String(activeSet.reps)}
                onFocus={() => setRepsDraft(String(activeSet.reps))}
                onChangeText={setRepsDraft}
                onBlur={() => {
                  const draft = editingRepsRef.current;
                  if (draft !== null) commitRepsText(draft);
                }}
                onSubmitEditing={() => {
                  const draft = editingRepsRef.current;
                  if (draft !== null) commitRepsText(draft);
                }}
                style={[
                  styles.heroInput,
                  {
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.numericHero.fontSize,
                  },
                ]}
              />
            </Animated.View>
            <TactileButton
              testID="reps-step-plus"
              label="+"
              variant="stepper"
              accessibilityLabel="Increase reps"
              onPress={() => stepRepsBy(1)}
              onLongPress={() => startHoldRepeat(() => stepRepsBy(1))}
              onPressOut={stopHoldRepeat}
            />
          </View>

          {/* Physics-Gliding Effort Track (`0..4` Reps left in tank) */}
          <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
            <View style={styles.rirHead}>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                Reps left in tank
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
                  onChangeRir(activeExerciseIndex, activeSetIndex, parsed);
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

          {/* Wrappable Predictive Auto-Jump Summary */}
          <View
            style={[
              styles.autoJumpRow,
              {
                borderTopColor: palette.hairline,
                marginTop: spacing.md,
                paddingTop: spacing.sm,
                columnGap: spacing.sm,
                rowGap: spacing.xxs,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.monoMeta.fontSize,
              }}
            >
              Up next
            </Text>
            <Text
              style={[
                styles.tabnum,
                styles.autoJumpTarget,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            >
              {autoAdvancePreview}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      {/* LANE 3: Grounded 1-Tap Matte Log Action + 600ms Anti-Double-Tap + 5s Toast Undo */}
      <View
        style={[
          styles.lane3,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            paddingTop: spacing.sm,
          },
        ]}
      >
        <Animated.View
          layout={reducedMotion ? undefined : LinearTransition.duration(motion.durationMs.fast)}
          style={[styles.actionRow, { gap: spacing.sm }]}
        >
          <TactileButton
            testID="log-active-set-btn"
            label={primaryCtaLabel}
            secondaryMeta={primaryCtaMeta}
            variant="primary"
            disabled={!hasValidWeight}
            accessibilityHint={hasValidWeight ? 'Logs the active set' : `Enter weight in ${unit} first`}
            silentHaptic
            style={styles.logPrimaryBtn}
            onPress={() => {
              const now = Date.now();
              if (now - lastLogPressAtRef.current < 600) {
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
              if (!isBodyweightLift && (effectiveWeightKg === null || effectiveWeightKg === undefined)) {
                haptics.warning();
                showToast({
                  message: `Enter a load in ${unit} before logging`,
                  tone: 'neutral',
                });
                return;
              }
              lastLogPressAtRef.current = now;
              if (overrides.reps === undefined && activeSet.reps <= 0) {
                overrides.reps = 1;
                onChangeReps(activeExerciseIndex, activeSetIndex, 1);
              }
              const loggedSetNum = activeSetIndex + 1;
              const isFreshCompletion = !activeSet.isCompleted;
              const remainingOtherSets = activeExercise.sets.filter(
                (s, idx) => !s.isCompleted && idx !== activeSetIndex
              ).length;
              if (isFreshCompletion && remainingOtherSets === 0) {
                setEarnedBurstCount((prev) => prev + 1);
                ambient.triggerRipple();
                if (!reducedMotion) {
                  recoilY.value = withSequence(
                    withTiming(3, { duration: motion.durationMs.hitStop }),
                    withSpring(0, motion.springs.recoil)
                  );
                }
              }
              haptics.logSet();
              onLogActiveSet(
                'weightKg' in overrides || 'reps' in overrides ? overrides : undefined
              );
              showToast({
                message: `Set ${loggedSetNum} logged`,
                actionLabel: 'Undo',
                tone: 'success',
                durationMs: 5000,
                onAction: () => {
                  lastLogPressAtRef.current = 0;
                  onUndoLastLogRef.current();
                },
              });
            }}
          />
        </Animated.View>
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
    minWidth: 0,
  },
  lane1RightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  restPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  restActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  restActionChip: {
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
  inputCenter: {
    flex: 1,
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
  autoJumpRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  autoJumpTarget: {
    flexShrink: 1,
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
