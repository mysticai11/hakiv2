import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { getExerciseHistorySeries } from '../../domain/analytics';
import {
  EMPTY_METRIC,
  formatDateShort,
  formatE1RM,
  formatLoadNumber,
  formatLoadWithUnit,
  formatMuscleLabel,
} from '../../domain/formatters';
import {
  computeExerciseRepMaxTable,
  getRecentLiftHistory,
} from '../../domain/progression';
import type { WorkoutExercise } from '../../domain/types';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../graphics/charts/WeeklyVolumeChart';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface QuickLiftHistorySheetProps {
  readonly visible: boolean;
  readonly exercise: WorkoutExercise | null;
  readonly onClose: () => void;
}

/**
 * In-Workout Quick Lift History Peek Sheet (`TrueSheet` via `SheetScaffold`):
 * - Opens without pausing the active session clock.
 * - Shows 1RM/3RM/5RM/8RM/10RM highlights, compact e1RM trend, last 4 logged sessions,
 *   and a global sticky technique note persisted per lift across future sessions.
 * - Sticky `SheetScaffold` footer ensures the Save button is never clipped by Android keyboard insets.
 */
export function QuickLiftHistorySheet({
  visible,
  exercise,
  onClose,
}: QuickLiftHistorySheetProps): React.JSX.Element {
  const tokens = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const exerciseStickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const saveExerciseStickyNote = useActiveSessionStore((s) => s.saveExerciseStickyNote);

  const exerciseId = exercise?.exerciseId ?? '';
  const persistedNote = exerciseId ? exerciseStickyNotes[exerciseId] ?? '' : '';
  const [noteDraft, setNoteDraft] = useState(persistedNote);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (visible) {
      setNoteDraft(persistedNote);
      setSavedNotice(false);
    }
  }, [visible, persistedNote, exerciseId]);

  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(
    () => profile?.customExercises ?? [],
    [profile?.customExercises]
  );

  const repMaxes = useMemo(() => {
    if (!exercise) return null;
    return computeExerciseRepMaxTable(workouts, exercise.exerciseId || exercise.name, customExercises);
  }, [exercise, workouts, customExercises]);

  const recentSessions = useMemo(() => {
    if (!exercise) return [];
    return getRecentLiftHistory({
      workouts,
      exerciseIdOrName: exercise.exerciseId || exercise.name,
      limit: 4,
      isBodyweight: Boolean(exercise.bodyweight),
      unit,
      customExercises,
    });
  }, [exercise, workouts, unit, customExercises]);

  const e1rmPoints: ChartDataPoint[] = useMemo(() => {
    if (!exercise) return [];
    const series = getExerciseHistorySeries(
      workouts,
      exercise.exerciseId || exercise.name,
      customExercises
    );
    return series
      .filter((pt) => pt.bestE1rmKg !== null && pt.bestE1rmKg > 0)
      .slice(-12)
      .map((pt) => ({
        id: pt.workoutId,
        dateKey: pt.dateKey,
        value: pt.bestE1rmKg!,
      }));
  }, [exercise, workouts, customExercises]);

  const isDirty = noteDraft.trim() !== persistedNote.trim();

  const handleSaveNote = async (): Promise<void> => {
    if (!exerciseId) return;
    haptics.confirm();
    await saveExerciseStickyNote(exerciseId, noteDraft);
    setSavedNotice(true);
  };

  const subtitle = exercise
    ? [
        exercise.equipment ? exercise.equipment.toUpperCase() : null,
        exercise.primaryMuscle ? formatMuscleLabel(exercise.primaryMuscle).toUpperCase() : null,
        exercise.targetReps ? `TARGET ${exercise.targetReps}` : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  const repMaxCells = repMaxes
    ? [
        { label: '1RM', value: formatE1RM(repMaxes.rm1Kg, unit) },
        { label: '3RM', value: formatLoadWithUnit(repMaxes.rm3Kg, unit) },
        { label: '5RM', value: formatLoadWithUnit(repMaxes.rm5Kg, unit) },
        { label: '8RM', value: formatLoadWithUnit(repMaxes.rm8Kg, unit) },
        { label: '10RM', value: formatLoadWithUnit(repMaxes.rm10Kg, unit) },
      ]
    : [];

  return (
    <SheetScaffold
      visible={visible && Boolean(exercise)}
      title={exercise?.name ?? 'Lift history'}
      subtitle={subtitle}
      onClose={onClose}
      footer={
        <View style={styles.footerRow}>
          {isDirty ? (
            <Button
              label="Save technique note"
              tier="primary"
              fullWidth
              onPress={() => void handleSaveNote()}
            />
          ) : (
            <Button
              label="Done"
              tier="secondary"
              fullWidth
              onPress={onClose}
            />
          )}
        </View>
      }
    >
      {exercise && (
        <View style={styles.stack}>
          {/* Sticky Technique Note (Global per lift) */}
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text
                style={[
                  styles.sectionLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                TECHNIQUE NOTE · GLOBAL
              </Text>
              {savedNotice && !isDirty && (
                <Text
                  style={[
                    styles.savedTag,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  SAVED
                </Text>
              )}
            </View>
            <View
              style={[
                styles.noteWell,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderRadius: tokens.radius.md,
                  boxShadow: tokens.shadow.well,
                },
              ]}
            >
              <TextInput
                accessibilityLabel="Global technique note"
                accessibilityHint="Persisted across future sessions for this movement"
                value={noteDraft}
                onChangeText={(txt) => {
                  setNoteDraft(txt);
                  if (savedNotice) setSavedNotice(false);
                }}
                placeholder="Pin height, seat setting, tempo, or setup cue..."
                placeholderTextColor={tokens.color.text.muted}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={[
                  styles.noteInput,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.body,
                  },
                ]}
              />
            </View>
          </View>

          {/* Rep-Max Highlights */}
          <View style={styles.section}>
            <Text
              style={[
                styles.sectionLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              BEST WORKING REP MAXES
            </Text>
            <View style={styles.rmRow}>
              {repMaxCells.map((cell) => (
                <View
                  key={cell.label}
                  style={[
                    styles.rmCell,
                    {
                      backgroundColor: tokens.color.bg.well,
                      borderRadius: tokens.radius.sm,
                      boxShadow: tokens.shadow.well,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.rmLabel,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {cell.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.rmValue,
                      {
                        color:
                          cell.value === EMPTY_METRIC
                            ? tokens.color.text.muted
                            : tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {cell.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Compact e1RM Trend */}
          {e1rmPoints.length >= 2 && (
            <WeeklyVolumeChart
              title="e1RM Trend"
              points={e1rmPoints}
              unit={unit}
              minRequired={2}
              height={144}
              accentLine
              valueFormatter={(v) => formatE1RM(v, unit)}
            />
          )}

          {/* Last 4 Logged Sessions */}
          <View style={styles.section}>
            <Text
              style={[
                styles.sectionLabel,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              RECENT SESSIONS
            </Text>
            {recentSessions.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.emptyText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  No prior working sessions logged for this movement yet.
                </Text>
              </View>
            ) : (
              <View style={styles.sessionList}>
                {recentSessions.map((sess, idx) => {
                  const setsInline = sess.sets
                    .map((s) => {
                      const wStr =
                        exercise.bodyweight && !(s.weightKg && s.weightKg > 0)
                          ? 'BW'
                          : formatLoadNumber(s.weightKg, unit);
                      return `${wStr}×${s.reps}`;
                    })
                    .join(' · ');

                  return (
                    <View
                      key={sess.workoutId}
                      style={[
                        styles.sessionRow,
                        idx > 0 && {
                          borderTopWidth: tokens.touch.hairlineWidth,
                          borderTopColor: tokens.color.border.hairline,
                        },
                      ]}
                    >
                      <View style={styles.sessionTopRow}>
                        <Text
                          style={[
                            styles.sessionDate,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.heading,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {formatDateShort(sess.dateKey)}
                        </Text>
                        <Text
                          style={[
                            styles.sessionE1rm,
                            {
                              color: tokens.color.accent.ember,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {sess.bestE1rmKg ? `e1RM ${formatE1RM(sess.bestE1rmKg, unit)}` : sess.topSetSummary}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.sessionSetsMono,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {setsInline}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 18,
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 11,
    letterSpacing: 0.9,
    includeFontPadding: false,
  },
  savedTag: {
    fontSize: 11,
    letterSpacing: 0.8,
    includeFontPadding: false,
  },
  noteWell: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noteInput: {
    minHeight: 72,
    fontSize: 14.5,
    lineHeight: 20,
    padding: 0,
  },
  rmRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  rmCell: {
    flexGrow: 1,
    minWidth: 58,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  rmLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
    includeFontPadding: false,
  },
  rmValue: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  emptyBox: {
    padding: 14,
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  sessionList: {
    gap: 0,
  },
  sessionRow: {
    paddingVertical: 10,
    gap: 4,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sessionDate: {
    fontSize: 14,
    includeFontPadding: false,
  },
  sessionE1rm: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  sessionSetsMono: {
    fontSize: 12.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  footerRow: {
    width: '100%',
  },
});
