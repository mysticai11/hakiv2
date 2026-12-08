import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { strategies, swap } from '../../src/domain';
import { getExerciseHistorySeries } from '../../src/domain/analytics';
import { SET_CONTEXT_TAGS, type SetContextTag } from '../../src/domain/core/types';
import type { SetType } from '../../src/domain/types';
import { EXERCISE_CATALOG, searchExercises } from '../../src/domain/exercises/catalog';
import {
  formatDateShort,
  formatLoadNumber,
  formatLoadWithUnit,
  formatMuscleLabel,
} from '../../src/domain/formatters';
import { computeBarbellPlates, STANDARD_IMPERIAL_PLATES_LB, STANDARD_METRIC_PLATES_KG } from '../../src/domain/plates';
import { getLocalDateKey } from '../../src/domain/program';
import {
  EditorialSheet,
  SlidingTrackSelector,
  TactileButton,
} from '../../src/kit';
import { Press, press } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

type LiftMenuTab = 'actions' | 'plates' | 'history' | 'queue';

const STRATEGY_LABELS: Readonly<Record<strategies.StrategyId, string>> = {
  standard_double: 'Standard',
  dynamic_double: 'Per-Set',
  total_rep_goal: 'Rep Goal',
  top_set_backoff: 'Top set',
};

const TAG_LABELS: Readonly<Record<SetContextTag, string>> = {
  belt: 'Belt',
  straps: 'Straps',
  paused: 'Paused',
  grinder: 'Grinder',
};

export interface LiftMenuSheetProps {
  readonly visible: boolean;
  readonly exerciseIndex: number;
  readonly setIndex: number;
  readonly onDismiss: () => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
}

/**
 * Unified 3-plane Per-Lift Cockpit (`EditorialSheet`) retaining all legacy actions without
 * cluttering the clean Logger stage:
 * - Actions: Swap Lift, Insert Warmup Ramp, Superset Pairing, Strategy, Context Tags, Notes, Remove
 * - Plates: Live Barbell Plate Calculator with per-side sleeve diagram
 * - History: Recent sessions & PRs for this lift + deep link to Lift Dossier
 * - Queue: Reorder exercises (`moveExercise`), jump to any lift, or Add Exercise to session
 */
