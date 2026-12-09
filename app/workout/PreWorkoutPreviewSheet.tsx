import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import { formatLoadWithUnit, formatMuscleLabel } from '../../src/domain/formatters';
import {
  balanceSingleSessionInWeeklyContext,
  estimateProgramDayDurationMinutes,
  trimSessionDraftToDuration,
  type SessionDraftLift,
} from '../../src/domain/splitBalancer';
import {
  computeTop3EquivalentSwaps,
  resolveExercisePrefill,
} from '../../src/domain/textImport';
import type { ProgramDay, WeightUnit } from '../../src/domain/types';
import { CardSurface, EditorialSheet, EditorialToggle, TactileButton } from '../../src/kit';
import { Press, haptic, press } from '../../src/motion';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface PreWorkoutPreviewSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly day: ProgramDay | null;
  readonly dateKey: string;
  readonly onBeganWorkout: () => void;
}

function buildInitialDraft(day: ProgramDay): SessionDraftLift[] {
  return day.lifts.map((l, idx) => ({
    draftId: `${day.id}_${l.exerciseId}_${idx}`,
    exerciseId: l.exerciseId,
    sets: Math.max(1, l.sets || 3),
    repMin: Math.max(1, l.repMin || 8),
    repMax: Math.max(l.repMin || 8, l.repMax || 12),
    restSec: Math.max(30, l.restSec || 90),
    cue: l.cue,
    increment: l.increment,
    rationale: null,
    changeKind: null,
  }));
}

/**
 * 1-to-1 Pre-Workout Session Preview Sheet:
 * - Dedicated non-overlapping EditorialSheet header + sticky opaque footer
 * - Single-row horizontal utility pills (Balance Today's Session, 25 min, 35 min, Reset)
 * - Uniform 2-row machined exercise cards with Top-3 gym-filtered Swap & pinned search
 * - 4s Undo toast on removal + default-off "Also update my weekly routine" toggle
 */
