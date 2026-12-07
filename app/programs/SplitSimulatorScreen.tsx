import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { programStudio, splitSimulator } from '../../src/domain';
import { EXERCISE_CATALOG, getExerciseById, searchExercises } from '../../src/domain/exercises/catalog';
import { formatMuscleLabel } from '../../src/domain/formatters';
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
  EditorialSheet,
  EditorialSurface,
  SlidingTrackSelector,
  SplitRadarChart,
  TactileButton,
} from '../../src/kit';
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
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const preset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);
  const toggleExcludedMuscle = useV3EnginesStore((s) => s.toggleExcludedMuscle);

  const addLiftScrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const [draftProgram, setDraftProgram] = useState<TrainingProgram>(() =>
    profile?.program ?? createProgramFromPreset('prime_hypertrophy_5d', getLocalDateKey(Date.now()), customExercises)
  );
  const [selectedWeekdayKey, setSelectedWeekdayKey] = useState<string>('1');
  const [addLiftSheetOpen, setAddLiftSheetOpen] = useState(false);
  const [liftSearch, setLiftSearch] = useState('');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [calibrationOpen, setCalibrationOpen] = useState(false);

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
    haptics.lightTick();
    commitDraftProgram(deleteProgramDay(draftProgram, activeDay.id, customExercises));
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
  };

  const handleRemoveLift = (liftIdx: number) => {
    if (!activeDay) return;
    haptics.lightTick();
    commitDraftProgram(removeLiftFromProgramDay(draftProgram, activeDay.id, liftIdx, customExercises));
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
    await updateProgram(draftProgram);
    haptics.confirm();
    setSaveBanner('Weekly plan saved and calibrated.');
    setCalibrationOpen(true);
  };

  const catalogMatches = useMemo(() => {
    const q = liftSearch.trim();
    if (!q) return [...EXERCISE_CATALOG, ...customExercises].slice(0, 14);
    return searchExercises(q, '', customExercises).slice(0, 16);
  }, [liftSearch, customExercises]);

  const cardEnter = (idx: number) =>
    reducedMotion
      ? undefined
      : FadeInDown.delay(idx * 45)
          .duration(motion.durationMs.normal)
          .easing(Easing.out(Easing.cubic));

  const layoutAnim = reducedMotion ? undefined : LinearTransition.springify().damping(22).stiffness(280);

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
        {/* Header */}
        <View style={styles.topRow}>
          <Pressable
            testID="split-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Back to Programs"
            onPress={() => {
              haptics.lightTick();
              onBack();
            }}
            style={[styles.backBtn, { minHeight: targets.min }]}
          >
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
              ‹ Programs
            </Text>
          </Pressable>

          <Pressable
            testID="split-save-btn"
            accessibilityRole="button"
            accessibilityLabel="Save and calibrate weekly plan"
            onPress={() => void handleSaveProgram()}
            style={[
              styles.savePill,
              {
                minHeight: targets.min,
                backgroundColor: palette.ctaFill,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text style={{ color: palette.ctaInk, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
              Save Plan
            </Text>
          </Pressable>
        </View>

        <Animated.View entering={cardEnter(0)} style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            Split Balance
          </Text>
          <TextInput
            testID="split-name-input"
            accessibilityLabel="Weekly plan name"
            accessibilityHint="Rename your custom or active workout split"
            value={draftProgram.name}
            onChangeText={(name) => commitDraftProgram({ ...draftProgram, name })}
            placeholder="Custom Split Name"
            placeholderTextColor={palette.inkTertiary}
            style={[
              styles.planNameInput,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            {`${simulation.trainingDays} training days  /  ${Math.round(simulation.totalWeeklySets)} planned weekly sets`}
          </Text>
        </Animated.View>

        {/* Live Analysis Ribbon */}
        <Animated.View
          entering={cardEnter(1)}
          testID="split-analysis-ribbon"
          style={[
            styles.ribbon,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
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
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
              {Math.round(simulation.totalWeeklySets)}
            </Text>
          </View>
        </Animated.View>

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
          <Animated.View
            entering={cardEnter(2)}
            layout={layoutAnim}
            testID="split-gaps-card"
            style={[
              styles.card,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.accentBorder,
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
                    .join('  /  ')}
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
                      <Pressable
                        testID={`split-suggest-add-${s.muscle}`}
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
                      </Pressable>
                    ) : null}
                    <Pressable
                      testID={`split-suggest-skip-${s.muscle}`}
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
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </Animated.View>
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
                <Pressable
                  key={muscle}
                  testID={`split-restore-muscle-${muscle}`}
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
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Preset Switcher */}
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
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={[styles.presetRow, { gap: spacing.xs }]}>
              {PRESET_OPTIONS.map((opt) => {
                const active = activePresetId === opt.id || draftProgram.name === opt.label;
                return (
                  <Pressable
                    key={opt.id}
                    testID={`split-preset-${opt.id}`}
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
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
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
                  <TextInput
                    testID="split-day-title-input"
                    accessibilityLabel="Workout day title"
                    accessibilityHint="Rename the selected workout day"
                    value={activeDay.title}
                    onChangeText={handleRenameDay}
                    style={[
                      styles.dayTitleInput,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.displayMedium,
                        fontSize: typeScale.rowTitle.fontSize,
                        borderColor: palette.hairline,
                        borderRadius: radii.sm,
                        paddingHorizontal: spacing.xs,
                      },
                    ]}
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
                  {activeDay ? `${activeDay.lifts.length} planned lifts` : 'Scheduled rest day'}
                </Text>
              </View>

              <Pressable
                testID="split-toggle-rest-btn"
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
              </Pressable>
            </View>

            {/* Day Management Row: Assign Existing Day / New Day / Duplicate / Delete */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={[styles.presetRow, { gap: spacing.xs }]}>
                {draftProgram.days.map((d) => {
                  const assignedHere = activeDay?.id === d.id;
                  return (
                    <Pressable
                      key={d.id}
                      testID={`split-assign-day-${d.id}`}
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
                    </Pressable>
                  );
                })}
                <Pressable
                  testID="split-new-day-btn"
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
                </Pressable>
              </View>
            </ScrollView>

            {activeDay ? (
              <View style={{ gap: spacing.xs }}>
                <View style={[styles.twoUp, { gap: spacing.xs }]}>
                  <Pressable
                    testID="split-dup-day-btn"
                    accessibilityRole="button"
                    accessibilityLabel="Duplicate selected workout day"
                    onPress={handleDuplicateDay}
                    style={[
                      styles.dayToolBtn,
                      { minHeight: targets.min, backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      Duplicate Day
                    </Text>
                  </Pressable>
                  {draftProgram.days.length > 1 ? (
                    <Pressable
                      testID="split-delete-day-btn"
                      accessibilityRole="button"
                      accessibilityLabel="Delete selected workout day"
                      onPress={handleDeleteDay}
                      style={[
                        styles.dayToolBtn,
                        { minHeight: targets.min, backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md },
                      ]}
                    >
                      <Text style={{ color: palette.danger, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                        Remove Day
                      </Text>
                    </Pressable>
                  ) : null}
                </View>

                {activeDay.lifts.map((lift, lIdx) => {
                  const cat = getExerciseById(lift.exerciseId, customExercises);
                  return (
                    <Animated.View
                      key={`${lift.exerciseId}-${lIdx}`}
                      layout={layoutAnim}
                      style={[
                        styles.liftEditCard,
                        {
                          backgroundColor: palette.well,
                          borderColor: palette.wellBorder,
                          borderRadius: radii.md,
                          padding: spacing.sm,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      <View style={styles.liftTopRow}>
                        <View style={{ flex: 1 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: palette.inkPrimary,
                              fontFamily: fonts.sansSemiBold,
                              fontSize: typeScale.meta.fontSize,
                            }}
                          >
                            {cat?.name ?? lift.exerciseId}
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
                            {`${lift.sets} sets × ${lift.repMin}–${lift.repMax}  /  ${lift.restSec}s rest  /  ${lift.targetRir ?? 2} reps left`}
                          </Text>
                        </View>
                        <Pressable
                          testID={`split-lift-up-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${cat?.name ?? lift.exerciseId} earlier`}
                          onPress={() => handleMoveLift(lIdx, -1)}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>↑</Text>
                        </Pressable>
                        <Pressable
                          testID={`split-lift-down-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Move ${cat?.name ?? lift.exerciseId} later`}
                          onPress={() => handleMoveLift(lIdx, 1)}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>↓</Text>
                        </Pressable>
                        <Pressable
                          testID={`split-lift-remove-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleRemoveLift(lIdx)}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.danger, fontFamily: fonts.monoBold }}>×</Text>
                        </Pressable>
                      </View>

                      <View style={[styles.liftControlsRow, { gap: spacing.xs }]}>
                        <Pressable
                          testID={`split-lift-minus-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease sets for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleAdjustLift(lIdx, { sets: Math.max(1, lift.sets - 1) })}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>− Set</Text>
                        </Pressable>
                        <Pressable
                          testID={`split-lift-plus-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase sets for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleAdjustLift(lIdx, { sets: Math.min(8, lift.sets + 1) })}
                          style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>+ Set</Text>
                        </Pressable>
                        <Pressable
                          testID={`split-lift-reps-${lIdx}`}
                          accessibilityRole="button"
                          accessibilityLabel={`Cycle target rep range for ${cat?.name ?? lift.exerciseId}`}
                          onPress={() => handleCycleReps(lIdx, lift.repMin, lift.repMax)}
                          style={[styles.stepWide, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                        >
                          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                            {`${lift.repMin}–${lift.repMax} reps`}
                          </Text>
                        </Pressable>
                        <Pressable
                          testID={`split-lift-rest-${lIdx}`}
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
                        </Pressable>
                      </View>
                    </Animated.View>
                  );
                })}

                <TactileButton
                  testID="split-add-lift-btn"
                  label="+ Add Lift to Day"
                  variant="secondary"
                  onPress={() => setAddLiftSheetOpen(true)}
                />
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
            <Pressable
              key={tpl.id}
              testID={`split-template-${tpl.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Load ${tpl.name}`}
              onPress={() => handleApplyCommunityTemplate(tpl.id)}
              style={[
                styles.card,
                {
                  minHeight: targets.min,
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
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
            </Pressable>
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
          <TextInput
            testID="split-lift-search-input"
            accessibilityLabel="Search exercises to add to split day"
            accessibilityHint="Type an exercise or muscle name"
            placeholder="Search 90+ lifts…"
            placeholderTextColor={palette.inkTertiary}
            value={liftSearch}
            onChangeText={setLiftSearch}
            style={[
              styles.searchInput,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                color: palette.inkPrimary,
                fontFamily: fonts.sansRegular,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
          <ScrollView
            ref={addLiftScrollRef}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 340 }}
          >
            <View style={{ gap: spacing.xs }}>
              {catalogMatches.map((ex) => (
                <Pressable
                  key={ex.id}
                  testID={`split-pick-lift-${ex.id}`}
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
                </Pressable>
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
