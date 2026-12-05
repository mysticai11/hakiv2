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
  formatSetSummary,
} from '../../domain/formatters';
import type { ExerciseDefinition, WeightUnit, WorkoutRecord } from '../../domain/types';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../graphics/charts/WeeklyVolumeChart';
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
 * Exercise Analytics Sheet:
 * - Verified `5RM / 8RM` display (`load × reps` with explicit `Best 5+ reps` / `Best 8+ reps` labels).
 * - Strict `<= 10`-rep `Est. 1RM` guardrail (never distorted by high-rep isolation sets).
 * - Gesture-scrubbed Est. 1RM trend chart with `<ChartLowData />` (`minRequired={2}` — zero single-entry dot collision).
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
          ? `${resolvedExercise.primaryMuscle} · ${resolvedExercise.equipment}`
          : undefined
      }
      onClose={onClose}
    >
      <View style={styles.stack}>
        {/* Verified PR Summary Grid (Explicit 5+ / 8+ rep labels + <=10r Est. 1RM) */}
        <View style={styles.prGrid}>
          <View
            style={[
              styles.prTile,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
              Est. 1RM (≤10 reps)
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.monoBold,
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
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
              Heaviest set
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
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
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
              Best 5+ reps (5RM)
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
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
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
              Best 8+ reps (8RM)
            </Text>
            <Text
              style={[
                styles.tileValue,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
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

        {/* Trend Chart with ChartLowData (< 2 entries) */}
        <WeeklyVolumeChart
          title="Estimated 1RM trend"
          points={chartPoints}
          unit={unit}
          minRequired={2}
          valueFormatter={(kg) => formatE1RM(kg, unit)}
          height={156}
        />

        {/* Recent Sessions List */}
        <View style={styles.historyBlock}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            Recent sessions ({history.length})
          </Text>
          {history
            .slice()
            .reverse()
            .slice(0, 8)
            .map((pt) => (
              <View
                key={`${pt.workoutId}_${pt.dateKey}`}
                style={[
                  styles.historyRow,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <View style={styles.historyTop}>
                  <Text style={[styles.historyDate, { color: tokens.color.text.primary }]}>
                    {formatDateShort(pt.dateKey)}
                  </Text>
                  <Text
                    style={[
                      styles.tileSub,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    Top: {formatSetSummary({ weightKg: pt.topWeightKg, reps: pt.topReps }, isBW, unit)}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.tileSub,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {pt.sets
                    .map((s) => formatSetSummary(s, isBW, unit))
                    .join('  ·  ')}
                </Text>
              </View>
            ))}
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
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  tileValue: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  tileSub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  historyBlock: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  historyRow: {
    borderWidth: 1,
    padding: 12,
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
    fontWeight: '600',
  },
});
