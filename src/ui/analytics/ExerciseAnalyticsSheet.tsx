import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  computeExercisePRRecords,
  getExerciseHistorySeries,
} from '../../domain/analytics';
import { getExerciseById } from '../../domain/exercises/catalog';
import {
  EMPTY_METRIC,
  formatDateShort,
  formatE1RM,
  formatLoadWithUnit,
  formatMuscleLabel,
  formatSetSummary,
} from '../../domain/formatters';
import { computeExerciseRepMaxTable } from '../../domain/progression';
import type { ExerciseDefinition, WeightUnit, WorkoutRecord } from '../../domain/types';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../graphics/charts/WeeklyVolumeChart';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface ExerciseAnalyticsSheetProps {
  readonly visible: boolean;
  readonly exerciseId: string | null;
  readonly exerciseName: string | null;
  readonly workouts: readonly WorkoutRecord[];
  readonly customExercises: readonly ExerciseDefinition[];
  readonly unit: WeightUnit;
  readonly onClose: () => void;
}

/**
 * Borderless 2026 Exercise Analytics Sheet:
 * - Verified `5RM / 8RM` display (`load × reps` with explicit `Best 5+ reps` / `Best 8+ reps` labels).
 * - Strict `<= 10`-rep `Est. 1RM` guardrail.
 * - Precision borderless Est. 1RM chart + hairline-separated recent sessions ledger.
 */
