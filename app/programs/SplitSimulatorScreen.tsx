import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { programStudio, splitSimulator } from '../../src/domain';
import { EXERCISE_CATALOG, getExerciseById, searchExercises } from '../../src/domain/exercises/catalog';
import { formatMuscleLabel, plural } from '../../src/domain/formatters';
import {
  addLiftToProgramDay,
  addProgramDay,
  createProgramFromPreset,
  deleteProgramDay,
  deriveProgramTargets,
  detectSplitPresetId,
  duplicateProgramDay,
  getLocalDateKey,
  removeLiftFromProgramDay,
  renameProgramDay,
  reorderLiftInProgramDay,
  toggleDayWeekday,
  updateLiftInProgramDay,
  WEEKDAY_LABELS,
  type SplitPresetId,
} from '../../src/domain/program';
import type { CanonicalMuscleId, ProgramDay, TrainingProgram } from '../../src/domain/types';
import {
  DragHandleIcon,
  EditorialSheet,
  EditorialSurface,
  MoreDotsIcon,
  ScreenHeader,
  SlidingTrackSelector,
  SplitRadarChart,
  TactileButton,
  useBottomOverlayHeight,
  useToast,
} from '../../src/kit';
import {
  ExpandableSection,
  LIST_LAYOUT_SPRING,
  MotionInput,
  Press,
  RollingNumber,
  StaggerSection,
  press,
  useScrollDepth,
} from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { PlanCalibrationSheet } from './PlanCalibrationSheet';

export interface SplitSimulatorScreenProps {
  readonly onBack: () => void;
}

const PRESET_OPTIONS: { readonly id: SplitPresetId; readonly label: string }[] = [
  { id: 'prime_hypertrophy_5d', label: '5-Day Prime Hypertrophy' },
  { id: 'fullbody_3d', label: 'Full Body 3-Day' },
  { id: 'upper_lower_4d', label: 'Upper / Lower 4-Day' },
  { id: 'ppl_6d', label: 'Push / Pull / Legs' },
  { id: 'phul_4d', label: 'PHUL 4-Day' },
];

const RADAR_SHORT_LABEL: Readonly<Record<string, string>> = {
  chest: 'Chest',
  lats: 'Lats',
  upper_back: 'Upper Back',
  shoulders: 'Shoulders',
  rear_delts: 'Rear Delts',
  biceps: 'Biceps',
  triceps: 'Triceps',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  core: 'Core',
};

const REP_RANGES: readonly { readonly min: number; readonly max: number; readonly label: string }[] = [
  { min: 5, max: 8, label: '5-8' },
  { min: 6, max: 10, label: '6-10' },
  { min: 8, max: 12, label: '8-12' },
  { min: 10, max: 15, label: '10-15' },
  { min: 12, max: 20, label: '12-20' },
];

/**
 * Interactive Split & Programs Studio (`AGENTS.md` §6):
 * - Presets (`5-Day Prime Hypertrophy`, `Full Body 3-Day`, `Upper / Lower 4-Day`, `Push / Pull / Legs`, `PHUL 4-Day`) + Templates.
 * - Full day & lift customization: editable split/day names, `+ New Day`, duplicate/delete day, weekday mapping,
 *   lift reorder (`↑/↓`), sets/reps/rest/effort editing, and live analysis ribbon (`Push : Pull`, active balance).
 * - Non-punitive `excludedMuscles` personalization: science rationale + `Add Exercise` or `Skip This Muscle`, plus 1-tap restore tray.
 * - Calibrated `Save Plan` reveal (`PlanCalibrationSheet` + Tier-3 `<Atlas>` burst).
 */
