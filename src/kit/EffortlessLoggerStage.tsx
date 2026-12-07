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
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  formatElapsedClock,
  formatLoadNumber,
  formatLoadWithUnit,
  formatRest,
} from '../domain/formatters';
import type { WeightUnit, WorkoutExercise } from '../domain/types';
import { findNextAutoAdvanceTarget } from '../domain/workout/loggerTransitions';
import { haptics } from '../native/haptics';
import { useTheme } from '../theme';
import { EarnedVfxBurst } from './EarnedVfxBurst';
import { TactileButton } from './TactileButton';

export interface LoggerSetDraft {
  readonly id: string;
  readonly weightKg: number;
  readonly reps: number;
  readonly rir: number;
  readonly setType: 'working' | 'warmup';
  readonly isCompleted: boolean;
}

export interface LoggerExerciseDraft {
  readonly id: string;
  readonly exerciseId: string;
  readonly name: string;
  readonly muscleGroup: string;
  readonly lastWeightKg: number;
  readonly lastReps: number;
  readonly targetWeightKg: number;
  readonly targetReps: number;
  readonly defaultRestSec: number;
  readonly sets: readonly LoggerSetDraft[];
}

export interface EffortlessLoggerStageProps {
  readonly sessionTitle: string;
  readonly unit: WeightUnit;
  readonly exercises: readonly LoggerExerciseDraft[];
  readonly activeExerciseIndex: number;
  readonly activeSetIndex: number;
  readonly restRemainingSec: number;
  readonly restTotalSec: number;
  readonly canUndoLastLog: boolean;
  readonly onSelectSet: (exerciseIdx: number, setIdx: number) => void;
  readonly onAddSet: (exerciseIdx: number) => void;
  readonly onChangeWeightKg: (exerciseIdx: number, setIdx: number, nextKg: number) => void;
  readonly onChangeReps: (exerciseIdx: number, setIdx: number, nextReps: number) => void;
  readonly onChangeRir: (exerciseIdx: number, setIdx: number, nextRir: number) => void;
  readonly onLogActiveSet: () => void;
  readonly onUndoLastLog: () => void;
  readonly onAddRestSeconds: (deltaSec: number) => void;
  readonly onSkipRest: () => void;
}

const RIR_VALUES = [0, 1, 2, 3, 4] as const;

const RIR_DESCRIPTIONS: Readonly<Record<number, string>> = {
  0: 'Max effort',
  1: '1 left in reserve',
  2: 'Solid control',
  3: 'Moderate effort',
  4: 'Warm / crisp speed',
};

/**
 * Effortless Auto-Jump Logger (`AGENTS.md` §6):
 * - Zero rolling weight wheels, zero spreadsheet tables, zero truncated labels.
 * - Reserved top inline Rest Timer lane so timers never cover exercise titles or controls.
 * - Live Reanimated spring bounces on numeric steppers & auto-jumping lift transitions.
 */