export function ExerciseAnalyticsSheet({
  visible,
  exerciseId,
  exerciseName,
  workouts,
  customExercises,
  unit,
  onClose,
}: ExerciseAnalyticsSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const stickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const stickyNote = exerciseId ? stickyNotes[exerciseId]?.trim() ?? '' : '';

  const resolvedExercise = useMemo(
    () => (exerciseId ? getExerciseById(exerciseId, customExercises) : null),
    [exerciseId, customExercises]
  );

  const history = useMemo(
    () =>
      exerciseId
        ? getExerciseHistorySeries(workouts, exerciseId, customExercises)
        : [],
    [workouts, exerciseId, customExercises]
  );

  const prs = useMemo(
    () =>
      exerciseId
        ? computeExercisePRRecords(workouts, exerciseId, customExercises)
        : null,
    [workouts, exerciseId, customExercises]
  );

  const repMaxRows = useMemo(() => {
    if (!exerciseId) return [];
    const rm = computeExerciseRepMaxTable(workouts, exerciseId, customExercises);
    return [
      { repTarget: 1 as const, weightKg: rm.rm1Kg },
      { repTarget: 3 as const, weightKg: rm.rm3Kg },
      { repTarget: 5 as const, weightKg: rm.rm5Kg },
      { repTarget: 8 as const, weightKg: rm.rm8Kg },
      { repTarget: 10 as const, weightKg: rm.rm10Kg },
    ];
  }, [workouts, exerciseId, customExercises]);

  const chartPoints: readonly ChartDataPoint[] = useMemo(
    () =>
      history
        .filter((h) => h.bestE1rmKg !== null && h.bestE1rmKg > 0)
        .map((h) => ({
          id: `${h.workoutId}_${h.dateKey}`,
          dateKey: h.dateKey,
          value: h.bestE1rmKg!,
        })),
    [history]
  );

  const isBW = Boolean(resolvedExercise?.bodyweight);
  const title = exerciseName ?? resolvedExercise?.name ?? 'Exercise analytics';

  return (
    <SheetScaffold
      visible={visible && Boolean(exerciseId)}
      title={title}
      subtitle={
        resolvedExercise
          ? `${formatMuscleLabel(resolvedExercise.primaryMuscle)} · ${resolvedExercise.equipment.toUpperCase()}`
          : undefined
      }
      onClose={onClose}
    >
      <View style={styles.stack}>
        {/* Borderless Recessed 2×2 PR Summary Grid */}
        <View style={styles.prGrid}>
          <View
            style={[
              styles.prTile,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <Text
              style={[
                styles.tileLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              EST. 1RM (≤10R)
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {prs?.bestE1rm ? formatE1RM(prs.bestE1rm.e1rmKg, unit) : EMPTY_METRIC}
            </Text>
            <Text
              style={[
                styles.tileSub,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {prs?.bestE1rm
                ? formatSetSummary(
                    { weightKg: prs.bestE1rm.weightKg, reps: prs.bestE1rm.reps },
                    isBW,
                    unit
                  )
                : 'No ≤10r set yet'}
            </Text>
          </View>

          <View
            style={[
              styles.prTile,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <Text
              style={[
                styles.tileLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              HEAVIEST SET
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {prs?.heaviest
                ? formatLoadWithUnit(prs.heaviest.weightKg, unit)
                : prs?.bestRepsBW
                  ? `${prs.bestRepsBW.reps} reps`
                  : EMPTY_METRIC}
            </Text>
            <Text
              style={[
                styles.tileSub,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {prs?.heaviest
                ? formatSetSummary(
                    { weightKg: prs.heaviest.weightKg, reps: prs.heaviest.reps },
                    isBW,
                    unit
                  )
                : EMPTY_METRIC}
            </Text>
          </View>

          <View
            style={[
              styles.prTile,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <Text
              style={[
                styles.tileLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              BEST 5+ REPS
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {prs?.bestAtLeast5Reps
                ? formatSetSummary(
                    {
                      weightKg: prs.bestAtLeast5Reps.weightKg,
                      reps: prs.bestAtLeast5Reps.reps,
                    },
                    isBW,
                    unit
                  )
                : EMPTY_METRIC}
            </Text>
          </View>

          <View
            style={[
              styles.prTile,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <Text
              style={[
                styles.tileLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              BEST 8+ REPS
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {prs?.bestAtLeast8Reps
                ? formatSetSummary(
                    {
                      weightKg: prs.bestAtLeast8Reps.weightKg,
                      reps: prs.bestAtLeast8Reps.reps,
                    },
                    isBW,
                    unit
                  )
                : EMPTY_METRIC}
            </Text>
          </View>
        </View>

        {stickyNote.length > 0 && (
          <View
            style={[
              styles.stickyNoteWell,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <Text
              style={[
                styles.tileLabel,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              TECHNIQUE NOTE
            </Text>
            <Text
              style={[
                styles.stickyNoteText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {stickyNote}
            </Text>
          </View>
        )}

        {repMaxRows.some((r) => r.weightKg !== null) && (
          <View style={styles.repMaxStrip}>
            {repMaxRows.map((rm) => (
              <View
                key={rm.repTarget}
                style={[
                  styles.repMaxCell,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderRadius: tokens.radius.sm,
                    boxShadow: tokens.shadow.well,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tileLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {`${rm.repTarget}RM`}
                </Text>
                <Text
                  style={[
                    styles.repMaxNum,
                    {
                      color:
                        rm.weightKg !== null
                          ? tokens.color.text.primary
                          : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {rm.weightKg !== null
                    ? formatLoadWithUnit(rm.weightKg, unit)
                    : EMPTY_METRIC}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Precision Est. 1RM Trend Chart */}
        <WeeklyVolumeChart
          title="Estimated 1RM trend"
          points={chartPoints}
          unit={unit}
          minRequired={2}
          valueFormatter={(kg) => formatE1RM(kg, unit)}
          height={156}
        />

        {/* Hairline-Separated Recent Sessions Ledger */}
        <View style={styles.historyBlock}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            {`Recent sessions (${history.length})`}
          </Text>
          <View style={styles.historyList}>
            {history
              .slice()
              .reverse()
              .slice(0, 8)
              .map((pt, idx) => (
                <View
                  key={`${pt.workoutId}_${pt.dateKey}`}
                  style={[
                    styles.historyRow,
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <View style={styles.historyTop}>
                    <Text
                      style={[
                        styles.historyDate,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {formatDateShort(pt.dateKey)}
                    </Text>
                    <Text
                      style={[
                        styles.tileSub,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {`Top ${formatSetSummary({ weightKg: pt.topWeightKg, reps: pt.topReps }, isBW, unit)}`}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.tileSub,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {pt.sets
                      .map((s) => formatSetSummary(s, isBW, unit))
                      .join(' · ')}
                  </Text>
                </View>
              ))}
          </View>
        </View>
      </View>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  prGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  prTile: {
    width: '48.5%',
    padding: 12,
    gap: 4,
  },
  tileLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  tileValue: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  tileSub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  historyBlock: {
    gap: 6,
  },
  historyList: {
    gap: 0,
  },
  sectionLabel: {
    fontSize: 13,
  },
  historyRow: {
    paddingVertical: 11,
    gap: 4,
  },
  historyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyDate: {
    fontSize: 14,
  },
  stickyNoteWell: {
    padding: 12,
    gap: 4,
  },
  stickyNoteText: {
    fontSize: 13,
    lineHeight: 18,
  },
  repMaxStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  repMaxCell: {
    flexGrow: 1,
    minWidth: 62,
    paddingHorizontal: 8,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  repMaxNum: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
