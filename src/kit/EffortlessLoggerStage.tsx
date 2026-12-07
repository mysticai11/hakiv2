import React, { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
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
 * - Zero rolling weight wheels or Vernier dials.
 * - Permanently reserved top Rest Timer lane so timers never cover exercise titles or inputs.
 * - Pre-filled values + 48dp steppers + tap-to-type auto-jump (`Weight -> Reps -> Log -> Next`).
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
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const repsInputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const [editingWeight, setEditingWeight] = useState<string | null>(null);
  const [editingReps, setEditingReps] = useState<string | null>(null);

  const activeExercise = exercises[activeExerciseIndex] ?? exercises[0];
  const activeSet = activeExercise?.sets[activeSetIndex] ?? activeExercise?.sets[0];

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

  return (
    <View style={styles.root}>
      {/* LANE 1: Permanently Reserved Context + Non-Colliding Inline Rest Timer */}
      <View
        style={[
          styles.lane1,
          {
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
            {`Lift ${activeExerciseIndex + 1}/${exercises.length} | ${activeExercise.muscleGroup}`}
          </Text>
        </View>

        <View
          testID="rest-timer-lane"
          style={[
            styles.restPill,
            {
              backgroundColor: palette.surface,
              borderColor: restActive ? palette.accentBorder : palette.hairlineStrong,
              borderRadius: radii.pill,
              minHeight: targets.min - 4,
              paddingStart: spacing.sm,
              paddingEnd: spacing.xs,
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
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add 30 seconds rest"
                hitSlop={6}
                onPress={() => {
                  haptics.keyTap();
                  onAddRestSeconds(30);
                }}
                style={[
                  styles.restActionChip,
                  {
                    backgroundColor: palette.surfaceElevated,
                    borderRadius: radii.pill,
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
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip active rest timer"
                hitSlop={6}
                onPress={() => {
                  haptics.lightTick();
                  onSkipRest();
                }}
                style={[
                  styles.restActionChip,
                  {
                    paddingHorizontal: spacing.xxs,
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
            </>
          ) : (
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
                paddingEnd: spacing.xxs,
              }}
            >
              PRESET
            </Text>
          )}
        </View>
      </View>

      {/* LANE 2: Calm Focus Stage */}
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

        <View style={[styles.targetRow, { marginTop: spacing.xs, gap: spacing.md }]}>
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
              <Pressable
                key={s.id}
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
                    minWidth: 74,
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

        {/* Pre-filled Weight Input Slab (48dp Steppers + Direct Tap-to-Type -> Jumps to Reps) */}
        <View
          style={[
            styles.inputSlab,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.sm,
            },
          ]}
        >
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
          <View style={styles.inputCenter}>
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
          </View>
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

        {/* Pre-filled Reps Input Slab (48dp Steppers + Direct Tap-to-Type) */}
        <View
          style={[
            styles.inputSlab,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.sm,
              marginTop: spacing.sm,
            },
          ]}
        >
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
          <View style={styles.inputCenter}>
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
          </View>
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
                padding: spacing.xxs,
                gap: spacing.xxs,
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

        {/* Predictive Auto-Jump Preview */}
        <View
          style={[
            styles.autoJumpRow,
            {
              borderTopColor: palette.hairline,
              marginTop: spacing.md,
              paddingTop: spacing.sm,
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
            numberOfLines={1}
            style={[
              styles.tabnum,
              styles.autoJumpTarget,
              {
                color: palette.inkPrimary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMeta.fontSize,
                marginStart: spacing.sm,
              },
            ]}
          >
            {autoAdvancePreview}
          </Text>
        </View>
      </ScrollView>

      {/* LANE 3: Grounded 1-Tap Matte Log Action + Quiet Undo */}
      <View
        style={[
          styles.lane3,
          {
            paddingHorizontal: spacing.xl,
            paddingBottom: spacing.md,
            paddingTop: spacing.xs,
            gap: spacing.xs,
          },
        ]}
      >
        <View style={[styles.actionRow, { gap: spacing.xs }]}>
          <TactileButton
            testID="log-active-set-btn"
            label={`Log Set ${activeSetIndex + 1} (${formattedWeight} × ${activeSet.reps})`}
            secondaryMeta={`Rest ${formatRest(activeExercise.defaultRestSec)}`}
            variant="primary"
            style={styles.logPrimaryBtn}
            onPress={() => {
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
        </View>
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
  restPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    flexShrink: 0,
  },
  restActionChip: {
    minHeight: 30,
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
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  autoJumpTarget: {
    flexShrink: 1,
    textAlign: 'right',
  },
  lane3: {},
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logPrimaryBtn: {
    flex: 1,
  },
  undoBtn: {
    paddingHorizontal: 16,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