export function EffortlessLoggerStage({
  sessionTitle,
  unit,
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
}: EffortlessLoggerStageProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = useReducedMotion();
  const repsInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [editingWeight, setEditingWeight] = useState<string | null>(null);
  const [editingReps, setEditingReps] = useState<string | null>(null);
  const [earnedBurstCount, setEarnedBurstCount] = useState(0);

  const weightMountRef = useRef(true);
  const repsMountRef = useRef(true);
  const weightShiftY = useSharedValue(0);
  const weightOpacity = useSharedValue(1);
  const repsShiftY = useSharedValue(0);
  const repsOpacity = useSharedValue(1);

  const activeExercise = exercises[activeExerciseIndex] ?? exercises[0];
  const activeSet = activeExercise?.sets[activeSetIndex] ?? activeExercise?.sets[0];

  const currentWeightKg = activeSet?.weightKg ?? 0;
  const currentReps = activeSet?.reps ?? 0;

  useEffect(() => {
    if (weightMountRef.current) {
      weightMountRef.current = false;
      return;
    }
    if (reducedMotion) return;
    weightShiftY.value = 6;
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
    if (repsMountRef.current) {
      repsMountRef.current = false;
      return;
    }
    if (reducedMotion) return;
    repsShiftY.value = 6;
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
      <View style={styles.emptyWrap}>
        <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium }}>
          No exercises queued in active session.
        </Text>
      </View>
    );
  }

  const weightStepKg = unit === 'lb' ? 2.268 : 2.5;
  const formattedWeight = formatLoadNumber(activeSet.weightKg, unit);
  const formattedLast = `${formatLoadWithUnit(activeExercise.lastWeightKg, unit)} × ${activeExercise.lastReps}`;
  const formattedTarget = `${formatLoadWithUnit(activeExercise.targetWeightKg, unit)} × ${activeExercise.targetReps}`;
  const deltaKg = activeExercise.targetWeightKg - activeExercise.lastWeightKg;
  const deltaPrefix = deltaKg > 0 ? '+' : '';
  const deltaLabel =
    deltaKg !== 0 ? ` (${deltaPrefix}${formatLoadNumber(deltaKg, unit)})` : '';

  const restActive = restRemainingSec > 0;
  const restRatio = restActive && restTotalSec > 0 ? Math.min(1, restRemainingSec / restTotalSec) : 0;
  const ringCircumference = 2 * Math.PI * 6;
  const ringDashOffset = ringCircumference * (1 - restRatio);

  const commitWeightText = (raw: string) => {
    setEditingWeight(null);
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= 0) {
      const nextKg = unit === 'lb' ? Math.round((parsed / 2.20462262185) * 100) / 100 : parsed;
      onChangeWeightKg(activeExerciseIndex, activeSetIndex, nextKg);
    }
  };

  const commitRepsText = (raw: string) => {
    setEditingReps(null);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onChangeReps(activeExerciseIndex, activeSetIndex, parsed);
    }
  };

  const primaryCtaLabel = `Log Set ${activeSetIndex + 1}`;
  const primaryCtaMeta = canUndoLastLog
    ? `${formattedWeight} × ${activeSet.reps}`
    : `${formattedWeight} × ${activeSet.reps}  /  ${formatRest(activeExercise.defaultRestSec)}`;

  return (
    <View style={styles.root}>
      {/* LANE 1: Reserved Context + Non-Colliding Inline Rest Timer + Dedicated VFX Slot */}
      <View
        style={[
          styles.lane1,
          {
            backgroundColor: palette.blurScrim,
            borderBottomColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.sm,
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
            triggerCount={earnedBurstCount}
            size={40}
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
                borderRadius: radii.pill,
                minHeight: targets.min - 2,
                paddingStart: spacing.sm,
                paddingEnd: restActive ? spacing.xs : spacing.sm,
                gap: spacing.xs,
              },
            ]}
          >
            <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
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
                  strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                  strokeDashoffset={ringDashOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 8 8)"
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
              <View style={[styles.restActionsRow, { gap: spacing.xs }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add 30 seconds rest"
                  hitSlop={4}
                  onPress={() => {
                    haptics.keyTap();
                    onAddRestSeconds(30);
                  }}
                  style={[
                    styles.restActionChip,
                    {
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
                  hitSlop={4}
                  onPress={() => {
                    haptics.lightTick();
                    onSkipRest();
                  }}
                  style={[
                    styles.restActionChip,
                    {
                      backgroundColor: palette.surfaceSubtle,
                      borderRadius: radii.pill,
                      minWidth: 36,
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

      {/* LANE 2: Calm Focus Stage with Crisp Auto-Jump Directional Entrance */}
      <ScrollView
        style={styles.scrollStage}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.lg,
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
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.liftTitle.fontSize,
              lineHeight: typeScale.liftTitle.lineHeight,
              letterSpacing: typeScale.liftTitle.letterSpacing,
            }}
          >
            {activeExercise.name}
          </Text>

          <View style={[styles.targetRow, { marginTop: spacing.xs, columnGap: spacing.md, rowGap: spacing.xxs }]}>
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              Last{' '}
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.sansSemiBold }]}>
                {formattedLast}
              </Text>
            </Text>
            <Text
              style={[
                styles.tabnum,
                {
                  color: palette.accent,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.meta.fontSize,
                },
              ]}
            >
              {`Target ${formattedTarget}${deltaLabel}`}
            </Text>
          </View>

          {/* Horizontal Auto-Jump Set Rail */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.xs, paddingVertical: spacing.md }}
          >
            {activeExercise.sets.map((s, idx) => {
              const isSelected = idx === activeSetIndex;
              return (
                <Animated.View
                  key={s.id}
                  layout={reducedMotion ? undefined : LinearTransition.duration(motion.durationMs.fast)}
                >
                  <Pressable
                    testID={`logger-set-pill-${idx}`}
                    accessibilityRole="tab"
                    accessibilityLabel={`Set ${idx + 1}${s.isCompleted ? ' completed' : ''}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      haptics.lightTick();
                      setEditingWeight(null);
                      setEditingReps(null);
                      onSelectSet(activeExerciseIndex, idx);
                    }}
                    style={[
                      styles.setPill,
                      {
                        minHeight: targets.stepper,
                        minWidth: 78,
                        borderRadius: radii.sm,
                        backgroundColor: isSelected
                          ? palette.surface
                          : s.isCompleted
                            ? palette.sageSoft
                            : palette.surfaceSubtle,
                        borderColor: isSelected ? palette.accent : palette.hairline,
                        borderWidth: isSelected ? 1.5 : 1,
                        paddingHorizontal: spacing.sm,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isSelected
                          ? palette.accent
                          : s.isCompleted
                            ? palette.sage
                            : palette.inkSecondary,
                        fontFamily: fonts.monoMedium,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      {s.isCompleted ? `SET ${idx + 1} ✓` : `SET ${idx + 1}`}
                    </Text>
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: isSelected ? palette.inkPrimary : palette.inkSecondary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                          marginTop: 2,
                        },
                      ]}
                    >
                      {isSelected
                        ? 'ACTIVE'
                        : `${formatLoadNumber(s.weightKg, unit)}×${s.reps}`}
                    </Text>
                  </Pressable>
                </Animated.View>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add extra set"
              onPress={() => {
                haptics.keyTap();
                onAddSet(activeExerciseIndex);
              }}
              style={[
                styles.addSetPill,
                {
                  minHeight: targets.stepper,
                  width: targets.stepper,
                  borderRadius: radii.sm,
                  borderColor: palette.hairlineStrong,
                },
              ]}
            >
              <Text style={{ color: palette.inkSecondary, fontSize: 18 }}>+</Text>
            </Pressable>
          </ScrollView>

          {/* Weight Input Slab (48dp Steppers + Vertical Odometer Settle + Directional Surface Depth) */}
          <View
            style={[
              styles.inputSlab,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.specularRim,
                borderRadius: radii.lg,
                padding: spacing.sm,
                gap: spacing.sm,
              },
            ]}
          >
            <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
              <Defs>
                <LinearGradient id="weightSlabGrad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.85" />
                  <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="0.95" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" rx={radii.lg} fill="url(#weightSlabGrad)" />
            </Svg>
            <TactileButton
              testID="weight-step-minus"
              label="−"
              variant="stepper"
              accessibilityLabel="Decrease weight"
              onPress={() => {
                setEditingWeight(null);
                onChangeWeightKg(
                  activeExerciseIndex,
                  activeSetIndex,
                  Math.max(0, Math.round((activeSet.weightKg - weightStepKg) * 100) / 100)
                );
              }}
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
                keyboardType="decimal-pad"
                returnKeyType="next"
                value={editingWeight ?? formattedWeight}
                onFocus={() => setEditingWeight(formattedWeight)}
                onChangeText={setEditingWeight}
                onBlur={() => {
                  if (editingWeight !== null) commitWeightText(editingWeight);
                }}
                onSubmitEditing={() => {
                  if (editingWeight !== null) commitWeightText(editingWeight);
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
              onPress={() => {
                setEditingWeight(null);
                onChangeWeightKg(
                  activeExerciseIndex,
                  activeSetIndex,
                  Math.round((activeSet.weightKg + weightStepKg) * 100) / 100
                );
              }}
            />
          </View>

          {/* Reps Input Slab (48dp Steppers + Vertical Odometer Settle + Directional Surface Depth) */}
          <View
            style={[
              styles.inputSlab,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.specularRim,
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
                  <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.85" />
                  <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="0.95" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" rx={radii.lg} fill="url(#repsSlabGrad)" />
            </Svg>
            <TactileButton
              testID="reps-step-minus"
              label="−"
              variant="stepper"
              accessibilityLabel="Decrease reps"
              onPress={() => {
                setEditingReps(null);
                onChangeReps(activeExerciseIndex, activeSetIndex, Math.max(0, activeSet.reps - 1));
              }}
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
                keyboardType="number-pad"
                returnKeyType="done"
                value={editingReps ?? String(activeSet.reps)}
                onFocus={() => setEditingReps(String(activeSet.reps))}
                onChangeText={setEditingReps}
                onBlur={() => {
                  if (editingReps !== null) commitRepsText(editingReps);
                }}
                onSubmitEditing={() => {
                  if (editingReps !== null) commitRepsText(editingReps);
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
              onPress={() => {
                setEditingReps(null);
                onChangeReps(activeExerciseIndex, activeSetIndex, activeSet.reps + 1);
              }}
            />
          </View>

          {/* RIR Strip */}
          <View style={{ marginTop: spacing.md }}>
            <View style={styles.rirHead}>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                Reps in reserve (RIR)
              </Text>
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                }}
              >
                {RIR_DESCRIPTIONS[activeSet.rir] ?? 'Controlled'}
              </Text>
            </View>

            <View
              style={[
                styles.rirRail,
                {
                  backgroundColor: palette.surfaceSubtle,
                  borderColor: palette.hairline,
                  borderRadius: radii.md,
                  padding: spacing.xs,
                  gap: spacing.xs,
                  marginTop: spacing.xs,
                },
              ]}
            >
              {RIR_VALUES.map((val) => {
                const selected = activeSet.rir === val;
                return (
                  <Pressable
                    key={val}
                    accessibilityRole="radio"
                    accessibilityLabel={`RIR ${val}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptics.clockTick();
                      onChangeRir(activeExerciseIndex, activeSetIndex, val);
                    }}
                    style={[
                      styles.rirCell,
                      {
                        minHeight: targets.min,
                        borderRadius: radii.sm,
                        backgroundColor: selected ? palette.ctaFill : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: selected ? palette.ctaInk : palette.inkSecondary,
                          fontFamily: selected ? fonts.monoBold : fonts.monoMedium,
                          fontSize: typeScale.body.fontSize,
                        },
                      ]}
                    >
                      {val}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Wrappable Predictive Auto-Jump Summary (Zero Truncation) */}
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
              Auto-jump next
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

      {/* LANE 3: Grounded 1-Tap Matte Log Action + Anti-Accidental-Touch Undo Separation */}
      <View
        style={[
          styles.lane3,
          {
            backgroundColor: palette.blurScrim,
            borderTopColor: palette.hairline,
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.md,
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
            style={styles.logPrimaryBtn}
            onPress={() => {
              const remainingOtherSets = activeExercise.sets.filter(
                (s, idx) => !s.isCompleted && idx !== activeSetIndex
              ).length;
              if (remainingOtherSets === 0) {
                setEarnedBurstCount((prev) => prev + 1);
              }
              haptics.logSet();
              onLogActiveSet();
            }}
          />
          {canUndoLastLog ? (
            <TactileButton
              testID="undo-log-btn"
              label="Undo"
              variant="secondary"
              accessibilityLabel="Undo last logged set"
              style={styles.undoBtn}
              onPress={onUndoLastLog}
            />
          ) : null}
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
    minHeight: 36,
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
  rirRail: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  rirCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  undoBtn: {
    minWidth: 76,
    paddingHorizontal: 14,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
