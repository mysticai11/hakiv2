import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  CANONICAL_MUSCLE_ORDER,
  EXERCISE_CATALOG,
  getExerciseById,
} from '../../src/domain/exercises/catalog';
import { formatMuscleLabel } from '../../src/domain/formatters';
import {
  balanceWeeklySplit,
  computePhilosophySplitCoverage,
  materializeSplitBalanceProposal,
  TRAINING_PHILOSOPHY_OPTIONS,
  type SplitBalanceProposal,
  type SplitDayDiff,
  type TrainingPhilosophyId,
} from '../../src/domain/splitBalancer';
import type { TrainingProgram } from '../../src/domain/types';
import {
  CardSurface,
  EditorialSheet,
  TactileButton,
  type SheetScrollRef,
} from '../../src/kit';
import { AnimatedProgressBar, MotionInput, Press, haptic, press } from '../../src/motion';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface SplitBalanceDiffSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly program: TrainingProgram;
  readonly onApprove: (updatedProgram: TrainingProgram, summaryLabel: string) => Promise<void>;
}

type CalibrationPhase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'calibrating'; readonly step: number }
  | { readonly kind: 'reviewing_diff' }
  | { readonly kind: 'committing' };

const CALIBRATION_STAGES = [
  'Reviewing your training style and effort…',
  'Checking weekly sets across every muscle…',
  'Spacing recovery days and session length…',
] as const;

