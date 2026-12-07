import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { programStudio, splitSimulator } from '../../src/domain';
import { EXERCISE_CATALOG, getExerciseById, searchExercises } from '../../src/domain/exercises/catalog';
import { formatMuscleLabel } from '../../src/domain/formatters';
import {
  createProgramFromPreset,
  deriveProgramTargets,
  getLocalDateKey,
  WEEKDAY_LABELS,
  type SplitPresetId,
} from '../../src/domain/program';
import type { ProgramDay, ProgramLift, TrainingProgram } from '../../src/domain/types';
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
import { useTheme } from '../../src/theme';

export interface SplitSimulatorScreenProps {
  readonly onBack: () => void;
}

const PRESET_OPTIONS: { readonly id: SplitPresetId; readonly label: string }[] = [
  { id: 'fullbody_3d', label: 'Full Body 3-Day' },
  { id: 'upper_lower_4d', label: 'Upper/Lower 4-Day' },
  { id: 'phul_4d', label: '5-Day / PHUL' },
  { id: 'ppl_6d', label: 'Push/Pull/Legs' },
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

/**
 * Interactive Split & Programs Studio (`AGENTS.md` §6):
 * - Presets (`Full Body 3-Day`, `Upper/Lower`, `5-Day`, `Push/Pull/Legs`) + Community Library.
 * - Editable Mon–Sun weekly schedule (training days vs rest days), lift prescriptions (`sets × reps`, rest).
 * - Live morphing 12-axis `SplitRadarChart` + planned volume vs weekly targets + 1-tap `Add missing`.
 */
export function SplitSimulatorScreen({ onBack }: SplitSimulatorScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const preset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);

  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const [draftProgram, setDraftProgram] = useState<TrainingProgram>(() =>
    profile?.program ?? createProgramFromPreset('fullbody_3d', getLocalDateKey(Date.now()), customExercises)
  );
  const [selectedWeekdayKey, setSelectedWeekdayKey] = useState<string>('1');
  const [addLiftSheetOpen, setAddLiftSheetOpen] = useState(false);
  const [liftSearch, setLiftSearch] = useState('');
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const simulation = useMemo(() => {
    const draftSplit = splitSimulator.draftFromProgram(draftProgram, customExercises);
    return splitSimulator.simulateSplit(draftSplit, { preset, customExercises });
  }, [draftProgram, preset, customExercises]);

  const radarAxes = useMemo(
    () =>
      simulation.radar.map((axis) => ({
        label: RADAR_SHORT_LABEL[axis.muscle] ?? axis.muscle,
        score: axis.score,
        isLow: axis.status === 'missing' || axis.status === 'low',
      })),
    [simulation.radar]
  );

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
    const newId = `D${selectedWeekdayKey}`;
    commitDraftProgram({
      ...draftProgram,
      days: [...draftProgram.days, { id: newId, title: `Day ${selectedWeekdayKey}`, lifts: [] }],
      weekSchedule: {
        ...draftProgram.weekSchedule,
        [selectedWeekdayKey]: { dayId: newId },
      },
    });
  };

  const handleAdjustLift = (liftIdx: number, patch: Partial<ProgramLift>) => {
    if (!activeDay) return;
    haptics.lightTick();
    const updatedDays = draftProgram.days.map((d) =>
      d.id === activeDay.id
        ? {
            ...d,
            lifts: d.lifts.map((l, idx) => (idx === liftIdx ? { ...l, ...patch } : l)),
          }
        : d
    );
    commitDraftProgram({ ...draftProgram, days: updatedDays });
  };

  const handleRemoveLift = (liftIdx: number) => {
    if (!activeDay) return;
    haptics.lightTick();
    const updatedDays = draftProgram.days.map((d) =>
      d.id === activeDay.id
        ? {
            ...d,
            lifts: d.lifts.filter((_, idx) => idx !== liftIdx),
          }
        : d
    );
    commitDraftProgram({ ...draftProgram, days: updatedDays });
  };

  const handleAddLiftToActiveDay = (exerciseId: string, setsCount = 3) => {
    let targetDayId = activeDay?.id ?? null;
    let nextDays = draftProgram.days;
    let nextSchedule = draftProgram.weekSchedule;

    if (!targetDayId) {
      const fallback = nextDays[0];
      if (fallback) {
        targetDayId = fallback.id;
      } else {
        targetDayId = 'DAY1';
        nextDays = [...nextDays, { id: targetDayId, title: 'Day 1', lifts: [] }];
      }
      nextSchedule = { ...nextSchedule, [selectedWeekdayKey]: { dayId: targetDayId } };
    }

    const cat = getExerciseById(exerciseId, customExercises);
    const nextLift: ProgramLift = {
      exerciseId,
      sets: setsCount,
      repMin: 8,
      repMax: 12,
      restSec: cat?.rest ?? 90,
      targetRir: 2,
    };

    const updatedDays = nextDays.map((d) =>
      d.id === targetDayId ? { ...d, lifts: [...d.lifts, nextLift] } : d
    );
    haptics.confirm();
    commitDraftProgram({ ...draftProgram, days: updatedDays, weekSchedule: nextSchedule });
  };

  const addMissingSuggestions = useMemo(
    () => simulation.suggestions.filter((s) => s.kind === 'add_volume' && s.exerciseIds.length > 0),
    [simulation.suggestions]
  );

  const handleAddMissing = () => {
    if (addMissingSuggestions.length === 0) return;
    const targetDay = activeDay ?? draftProgram.days[0];
    if (!targetDay) return;

    const existingIds = new Set(targetDay.lifts.map((l) => l.exerciseId));
    const additions: ProgramLift[] = [];
    for (const s of addMissingSuggestions.slice(0, 2)) {
      const exId = s.exerciseIds.find((id) => !existingIds.has(id)) ?? s.exerciseIds[0];
      if (!exId || existingIds.has(exId)) continue;
      existingIds.add(exId);
      const cat = getExerciseById(exId, customExercises);
      additions.push({
        exerciseId: exId,
        sets: Math.max(2, Math.min(4, s.setsDelta)),
        repMin: 8,
        repMax: 12,
        restSec: cat?.rest ?? 90,
        targetRir: 2,
      });
    }
    if (additions.length === 0) return;
    haptics.confirm();
    const updatedDays = draftProgram.days.map((d) =>
      d.id === targetDay.id ? { ...d, lifts: [...d.lifts, ...additions] } : d
    );
    commitDraftProgram({ ...draftProgram, days: updatedDays });
  };

  const handleSaveProgram = async () => {
    await updateProgram(draftProgram);
    haptics.confirm();
    setSaveBanner('Weekly plan saved and active.');
  };

  const catalogMatches = useMemo(() => {
    const q = liftSearch.trim();
    if (!q) return [...EXERCISE_CATALOG, ...customExercises].slice(0, 12);
    return searchExercises(q, '', customExercises).slice(0, 14);
  }, [liftSearch, customExercises]);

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
            accessibilityLabel="Save weekly plan"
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

        <View>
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
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            {`${simulation.trainingDays} training days  /  ${Math.round(simulation.totalWeeklySets)} planned weekly sets`}
          </Text>
        </View>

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

        {/* Quick "Add Missing" Gap Filler */}
        {addMissingSuggestions.length > 0 ? (
          <View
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
                  WEEKLY BALANCE GAPS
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
          </View>
        ) : (
          <Text
            style={{
              color: palette.sage,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMeta.fontSize,
            }}
          >
            Every major muscle meets your weekly baseline sets.
          </Text>
        )}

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
                const active = draftProgram.name === opt.label;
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
            WEEKLY SCHEDULE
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

          <View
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
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.rowTitle.fontSize,
                  }}
                >
                  {activeDay ? activeDay.title : 'Rest & Recovery Day'}
                </Text>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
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

            {activeDay ? (
              <View style={{ gap: spacing.xs }}>
                {activeDay.lifts.map((lift, lIdx) => {
                  const cat = getExerciseById(lift.exerciseId, customExercises);
                  return (
                    <View
                      key={`${lift.exerciseId}-${lIdx}`}
                      style={[
                        styles.liftEditRow,
                        {
                          backgroundColor: palette.well,
                          borderColor: palette.wellBorder,
                          borderRadius: radii.md,
                          padding: spacing.sm,
                          gap: spacing.xs,
                        },
                      ]}
                    >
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
                          {`${lift.sets} sets × ${lift.repMin}–${lift.repMax}  /  ${lift.restSec}s rest`}
                        </Text>
                      </View>

                      <Pressable
                        testID={`split-lift-minus-${lIdx}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease sets for ${cat?.name ?? lift.exerciseId}`}
                        onPress={() => handleAdjustLift(lIdx, { sets: Math.max(1, lift.sets - 1) })}
                        style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                      >
                        <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>−</Text>
                      </Pressable>
                      <Pressable
                        testID={`split-lift-plus-${lIdx}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Increase sets for ${cat?.name ?? lift.exerciseId}`}
                        onPress={() => handleAdjustLift(lIdx, { sets: Math.min(8, lift.sets + 1) })}
                        style={[styles.stepMini, { backgroundColor: palette.surface, borderColor: palette.hairline }]}
                      >
                        <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoBold }}>+</Text>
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
          </View>
        </View>

        {/* Saved Community Routines */}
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
            placeholder="Search 82+ lifts…"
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
          <ScrollView style={{ maxHeight: 340 }}>
            <View style={{ gap: spacing.xs }}>
              {catalogMatches.map((ex) => (
                <Pressable
                  key={ex.id}
                  testID={`split-pick-lift-${ex.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${ex.name}`}
                  onPress={() => {
                    handleAddLiftToActiveDay(ex.id, ex.sets);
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
  card: {
    borderWidth: 1,
  },
  gapHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  restBtn: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  liftEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  stepMini: {
    minWidth: 44,
    minHeight: 44,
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