export function LiftMenuSheet({
  visible,
  exerciseIndex,
  setIndex,
  onDismiss,
  onOpenLiftDossier,
}: LiftMenuSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);

  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const stickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const swapExercise = useActiveSessionStore((s) => s.swapExercise);
  const addExerciseToSession = useActiveSessionStore((s) => s.addExerciseToSession);
  const removeExercise = useActiveSessionStore((s) => s.removeExercise);
  const moveExercise = useActiveSessionStore((s) => s.moveExercise);
  const togglePairSuperset = useActiveSessionStore((s) => s.togglePairSuperset);
  const insertWarmupRamp = useActiveSessionStore((s) => s.insertWarmupRamp);
  const toggleSetContextTag = useActiveSessionStore((s) => s.toggleSetContextTag);
  const updateSetType = useActiveSessionStore((s) => s.updateSetType);
  const duplicateSet = useActiveSessionStore((s) => s.duplicateSet);
  const deleteSet = useActiveSessionStore((s) => s.deleteSet);
  const saveExerciseStickyNote = useActiveSessionStore((s) => s.saveExerciseStickyNote);
  const setActiveFocusCursor = useActiveSessionStore((s) => s.setActiveFocusCursor);

  const strategyAssignments = useV3EnginesStore((s) => s.strategyAssignments);
  const setStrategyAssignment = useV3EnginesStore((s) => s.setStrategyAssignment);

  const [activeTab, setActiveTab] = useState<LiftMenuTab>('actions');
  const [addSearch, setAddSearch] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const sheetScrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const exercise = activeSession?.exercises[exerciseIndex] ?? null;
  const activeSet = exercise?.sets[setIndex] ?? exercise?.sets[0] ?? null;

  const [noteDraft, setNoteDraft] = useState('');
  useEffect(() => {
    if (visible && exercise) {
      setNoteDraft(stickyNotes[exercise.exerciseId] ?? '');
      setConfirmRemove(false);
    }
  }, [visible, exercise, stickyNotes]);

  const swapCandidates = useMemo(() => {
    if (!exercise) return [];
    const excludeIds = activeSession?.exercises.map((e) => e.exerciseId) ?? [];
    return swap.rankSwapCandidates({
      exerciseId: exercise.exerciseId,
      excludeIds,
      customExercises: profile?.customExercises ?? [],
      limit: 5,
    });
  }, [exercise, activeSession?.exercises, profile?.customExercises]);

  const historySeries = useMemo(() => {
    if (!exercise || !profile) return [];
    return getExerciseHistorySeries(profile.workouts, exercise.exerciseId, profile.customExercises)
      .slice(-4)
      .reverse();
  }, [exercise, profile]);

  const catalogMatches = useMemo(() => {
    const custom = profile?.customExercises ?? [];
    const trimmed = addSearch.trim();
    if (!trimmed) {
      return [...EXERCISE_CATALOG, ...custom].slice(0, 6);
    }
    return searchExercises(trimmed, '', custom).slice(0, 8);
  }, [addSearch, profile?.customExercises]);

  const plateWeightKg = activeSet?.weightKg ?? activeSet?.plannedWeightKg ?? 60;
  const plateSolution = useMemo(() => {
    const inventory =
      unit === 'lb'
        ? STANDARD_IMPERIAL_PLATES_LB
        : availablePlatesKg.length > 0
          ? availablePlatesKg
          : STANDARD_METRIC_PLATES_KG;
    return computeBarbellPlates(Math.max(barWeightKg, plateWeightKg), {
      unit,
      barWeightKg,
      plateInventoryKg: inventory,
      plateInventoryLb: STANDARD_IMPERIAL_PLATES_LB,
    });
  }, [plateWeightKg, unit, barWeightKg, availablePlatesKg]);

  const currentStrategy: strategies.StrategyId =
    (exercise ? strategyAssignments[exercise.exerciseId] : undefined) ?? 'standard_double';
  const currentTags = activeSet?.contextTags ?? [];

  if (!exercise || !activeSession) {
    return <EditorialSheet sheetId="lift-menu-sheet" visible={false} onDismiss={onDismiss}><View /></EditorialSheet>;
  }

  const canPairSuperset = exerciseIndex + 1 < activeSession.exercises.length || Boolean(exercise.supersetGroupId);

  return (
    <EditorialSheet
      sheetId="lift-menu-sheet"
      visible={visible}
      onDismiss={onDismiss}
      detents={[0.85]}
      scrollableRef={sheetScrollRef}
      scrollableOptions={{ scrollingExpandsSheet: false }}
      testID="lift-menu-sheet"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text
            numberOfLines={1}
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.sheetTitle.fontSize,
              lineHeight: typeScale.sheetTitle.lineHeight,
            }}
          >
            {exercise.name}
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            {`${formatMuscleLabel(exercise.primaryMuscle ?? 'chest')}   Exercise ${exerciseIndex + 1} of ${activeSession.exercises.length}`}
          </Text>
        </View>

        <SlidingTrackSelector
          testID="lift-menu-tab-track"
          selectedValue={activeTab}
          onChange={(val) => setActiveTab(val as LiftMenuTab)}
          options={[
            { value: 'actions', label: 'Actions', testID: 'lift-tab-actions' },
            { value: 'plates', label: 'Plates', testID: 'lift-tab-plates' },
            { value: 'history', label: 'History', testID: 'lift-tab-history' },
            { value: 'queue', label: 'Queue', testID: 'lift-tab-queue' },
          ]}
        />

        <ScrollView
          ref={sheetScrollRef}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: 420 }}
        >
          {activeTab === 'actions' ? (
            <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
              {/* Warmup & Superset Quick Actions */}
              <View style={[styles.twoUp, { gap: spacing.sm }]}>
                <TactileButton
                  testID="lift-insert-warmup-btn"
                  label="Add Warmup Ramp"
                  variant="secondary"
                  style={styles.flexCol}
                  onPress={() => {
                    void insertWarmupRamp(exerciseIndex, Math.max(barWeightKg, plateWeightKg));
                    onDismiss();
                  }}
                />
                {canPairSuperset ? (
                  <TactileButton
                    testID="lift-superset-btn"
                    label={exercise.supersetGroupId ? 'Unlink Superset' : 'Pair Superset'}
                    variant="secondary"
                    style={styles.flexCol}
                    onPress={() => {
                      void togglePairSuperset(exerciseIndex);
                    }}
                  />
                ) : null}
              </View>

              {/* Progression Strategy */}
              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  PROGRESSION STYLE
                </Text>
                <SlidingTrackSelector
                  testID="lift-strategy-track"
                  selectedValue={currentStrategy}
                  onChange={(val) =>
                    void setStrategyAssignment(exercise.exerciseId, val as strategies.StrategyId)
                  }
                  options={(Object.keys(STRATEGY_LABELS) as strategies.StrategyId[]).map((sid) => ({
                    value: sid,
                    label: STRATEGY_LABELS[sid],
                  }))}
                />
              </View>

              {/* Set Type & Set Actions */}
              {activeSet ? (
                <View style={{ gap: spacing.xs }}>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`SET ${setIndex + 1} TYPE & EDITING`}
                  </Text>
                  <SlidingTrackSelector
                    testID="lift-set-type-track"
                    selectedValue={activeSet.setType}
                    onChange={(val) => {
                      haptics.lightTick();
                      void updateSetType(exerciseIndex, setIndex, val as SetType);
                    }}
                    options={[
                      { value: 'working', label: 'Working', testID: 'set-type-working' },
                      { value: 'warmup', label: 'Warm-up', testID: 'set-type-warmup' },
                      { value: 'drop', label: 'Drop', testID: 'set-type-drop' },
                      { value: 'failure', label: 'Failure', testID: 'set-type-failure' },
                    ]}
                  />
                  <View style={[styles.twoUp, { gap: spacing.sm, marginTop: spacing.xxs }]}>
                    <TactileButton
                      testID="lift-duplicate-set-btn"
                      label="Duplicate Set"
                      variant="secondary"
                      style={styles.flexCol}
                      onPress={() => {
                        void duplicateSet(exerciseIndex, setIndex);
                        onDismiss();
                      }}
                    />
                    {exercise.sets.length > 1 ? (
                      <TactileButton
                        testID="lift-delete-set-btn"
                        label="Delete Set"
                        variant="secondary"
                        style={styles.flexCol}
                        onPress={() => {
                          void deleteSet(exerciseIndex, setIndex);
                          onDismiss();
                        }}
                      />
                    ) : null}
                  </View>
                </View>
              ) : null}

              {/* Set Context Tags */}
              {activeSet ? (
                <View style={{ gap: spacing.xs }}>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`SET ${setIndex + 1} TAGS`}
                  </Text>
                  <View style={[styles.tagGrid, { gap: spacing.xs }]}>
                    {SET_CONTEXT_TAGS.map((tag) => {
                      const on = currentTags.includes(tag);
                      return (
                        <Press
                          key={tag}
                          testID={`lift-tag-${tag}`}
                          depth={press.button}
                          haptics={false}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on }}
                          onPress={() => {
                            haptics.lightTick();
                            void toggleSetContextTag(exerciseIndex, setIndex, tag);
                          }}
                          style={[
                            styles.tagChip,
                            {
                              minHeight: targets.min,
                              borderRadius: radii.pill,
                              backgroundColor: on ? palette.accentSoft : palette.well,
                              borderColor: on ? palette.accentBorder : palette.wellBorder,
                              paddingHorizontal: spacing.md,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: on ? palette.accent : palette.inkSecondary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            {TAG_LABELS[tag]}
                          </Text>
                        </Press>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Sticky Exercise Note */}
              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  EXERCISE NOTE (KEPT ACROSS SESSIONS)
                </Text>
                <View style={[styles.twoUp, { gap: spacing.xs }]}>
                  <TextInput
                    testID="lift-sticky-note-input"
                    accessibilityLabel="Exercise cue note"
                    accessibilityHint="Persistent cue kept across sessions for this exercise"
                    placeholder="Seat height, tempo, brace cue…"
                    placeholderTextColor={palette.inkTertiary}
                    value={noteDraft}
                    onChangeText={setNoteDraft}
                    style={[
                      styles.noteInput,
                      {
                        flex: 1,
                        backgroundColor: palette.well,
                        borderColor: palette.wellBorder,
                        borderRadius: radii.md,
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansRegular,
                        fontSize: typeScale.body.fontSize,
                        paddingHorizontal: spacing.md,
                      },
                    ]}
                  />
                  <TactileButton
                    testID="lift-save-note-btn"
                    label="Save"
                    variant="secondary"
                    onPress={() => void saveExerciseStickyNote(exercise.exerciseId, noteDraft)}
                  />
                </View>
              </View>

              {/* Swap Lift Candidates */}
              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  SMART SWAP OPTIONS
                </Text>
                {swapCandidates.map((cand) => (
                  <Press
                    key={cand.exerciseId}
                    testID={`swap-cand-${cand.exerciseId}`}
                    depth={press.card}
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityLabel={`Swap to ${cand.name}`}
                    onPress={() => {
                      haptics.confirm();
                      void swapExercise(exerciseIndex, cand.exerciseId);
                      onDismiss();
                    }}
                    style={[
                      styles.swapRow,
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
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.rowTitle.fontSize }}>
                        {cand.name}
                      </Text>
                      <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                        {cand.reasons[0] ?? 'Matched movement pattern'}
                      </Text>
                    </View>
                    <Text style={{ color: palette.accent, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                      Swap ›
                    </Text>
                  </Press>
                ))}
              </View>

              {/* Remove Exercise (Separated Destructive Zone) */}
              {activeSession.exercises.length > 1 ? (
                <View
                  style={{
                    borderTopWidth: 1,
                    borderTopColor: palette.hairline,
                    marginTop: spacing.md,
                    paddingTop: spacing.md,
                  }}
                >
                  <TactileButton
                    testID="lift-remove-btn"
                    label={confirmRemove ? `Tap again to remove ${exercise.name}` : 'Remove Exercise'}
                    variant="danger"
                    onPress={() => {
                      if (!confirmRemove) {
                        haptics.warning();
                        setConfirmRemove(true);
                        return;
                      }
                      haptics.destructiveConfirm();
                      void removeExercise(exerciseIndex);
                      onDismiss();
                    }}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {activeTab === 'plates' ? (
            <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
              <View
                style={[
                  styles.plateCard,
                  elevation.surface,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: palette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.sheetTitle.fontSize,
                    },
                  ]}
                >
                  {`${formatLoadWithUnit(plateSolution.loadableWeightKg, unit)} total`}
                </Text>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  {`Bar ${formatLoadNumber(plateSolution.displayBarWeight, unit)} ${unit}  +  ${formatLoadNumber(
                    plateSolution.displayPerSideWeight,
                    unit
                  )} ${unit} per side`}
                </Text>

                {/* Visual Machined Sleeve Diagram */}
                <View style={[styles.sleeveRow, { gap: spacing.xs }]}>
                  <View style={[styles.barCore, { backgroundColor: palette.hairlineStrong }]} />
                  {plateSolution.displaySleeveDisks.length === 0 ? (
                    <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.meta.fontSize }}>
                      Empty bar only
                    </Text>
                  ) : (
                    plateSolution.displaySleeveDisks.map((disk, dIdx) => (
                      <View
                        key={`disk-${dIdx}`}
                        style={[
                          styles.plateDisk,
                          {
                            height: Math.min(68, Math.max(30, 26 + disk.weight * 1.1)),
                            backgroundColor: palette.surfaceElevated,
                            borderColor: palette.accentBorder,
                            borderTopColor: palette.bevelTop,
                            borderRadius: 6,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tabnum,
                            {
                              color: palette.inkPrimary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            },
                          ]}
                        >
                          {disk.weight}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                <Text
                  testID="plates-calc-summary"
                  style={{
                    color: plateSolution.isExact ? palette.sage : palette.inkSecondary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMeta.fontSize,
                  }}
                >
                  {plateSolution.displayPerSide.length > 0
                    ? `Per side: ${plateSolution.displayPerSide.map((p) => `${p.count}× ${p.weight} ${unit}`).join('  +  ')}`
                    : 'No plates required'}
                </Text>
              </View>
            </View>
          ) : null}

          {activeTab === 'history' ? (
            <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
              {historySeries.length === 0 ? (
                <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
                  No prior sessions logged for this exercise yet.
                </Text>
              ) : (
                historySeries.map((pt) => (
                  <View
                    key={pt.workoutId}
                    style={[
                      styles.histRow,
                      {
                        backgroundColor: palette.well,
                        borderColor: palette.wellBorder,
                        borderRadius: radii.md,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <View style={[styles.twoUp, { justifyContent: 'space-between' }]}>
                      <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                        {formatDateShort(pt.dateKey)}
                      </Text>
                      <Text style={[styles.tabnum, { color: palette.sage, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }]}>
                        {pt.bestE1rmKg ? `Est. 1RM ${formatLoadWithUnit(pt.bestE1rmKg, unit)}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.meta.fontSize, marginTop: 4 }]}>
                      {pt.sets
                        .map((s) => `${formatLoadWithUnit(s.weightKg ?? 0, unit)}×${s.reps}${s.isPR ? ' ★' : ''}`)
                        .join('   ')}
                    </Text>
                  </View>
                ))
              )}
              {onOpenLiftDossier ? (
                <TactileButton
                  testID="lift-open-dossier-btn"
                  label="Open Full Progress & Standards"
                  variant="primary"
                  onPress={() => {
                    onDismiss();
                    onOpenLiftDossier(exercise.exerciseId);
                  }}
                />
              ) : null}
            </View>
          ) : null}

          {activeTab === 'queue' ? (
            <View style={{ gap: spacing.sm, paddingBottom: spacing.md }}>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                SESSION ORDER (TAP TO FOCUS OR REORDER)
              </Text>
              {activeSession.exercises.map((item, idx) => {
                const isCurrent = idx === exerciseIndex;
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.queueRow,
                      {
                        backgroundColor: isCurrent ? palette.accentSoft : palette.well,
                        borderColor: isCurrent ? palette.accentBorder : palette.wellBorder,
                        borderRadius: radii.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.xs,
                      },
                    ]}
                  >
                    <Press
                      depth={press.card}
                      accessibilityRole="button"
                      accessibilityLabel={`Jump to ${item.name}`}
                      onPress={() => {
                        setActiveFocusCursor(idx, 0);
                        onDismiss();
                      }}
                      style={{ flex: 1, minHeight: targets.min, justifyContent: 'center' }}
                    >
                      <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                        {`${idx + 1}. ${item.name}`}
                      </Text>
                      <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                        {`${item.sets.filter((s) => s.isCompleted).length}/${item.sets.length} sets completed`}
                      </Text>
                    </Press>
                    <View style={[styles.twoUp, { gap: spacing.xs }]}>
                      <Press
                        testID={`queue-up-${idx}`}
                        depth={press.button}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${item.name} up`}
                        disabled={idx === 0}
                        onPress={() => void moveExercise(idx, idx - 1)}
                        style={[
                          styles.moveBtn,
                          {
                            minWidth: targets.min,
                            minHeight: targets.min,
                            borderRadius: radii.sm,
                            backgroundColor: palette.surface,
                            opacity: idx === 0 ? 0.35 : 1,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium }}>↑</Text>
                      </Press>
                      <Press
                        testID={`queue-down-${idx}`}
                        depth={press.button}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${item.name} down`}
                        disabled={idx === activeSession.exercises.length - 1}
                        onPress={() => void moveExercise(idx, idx + 1)}
                        style={[
                          styles.moveBtn,
                          {
                            minWidth: targets.min,
                            minHeight: targets.min,
                            borderRadius: radii.sm,
                            backgroundColor: palette.surface,
                            opacity: idx === activeSession.exercises.length - 1 ? 0.35 : 1,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium }}>↓</Text>
                      </Press>
                    </View>
                  </View>
                );
              })}

              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  ADD EXERCISE TO THIS WORKOUT
                </Text>
                <TextInput
                  testID="lift-add-search-input"
                  accessibilityLabel="Search exercises to add"
                  accessibilityHint="Filter the catalog by exercise name or muscle"
                  placeholder="Search 82+ exercises…"
                  placeholderTextColor={palette.inkTertiary}
                  value={addSearch}
                  onChangeText={setAddSearch}
                  style={[
                    styles.noteInput,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.md,
                      color: palette.inkPrimary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.body.fontSize,
                      paddingHorizontal: spacing.md,
                    },
                  ]}
                />
                {catalogMatches.map((cat) => (
                  <Press
                    key={cat.id}
                    testID={`queue-add-${cat.id}`}
                    depth={press.card}
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${cat.name} to session`}
                    onPress={() => {
                      haptics.confirm();
                      const nextIndex = activeSession.exercises.length;
                      void addExerciseToSession(cat.id).then(() => {
                        setActiveFocusCursor(nextIndex, 0);
                      });
                      setAddSearch('');
                      onDismiss();
                    }}
                    style={[
                      styles.swapRow,
                      {
                        minHeight: targets.min,
                        backgroundColor: palette.surface,
                        borderColor: palette.hairline,
                        borderRadius: radii.md,
                        paddingHorizontal: spacing.md,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      {cat.name}
                    </Text>
                    <Text style={{ color: palette.sage, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                      + Add ({getLocalDateKey(Date.now()).slice(5)})
                    </Text>
                  </Press>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
        <TactileButton
          testID="lift-menu-done-btn"
          label="Close"
          variant="secondary"
          onPress={onDismiss}
        />
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
  },
  tagGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tagChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteInput: {
    borderWidth: 1,
    minHeight: 48,
  },
  swapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  plateCard: {
    borderWidth: 1,
  },
  sleeveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 74,
    paddingVertical: 6,
  },
  barCore: {
    width: 28,
    height: 10,
    borderRadius: 4,
  },
  plateDisk: {
    width: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histRow: {
    borderWidth: 1,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
  },
  moveBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