export function PreWorkoutPreviewSheet({
  visible,
  onDismiss,
  day,
  dateKey,
  onBeganWorkout,
}: PreWorkoutPreviewSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const unit: WeightUnit = usePreferencesStore((s) => s.unit);
  const gymSetup = usePreferencesStore((s) => s.gymSetup);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const exerciseBaselines = useActiveSessionStore((s) => s.exerciseBaselines);
  const startCustomDraftSession = useActiveSessionStore((s) => s.startCustomDraftSession);

  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);

  const [draftLifts, setDraftLifts] = useState<SessionDraftLift[]>([]);
  const [originalDraft, setOriginalDraft] = useState<SessionDraftLift[]>([]);
  const [preBalanceSnapshot, setPreBalanceSnapshot] = useState<SessionDraftLift[] | null>(null);
  const [balanceSummary, setBalanceSummary] = useState<string | null>(null);
  const [trimTargetMin, setTrimTargetMin] = useState<25 | 35 | null>(null);
  const [preTrimSnapshot, setPreTrimSnapshot] = useState<SessionDraftLift[] | null>(null);
  const [updateRoutine, setUpdateRoutine] = useState(false);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [swapSearch, setSwapSearch] = useState('');
  const [addPickerOpen, setAddPickerOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [removedUndo, setRemovedUndo] = useState<{
    readonly index: number;
    readonly lift: SessionDraftLift;
    readonly name: string;
  } | null>(null);
  const [starting, setStarting] = useState(false);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible || !day) return;
    const initial = buildInitialDraft(day);
    setDraftLifts(initial);
    setOriginalDraft(initial);
    setPreBalanceSnapshot(null);
    setBalanceSummary(null);
    setTrimTargetMin(null);
    setPreTrimSnapshot(null);
    setUpdateRoutine(false);
    setSwapTargetIndex(null);
    setSwapSearch('');
    setAddPickerOpen(false);
    setAddSearch('');
    setRemovedUndo(null);
  }, [visible, day]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const estDurationMin = useMemo(
    () => estimateProgramDayDurationMinutes(draftLifts),
    [draftLifts]
  );

  const totalSets = useMemo(
    () => draftLifts.reduce((sum, l) => sum + l.sets, 0),
    [draftLifts]
  );

  const hasChangesFromPlanned = useMemo(() => {
    if (draftLifts.length !== originalDraft.length) return true;
    return draftLifts.some(
      (l, i) =>
        l.exerciseId !== originalDraft[i]?.exerciseId ||
        l.sets !== originalDraft[i]?.sets
    );
  }, [draftLifts, originalDraft]);

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draftLifts.length) return;
    haptic.tick();
    setDraftLifts((prev) => {
      const copy = [...prev];
      const item = copy[index];
      if (!item) return prev;
      copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleChangeSets = (index: number, delta: number) => {
    haptic.tick();
    setDraftLifts((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, sets: Math.max(1, Math.min(8, item.sets + delta)) }
          : item
      )
    );
  };

  const handleRemove = (index: number) => {
    const target = draftLifts[index];
    if (!target || draftLifts.length <= 1) return;
    const def = getExerciseById(target.exerciseId, customExercises);
    haptic.light();
    setDraftLifts((prev) => prev.filter((_, idx) => idx !== index));
    setRemovedUndo({ index, lift: target, name: def?.name ?? 'Exercise' });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setRemovedUndo(null), 4000);
  };

  const handleUndoRemove = () => {
    if (!removedUndo) return;
    haptic.tick();
    setDraftLifts((prev) => {
      const next = [...prev];
      next.splice(Math.min(removedUndo.index, next.length), 0, removedUndo.lift);
      return next;
    });
    setRemovedUndo(null);
  };

  const handleToggleBalance = () => {
    if (preBalanceSnapshot) {
      haptic.tick();
      setDraftLifts(preBalanceSnapshot);
      setPreBalanceSnapshot(null);
      setBalanceSummary(null);
      return;
    }
    if (!profile?.program || !day) return;
    haptic.medium();
    const res = balanceSingleSessionInWeeklyContext({
      draftLifts,
      todayDateKey: dateKey,
      nowMs: Date.now(),
      program: profile.program,
      workouts,
      gymSetup,
      volumeLandmarkPreset,
      customExercises,
    });
    setPreBalanceSnapshot(draftLifts);
    setDraftLifts([...res.adjustedLifts]);
    setBalanceSummary(res.summary);
  };

  const handleToggleTrim = (targetMin: 25 | 35) => {
    if (trimTargetMin === targetMin && preTrimSnapshot) {
      haptic.tick();
      setDraftLifts(preTrimSnapshot);
      setTrimTargetMin(null);
      setPreTrimSnapshot(null);
      return;
    }
    haptic.medium();
    const base = preTrimSnapshot ?? draftLifts;
    const trimmed = trimSessionDraftToDuration({
      draftLifts: base,
      targetMinutes: targetMin,
      customExercises,
    });
    setPreTrimSnapshot(base);
    setTrimTargetMin(targetMin);
    setDraftLifts([...trimmed.lifts]);
  };

  const handleReset = () => {
    haptic.tick();
    setDraftLifts(originalDraft.map((l) => ({ ...l })));
    setPreBalanceSnapshot(null);
    setBalanceSummary(null);
    setPreTrimSnapshot(null);
    setTrimTargetMin(null);
    setRemovedUndo(null);
  };

  const swapOptions = useMemo(() => {
    if (swapTargetIndex === null) return [];
    const target = draftLifts[swapTargetIndex];
    if (!target) return [];
    const prefill = resolveExercisePrefill({
      exerciseId: target.exerciseId,
      workouts,
      baselines: exerciseBaselines,
      customExercises,
    });
    return computeTop3EquivalentSwaps({
      fromExerciseId: target.exerciseId,
      fromWorkingKg: prefill?.weightKg ?? 40,
      fromReps: target.repMin,
      gymSetup,
      nowDateKey: dateKey,
      excludeIds: draftLifts.map((l) => l.exerciseId),
      workouts,
      customExercises,
    });
  }, [swapTargetIndex, draftLifts, workouts, exerciseBaselines, gymSetup, dateKey, customExercises]);

  const swapSearchResults = useMemo(() => {
    const q = swapSearch.trim().toLowerCase();
    if (!q || swapTargetIndex === null) return [];
    const existing = new Set(draftLifts.map((l) => l.exerciseId));
    return [...EXERCISE_CATALOG, ...customExercises]
      .filter((ex) => !existing.has(ex.id))
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [swapSearch, swapTargetIndex, draftLifts, customExercises]);

  const addableExercises = useMemo(() => {
    if (!addPickerOpen) return [];
    const existing = new Set(draftLifts.map((l) => l.exerciseId));
    const q = addSearch.trim().toLowerCase();
    return [...EXERCISE_CATALOG, ...customExercises]
      .filter((ex) => !existing.has(ex.id))
      .filter((ex) => (!q ? true : ex.name.toLowerCase().includes(q) || ex.primaryMuscle.includes(q)))
      .slice(0, 18);
  }, [addPickerOpen, addSearch, draftLifts, customExercises]);

  const handleBegin = async () => {
    if (!day || draftLifts.length === 0 || starting) return;
    setStarting(true);
    try {
      await startCustomDraftSession({
        dayTitle: day.title,
        programId: profile?.program?.id ?? null,
        programDayId: day.id,
        draftLifts,
        dateKey,
        nowMs: Date.now(),
        alsoUpdateRoutine: updateRoutine,
      });
      onDismiss();
      onBeganWorkout();
    } finally {
      setStarting(false);
    }
  };

  return (
    <EditorialSheet
      sheetId="pre-workout-preview-sheet"
      visible={visible}
      onDismiss={onDismiss}
      title={day?.title ?? 'Session Preview'}
      subtitle={`${draftLifts.length} exercises   ${totalSets} sets   ~${estDurationMin} min`}
      detents={[0.92]}
      testID="pre-workout-preview-sheet"
      footer={
        <View style={{ gap: spacing.xs }}>
          <View
            style={[
              styles.toggleRow,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderRadius: radii.md,
                paddingHorizontal: spacing.sm,
                paddingVertical: 6,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: 13 }}>
                Also update my weekly routine
              </Text>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.sansRegular, fontSize: 11 }}>
                Leave off to apply edits to today only
              </Text>
            </View>
            <EditorialToggle
              value={updateRoutine}
              onValueChange={setUpdateRoutine}
              accessibilityLabel="Also update my weekly routine"
            />
          </View>

          <TactileButton
            testID="preview-begin-workout-btn"
            label={starting ? 'Starting…' : 'Begin Workout'}
            secondaryMeta={`${draftLifts.length} lifts   ~${estDurationMin} min`}
            variant="primary"
            disabled={starting || draftLifts.length === 0}
            onPress={() => void handleBegin()}
          />
        </View>
      }
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.md }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Single-Row Horizontal Utility Pills (Zero messy wrapping) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.toolbarRow}
        >
          <Press
            testID="preview-balance-btn"
            depth={press.button}
            onPress={handleToggleBalance}
            style={[
              styles.toolChip,
              {
                borderRadius: radii.pill,
                backgroundColor: preBalanceSnapshot ? palette.sageSoft : palette.surface,
                borderColor: preBalanceSnapshot ? palette.sage : palette.hairlineStrong,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text
              style={{
                color: preBalanceSnapshot ? palette.sage : palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: 12,
              }}
            >
              {preBalanceSnapshot ? 'Revert Balance' : "Balance Today's Session"}
            </Text>
          </Press>

          <Press
            testID="preview-trim-25-btn"
            depth={press.button}
            onPress={() => handleToggleTrim(25)}
            style={[
              styles.toolChip,
              {
                borderRadius: radii.pill,
                backgroundColor: trimTargetMin === 25 ? palette.ctaFill : palette.well,
                borderColor: trimTargetMin === 25 ? palette.ctaFill : palette.wellBorder,
                paddingHorizontal: spacing.sm,
              },
            ]}
          >
            <Text
              style={{
                color: trimTargetMin === 25 ? palette.ctaInk : palette.inkSecondary,
                fontFamily: fonts.monoMedium,
                fontSize: 12,
              }}
            >
              25 min
            </Text>
          </Press>

          <Press
            testID="preview-trim-35-btn"
            depth={press.button}
            onPress={() => handleToggleTrim(35)}
            style={[
              styles.toolChip,
              {
                borderRadius: radii.pill,
                backgroundColor: trimTargetMin === 35 ? palette.ctaFill : palette.well,
                borderColor: trimTargetMin === 35 ? palette.ctaFill : palette.wellBorder,
                paddingHorizontal: spacing.sm,
              },
            ]}
          >
            <Text
              style={{
                color: trimTargetMin === 35 ? palette.ctaInk : palette.inkSecondary,
                fontFamily: fonts.monoMedium,
                fontSize: 12,
              }}
            >
              35 min
            </Text>
          </Press>

          {hasChangesFromPlanned ? (
            <Press
              testID="preview-reset-btn"
              onPress={handleReset}
              style={[styles.toolChip, { borderColor: 'transparent', paddingHorizontal: spacing.xs }]}
            >
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.sansMedium, fontSize: 12 }}>
                Reset
              </Text>
            </Press>
          ) : null}
        </ScrollView>

        {balanceSummary ? (
          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: palette.well,
                borderColor: palette.sage,
                borderRadius: radii.md,
                padding: spacing.sm,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              {balanceSummary}
            </Text>
          </View>
        ) : null}

        {removedUndo ? (
          <View
            style={[
              styles.undoRow,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderRadius: radii.md,
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.xs,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              Removed {removedUndo.name}
            </Text>
            <Press onPress={handleUndoRemove} style={styles.undoLink}>
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                Undo
              </Text>
            </Press>
          </View>
        ) : null}

        {/* Uniform 2-Row Machined Exercise Cards */}
        {draftLifts.map((lift, idx) => {
          const def = getExerciseById(lift.exerciseId, customExercises);
          const prefill = resolveExercisePrefill({
            exerciseId: lift.exerciseId,
            workouts,
            baselines: exerciseBaselines,
            customExercises,
          });
          const prefillLabel =
            prefill?.weightKg !== null && prefill?.weightKg !== undefined
              ? formatLoadWithUnit(prefill.weightKg, unit)
              : null;

          return (
            <CardSurface
              key={lift.draftId}
              level="surface"
              radius={radii.md}
              padding={spacing.sm}
              borderColor={lift.changeKind ? palette.sage : undefined}
              style={{ gap: spacing.xs }}
            >
              <View style={styles.liftTopRow}>
                <View style={styles.reorderCol}>
                  <Press
                    accessibilityLabel={`Move ${def?.name ?? 'exercise'} up`}
                    disabled={idx === 0}
                    onPress={() => handleMove(idx, -1)}
                    style={[styles.miniBtn, { borderColor: palette.wellBorder, backgroundColor: palette.well, opacity: idx === 0 ? 0.35 : 1 }]}
                  >
                    <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoBold, fontSize: 12 }}>↑</Text>
                  </Press>
                  <Press
                    accessibilityLabel={`Move ${def?.name ?? 'exercise'} down`}
                    disabled={idx === draftLifts.length - 1}
                    onPress={() => handleMove(idx, 1)}
                    style={[styles.miniBtn, { borderColor: palette.wellBorder, backgroundColor: palette.well, opacity: idx === draftLifts.length - 1 ? 0.35 : 1 }]}
                  >
                    <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoBold, fontSize: 12 }}>↓</Text>
                  </Press>
                </View>

                <View style={styles.liftInfo}>
                  <Text
                    numberOfLines={2}
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.sansSemiBold,
                      fontSize: typeScale.rowTitle.fontSize,
                    }}
                  >
                    {def?.name ?? lift.exerciseId}
                  </Text>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                      marginTop: 2,
                    }}
                  >
                    {`${lift.repMin}–${lift.repMax} reps${prefillLabel ? `   ${prefillLabel}` : ''}`}
                  </Text>
                </View>

                <View style={styles.actionCluster}>
                  <Press
                    accessibilityLabel={`Swap ${def?.name ?? 'exercise'}`}
                    onPress={() => {
                      haptic.tick();
                      setSwapSearch('');
                      setSwapTargetIndex(swapTargetIndex === idx ? null : idx);
                    }}
                    style={[
                      styles.actionBtn,
                      {
                        borderColor: swapTargetIndex === idx ? palette.inkPrimary : palette.wellBorder,
                        backgroundColor: palette.well,
                        borderRadius: radii.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: 11.5 }}>Swap</Text>
                  </Press>
                  {draftLifts.length > 1 ? (
                    <Press
                      accessibilityLabel={`Remove ${def?.name ?? 'exercise'}`}
                      onPress={() => handleRemove(idx)}
                      style={[styles.actionBtn, { borderColor: palette.wellBorder, backgroundColor: palette.well, borderRadius: radii.sm }]}
                    >
                      <Text style={{ color: palette.danger, fontFamily: fonts.sansMedium, fontSize: 12 }}>×</Text>
                    </Press>
                  ) : null}
                </View>
              </View>

              <View style={styles.setsRow}>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                    textTransform: 'capitalize',
                  }}
                >
                  {def ? `${formatMuscleLabel(def.primaryMuscle)}   ${def.equipment}` : 'Working lift'}
                </Text>
                <View style={styles.stepperGroup}>
                  <Press
                    accessibilityLabel="Decrease sets"
                    disabled={lift.sets <= 1}
                    onPress={() => handleChangeSets(idx, -1)}
                    style={[styles.stepMini, { backgroundColor: palette.well, borderColor: palette.wellBorder, opacity: lift.sets <= 1 ? 0.35 : 1 }]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: 15 }}>−</Text>
                  </Press>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.monoBold,
                        fontSize: typeScale.monoMeta.fontSize,
                        minWidth: 52,
                        textAlign: 'center',
                      },
                    ]}
                  >
                    {`${lift.sets} ${lift.sets === 1 ? 'set' : 'sets'}`}
                  </Text>
                  <Press
                    accessibilityLabel="Increase sets"
                    disabled={lift.sets >= 8}
                    onPress={() => handleChangeSets(idx, 1)}
                    style={[styles.stepMini, { backgroundColor: palette.well, borderColor: palette.wellBorder, opacity: lift.sets >= 8 ? 0.35 : 1 }]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: 15 }}>+</Text>
                  </Press>
                </View>
              </View>

              {lift.rationale ? (
                <Text
                  style={{
                    color: palette.sage,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  {lift.rationale}
                </Text>
              ) : null}

              {/* Inline Top-3 Equivalent Swap Tray + Pinned Search */}
              {swapTargetIndex === idx ? (
                <View
                  style={[
                    styles.swapTray,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.sm,
                      padding: spacing.xs,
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
                    TOP EQUIVALENT SWAPS
                  </Text>
                  {swapOptions.length === 0 ? (
                    <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                      No direct gym match — search any exercise below.
                    </Text>
                  ) : (
                    swapOptions.map((opt) => (
                      <Press
                        key={opt.exerciseId}
                        onPress={() => {
                          haptic.medium();
                          setDraftLifts((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    exerciseId: opt.exerciseId,
                                    changeKind: 'swapped',
                                    rationale: opt.reasons.join(', '),
                                  }
                                : item
                            )
                          );
                          setSwapTargetIndex(null);
                          setSwapSearch('');
                        }}
                        style={[
                          styles.swapOptionRow,
                          {
                            backgroundColor: palette.surface,
                            borderColor: palette.hairline,
                            borderRadius: radii.sm,
                            padding: spacing.xs,
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                            {opt.name}
                          </Text>
                          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.sansRegular, fontSize: typeScale.monoMicro.fontSize }}>
                            {opt.reasons.join('   ')}
                          </Text>
                        </View>
                        {opt.convertedWeightKg !== null ? (
                          <Text style={[styles.tabnum, { color: palette.sage, fontFamily: fonts.monoBold, fontSize: typeScale.monoMicro.fontSize }]}>
                            {formatLoadWithUnit(opt.convertedWeightKg, unit)}
                          </Text>
                        ) : null}
                      </Press>
                    ))
                  )}
                  <TextInput
                    accessibilityLabel="Search catalog to swap exercise"
                    value={swapSearch}
                    onChangeText={setSwapSearch}
                    placeholder="Or search full catalog…"
                    placeholderTextColor={palette.inkTertiary}
                    style={[
                      styles.searchInput,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.hairline,
                        borderRadius: radii.sm,
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansRegular,
                      },
                    ]}
                  />
                  {swapSearchResults.map((ex) => (
                    <Press
                      key={ex.id}
                      onPress={() => {
                        haptic.medium();
                        setDraftLifts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  exerciseId: ex.id,
                                  changeKind: 'swapped',
                                  rationale: 'Swapped for today',
                                }
                              : item
                          )
                        );
                        setSwapTargetIndex(null);
                        setSwapSearch('');
                      }}
                      style={[styles.pickerRow, { borderBottomColor: palette.hairline }]}
                    >
                      <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                        {ex.name}
                      </Text>
                      <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                        {formatMuscleLabel(ex.primaryMuscle)}
                      </Text>
                    </Press>
                  ))}
                </View>
              ) : null}
            </CardSurface>
          );
        })}

        {/* Add Exercise Inline Picker */}
        <Press
          testID="preview-add-exercise-btn"
          onPress={() => {
            haptic.tick();
            setAddPickerOpen((prev) => !prev);
          }}
          style={[
            styles.addExerciseBtn,
            {
              minHeight: targets.min,
              borderColor: palette.hairlineStrong,
              borderRadius: radii.md,
            },
          ]}
        >
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
            {addPickerOpen ? 'Close Exercise Picker' : '+ Add Exercise'}
          </Text>
        </Press>

        {addPickerOpen ? (
          <View
            style={[
              styles.pickerBox,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.sm,
                gap: spacing.xs,
              },
            ]}
          >
            <TextInput
              accessibilityLabel="Search exercises to add"
              accessibilityHint="Filter exercises by name or muscle group"
              value={addSearch}
              onChangeText={setAddSearch}
              placeholder="Search exercise or muscle…"
              placeholderTextColor={palette.inkTertiary}
              style={[
                styles.searchInput,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderRadius: radii.sm,
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansRegular,
                },
              ]}
            />
            {addableExercises.map((ex) => (
              <Press
                key={ex.id}
                onPress={() => {
                  haptic.light();
                  setDraftLifts((prev) => [
                    ...prev,
                    {
                      draftId: `added_${ex.id}_${Date.now()}`,
                      exerciseId: ex.id,
                      sets: Math.max(2, ex.sets || 3),
                      repMin: 8,
                      repMax: 12,
                      restSec: ex.rest || 90,
                      cue: ex.cue,
                      increment: 2.5,
                      rationale: 'Added for today',
                      changeKind: 'added',
                    },
                  ]);
                  setAddPickerOpen(false);
                  setAddSearch('');
                }}
                style={[styles.pickerRow, { borderBottomColor: palette.hairline }]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                  {ex.name}
                </Text>
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize, textTransform: 'capitalize' }}>
                  {ex.primaryMuscle}
                </Text>
              </Press>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: 400,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  toolChip: {
    minHeight: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBox: {
    borderWidth: 1,
  },
  undoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 8,
  },
  undoLink: {
    minHeight: 36,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liftTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  reorderCol: {
    gap: 4,
  },
  miniBtn: {
    width: 30,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liftInfo: {
    flex: 1,
    minWidth: 0,
  },
  actionCluster: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    minHeight: 34,
    minWidth: 34,
    paddingHorizontal: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepMini: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapTray: {
    borderWidth: 1,
  },
  swapOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 8,
  },
  addExerciseBtn: {
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerBox: {
    borderWidth: 1,
  },
  searchInput: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