export function SplitSimulatorScreen({ onBack }: SplitSimulatorScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const scrollDepth = useScrollDepth({ baseSpotX: 0.34, baseSpotY: 0.3 });
  const bottomOverlayPadding = useBottomOverlayHeight();
  const { showToast } = useToast();
  const preset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);
  const toggleExcludedMuscle = useV3EnginesStore((s) => s.toggleExcludedMuscle);

  const addLiftScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const [draftProgram, setDraftProgram] = useState<TrainingProgram>(() =>
    profile?.program ?? createProgramFromPreset('prime_hypertrophy_5d', getLocalDateKey(Date.now()), customExercises)
  );
  const [savedSnapshotJson, setSavedSnapshotJson] = useState(() => JSON.stringify(draftProgram));
  const [selectedWeekdayKey, setSelectedWeekdayKey] = useState<string>('1');
  const [openLiftMenuIdx, setOpenLiftMenuIdx] = useState<number | null>(null);
  const [confirmDeleteDay, setConfirmDeleteDay] = useState(false);
  const [confirmLeaveUnsaved, setConfirmLeaveUnsaved] = useState(false);
  const [addLiftSheetOpen, setAddLiftSheetOpen] = useState(false);
  const [liftSearch, setLiftSearch] = useState('');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [calibrationOpen, setCalibrationOpen] = useState(false);

  const isDirty = useMemo(
    () => JSON.stringify(draftProgram) !== savedSnapshotJson,
    [draftProgram, savedSnapshotJson]
  );

  const simulation = useMemo(() => {
    const draftSplit = splitSimulator.draftFromProgram(draftProgram, customExercises);
    return splitSimulator.simulateSplit(draftSplit, {
      preset,
      customExercises,
      excludedMuscles,
    });
  }, [draftProgram, preset, customExercises, excludedMuscles]);

  const radarAxes = useMemo(
    () =>
      simulation.radar.map((axis) => ({
        label: RADAR_SHORT_LABEL[axis.muscle] ?? axis.muscle,
        score: axis.score,
        isLow: axis.status === 'missing' || axis.status === 'low',
      })),
    [simulation.radar]
  );

  const activePresetId = detectSplitPresetId(draftProgram);
  const activeSlot = draftProgram.weekSchedule[selectedWeekdayKey];
  const activeDayIndex = activeSlot?.dayId
    ? draftProgram.days.findIndex((d) => d.id === activeSlot.dayId)
    : -1;
  const activeDay: ProgramDay | null =
    activeSlot && !activeSlot.rest && activeDayIndex >= 0
      ? draftProgram.days[activeDayIndex] ?? null
      : null;

  const commitDraftProgram = (nextProg: TrainingProgram) => {
    setSaveBanner(null);
    setConfirmLeaveUnsaved(false);
    setConfirmDeleteDay(false);
    setDraftProgram({
      ...nextProg,
      targets: deriveProgramTargets(nextProg, customExercises),
    });
  };

  const handleLoadPreset = (presetId: SplitPresetId) => {
    haptics.lightTick();
    commitDraftProgram(
      createProgramFromPreset(presetId, getLocalDateKey(Date.now()), customExercises)
    );
  };

  const handleApplyCommunityTemplate = (templateId: string) => {
    const built = programStudio.createProgramFromTemplate(
      templateId,
      getLocalDateKey(Date.now()),
      customExercises
    );
    if (!built) return;
    haptics.confirm();
    commitDraftProgram(built);
  };

  const handleToggleDayRest = () => {
    haptics.lightTick();
    if (activeDay) {
      commitDraftProgram({
        ...draftProgram,
        weekSchedule: {
          ...draftProgram.weekSchedule,
          [selectedWeekdayKey]: { rest: true },
        },
      });
      return;
    }
    const existingFirstDay = draftProgram.days[0];
    if (existingFirstDay) {
      commitDraftProgram({
        ...draftProgram,
        weekSchedule: {
          ...draftProgram.weekSchedule,
          [selectedWeekdayKey]: { dayId: existingFirstDay.id },
        },
      });
      return;
    }
    const created = addProgramDay(draftProgram, `Day ${selectedWeekdayKey}`, customExercises);
    commitDraftProgram(toggleDayWeekday(created.program, created.newDayId, selectedWeekdayKey, customExercises));
  };

  const handleAddNewDay = () => {
    haptics.confirm();
    const created = addProgramDay(draftProgram, undefined, customExercises);
    commitDraftProgram(toggleDayWeekday(created.program, created.newDayId, selectedWeekdayKey, customExercises));
  };

  const handleDuplicateDay = () => {
    if (!activeDay) return;
    haptics.confirm();
    const dup = duplicateProgramDay(draftProgram, activeDay.id, customExercises);
    if (dup) commitDraftProgram(dup.program);
  };

  const handleDeleteDay = () => {
    if (!activeDay || draftProgram.days.length <= 1) return;
    if (!confirmDeleteDay) {
      haptics.warning();
      setConfirmDeleteDay(true);
      return;
    }
    const prevSnapshot = draftProgram;
    const removedTitle = activeDay.title;
    haptics.destructiveConfirm();
    setConfirmDeleteDay(false);
    commitDraftProgram(deleteProgramDay(draftProgram, activeDay.id, customExercises));
    showToast({
      message: `Removed "${removedTitle}"`,
      actionLabel: 'Undo',
      tone: 'danger',
      onAction: () => {
        commitDraftProgram(prevSnapshot);
      },
    });
  };

  const handleRenameDay = (title: string) => {
    if (!activeDay) return;
    commitDraftProgram(renameProgramDay(draftProgram, activeDay.id, title));
  };

  const handleAssignExistingDay = (dayId: string) => {
    haptics.lightTick();
    commitDraftProgram(toggleDayWeekday(draftProgram, dayId, selectedWeekdayKey, customExercises));
  };

  const handleAdjustLift = (
    liftIdx: number,
    patch: { sets?: number; repMin?: number; repMax?: number; restSec?: number; targetRir?: number | null }
  ) => {
    if (!activeDay) return;
    haptics.lightTick();
    commitDraftProgram(updateLiftInProgramDay(draftProgram, activeDay.id, liftIdx, patch, customExercises));
  };

  const handleMoveLift = (liftIdx: number, direction: -1 | 1) => {
    if (!activeDay) return;
    haptics.lightTick();
    commitDraftProgram(reorderLiftInProgramDay(draftProgram, activeDay.id, liftIdx, direction));
    const targetIdx = liftIdx + direction;
    if (targetIdx >= 0 && targetIdx < activeDay.lifts.length) {
      setOpenLiftMenuIdx(targetIdx);
    }
  };

  const handleRemoveLift = (liftIdx: number) => {
    if (!activeDay) return;
    const prevSnapshot = draftProgram;
    const liftItem = activeDay.lifts[liftIdx];
    const liftName = liftItem
      ? getExerciseById(liftItem.exerciseId, customExercises)?.name ?? liftItem.exerciseId
      : 'Exercise';
    haptics.lightTick();
    setOpenLiftMenuIdx(null);
    commitDraftProgram(removeLiftFromProgramDay(draftProgram, activeDay.id, liftIdx, customExercises));
    showToast({
      message: `Removed ${liftName}`,
      actionLabel: 'Undo',
      tone: 'neutral',
      onAction: () => {
        commitDraftProgram(prevSnapshot);
      },
    });
  };

  const handleCycleReps = (liftIdx: number, curMin: number, curMax: number) => {
    const idx = REP_RANGES.findIndex((r) => r.min === curMin && r.max === curMax);
    const next = REP_RANGES[(idx + 1) % REP_RANGES.length]!;
    handleAdjustLift(liftIdx, { repMin: next.min, repMax: next.max });
  };

  const handleAddLiftToActiveDay = (exerciseId: string) => {
    let targetProgram = draftProgram;
    let targetDayId = activeDay?.id ?? null;

    if (!targetDayId) {
      if (targetProgram.days[0]) {
        targetDayId = targetProgram.days[0].id;
        targetProgram = toggleDayWeekday(targetProgram, targetDayId, selectedWeekdayKey, customExercises);
      } else {
        const created = addProgramDay(targetProgram, 'Day 1', customExercises);
        targetDayId = created.newDayId;
        targetProgram = toggleDayWeekday(created.program, targetDayId, selectedWeekdayKey, customExercises);
      }
    }

    haptics.confirm();
    commitDraftProgram(addLiftToProgramDay(targetProgram, targetDayId, exerciseId, customExercises));
  };

  const addMissingSuggestions = useMemo(
    () => simulation.suggestions.filter((s) => s.kind === 'add_volume' && s.exerciseIds.length > 0),
    [simulation.suggestions]
  );

  const handleAddSuggestionForMuscle = (exerciseId: string) => {
    const targetDay = activeDay ?? draftProgram.days[0];
    if (!targetDay) {
      handleAddLiftToActiveDay(exerciseId);
      return;
    }
    haptics.confirm();
    commitDraftProgram(addLiftToProgramDay(draftProgram, targetDay.id, exerciseId, customExercises));
  };

  const handleSkipMuscle = async (muscle: CanonicalMuscleId) => {
    haptics.lightTick();
    await toggleExcludedMuscle(muscle);
  };

  const handleAddMissing = () => {
    if (addMissingSuggestions.length === 0) return;
    let nextProg = draftProgram;
    const targetDay = activeDay ?? nextProg.days[0];
    if (!targetDay) return;

    const existingIds = new Set(targetDay.lifts.map((l) => l.exerciseId));
    let addedAny = false;
    for (const s of addMissingSuggestions.slice(0, 2)) {
      const exId = s.exerciseIds.find((id) => !existingIds.has(id)) ?? s.exerciseIds[0];
      if (!exId || existingIds.has(exId)) continue;
      existingIds.add(exId);
      nextProg = addLiftToProgramDay(nextProg, targetDay.id, exId, customExercises);
      addedAny = true;
    }
    if (!addedAny) return;
    haptics.confirm();
    commitDraftProgram(nextProg);
  };

  const handleSaveProgram = async () => {
    if (!isDirty) return;
    await updateProgram(draftProgram);
    setSavedSnapshotJson(JSON.stringify(draftProgram));
    haptics.confirm();
    setSaveBanner('Weekly plan saved and calibrated.');
    showToast({
      message: 'Weekly plan saved and calibrated',
      tone: 'success',
    });
    setCalibrationOpen(true);
  };

  const handleRequestBack = () => {
    if (isDirty && !confirmLeaveUnsaved) {
      haptics.warning();
      setConfirmLeaveUnsaved(true);
      return;
    }
    haptics.lightTick();
    onBack();
  };

  const catalogMatches = useMemo(() => {
    const q = liftSearch.trim();
    if (!q) return [...EXERCISE_CATALOG, ...customExercises].slice(0, 14);
    return searchExercises(q, '', customExercises).slice(0, 16);
  }, [liftSearch, customExercises]);

  const layoutAnim = reducedMotion ? undefined : LIST_LAYOUT_SPRING;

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
          title="Split Balance"
          subtitle={`${plural(simulation.trainingDays, 'training day')}   ${Math.round(simulation.totalWeeklySets)} planned weekly sets`}
          backLabel="Programs"
          backTestID="split-back-btn"
          onBack={handleRequestBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
          rightActions={
            <Press
              testID="split-save-btn"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Save and calibrate weekly plan"
              accessibilityState={{ disabled: !isDirty }}
              disabled={!isDirty}
              onPress={() => void handleSaveProgram()}
              style={[
                styles.savePill,
                {
                  minHeight: targets.min,
                  backgroundColor: isDirty ? palette.ctaFill : palette.well,
                  borderColor: isDirty ? 'transparent' : palette.wellBorder,
                  borderWidth: isDirty ? 0 : 1,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.md,
                  opacity: isDirty ? 1 : 0.6,
                },
              ]}
            >
              <Text
                style={{
                  color: isDirty ? palette.ctaInk : palette.inkTertiary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                {isDirty ? 'Save Plan' : 'Saved'}
              </Text>
            </Press>
          }
        />

        <ExpandableSection expanded={confirmLeaveUnsaved}>
          <View
            testID="split-unsaved-banner"
            style={[
              styles.card,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.danger,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <Text style={{ color: palette.danger, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
              You have unsaved changes to your plan.
            </Text>
            <View style={[styles.twoUp, { gap: spacing.sm }]}>
              <TactileButton
                testID="split-keep-editing-btn"
                label="Keep Editing"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => setConfirmLeaveUnsaved(false)}
              />
              <TactileButton
                testID="split-discard-leave-btn"
                label="Discard & Leave"
                variant="danger"
                style={{ flex: 1 }}
                onPress={onBack}
              />
            </View>
          </View>
        </ExpandableSection>

        <StaggerSection index={0} style={{ gap: spacing.xs }}>
          <MotionInput
            testID="split-name-input"
            accessibilityLabel="Weekly plan name"
            accessibilityHint="Rename your custom or active workout split"
            value={draftProgram.name}
            onChangeText={(name) => commitDraftProgram({ ...draftProgram, name })}
            placeholder="Custom Split Name"
            inputStyle={{ fontFamily: fonts.sansSemiBold }}
          />
        </StaggerSection>

        {/* Live Analysis Ribbon */}
        <StaggerSection
          index={1}
          testID="split-analysis-ribbon"
          style={[
            styles.ribbon,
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
          <View style={styles.ribbonStat}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              PUSH : PULL
            </Text>
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {simulation.pushPullRatio === null ? 'Balanced' : `${Math.round(simulation.pushPullRatio * 100) / 100} : 1`}
            </Text>
          </View>
          <View style={styles.ribbonStat}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              ACTIVE BALANCE
            </Text>
            <Text style={[styles.tabnum, { color: palette.sage, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {`${simulation.activeBalancedCount} / ${simulation.activeTotalCount}`}
            </Text>
          </View>
          <View style={styles.ribbonStat}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              WEEKLY SETS
            </Text>
            <RollingNumber
              value={String(Math.round(simulation.totalWeeklySets))}
              numeric={Math.round(simulation.totalWeeklySets)}
              lineHeight={typeScale.rowTitle.lineHeight}
              textStyle={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}
            />
          </View>
        </StaggerSection>

        {saveBanner ? (
          <Text
            testID="split-save-banner"
            style={{
              color: palette.sage,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMeta.fontSize,
            }}
          >
            {saveBanner}
          </Text>
        ) : null}

        {/* 12-Axis Morphing Split Radar */}
        <SplitRadarChart
          axes={radarAxes}
          accessibilitySummary={`${simulation.trainingDays} training days, ${simulation.neglected.length} under-target muscles`}
        />

        {/* Science-Backed Suggestions + Non-Punitive Skip Controls */}
        {addMissingSuggestions.length > 0 ? (
          <StaggerSection
            index={2}
            layoutSpring
            testID="split-gaps-card"
            style={[
              styles.card,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.accentBorder,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
                padding: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={styles.gapHead}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  WEEKLY BALANCE ANALYSIS
                </Text>
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                    marginTop: 2,
                  }}
                >
                  {addMissingSuggestions
                    .slice(0, 3)
                    .map((s) => `${formatMuscleLabel(s.muscle)} (needs +${s.setsDelta} sets)`)
                    .join('   ')}
                </Text>
              </View>
              <TactileButton
                testID="split-add-missing-btn"
                label="Add missing"
                variant="primary"
                onPress={handleAddMissing}
              />
            </View>

            {addMissingSuggestions.slice(0, 3).map((s) => {
              const firstPickId = s.exerciseIds[0];
              const pickDef = firstPickId ? getExerciseById(firstPickId, customExercises) : null;
              return (
                <View
                  key={s.muscle}
                  style={[
                    styles.suggestionRow,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.md,
                      padding: spacing.sm,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                    {formatMuscleLabel(s.muscle)}
                  </Text>
                  <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                    {s.rationale ?? `Add ${s.setsDelta} weekly sets for steady balanced development.`}
                  </Text>
                  <View style={[styles.twoUp, { gap: spacing.xs, marginTop: spacing.xxs }]}>
                    {pickDef ? (
                      <Press
                        testID={`split-suggest-add-${s.muscle}`}
                        haptics={false}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${pickDef.name} for ${formatMuscleLabel(s.muscle)}`}
                        onPress={() => handleAddSuggestionForMuscle(pickDef.id)}
                        style={[
                          styles.suggestionActionBtn,
                          {
                            minHeight: targets.min,
                            backgroundColor: palette.surface,
                            borderColor: palette.accentBorder,
                            borderRadius: radii.md,
                            paddingHorizontal: spacing.sm,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.accent, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                          {`+ Add ${pickDef.name}`}
                        </Text>
                      </Press>
                    ) : null}
                    <Press
                      testID={`split-suggest-skip-${s.muscle}`}
                      haptics={false}
                      accessibilityRole="button"
                      accessibilityLabel={`Skip ${formatMuscleLabel(s.muscle)} from this split without penalty`}
                      onPress={() => void handleSkipMuscle(s.muscle)}
                      style={[
                        styles.suggestionActionBtn,
                        {
                          minHeight: targets.min,
                          backgroundColor: palette.surface,
                          borderColor: palette.hairlineStrong,
                          borderRadius: radii.md,
                          paddingHorizontal: spacing.sm,
                        },
                      ]}
                    >
                      <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                        Skip Muscle
                      </Text>
                    </Press>
                  </View>
                </View>
              );
            })}
          </StaggerSection>
        ) : (
          <Text
            style={{
              color: palette.sage,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMeta.fontSize,
            }}
          >
            {excludedMuscles.length > 0
              ? 'All active muscles meet your weekly baseline targets.'
              : 'Every major muscle meets your weekly baseline sets.'}
          </Text>
        )}

        {/* Quiet 1-Tap Restore Tray for Intentionally Skipped Muscles */}
        {excludedMuscles.length > 0 ? (
          <View
            testID="split-skipped-tray"
            style={[
              styles.card,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.md,
                gap: spacing.xs,
              },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              INTENTIONALLY SKIPPED (TAP TO RESTORE)
            </Text>
            <View style={[styles.skippedWrap, { gap: spacing.xs }]}>
              {excludedMuscles.map((muscle) => (
                <Press
                  key={muscle}
                  testID={`split-restore-muscle-${muscle}`}
                  haptics={false}
                  accessibilityRole="button"
                  accessibilityLabel={`Restore ${formatMuscleLabel(muscle)} to split tracking`}
                  onPress={() => void handleSkipMuscle(muscle)}
                  style={[
                    styles.presetChip,
                    {
                      minHeight: targets.min,
                      backgroundColor: palette.surface,
                      borderColor: palette.hairlineStrong,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.md,
                    },
                  ]}
                >
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                    {`Restore ${formatMuscleLabel(muscle)}`}
                  </Text>
                </Press>
              ))}
            </View>
          </View>
        ) : null}

        {/* Preset Switcher with Edge Fade + Snap (`B4`) */}
        <View style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            SPLIT PRESETS
          </Text>
          <View style={styles.chipScrollWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToAlignment="start"
              decelerationRate="fast"
              contentContainerStyle={{ paddingEnd: spacing.xxl }}
            >
              <View style={[styles.presetRow, { gap: spacing.xs }]}>
                {PRESET_OPTIONS.map((opt) => {
                  const active = activePresetId === opt.id || draftProgram.name === opt.label;
                  return (
                    <Press
                      key={opt.id}
                      testID={`split-preset-${opt.id}`}
                      haptics={false}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => handleLoadPreset(opt.id)}
                      style={[
                        styles.presetChip,
                        {
                          minHeight: targets.min,
                          backgroundColor: active ? palette.ctaFill : palette.well,
                          borderColor: active ? palette.accentBorder : palette.wellBorder,
                          borderRadius: radii.pill,
                          paddingHorizontal: spacing.md,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.ctaInk : palette.inkPrimary,
                          fontFamily: fonts.sansMedium,
                          fontSize: typeScale.meta.fontSize,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Press>
                  );
                })}
              </View>
            </ScrollView>
            <View pointerEvents="none" style={styles.chipEdgeFade}>
              <Svg width={28} height={48} viewBox="0 0 28 48">
                <Defs>
                  <LinearGradient id="presetFade" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor={palette.ground} stopOpacity="0" />
                    <Stop offset="1" stopColor={palette.ground} stopOpacity="0.96" />
                  </LinearGradient>
                </Defs>
                <Rect x={0} y={0} width={28} height={48} fill="url(#presetFade)" />
              </Svg>
            </View>
          </View>
        </View>

        {/* Mon-Sun Editable Schedule */}
        <View style={{ gap: spacing.sm }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            WEEKLY SCHEDULE &amp; CUSTOMIZATION
          </Text>
          <SlidingTrackSelector
            testID="split-weekday-track"
            selectedValue={selectedWeekdayKey}
            onChange={(val) => setSelectedWeekdayKey(val)}
            options={WEEKDAY_LABELS.map((wd) => ({
              value: String(wd.day),
              label: wd.short,
              testID: `split-day-${wd.day}`,
            }))}
          />

          <Animated.View
            layout={layoutAnim}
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
            <View style={styles.dayHead}>
              <View style={{ flex: 1 }}>
                {activeDay ? (
                  <MotionInput
                    testID="split-day-title-input"
                    accessibilityLabel="Workout day title"
                    accessibilityHint="Rename the selected workout day"
                    value={activeDay.title}
                    onChangeText={handleRenameDay}
                    inputStyle={{
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.rowTitle.fontSize,
                      minHeight: 44,
                      paddingVertical: 6,
                    }}
                  />
                ) : (
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.rowTitle.fontSize,
                    }}
                  >
                    Rest &amp; Recovery Day
                  </Text>
                )}
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                    marginTop: 2,
                  }}
                >
                  {activeDay ? plural(activeDay.lifts.length, 'planned exercise') : 'Scheduled rest day'}
                </Text>
              </View>

              <Press
                testID="split-toggle-rest-btn"
                haptics={false}
                accessibilityRole="button"
                accessibilityLabel={activeDay ? 'Mark day as rest day' : 'Assign training day'}
                onPress={handleToggleDayRest}
                style={[
                  styles.restBtn,
                  {
                    minHeight: targets.min,
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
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
                  {activeDay ? 'Set Rest Day' : 'Make Workout Day'}
                </Text>
              </Press>
            </View>

            {/* Day Management Row with Edge Fade + Snap (`B4`) */}
            <View style={styles.chipScrollWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                snapToAlignment="start"
                decelerationRate="fast"
                contentContainerStyle={{ paddingEnd: spacing.xxl }}
              >
                <View style={[styles.presetRow, { gap: spacing.xs }]}>
                  {draftProgram.days.map((d) => {
                    const assignedHere = activeDay?.id === d.id;
                    return (
                      <Press
                        key={d.id}
                        testID={`split-assign-day-${d.id}`}
                        haptics={false}
                        accessibilityRole="button"
                        accessibilityState={{ selected: assignedHere }}
                        onPress={() => handleAssignExistingDay(d.id)}
                        style={[
                          styles.presetChip,
                          {
                            minHeight: targets.min,
                            backgroundColor: assignedHere ? palette.surfaceElevated : palette.well,
                            borderColor: assignedHere ? palette.accentBorder : palette.wellBorder,
                            borderRadius: radii.pill,
                            paddingHorizontal: spacing.md,
                          },
                        ]}
                      >
                        <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                          {d.title}
                        </Text>
                      </Press>
                    );
                  })}
                  <Press
                    testID="split-new-day-btn"
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityLabel="Add new custom training day"
                    onPress={handleAddNewDay}
                    style={[
                      styles.presetChip,
                      {
                        minHeight: targets.min,
                        backgroundColor: palette.well,
                        borderColor: palette.accentBorder,
                        borderRadius: radii.pill,
                        paddingHorizontal: spacing.md,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.accent, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                      + New Day
                    </Text>
                  </Press>
                </View>
              </ScrollView>
              <View pointerEvents="none" style={styles.chipEdgeFade}>
                <Svg width={28} height={48} viewBox="0 0 28 48">
                  <Defs>
                    <LinearGradient id="dayChipFade" x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor={palette.surface} stopOpacity="0" />
                      <Stop offset="1" stopColor={palette.surface} stopOpacity="0.96" />
                    </LinearGradient>
                  </Defs>
                  <Rect x={0} y={0} width={28} height={48} fill="url(#dayChipFade)" />
                </Svg>
              </View>
            </View>

            {activeDay ? (
              <View style={{ gap: spacing.xs }}>
                <View style={[styles.twoUp, { gap: spacing.xs }]}>
                  <Press
                    testID="split-dup-day-btn"
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityLabel="Duplicate selected workout day"
                    onPress={handleDuplicateDay}
                    style={[
                      styles.dayToolBtn,
                      { minHeight: targets.min, backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      Duplicate Workout
                    </Text>
                  </Press>
                </View>

                {activeDay.lifts.map((lift, lIdx) => {
                  const cat = getExerciseById(lift.exerciseId, customExercises);
                  const liftDisplayName = cat?.name ?? lift.exerciseId;
                  const menuOpen = openLiftMenuIdx === lIdx;
                  return (
                    <Animated.View
                      key={`${lift.exerciseId}-${lIdx}`}
                      layout={layoutAnim}
                      style={[
                        styles.liftEditCard,
                        {
                          backgroundColor: palette.well,
                          borderColor: menuOpen ? palette.accentBorder : palette.wellBorder,
                          borderRadius: radii.md,
                          padding: spacing.sm,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      <View style={styles.liftTopRow}>
                        <Press
                          testID={`split-lift-drag-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Reorder ${liftDisplayName}`}
                          onPress={() => {
                            haptics.lightTick();
                            setOpenLiftMenuIdx((curr) => (curr === lIdx ? null : lIdx));
                          }}
                          style={[styles.stepMini, { minWidth: 36, backgroundColor: 'transparent', borderColor: 'transparent' }]}
                        >
                          <DragHandleIcon size={16} color={palette.inkTertiary} />
                        </Press>
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={2}
                            style={{
                              color: palette.inkPrimary,
                              fontFamily: fonts.sansSemiBold,
                              fontSize: typeScale.meta.fontSize,
                            }}
                          >
                            {liftDisplayName}
                          </Text>
                          <Text
                            style={[
                              styles.tabnum,
                              {
                                color: palette.inkSecondary,
                                fontFamily: fonts.monoRegular,
                                fontSize: typeScale.monoMicro.fontSize,
                              },
                            ]}
                          >
                            {`${plural(lift.sets, 'set')} × ${lift.repMin}–${lift.repMax}   ${lift.restSec}s rest   ${lift.targetRir ?? 2} reps left`}
                          </Text>
                        </View>
                        <Press
                          testID={`split-lift-more-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Options for ${liftDisplayName}`}
                          onPress={() => {
                            haptics.lightTick();
                            setOpenLiftMenuIdx((curr) => (curr === lIdx ? null : lIdx));
                          }}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <MoreDotsIcon size={16} color={palette.inkPrimary} />
                        </Press>
                      </View>

                      <ExpandableSection expanded={menuOpen}>
                        <View
                          testID={`split-lift-menu-${lIdx}`}
                          style={[
                            styles.liftControlsRow,
                            {
                              gap: spacing.xs,
                              paddingTop: spacing.xxs,
                              borderTopWidth: 1,
                              borderTopColor: palette.hairline,
                            },
                          ]}
                        >
                          <Press
                            testID={`split-lift-up-${lIdx}`}
                            haptics={false}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${liftDisplayName} earlier`}
                            disabled={lIdx === 0}
                            onPress={() => handleMoveLift(lIdx, -1)}
                            style={[
                              styles.stepWide,
                              { backgroundColor: palette.surface, borderColor: palette.hairline, opacity: lIdx === 0 ? 0.4 : 1 },
                            ]}
                          >
                            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.monoMicro.fontSize }}>
                              ↑ Move up
                            </Text>
                          </Press>
                          <Press
                            testID={`split-lift-down-${lIdx}`}
                            haptics={false}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${liftDisplayName} later`}
                            disabled={lIdx === activeDay.lifts.length - 1}
                            onPress={() => handleMoveLift(lIdx, 1)}
                            style={[
                              styles.stepWide,
                              {
                                backgroundColor: palette.surface,
                                borderColor: palette.hairline,
                                opacity: lIdx === activeDay.lifts.length - 1 ? 0.4 : 1,
                              },
                            ]}
                          >
                            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.monoMicro.fontSize }}>
                              ↓ Move down
                            </Text>
                          </Press>
                          <Press
                            testID={`split-lift-remove-${lIdx}`}
                            haptics={false}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${liftDisplayName}`}
                            onPress={() => handleRemoveLift(lIdx)}
                            style={[styles.stepWide, { backgroundColor: palette.dangerSoft, borderColor: palette.danger }]}
                          >
                            <Text style={{ color: palette.danger, fontFamily: fonts.sansSemiBold, fontSize: typeScale.monoMicro.fontSize }}>
                              Remove
                            </Text>
                          </Press>
                        </View>
                      </ExpandableSection>

                      <View style={[styles.liftControlsRow, { gap: spacing.xs }]}>
                        <Press
                          testID={`split-lift-minus-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease sets for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleAdjustLift(lIdx, { sets: Math.max(1, lift.sets - 1) })}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>− Set</Text>
                        </Press>
                        <Press
                          testID={`split-lift-plus-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase sets for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleAdjustLift(lIdx, { sets: Math.min(8, lift.sets + 1) })}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>+ Set</Text>
                        </Press>
                        <Press
                          testID={`split-lift-reps-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Cycle target rep range for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleCycleReps(lIdx, lift.repMin, lift.repMax)}
                          style={[styles.stepWide, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                            {`${lift.repMin}–${lift.repMax} reps`}
                          </Text>
                        </Press>
                        <Press
                          testID={`split-lift-rest-${lIdx}`}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Adjust rest timer for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() =>
                            handleAdjustLift(lIdx, {
                              restSec: lift.restSec >= 210 ? 60 : lift.restSec + 30,
                            })
                          }
                          style={[styles.stepWide, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                            {`${lift.restSec}s`}
                          </Text>
                        </Press>
                      </View>
                    </Animated.View>
                  );
                })}

                <TactileButton
                  testID="split-add-lift-btn"
                  label="+ Add Exercise to Workout"
                  variant="secondary"
                  onPress={() => setAddLiftSheetOpen(true)}
                />

                {draftProgram.days.length > 1 ? (
                  <View
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: palette.hairline,
                      marginTop: spacing.md,
                      paddingTop: spacing.md,
                    }}
                  >
                    <TactileButton
                      testID="split-delete-day-btn"
                      label={confirmDeleteDay ? `Tap again to remove "${activeDay.title}"` : 'Remove Workout Day'}
                      variant="danger"
                      onPress={handleDeleteDay}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        </View>

        {/* Saved Community & Proven Routines */}
        <View style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            PROVEN TEMPLATES
          </Text>
          {programStudio.PROGRAM_TEMPLATES.map((tpl) => (
            <Press
              key={tpl.id}
              testID={`split-template-${tpl.id}`}
              depth={press.card}
              tilt={press.tiltCard}
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel={`Load ${tpl.name}`}
              onPress={() => handleApplyCommunityTemplate(tpl.id)}
              style={[
                styles.card,
                {
                  minHeight: targets.min,
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderTopColor: palette.bevelTop,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: 2,
                },
              ]}
            >
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                {tpl.name}
              </Text>
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                {tpl.credit}
              </Text>
            </Press>
          ))}
        </View>
      </ScrollView>

      <EditorialSheet
        sheetId="split-add-lift-sheet"
        visible={addLiftSheetOpen}
        onDismiss={() => setAddLiftSheetOpen(false)}
        detents={[0.75]}
        scrollableRef={addLiftScrollRef}
        scrollableOptions={{ scrollingExpandsSheet: false }}
        testID="split-add-lift-sheet"
      >
        <View style={{ gap: spacing.sm }}>
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: typeScale.sheetTitle.fontSize }}>
            Add Exercise
          </Text>
          <MotionInput
            testID="split-lift-search-input"
            accessibilityLabel="Search exercises to add to split day"
            accessibilityHint="Type an exercise or muscle name"
            placeholder="Search 90+ exercises…"
            value={liftSearch}
            onChangeText={setLiftSearch}
          />
          <ScrollView
            ref={addLiftScrollRef}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{ maxHeight: 340 }}
          >
            <View style={{ gap: spacing.xs }}>
              {catalogMatches.map((ex) => (
                <Press
                  key={ex.id}
                  testID={`split-pick-lift-${ex.id}`}
                  haptics={false}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${ex.name}`}
                  onPress={() => {
                    handleAddLiftToActiveDay(ex.id);
                    setAddLiftSheetOpen(false);
                    setLiftSearch('');
                  }}
                  style={[
                    styles.card,
                    {
                      minHeight: targets.min,
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.md,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs,
                    },
                  ]}
                >
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                    {ex.name}
                  </Text>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    {formatMuscleLabel(ex.primaryMuscle)}
                  </Text>
                </Press>
              ))}
            </View>
          </ScrollView>
        </View>
      </EditorialSheet>

      <PlanCalibrationSheet
        visible={calibrationOpen}
        planName={draftProgram.name}
        trainingDays={simulation.trainingDays}
        totalWeeklySets={simulation.totalWeeklySets}
        pushPullRatio={simulation.pushPullRatio}
        activeBalancedCount={simulation.activeBalancedCount}
        activeTotalCount={simulation.activeTotalCount}
        skippedMusclesCount={excludedMuscles.length}
        onDismiss={() => setCalibrationOpen(false)}
      />
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    justifyContent: 'center',
  },
  savePill: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  planNameInput: {
    borderWidth: 1,
    minHeight: 46,
  },
  ribbon: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  ribbonStat: {
    gap: 2,
  },
  card: {
    borderWidth: 1,
  },
  gapHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  suggestionRow: {
    borderWidth: 1,
  },
  suggestionActionBtn: {
    flex: 1,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skippedWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chipScrollWrap: {
    position: 'relative',
  },
  chipEdgeFade: {
    position: 'absolute',
    end: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  presetChip: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayTitleInput: {
    borderWidth: 1,
    minHeight: 44,
  },
  restBtn: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayToolBtn: {
    flex: 1,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  liftEditCard: {
    borderWidth: 1,
  },
  liftTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liftControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  stepMini: {
    minWidth: 48,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepWide: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    borderWidth: 1,
    minHeight: 46,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
