import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadModes, tapeReview } from '../../src/domain';
import { getWorkingSetsCount } from '../../src/domain/analytics';
import {
  formatDateShort,
  formatDuration,
  formatLoadNumber,
  formatTonnage,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { WorkoutRecord } from '../../src/domain/types';
import {
  EditorialSurface,
  RestPacingStrip,
  TactileButton,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface WorkoutDetailScreenProps {
  readonly workoutId: string;
  readonly onBack: () => void;
  readonly onShareDayPoster: (workoutId: string) => void;
  readonly onOpenLiftDossier: (exerciseId: string) => void;
  readonly onRepeatWorkout?: () => void;
}

/**
 * Detailed Workout Review & Backdated Editor (`AGENTS.md` §6 / B6):
 * - Displays `tapeReview` ghost diff against prior run, `RestPacingStrip`, and tag counts.
 * - Allows inline set weight/reps adjustments or set deletion backed by chronological `B6` PR
 *   recomputation (`updateWorkoutRecord` / `deleteWorkoutRecord`).
 */
export function WorkoutDetailScreen({
  workoutId,
  onBack,
  onShareDayPoster,
  onOpenLiftDossier,
  onRepeatWorkout,
}: WorkoutDetailScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);

  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const updateWorkoutRecord = useActiveSessionStore((s) => s.updateWorkoutRecord);
  const deleteWorkoutRecord = useActiveSessionStore((s) => s.deleteWorkoutRecord);
  const repeatWorkoutSession = useActiveSessionStore((s) => s.repeatWorkoutSession);

  const workout = useMemo(
    () => profile?.workouts.find((w) => w.id === workoutId) ?? null,
    [profile?.workouts, workoutId]
  );

  const [editingSetKey, setEditingSetKey] = useState<string | null>(null);
  const [editWeightStr, setEditWeightStr] = useState('');
  const [editRepsStr, setEditRepsStr] = useState('');
  const [confirmDeleteWorkout, setConfirmDeleteWorkout] = useState(false);
  const [confirmReplaceActive, setConfirmReplaceActive] = useState(false);
  const [repeating, setRepeating] = useState(false);

  const review = useMemo(() => {
    if (!workout || !profile) return null;
    return tapeReview.buildTapeReview({
      current: workout,
      history: profile.workouts,
      unit,
      ctx: {
        weights: profile.weights,
        customExercises: profile.customExercises,
      },
    });
  }, [workout, profile, unit]);

  if (!workout) {
    return (
      <EditorialSurface>
        <View
          style={[
            styles.emptyWrap,
            { paddingTop: Math.max(insets.top, spacing.lg), paddingHorizontal: spacing.xl, gap: spacing.md },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.sheetTitle.fontSize,
            }}
          >
            Workout not found
          </Text>
          <TactileButton testID="detail-back-empty-btn" label="Back to History" variant="primary" onPress={onBack} />
        </View>
      </EditorialSurface>
    );
  }

  const totalVolumeKg = loadModes.getWorkoutTonnageWithModes(workout, {
    customExercises: profile?.customExercises ?? [],
    weights: profile?.weights ?? [],
    dateKey: workout.dateKey,
  });
  const totalSets = getWorkingSetsCount(workout);

  const handleSaveEditedSet = async (exerciseIdx: number, setIdx: number) => {
    const parsedReps = Number.parseInt(editRepsStr, 10);
    const parsedWeight = Number.parseFloat(editWeightStr.replace(',', '.'));
    const nextWeightKg =
      Number.isFinite(parsedWeight) && parsedWeight >= 0
        ? Math.round(unitToKg(parsedWeight, unit) * 100) / 100
        : workout.exercises[exerciseIdx]?.sets[setIdx]?.weightKg ?? null;
    const nextReps =
      Number.isFinite(parsedReps) && parsedReps > 0
        ? parsedReps
        : workout.exercises[exerciseIdx]?.sets[setIdx]?.reps ?? 1;

    const updated: WorkoutRecord = {
      ...workout,
      exercises: workout.exercises.map((ex, eIdx) =>
        eIdx === exerciseIdx
          ? {
              ...ex,
              sets: ex.sets.map((s, sIdx) =>
                sIdx === setIdx ? { ...s, weightKg: nextWeightKg, reps: nextReps } : s
              ),
            }
          : ex
      ),
    };
    await updateWorkoutRecord(updated);
    haptics.confirm();
    setEditingSetKey(null);
  };

  const handleDeleteSet = async (exerciseIdx: number, setIdx: number) => {
    const updated: WorkoutRecord = {
      ...workout,
      exercises: workout.exercises
        .map((ex, eIdx) =>
          eIdx === exerciseIdx
            ? {
                ...ex,
                sets: ex.sets
                  .filter((_, sIdx) => sIdx !== setIdx)
                  .map((s, idx) => ({ ...s, setNumber: idx + 1 })),
              }
            : ex
        )
        .filter((ex) => ex.sets.length > 0),
    };
    await updateWorkoutRecord(updated);
    haptics.lightTick();
    setEditingSetKey(null);
  };

  const handleDeleteWorkout = async () => {
    if (!confirmDeleteWorkout) {
      haptics.lightTick();
      setConfirmDeleteWorkout(true);
      return;
    }
    haptics.destructiveConfirm();
    await deleteWorkoutRecord(workout.id);
    onBack();
  };

  const restBars = (review?.pacing.restIntervalsSeconds ?? []).slice(0, 6).map((sec, idx) => ({
    label: `R${idx + 1}`,
    restSeconds: Math.round(sec),
    isExtended: sec > 180,
  }));

  const activeTags = (Object.entries(review?.tagCounts ?? {}) as [string, number][]).filter(
    ([, count]) => count > 0
  );

  return (
    <EditorialSurface>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingHorizontal: spacing.xl,
          paddingBottom: Math.max(insets.bottom, spacing.xxl * 2),
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Nav */}
        <View style={styles.topRow}>
          <Pressable
            testID="detail-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Back to History"
            onPress={() => {
              haptics.lightTick();
              onBack();
            }}
            style={[styles.backBtn, { minHeight: targets.min }]}
          >
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
              ‹ History
            </Text>
          </Pressable>

          <Pressable
            testID="detail-share-poster-btn"
            accessibilityRole="button"
            accessibilityLabel="Share Day Poster"
            onPress={() => {
              haptics.keyTap();
              onShareDayPoster(workout.id);
            }}
            style={[
              styles.sharePill,
              {
                minHeight: targets.min,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
              Share Poster
            </Text>
          </Pressable>
        </View>

        {/* Session Title & Hero Telemetry */}
        <View style={{ gap: spacing.xxs }}>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            {workout.name}
          </Text>
          <Text
            style={[
              styles.tabnum,
              {
                color: palette.inkSecondary,
                fontFamily: fonts.monoRegular,
                fontSize: typeScale.monoMeta.fontSize,
              },
            ]}
          >
            {`${formatDateShort(workout.dateKey)}  /  ${totalSets} sets  /  ${formatTonnage(totalVolumeKg, unit).compact}  /  ${formatDuration(workout.durationMinutes)}`}
          </Text>
        </View>

        <TactileButton
          testID="detail-repeat-workout-btn"
          label={
            repeating
              ? 'Starting…'
              : confirmReplaceActive && activeSession
                ? `Replace "${activeSession.name}" & Repeat`
                : 'Repeat Workout'
          }
          secondaryMeta={
            confirmReplaceActive && activeSession
              ? 'Tap again to replace in-progress workout'
              : 'Start again today'
          }
          variant="primary"
          disabled={repeating}
          onPress={() => {
            if (repeating) return;
            if (activeSession && !confirmReplaceActive) {
              haptics.lightTick();
              setConfirmReplaceActive(true);
              return;
            }
            setRepeating(true);
            void repeatWorkoutSession(workout, getLocalDateKey(Date.now()), Date.now())
              .then(() => {
                setConfirmReplaceActive(false);
                onRepeatWorkout?.();
              })
              .finally(() => {
                setRepeating(false);
              });
          }}
        />

        {/* Tape Review Card */}
        {review ? (
          <View
            testID="detail-tape-review-card"
            style={[
              styles.card,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
                padding: spacing.md,
                gap: spacing.xs,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              TAPE REVIEW VS LAST RUN
            </Text>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.sansMedium,
                fontSize: typeScale.body.fontSize,
              }}
            >
              {review.headline}
            </Text>
            {review.previous ? (
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                {`Compared to ${formatDateShort(review.previous.dateKey)} (${review.previous.matchedBy.replace('_', ' ')})`}
              </Text>
            ) : null}
            {activeTags.length > 0 ? (
              <View style={[styles.tagRow, { gap: spacing.xs, marginTop: spacing.xxs }]}>
                {activeTags.map(([tag, count]) => (
                  <View
                    key={tag}
                    style={[
                      styles.tagPill,
                      {
                        backgroundColor: palette.well,
                        borderColor: palette.wellBorder,
                        borderRadius: radii.pill,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: 4,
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
                      {`${tag.toUpperCase()} × ${count}`}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {restBars.length > 0 ? (
          <RestPacingStrip title="Rest interval pacing" intervals={restBars} />
        ) : null}

        {workout.notes ? (
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.md,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              SESSION NOTE
            </Text>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.body.fontSize,
                marginTop: 4,
              }}
            >
              {workout.notes}
            </Text>
          </View>
        ) : null}

        {/* Exercise & Set Ledger (with inline B6 edit/delete) */}
        <View style={{ gap: spacing.md }}>
          {workout.exercises.map((ex, eIdx) => (
            <View
              key={ex.id}
              style={[
                styles.card,
                elevation.surface,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderTopColor: palette.bevelTop,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open progress for ${ex.name}`}
                onPress={() => {
                  haptics.lightTick();
                  onOpenLiftDossier(ex.exerciseId);
                }}
                style={styles.exHead}
              >
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.rowTitle.fontSize,
                    flex: 1,
                  }}
                >
                  {ex.name}
                </Text>
                <Text
                  style={{
                    color: palette.accent,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Progress ›
                </Text>
              </Pressable>

              {ex.sets.map((s, sIdx) => {
                const rowKey = `${ex.id}-${s.id}`;
                const isEditing = editingSetKey === rowKey;
                const displayWeight = s.weightKg !== null ? formatLoadNumber(s.weightKg, unit) : 'BW';

                return (
                  <View
                    key={s.id}
                    style={[
                      styles.setItem,
                      {
                        borderTopColor: palette.hairline,
                        borderTopWidth: sIdx > 0 ? 1 : 0,
                        paddingTop: sIdx > 0 ? spacing.xs : 0,
                      },
                    ]}
                  >
                    <View style={styles.setMainRow}>
                      <Text
                        style={[
                          styles.tabnum,
                          {
                            color: s.setType === 'warmup' ? palette.inkTertiary : palette.inkPrimary,
                            fontFamily: fonts.monoMedium,
                            fontSize: typeScale.monoMeta.fontSize,
                          },
                        ]}
                      >
                        {s.setType === 'warmup'
                          ? `W  /  ${displayWeight} ${unit} × ${s.reps}`
                          : `Set ${s.setNumber}  /  ${displayWeight} ${unit} × ${s.reps}${typeof s.rir === 'number' ? `  (${s.rir} left)` : ''}`}
                      </Text>

                      <View style={styles.rowActions}>
                        {s.isPR ? (
                          <Text
                            style={{
                              color: palette.sage,
                              fontFamily: fonts.monoBold,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            PR
                          </Text>
                        ) : null}
                        <Pressable
                          testID={`detail-edit-set-${eIdx}-${sIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Edit set ${s.setNumber} of ${ex.name}`}
                          onPress={() => {
                            if (isEditing) {
                              setEditingSetKey(null);
                            } else {
                              setEditingSetKey(rowKey);
                              setEditWeightStr(
                                s.weightKg !== null ? formatLoadNumber(s.weightKg, unit) : ''
                              );
                              setEditRepsStr(String(s.reps));
                            }
                          }}
                          style={[styles.editChip, { minHeight: targets.min }]}
                        >
                          <Text
                            style={{
                              color: palette.inkSecondary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            {isEditing ? 'Cancel' : 'Edit'}
                          </Text>
                        </Pressable>
                      </View>
                    </View>

                    {isEditing ? (
                      <View style={[styles.editDrawer, { gap: spacing.xs, marginTop: spacing.xs }]}>
                        <TextInput
                          testID={`detail-weight-input-${eIdx}-${sIdx}`}
                          accessibilityLabel={`Set ${s.setNumber} weight`}
                          accessibilityHint={`Enter weight in ${unit}`}
                          keyboardType="decimal-pad"
                          value={editWeightStr}
                          onChangeText={setEditWeightStr}
                          placeholder={unit}
                          placeholderTextColor={palette.inkTertiary}
                          style={[
                            styles.editInput,
                            {
                              backgroundColor: palette.well,
                              borderColor: palette.wellBorder,
                              borderRadius: radii.sm,
                              color: palette.inkPrimary,
                              fontFamily: fonts.monoRegular,
                            },
                          ]}
                        />
                        <TextInput
                          testID={`detail-reps-input-${eIdx}-${sIdx}`}
                          accessibilityLabel={`Set ${s.setNumber} reps`}
                          accessibilityHint="Enter completed repetitions"
                          keyboardType="number-pad"
                          value={editRepsStr}
                          onChangeText={setEditRepsStr}
                          placeholder="Reps"
                          placeholderTextColor={palette.inkTertiary}
                          style={[
                            styles.editInput,
                            {
                              backgroundColor: palette.well,
                              borderColor: palette.wellBorder,
                              borderRadius: radii.sm,
                              color: palette.inkPrimary,
                              fontFamily: fonts.monoRegular,
                            },
                          ]}
                        />
                        <TactileButton
                          testID={`detail-save-set-${eIdx}-${sIdx}`}
                          label="Save"
                          variant="primary"
                          onPress={() => void handleSaveEditedSet(eIdx, sIdx)}
                        />
                        <TactileButton
                          testID={`detail-delete-set-${eIdx}-${sIdx}`}
                          label="Delete"
                          variant="secondary"
                          onPress={() => void handleDeleteSet(eIdx, sIdx)}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <TactileButton
          testID="detail-delete-workout-btn"
          label={confirmDeleteWorkout ? 'Tap again to permanently delete session' : 'Delete Workout'}
          variant="secondary"
          onPress={() => void handleDeleteWorkout()}
        />
      </ScrollView>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    justifyContent: 'center',
  },
  sharePill: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    borderWidth: 1,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagPill: {
    borderWidth: 1,
  },
  exHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  setItem: {},
  setMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  editChip: {
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  editDrawer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  editInput: {
    borderWidth: 1,
    minWidth: 72,
    minHeight: 44,
    paddingHorizontal: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