export function SplitBalanceDiffSheet({
  visible,
  onDismiss,
  program,
  onApprove,
}: SplitBalanceDiffSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const gymSetup = usePreferencesStore((s) => s.gymSetup);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);
  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  const scrollRef: SheetScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pickerScrollRef: SheetScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [phase, setPhase] = useState<CalibrationPhase>({ kind: 'idle' });
  const [overrideStyle, setOverrideStyle] = useState<TrainingPhilosophyId | null>(null);
  const [dayDiffs, setDayDiffs] = useState<SplitDayDiff[]>([]);
  const [proposal, setProposal] = useState<SplitBalanceProposal | null>(null);
  const [swapCtx, setSwapCtx] = useState<{ readonly dayId: string; readonly liftIdx: number } | null>(null);
  const [addDayId, setAddDayId] = useState<string | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');

  const phaseRef = useRef<CalibrationPhase>(phase);
  phaseRef.current = phase;

  useEffect(() => {
    if (!visible || phaseRef.current.kind === 'committing') return undefined;

    const compute = () => {
      const next = balanceWeeklySplit({
        program,
        workouts,
        gymSetup,
        volumeLandmarkPreset,
        customExercises,
        overrideStyle,
      });
      setProposal(next);
      setDayDiffs(next ? [...next.dayDiffs] : []);
      setPhase({ kind: 'reviewing_diff' });
    };

    if (overrideStyle !== null || reducedMotion) {
      compute();
      return undefined;
    }

    setPhase({ kind: 'calibrating', step: 0 });
    const stepMs = motion.durationMs.screen;
    const t1 = setTimeout(
      () => setPhase((cur) => (cur.kind === 'calibrating' ? { kind: 'calibrating', step: 1 } : cur)),
      stepMs
    );
    const t2 = setTimeout(
      () => setPhase((cur) => (cur.kind === 'calibrating' ? { kind: 'calibrating', step: 2 } : cur)),
      stepMs * 2
    );
    const t3 = setTimeout(() => {
      if (phaseRef.current.kind === 'committing') return;
      compute();
    }, stepMs * 3);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [
    visible,
    program,
    workouts,
    gymSetup,
    volumeLandmarkPreset,
    customExercises,
    overrideStyle,
    reducedMotion,
    motion.durationMs.screen,
  ]);

  useEffect(() => {
    if (!visible) {
      setPhase({ kind: 'idle' });
      setOverrideStyle(null);
      setSwapCtx(null);
      setAddDayId(null);
      setPickerQuery('');
    }
  }, [visible]);

  const materializedProgram = useMemo(() => {
    if (!proposal) return program;
    return materializeSplitBalanceProposal(program, dayDiffs, customExercises).proposedProgram;
  }, [proposal, program, dayDiffs, customExercises]);

  const beforeCoverage = useMemo(
    () =>
      computePhilosophySplitCoverage({
        program,
        workouts,
        volumeLandmarkPreset,
        customExercises,
        overrideStyle,
      }),
    [program, workouts, volumeLandmarkPreset, customExercises, overrideStyle]
  );

  const afterCoverage = useMemo(
    () =>
      computePhilosophySplitCoverage({
        program: materializedProgram,
        workouts,
        volumeLandmarkPreset,
        customExercises,
        overrideStyle,
      }),
    [materializedProgram, workouts, volumeLandmarkPreset, customExercises, overrideStyle]
  );

  const beforeScorePct = Math.round(
    (beforeCoverage.score / Math.max(1, beforeCoverage.totalGroups)) * 100
  );
  const afterScorePct = Math.round(
    (afterCoverage.score / Math.max(1, afterCoverage.totalGroups)) * 100
  );

  const pickerResults = useMemo(() => {
    const all = [...EXERCISE_CATALOG, ...customExercises];
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return all.slice(0, 36);
    return all
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
      )
      .slice(0, 36);
  }, [customExercises, pickerQuery]);

  const handleAdjustLiftSets = (dayId: string, liftIdx: number, delta: number) => {
    haptic.tick();
    setDayDiffs((prev) =>
      prev.map((d) =>
        d.dayId === dayId
          ? {
              ...d,
              proposedLifts: d.proposedLifts.map((l, idx) =>
                idx === liftIdx
                  ? { ...l, sets: Math.max(1, Math.min(8, l.sets + delta)) }
                  : l
              ),
            }
          : d
      )
    );
  };

  const handleRemoveLift = (dayId: string, liftIdx: number) => {
    haptic.light();
    setDayDiffs((prev) =>
      prev.map((d) =>
        d.dayId === dayId
          ? {
              ...d,
              proposedLifts: d.proposedLifts.filter((_, idx) => idx !== liftIdx),
            }
          : d
      )
    );
  };

  const handleApprove = async () => {
    if (!proposal || phase.kind === 'committing') return;
    setPhase({ kind: 'committing' });
    haptic.success();
    try {
      await onApprove(materializedProgram, proposal.philosophy.shortLabel);
      onDismiss();
    } finally {
      setPhase({ kind: 'idle' });
    }
  };

  const isCalibrating = phase.kind === 'calibrating';
  const calibratingStep = phase.kind === 'calibrating' ? phase.step : 0;

  return (
    <>
      <EditorialSheet
        sheetId="split-balance-diff-sheet"
        visible={visible}
        onDismiss={onDismiss}
        detents={[0.92]}
        scrollableRef={scrollRef}
        testID="split-balance-diff-sheet"
        title="Auto-Balance Weekly Split"
        subtitle="Adjusts weak-point volume while preserving your training style and recovery spacing."
        footer={
          !isCalibrating && proposal ? (
            <TactileButton
              testID="split-balance-approve-btn"
              label="Approve & Update Split"
              secondaryMeta={`${afterScorePct}% balance`}
              variant="primary"
              loading={phase.kind === 'committing'}
              disabled={phase.kind === 'committing'}
              onPress={() => void handleApprove()}
            />
          ) : undefined
        }
      >
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}
        >
          {isCalibrating ? (
            <View
              testID="split-balance-calibrating"
              style={[
                styles.card,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  gap: spacing.sm,
                },
              ]}
            >
              <AnimatedProgressBar
                progress={(calibratingStep + 1) / CALIBRATION_STAGES.length}
                tone="sage"
                height={5}
              />
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansMedium,
                  fontSize: typeScale.body.fontSize,
                }}
              >
                {CALIBRATION_STAGES[calibratingStep] ?? CALIBRATION_STAGES[0]}
              </Text>
            </View>
          ) : proposal ? (
            <>
              {/* Training Philosophy Badge & 1-Tap Override */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.lg,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={{
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoMedium,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      {proposal.philosophy.isOverridden ? 'SELECTED STYLE' : 'DETECTED STYLE'}
                    </Text>
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                        marginTop: 2,
                      }}
                    >
                      {proposal.philosophy.label}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.scorePill,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.hairlineStrong,
                        borderRadius: radii.pill,
                        paddingHorizontal: spacing.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: palette.sage,
                          fontFamily: fonts.monoBold,
                          fontSize: typeScale.monoMeta.fontSize,
                        },
                      ]}
                    >
                      {`${beforeScorePct}% -> ${afterScorePct}%`}
                    </Text>
                  </View>
                </View>

                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  {proposal.philosophy.summary}
                </Text>

                <View style={[styles.chipWrap, { gap: spacing.xs }]}>
                  {TRAINING_PHILOSOPHY_OPTIONS.map((opt) => {
                    const active = proposal.philosophy.style === opt.id;
                    return (
                      <Press
                        key={opt.id}
                        testID={`split-philosophy-${opt.id}`}
                        depth={press.button}
                        haptics={false}
                        inScrollList
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          haptic.tick();
                          setOverrideStyle(opt.id);
                        }}
                        style={[
                          styles.styleChip,
                          {
                            minHeight: 36,
                            backgroundColor: active ? palette.ctaFill : palette.surface,
                            borderColor: active ? palette.accentBorder : palette.hairline,
                            borderRadius: radii.pill,
                            paddingHorizontal: spacing.sm,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? palette.ctaInk : palette.inkSecondary,
                            fontFamily: fonts.sansSemiBold,
                            fontSize: typeScale.monoMicro.fontSize,
                          }}
                        >
                          {opt.shortLabel}
                        </Text>
                      </Press>
                    );
                  })}
                </View>
              </View>

              {/* Volume Delta Preview */}
              <CardSurface
                elevationLevel="surface"
                radius={radii.lg}
                padding={spacing.md}
                style={{ gap: spacing.xs }}
              >
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.body.fontSize,
                  }}
                >
                  {proposal.summaryHeadline}
                </Text>
                <View style={[styles.chipWrap, { gap: spacing.xs }]}>
                  {CANONICAL_MUSCLE_ORDER.filter(
                    (m) =>
                      !excludedMuscles.includes(m) &&
                      Math.round((proposal.afterVolume[m] ?? 0) * 10) !==
                        Math.round((proposal.beforeVolume[m] ?? 0) * 10)
                  ).map((m) => {
                    const beforeVal = Math.round((proposal.beforeVolume[m] ?? 0) * 10) / 10;
                    const afterVal = Math.round((proposal.afterVolume[m] ?? 0) * 10) / 10;
                    const increased = afterVal > beforeVal;
                    return (
                      <View
                        key={m}
                        style={[
                          styles.deltaPill,
                          {
                            backgroundColor: increased ? palette.sageSoft : palette.well,
                            borderColor: increased ? palette.sage : palette.wellBorder,
                            borderRadius: radii.pill,
                            paddingHorizontal: spacing.sm,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tabnum,
                            {
                              color: increased ? palette.sage : palette.inkSecondary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            },
                          ]}
                        >
                          {`${formatMuscleLabel(m)} ${beforeVal} -> ${afterVal}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </CardSurface>

              {/* Per-Day Editable Diffs */}
              {dayDiffs.map((diff) => (
                <CardSurface
                  key={diff.dayId}
                  elevationLevel="surface"
                  radius={radii.lg}
                  padding={spacing.md}
                  style={{ gap: spacing.sm }}
                >
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                        flex: 1,
                      }}
                    >
                      {diff.dayTitle}
                    </Text>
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
                      {`~${diff.afterDurationMinutes}\u00A0min`}
                    </Text>
                  </View>

                  <View style={{ gap: spacing.xs }}>
                    {diff.proposedLifts.map((lift, lIdx) => {
                      const def = getExerciseById(lift.exerciseId, customExercises);
                      return (
                        <View
                          key={`${diff.dayId}-${lift.exerciseId}-${lIdx}`}
                          style={[
                            styles.liftRow,
                            {
                              backgroundColor: palette.well,
                              borderColor: palette.wellBorder,
                              borderRadius: radii.md,
                              paddingHorizontal: spacing.sm,
                              paddingVertical: spacing.xs,
                            },
                          ]}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text
                              numberOfLines={2}
                              style={{
                                color: palette.inkPrimary,
                                fontFamily: fonts.sansMedium,
                                fontSize: typeScale.meta.fontSize,
                              }}
                            >
                              {def?.name ?? lift.exerciseId}
                            </Text>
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
                              {`${lift.sets} sets × ${lift.repMin}–${lift.repMax}`}
                            </Text>
                          </View>

                          <View style={[styles.miniActions, { gap: 6 }]}>
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              accessibilityRole="button"
                              accessibilityLabel="Decrease sets"
                              onPress={() => handleAdjustLiftSets(diff.dayId, lIdx, -1)}
                              style={[
                                styles.miniBtn,
                                {
                                  minWidth: 34,
                                  minHeight: 34,
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairlineStrong,
                                  borderRadius: radii.sm,
                                },
                              ]}
                            >
                              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>−</Text>
                            </Press>
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              accessibilityRole="button"
                              accessibilityLabel="Increase sets"
                              onPress={() => handleAdjustLiftSets(diff.dayId, lIdx, 1)}
                              style={[
                                styles.miniBtn,
                                {
                                  minWidth: 34,
                                  minHeight: 34,
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairlineStrong,
                                  borderRadius: radii.sm,
                                },
                              ]}
                            >
                              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>+</Text>
                            </Press>
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              accessibilityRole="button"
                              accessibilityLabel="Swap exercise"
                              onPress={() => {
                                haptic.tick();
                                setPickerQuery('');
                                setSwapCtx({ dayId: diff.dayId, liftIdx: lIdx });
                              }}
                              style={[
                                styles.miniBtn,
                                {
                                  minHeight: 34,
                                  paddingHorizontal: 8,
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairlineStrong,
                                  borderRadius: radii.sm,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: palette.inkSecondary,
                                  fontFamily: fonts.monoMedium,
                                  fontSize: typeScale.monoMicro.fontSize,
                                }}
                              >
                                Swap
                              </Text>
                            </Press>
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              accessibilityRole="button"
                              accessibilityLabel="Remove lift"
                              onPress={() => handleRemoveLift(diff.dayId, lIdx)}
                              style={[
                                styles.miniBtn,
                                {
                                  minWidth: 34,
                                  minHeight: 34,
                                  borderColor: palette.dangerBorder,
                                  backgroundColor: palette.dangerSoft,
                                  borderRadius: radii.sm,
                                },
                              ]}
                            >
                              <Text style={{ color: palette.danger, fontFamily: fonts.monoMedium }}>×</Text>
                            </Press>
                          </View>
                        </View>
                      );
                    })}

                    <Press
                      depth={press.button}
                      haptics={false}
                      inScrollList
                      accessibilityRole="button"
                      accessibilityLabel={`Add lift to ${diff.dayTitle}`}
                      onPress={() => {
                        haptic.tick();
                        setPickerQuery('');
                        setAddDayId(diff.dayId);
                      }}
                      style={[
                        styles.addLiftBtn,
                        {
                          minHeight: targets.min,
                          borderColor: palette.hairlineStrong,
                          borderRadius: radii.md,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: palette.inkSecondary,
                          fontFamily: fonts.sansSemiBold,
                          fontSize: typeScale.meta.fontSize,
                        }}
                      >
                        {`+ Add lift to ${diff.dayTitle}`}
                      </Text>
                    </Press>
                  </View>
                </CardSurface>
              ))}
            </>
          ) : null}
        </ScrollView>
      </EditorialSheet>

      {/* Exercise Picker Sheet for Swap or Add */}
      <EditorialSheet
        sheetId="split-balance-picker-sheet"
        visible={Boolean(swapCtx || addDayId)}
        onDismiss={() => {
          setSwapCtx(null);
          setAddDayId(null);
        }}
        detents={[0.78]}
        scrollableRef={pickerScrollRef}
        testID="split-balance-picker-sheet"
        title={swapCtx ? 'Swap Proposed Exercise' : 'Add Exercise to Day'}
      >
        <View style={{ gap: spacing.sm }}>
          <MotionInput
            placeholder="Search exercise or muscle…"
            value={pickerQuery}
            onChangeText={setPickerQuery}
          />
          <ScrollView
            ref={pickerScrollRef}
            style={{ maxHeight: 360 }}
            contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.md }}
            showsVerticalScrollIndicator={false}
          >
            {pickerResults.map((ex) => (
              <Press
                key={ex.id}
                depth={press.card}
                haptics={false}
                inScrollList
                accessibilityRole="button"
                accessibilityLabel={`Select ${ex.name}`}
                onPress={() => {
                  haptic.light();
                  const repMatch = /^(\d+)\s*[-–]\s*(\d+)/.exec(ex.reps);
                  const repMin = repMatch ? Number(repMatch[1]) : 8;
                  const repMax = repMatch ? Number(repMatch[2]) : 12;
                  if (swapCtx) {
                    setDayDiffs((prev) =>
                      prev.map((d) =>
                        d.dayId === swapCtx.dayId
                          ? {
                              ...d,
                              proposedLifts: d.proposedLifts.map((l, idx) =>
                                idx === swapCtx.liftIdx
                                  ? { ...l, exerciseId: ex.id, repMin, repMax, cue: ex.cue }
                                  : l
                              ),
                            }
                          : d
                      )
                    );
                    setSwapCtx(null);
                  } else if (addDayId) {
                    setDayDiffs((prev) =>
                      prev.map((d) =>
                        d.dayId === addDayId
                          ? {
                              ...d,
                              proposedLifts: [
                                ...d.proposedLifts,
                                {
                                  exerciseId: ex.id,
                                  sets: ex.sets || 3,
                                  repMin,
                                  repMax,
                                  restSec: ex.rest || 90,
                                  cue: ex.cue,
                                },
                              ],
                            }
                          : d
                      )
                    );
                    setAddDayId(null);
                  }
                }}
                style={[
                  styles.pickerRow,
                  {
                    minHeight: targets.primary,
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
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
                  {ex.name}
                </Text>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  {`${formatMuscleLabel(ex.primaryMuscle)}   ${ex.equipment}`}
                </Text>
              </Press>
            ))}
          </ScrollView>
        </View>
      </EditorialSheet>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  scorePill: {
    borderWidth: 1,
    paddingVertical: 5,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  styleChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deltaPill: {
    borderWidth: 1,
    paddingVertical: 4,
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 8,
  },
  miniActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLiftBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerRow: {
    borderWidth: 1,
    justifyContent: 'center',
    gap: 2,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
