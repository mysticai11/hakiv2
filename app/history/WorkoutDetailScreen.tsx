import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadModes, tapeReview } from '../../src/domain';
import { getWorkingSetsCount } from '../../src/domain/analytics';
import {
  formatDateShort,
  formatDuration,
  formatLoadNumber,
  formatTonnage,
  plural,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { WorkoutRecord } from '../../src/domain/types';
import {
  CardSurface,
  EditorialSurface,
  RestPacingStrip,
  ScreenHeader,
  TactileButton,
  useBottomOverlayHeight,
  useToast,
} from '../../src/kit';
import {
  ExpandableSection,
  LIST_LAYOUT_SPRING,
  MotionInput,
  Press,
  press,
  useScrollDepth,
} from '../../src/motion';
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
 * - Displays `tapeReview` ghost diff against prior run, `RestPacingStrip`, and tag counts inside
 *   4-level machined `CardSurface` containers.
 * - Inline set weight/reps/RIR adjustments and set deletion backed by chronological `B6` PR
 *   recomputation (`editCompletedWorkoutRecord` / `deleteWorkoutRecord`).
 */
export function WorkoutDetailScreen({
  workoutId,
  onBack,
  onShareDayPoster,
  onOpenLiftDossier,
  onRepeatWorkout,
}: WorkoutDetailScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const scrollDepth = useScrollDepth({ baseSpotX: 0.65, baseSpotY: 0.32 });
  const insets = useSafeAreaInsets();
  const bottomOverlayPadding = useBottomOverlayHeight();
  const unit = usePreferencesStore((s) => s.unit);

  const toast = useToast();
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const editCompletedWorkoutRecord = useActiveSessionStore((s) => s.editCompletedWorkoutRecord);
  const undoEditWorkoutRecord = useActiveSessionStore((s) => s.undoEditWorkoutRecord);
  const deleteWorkoutRecord = useActiveSessionStore((s) => s.deleteWorkoutRecord);
  const repeatWorkoutSession = useActiveSessionStore((s) => s.repeatWorkoutSession);

  const workout = useMemo(
    () => profile?.workouts.find((w) => w.id === workoutId) ?? null,
    [profile?.workouts, workoutId]
  );

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaNameStr, setMetaNameStr] = useState('');
  const [metaDurationStr, setMetaDurationStr] = useState('');
  const [editingSetKey, setEditingSetKey] = useState<string | null>(null);
  const [editWeightStr, setEditWeightStr] = useState('');
  const [editRepsStr, setEditRepsStr] = useState('');
  const [editRirStr, setEditRirStr] = useState('');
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

  const commitWorkoutEdit = async (updated: WorkoutRecord, message: string) => {
    await editCompletedWorkoutRecord(updated);
    haptics.confirm();
    toast.showToast({
      message,
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => {
        void undoEditWorkoutRecord();
      },
    });
  };

  const handleSaveMeta = async () => {
    const nextName = metaNameStr.trim() || workout.name;
    const parsedDur = Number.parseInt(metaDurationStr, 10);
    const nextDuration =
      Number.isFinite(parsedDur) && parsedDur >= 1
        ? Math.max(1, Math.min(360, parsedDur))
        : workout.durationMinutes;
    await commitWorkoutEdit(
      { ...workout, name: nextName, durationMinutes: nextDuration },
      'Updated workout details.'
    );
    setEditingMeta(false);
  };

  const handleSaveEditedSet = async (exerciseIdx: number, setIdx: number) => {
    const parsedReps = Number.parseInt(editRepsStr, 10);
    const parsedWeight = Number.parseFloat(editWeightStr.replace(',', '.'));
    const parsedRir = Number.parseInt(editRirStr, 10);
    const prevSet = workout.exercises[exerciseIdx]?.sets[setIdx];
    const nextWeightKg =
      Number.isFinite(parsedWeight) && parsedWeight >= 0
        ? Math.round(unitToKg(parsedWeight, unit) * 100) / 100
        : prevSet?.weightKg ?? null;
    const nextReps =
      Number.isFinite(parsedReps) && parsedReps >= 1 && parsedReps <= 200
        ? parsedReps
        : prevSet?.reps ?? 1;
    const nextRir =
      editRirStr.trim() === ''
        ? null
        : Number.isFinite(parsedRir) && parsedRir >= 0 && parsedRir <= 5
          ? parsedRir
          : prevSet?.rir ?? null;

    const updated: WorkoutRecord = {
      ...workout,
      exercises: workout.exercises.map((ex, eIdx) =>
        eIdx === exerciseIdx
          ? {
              ...ex,
              sets: ex.sets.map((s, sIdx) =>
                sIdx === setIdx ? { ...s, weightKg: nextWeightKg, reps: nextReps, rir: nextRir } : s
              ),
            }
          : ex
      ),
    };
    await commitWorkoutEdit(updated, 'Updated set & recalculated records.');
    setEditingSetKey(null);
  };

  const handleAddSetToExercise = async (exerciseIdx: number) => {
    const targetEx = workout.exercises[exerciseIdx];
    if (!targetEx) return;
    const lastSet = targetEx.sets[targetEx.sets.length - 1];
    const newSet = {
      id: `ed_set_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      setNumber: targetEx.sets.length + 1,
      weightKg: lastSet?.weightKg ?? null,
      plannedWeightKg: lastSet?.weightKg ?? null,
      reps: lastSet?.reps ?? 8,
      plannedReps: lastSet?.reps ?? 8,
      setType: 'working' as const,
      isCompleted: true,
      rir: lastSet?.rir ?? 2,
      effortSelected: lastSet?.rir !== null && lastSet?.rir !== undefined,
      isPR: false,
      completedAtMs: Date.now(),
    };
    const updated: WorkoutRecord = {
      ...workout,
      exercises: workout.exercises.map((ex, eIdx) =>
        eIdx === exerciseIdx ? { ...ex, sets: [...ex.sets, newSet] } : ex
      ),
    };
    await commitWorkoutEdit(updated, `Added set to ${targetEx.name}.`);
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
    await commitWorkoutEdit(updated, 'Removed set & recalculated records.');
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
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title={workout.name}
          subtitle={`${formatDateShort(workout.dateKey)}   ${plural(totalSets, 'set')}   ${formatTonnage(totalVolumeKg, unit).compact}   ${formatDuration(workout.durationMinutes)}`}
          backLabel="History"
          backTestID="detail-back-btn"
          onBack={onBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
          rightActions={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Press
                testID="detail-edit-session-btn"
                depth={press.button}
                haptics={false}
                inScrollList
                accessibilityRole="button"
                accessibilityLabel="Edit session title and duration"
                onPress={() => {
                  haptics.lightTick();
                  setMetaNameStr(workout.name);
                  setMetaDurationStr(String(workout.durationMinutes ?? 45));
                  setEditingMeta((prev) => !prev);
                }}
                style={[
                  styles.sharePill,
                  {
                    minHeight: targets.min,
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.sm,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                  {editingMeta ? 'Close' : 'Edit'}
                </Text>
              </Press>
              <Press
                testID="detail-share-poster-btn"
                depth={press.button}
                haptics={false}
                inScrollList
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
                  Share
                </Text>
              </Press>
            </View>
          }
        />

        <ExpandableSection expanded={editingMeta}>
          <CardSurface
            elevationLevel="surface"
            radius={radii.lg}
            padding={spacing.md}
            style={{ gap: spacing.sm }}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              EDIT SESSION DETAILS
            </Text>
            <MotionInput
              value={metaNameStr}
              onChangeText={setMetaNameStr}
              placeholder="Workout title"
            />
            <MotionInput
              keyboardType="number-pad"
              value={metaDurationStr}
              onChangeText={setMetaDurationStr}
              placeholder="Duration (minutes, 1–360)"
              inputStyle={{ fontFamily: fonts.monoRegular }}
            />
            <TactileButton
              testID="detail-save-meta-btn"
              label="Save Details"
              variant="primary"
              onPress={() => void handleSaveMeta()}
            />
          </CardSurface>
        </ExpandableSection>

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
          loading={repeating}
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
          <CardSurface
            testID="detail-tape-review-card"
            elevationLevel="surface"
            radius={radii.lg}
            padding={spacing.md}
            style={{ gap: spacing.xs }}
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
          </CardSurface>
        ) : null}

        {restBars.length > 0 ? (
          <RestPacingStrip title="Rest interval pacing" intervals={restBars} />
        ) : null}

        {workout.notes ? (
          <CardSurface
            elevationLevel="well"
            radius={radii.md}
            padding={spacing.md}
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
          </CardSurface>
        ) : null}

        {/* Exercise & Set Ledger (with inline B6 edit/delete) */}
        <View style={{ gap: spacing.md }}>
          {workout.exercises.map((ex, eIdx) => (
            <Animated.View
              key={ex.id}
              layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
            >
              <CardSurface
                elevationLevel="surface"
                radius={radii.lg}
                padding={spacing.md}
                style={{ gap: spacing.sm }}
              >
                <Press
                  depth={press.card}
                  haptics={false}
                  inScrollList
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
                      color: palette.inkSecondary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    Progress ›
                  </Text>
                </Press>

                {ex.sets.map((s, sIdx) => {
                  const rowKey = `${ex.id}-${s.id}`;
                  const isEditing = editingSetKey === rowKey;
                  const displayWeight = s.weightKg !== null ? formatLoadNumber(s.weightKg, unit) : 'BW';

                  return (
                    <Animated.View
                      key={s.id}
                      layout={reducedMotion ? undefined : LIST_LAYOUT_SPRING}
                      style={{
                        borderTopColor: palette.hairline,
                        borderTopWidth: sIdx > 0 ? 1 : 0,
                        paddingTop: sIdx > 0 ? spacing.xs : 0,
                      }}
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
                            ? `W   ${displayWeight} ${unit} × ${s.reps}`
                            : `Set ${s.setNumber}   ${displayWeight} ${unit} × ${s.reps}${typeof s.rir === 'number' ? `  (${s.rir} left)` : ''}`}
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
                          <Press
                            testID={`detail-edit-set-${eIdx}-${sIdx}`}
                            depth={press.button}
                            inScrollList
                            accessibilityRole="button"
                            accessibilityState={{ expanded: isEditing }}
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
                                setEditRirStr(typeof s.rir === 'number' ? String(s.rir) : '');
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
                          </Press>
                        </View>
                      </View>

                      <ExpandableSection expanded={isEditing}>
                        <View style={[styles.editDrawer, { gap: spacing.xs, marginTop: spacing.xs }]}>
                          <MotionInput
                            testID={`detail-weight-input-${eIdx}-${sIdx}`}
                            accessibilityLabel={`Set ${s.setNumber} weight`}
                            accessibilityHint={`Enter weight in ${unit}`}
                            keyboardType="decimal-pad"
                            value={editWeightStr}
                            onChangeText={setEditWeightStr}
                            placeholder={unit}
                            containerStyle={styles.editField}
                            inputStyle={{ fontFamily: fonts.monoRegular, minHeight: 44, paddingHorizontal: 10 }}
                          />
                          <MotionInput
                            testID={`detail-reps-input-${eIdx}-${sIdx}`}
                            accessibilityLabel={`Set ${s.setNumber} reps`}
                            accessibilityHint="Enter completed repetitions"
                            keyboardType="number-pad"
                            value={editRepsStr}
                            onChangeText={setEditRepsStr}
                            placeholder="Reps"
                            containerStyle={styles.editField}
                            inputStyle={{ fontFamily: fonts.monoRegular, minHeight: 44, paddingHorizontal: 10 }}
                          />
                          <MotionInput
                            testID={`detail-rir-input-${eIdx}-${sIdx}`}
                            accessibilityLabel={`Set ${s.setNumber} reps left`}
                            keyboardType="number-pad"
                            value={editRirStr}
                            onChangeText={setEditRirStr}
                            placeholder="Left"
                            containerStyle={styles.editField}
                            inputStyle={{ fontFamily: fonts.monoRegular, minHeight: 44, paddingHorizontal: 10 }}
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
                      </ExpandableSection>
                    </Animated.View>
                  );
                })}

                <Press
                  testID={`detail-add-set-${eIdx}`}
                  depth={press.button}
                  haptics={false}
                  inScrollList
                  onPress={() => void handleAddSetToExercise(eIdx)}
                  style={{ alignSelf: 'flex-start', paddingVertical: 6 }}
                >
                  <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    + Add Set
                  </Text>
                </Press>
              </CardSurface>
            </Animated.View>
          ))}
        </View>

        <View style={{ marginTop: spacing.lg }}>
          <TactileButton
            testID="detail-delete-workout-btn"
            label={confirmDeleteWorkout ? 'Tap again to permanently delete session' : 'Delete Workout'}
            variant="danger"
            onPress={() => void handleDeleteWorkout()}
          />
        </View>
      </ScrollView>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  sharePill: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
  editField: {
    width: 84,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
