import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CANONICAL_MUSCLE_ORDER,
  getAllExercises,
  getExerciseById,
} from '../../src/domain/exercises/catalog';
import { formatMuscleLabel } from '../../src/domain/formatters';
import {
  addLiftToProgramDay,
  addProgramDay,
  createFullBody3DayProgram,
  createProgramFromPreset,
  deleteProgramDay,
  detectSplitPresetId,
  duplicateProgramDay,
  removeLiftFromProgramDay,
  renameProgramDay,
  reorderLiftInProgramDay,
  reorderProgramDay,
  SPLIT_PRESETS,
  toggleDayWeekday,
  updateLiftInProgramDay,
  WEEKDAY_LABELS,
  type SplitPresetSpec,
} from '../../src/domain/program';
import type {
  CanonicalMuscleId,
  EquipmentType,
  ProgramLift,
  TrainingProgram,
} from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronUpIcon,
  CopyIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '../../src/ui/icons/HakiIcons';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

const REP_RANGE_PRESETS: ReadonlyArray<{ readonly min: number; readonly max: number }> = [
  { min: 3, max: 5 },
  { min: 5, max: 8 },
  { min: 6, max: 10 },
  { min: 8, max: 12 },
  { min: 10, max: 15 },
  { min: 12, max: 20 },
];

const RIR_CHOICES: readonly number[] = [0, 1, 2, 3];
const REST_CHOICES: readonly number[] = [60, 90, 120, 180, 240];
const EQUIPMENT_FILTERS: readonly (EquipmentType | 'all')[] = [
  'all',
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
];

function formatRestChip(sec: number): string {
  if (sec % 60 === 0) return `${sec / 60}m`;
  return `${sec}s`;
}

/**
 * Flagship Full Split, Day & Exercise Customization Studio:
 * - Horizontal 6-preset blueprint switcher with confirmation sheet.
 * - Full day CRUD: add, inline rename, exact M–S weekday multi-select, reorder, duplicate, delete.
 * - Full exercise CRUD: searchable/filterable Exercise Picker sheet, reorder, remove,
 *   and Lift Prescription Editor sheet (sets 1–10, rep range, target RIR, rest timer).
 * - Immediate SQLite WAL write-through on every modification.
 */
export function SplitManagerScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);
  const customExercises = useMemo(
    () => profile?.customExercises ?? [],
    [profile?.customExercises]
  );

  const initialProgram = useMemo<TrainingProgram>(
    () => profile?.program ?? createFullBody3DayProgram(null, customExercises),
    [profile?.program, customExercises]
  );

  const [program, setProgram] = useState<TrainingProgram>(initialProgram);
  const [expandedDayIds, setExpandedDayIds] = useState<ReadonlySet<string>>(
    () => new Set(initialProgram.days[0] ? [initialProgram.days[0].id] : [])
  );
  const [statusLabel, setStatusLabel] = useState<string | null>(null);

  const toggleDayExpanded = (dayId: string): void => {
    haptics.lightTick();
    setExpandedDayIds((prev) => {
      const next = new Set(prev);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  };

  // Preset switch confirmation sheet
  const [pendingPreset, setPendingPreset] = useState<SplitPresetSpec | null>(null);

  // Delete day confirmation sheet
  const [pendingDeleteDayId, setPendingDeleteDayId] = useState<string | null>(null);

  // Add Exercise picker sheet
  const [pickerDayId, setPickerDayId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [muscleFilter, setMuscleFilter] = useState<CanonicalMuscleId | 'all'>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentType | 'all'>('all');

  // Edit Lift prescription sheet
  const [editingLiftRef, setEditingLiftRef] = useState<{
    readonly dayId: string;
    readonly liftIndex: number;
  } | null>(null);

  const activePresetId = useMemo(() => detectSplitPresetId(program), [program]);
  const allExercises = useMemo(
    () => getAllExercises(customExercises),
    [customExercises]
  );

  const commitProgram = (next: TrainingProgram, toast?: string): void => {
    setProgram(next);
    if (toast) setStatusLabel(toast);
    void updateProgram(next);
  };

  const handleConfirmPresetSwitch = (): void => {
    if (!pendingPreset) return;
    haptics.workoutSaved();
    const next = createProgramFromPreset(
      pendingPreset.id,
      program.block?.startDate ?? null,
      customExercises
    );
    commitProgram(next, `Switched to ${pendingPreset.name}`);
    setExpandedDayIds(new Set(next.days[0] ? [next.days[0].id] : []));
    setPendingPreset(null);
  };

  const handleAddDay = (): void => {
    haptics.confirm();
    const { program: next, newDayId } = addProgramDay(program, undefined, customExercises);
    commitProgram(next, 'Added training day');
    setExpandedDayIds((prev) => new Set([...prev, newDayId]));
  };

  const handleDuplicateDay = (dayId: string): void => {
    haptics.confirm();
    const res = duplicateProgramDay(program, dayId, customExercises);
    if (res) {
      commitProgram(res.program, 'Duplicated day');
      setExpandedDayIds((prev) => new Set([...prev, res.newDayId]));
    }
  };

  const handleConfirmDeleteDay = (): void => {
    if (!pendingDeleteDayId) return;
    haptics.destructiveConfirm();
    const next = deleteProgramDay(program, pendingDeleteDayId, customExercises);
    commitProgram(next, 'Removed training day');
    setPendingDeleteDayId(null);
  };

  const handleReorderDay = (dayId: string, direction: -1 | 1): void => {
    haptics.clockTick();
    commitProgram(reorderProgramDay(program, dayId, direction));
  };

  const handleToggleDayWeekday = (dayId: string, weekday: number): void => {
    haptics.clockTick();
    commitProgram(toggleDayWeekday(program, dayId, String(weekday), customExercises));
  };

  const handleRenameDay = (dayId: string, title: string): void => {
    commitProgram(renameProgramDay(program, dayId, title));
  };

  const handleAddExerciseToDay = (exerciseId: string): void => {
    if (!pickerDayId) return;
    haptics.confirm();
    const next = addLiftToProgramDay(program, pickerDayId, exerciseId, customExercises);
    commitProgram(next, 'Added exercise');
    setPickerDayId(null);
    setSearchQuery('');
    setMuscleFilter('all');
    setEquipmentFilter('all');
  };

  const handleRemoveLift = (dayId: string, liftIndex: number): void => {
    haptics.lightTick();
    commitProgram(removeLiftFromProgramDay(program, dayId, liftIndex, customExercises));
  };

  const handleReorderLift = (dayId: string, liftIndex: number, direction: -1 | 1): void => {
    haptics.clockTick();
    commitProgram(reorderLiftInProgramDay(program, dayId, liftIndex, direction));
  };

  const handleUpdateLift = (
    dayId: string,
    liftIndex: number,
    patch: Partial<Pick<ProgramLift, 'sets' | 'repMin' | 'repMax' | 'restSec' | 'targetRir'>>
  ): void => {
    haptics.lightTick();
    commitProgram(updateLiftInProgramDay(program, dayId, liftIndex, patch, customExercises));
  };

  const filteredExercises = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.primaryMuscle !== muscleFilter) return false;
      if (equipmentFilter !== 'all' && ex.equipment !== equipmentFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });
  }, [allExercises, searchQuery, muscleFilter, equipmentFilter]);

  const editingLiftObj = useMemo(() => {
    if (!editingLiftRef) return null;
    const day = program.days.find((d) => d.id === editingLiftRef.dayId);
    const lift = day?.lifts[editingLiftRef.liftIndex];
    if (!day || !lift) return null;
    const def = getExerciseById(lift.exerciseId, customExercises);
    return { day, lift, def };
  }, [editingLiftRef, program.days, customExercises]);

  const pendingDeleteDay = useMemo(
    () => program.days.find((d) => d.id === pendingDeleteDayId) ?? null,
    [program.days, pendingDeleteDayId]
  );

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.goBack();
          }}
          style={styles.backBtn}
        >
          <ChevronLeftIcon size={20} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.backText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Back
          </Text>
        </Pressable>

        <Text
          accessibilityRole="header"
          style={[
            styles.topTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Split Studio
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add training day"
          hitSlop={4}
          onPress={handleAddDay}
          style={({ pressed }) => [
            styles.addDayTopBtn,
            {
              backgroundColor: pressed
                ? tokens.color.bg.well
                : tokens.color.bg.surface2,
              borderColor: tokens.color.border.hairline,
              borderWidth: 1,
              borderRadius: tokens.radius.pill,
            },
          ]}
        >
          <PlusIcon size={14} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.addDayTopText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            Day
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        {/* Split Preset Switcher Rail */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <Text
              style={[
                styles.kicker,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
              ]}
            >
              BLUEPRINT PRESETS
            </Text>
            {statusLabel && (
              <Text
                style={[
                  styles.statusNote,
                  { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.mono },
                ]}
              >
                {statusLabel}
              </Text>
            )}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetRail}
          >
            {SPLIT_PRESETS.map((preset) => {
              const selected = preset.id === activePresetId;
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch split to ${preset.name}`}
                  onPress={() => {
                    haptics.lightTick();
                    if (preset.id === activePresetId) return;
                    setPendingPreset(preset);
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: selected
                        ? tokens.color.bg.surface2
                        : tokens.color.bg.surface1,
                      borderColor: selected
                        ? tokens.color.accent.ember
                        : tokens.color.border.hairline,
                      borderWidth: 1,
                      borderRadius: tokens.radius.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      {
                        color: selected
                          ? tokens.color.text.primary
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: selected
                          ? tokens.typography.weight.bold
                          : tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {preset.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Editable Program Name */}
        <View
          style={[
            styles.programNameCard,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <Text
            style={[
              styles.kicker,
              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
            ]}
          >
            ACTIVE SPLIT NAME
          </Text>
          <TextInput
            accessibilityLabel="Split name"
            value={program.name}
            onChangeText={(txt) => commitProgram({ ...program, name: txt })}
            maxLength={36}
            style={[
              styles.programNameInput,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          />
          <Text
            style={[
              styles.programSummaryMeta,
              { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
            ]}
          >
            {`${program.days.length} ${program.days.length === 1 ? 'training day' : 'training days'} · Auto-saved to vault`}
          </Text>
        </View>

        {/* Training Day Builder Cards (Collapsible Accordion) */}
        {program.days.map((day, dayIndex) => {
          const totalSets = day.lifts.reduce((sum, l) => sum + l.sets, 0);
          const isExpanded = expandedDayIds.has(day.id);
          return (
            <View
              key={day.id}
              style={[
                styles.dayCard,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.card,
                },
              ]}
            >
              {/* Day Header: Editable Name + Collapse Toggle + Reorder / Duplicate / Delete */}
              <View style={styles.dayHeaderTop}>
                <View style={styles.flexOne}>
                  <TextInput
                    accessibilityLabel={`Day ${dayIndex + 1} name`}
                    value={day.title}
                    onChangeText={(txt) => handleRenameDay(day.id, txt)}
                    maxLength={28}
                    style={[
                      styles.dayTitleInput,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${isExpanded ? 'Collapse' : 'Expand'} ${day.title}`}
                    onPress={() => toggleDayExpanded(day.id)}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.dayMetaSub,
                        { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                      ]}
                    >
                      {`${day.lifts.length} ${day.lifts.length === 1 ? 'lift' : 'lifts'} · ${totalSets} ${totalSets === 1 ? 'set' : 'sets'}`}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.dayActionIcons}>
                  {isExpanded && (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${day.title} up`}
                        disabled={dayIndex === 0}
                        onPress={() => handleReorderDay(day.id, -1)}
                        style={[styles.miniIconBtn, { opacity: dayIndex === 0 ? 0.35 : 1 }]}
                      >
                        <ChevronUpIcon size={16} color={tokens.color.text.secondary} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${day.title} down`}
                        disabled={dayIndex === program.days.length - 1}
                        onPress={() => handleReorderDay(day.id, 1)}
                        style={[
                          styles.miniIconBtn,
                          { opacity: dayIndex === program.days.length - 1 ? 0.35 : 1 },
                        ]}
                      >
                        <ChevronDownIcon size={16} color={tokens.color.text.secondary} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Duplicate ${day.title}`}
                        onPress={() => handleDuplicateDay(day.id)}
                        style={styles.miniIconBtn}
                      >
                        <CopyIcon size={15} color={tokens.color.text.secondary} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${day.title}`}
                        disabled={program.days.length <= 1}
                        onPress={() => {
                          haptics.lightTick();
                          setPendingDeleteDayId(day.id);
                        }}
                        style={[
                          styles.miniIconBtn,
                          { opacity: program.days.length <= 1 ? 0.3 : 1 },
                        ]}
                      >
                        <TrashIcon size={15} color={tokens.color.semantic.danger} />
                      </Pressable>
                    </>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isExpanded ? `Collapse ${day.title}` : `Expand ${day.title}`}
                    onPress={() => toggleDayExpanded(day.id)}
                    style={styles.miniIconBtn}
                  >
                    {isExpanded ? (
                      <ChevronUpIcon size={18} color={tokens.color.accent.ember} />
                    ) : (
                      <ChevronDownIcon size={18} color={tokens.color.text.secondary} />
                    )}
                  </Pressable>
                </View>
              </View>

              {isExpanded && (
                <>
              {/* Exact Weekday Multi-Select Row (M T W T F S S) */}
              <View style={styles.weekdayPillRow}>
                {WEEKDAY_LABELS.map((wd) => {
                  const slot = program.weekSchedule[String(wd.day)];
                  const assignedHere = slot?.dayId === day.id;
                  return (
                    <Pressable
                      key={wd.day}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: assignedHere }}
                      accessibilityLabel={`Assign ${day.title} to ${wd.label}`}
                      onPress={() => handleToggleDayWeekday(day.id, wd.day)}
                      style={[
                        styles.wdPill,
                        {
                          backgroundColor: assignedHere
                            ? tokens.color.accent.emberTint
                            : tokens.color.bg.well,
                          borderColor: assignedHere
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.wdPillText,
                          {
                            color: assignedHere
                              ? tokens.color.accent.ember
                              : tokens.color.text.muted,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {wd.short}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Exercise Rows */}
              <View style={styles.liftsList}>
                {day.lifts.length === 0 ? (
                  <Text
                    style={[
                      styles.emptyDayHint,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.body },
                    ]}
                  >
                    No exercises yet. Tap Add Exercise below to build this day.
                  </Text>
                ) : (
                  day.lifts.map((lift, liftIdx) => {
                    const def = getExerciseById(lift.exerciseId, customExercises);
                    const rirTag =
                      typeof lift.targetRir === 'number' ? ` · @${lift.targetRir} RIR` : '';
                    return (
                      <View
                        key={`${day.id}_${lift.exerciseId}_${liftIdx}`}
                        style={[
                          styles.liftRow,
                          liftIdx > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: tokens.color.border.hairline,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Edit ${def?.name ?? lift.exerciseId} sets and reps`}
                          onPress={() => {
                            haptics.lightTick();
                            setEditingLiftRef({ dayId: day.id, liftIndex: liftIdx });
                          }}
                          style={styles.liftMainPress}
                        >
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.liftName,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.heading,
                                fontWeight: tokens.typography.weight.semibold,
                              },
                            ]}
                          >
                            {def?.name ?? lift.exerciseId}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.liftMeta,
                              {
                                color: tokens.color.text.secondary,
                                fontFamily: tokens.typography.family.mono,
                              },
                            ]}
                          >
                            {`${lift.sets}×${lift.repMin}–${lift.repMax}${rirTag} · ${formatRestChip(lift.restSec)}`}
                          </Text>
                        </Pressable>

                        <View style={styles.liftActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Move exercise up"
                            disabled={liftIdx === 0}
                            onPress={() => handleReorderLift(day.id, liftIdx, -1)}
                            style={[styles.liftActionBtn, { opacity: liftIdx === 0 ? 0.3 : 1 }]}
                          >
                            <ChevronUpIcon size={15} color={tokens.color.text.muted} />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Move exercise down"
                            disabled={liftIdx === day.lifts.length - 1}
                            onPress={() => handleReorderLift(day.id, liftIdx, 1)}
                            style={[
                              styles.liftActionBtn,
                              { opacity: liftIdx === day.lifts.length - 1 ? 0.3 : 1 },
                            ]}
                          >
                            <ChevronDownIcon size={15} color={tokens.color.text.muted} />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${def?.name ?? lift.exerciseId}`}
                            onPress={() => handleRemoveLift(day.id, liftIdx)}
                            style={styles.liftActionBtn}
                          >
                            <XIcon size={15} color={tokens.color.semantic.danger} />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              {/* + Add Exercise Footer Row */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add exercise to ${day.title}`}
                onPress={() => {
                  haptics.lightTick();
                  setSearchQuery('');
                  setMuscleFilter('all');
                  setEquipmentFilter('all');
                  setPickerDayId(day.id);
                }}
                style={({ pressed }) => [
                  styles.addExerciseBtn,
                  {
                    backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <PlusIcon size={15} color={tokens.color.text.primary} />
                <Text
                  style={[
                    styles.addExerciseText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Add Exercise
                </Text>
              </Pressable>
                </>
              )}
            </View>
          );
        })}

        {/* Bottom + Add Training Day CTA */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add new training day"
          onPress={handleAddDay}
          style={({ pressed }) => [
            styles.addDayBottomBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.surface2 : tokens.color.bg.surface1,
              borderColor: tokens.color.border.control,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <PlusIcon size={16} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.addDayBottomText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Add Training Day
          </Text>
        </Pressable>
      </ScrollView>

      {/* Preset Switch Confirmation Sheet */}
      <SheetScaffold
        visible={pendingPreset !== null}
        title={pendingPreset ? `Switch to ${pendingPreset.name}?` : 'Switch Split'}
        subtitle={
          pendingPreset
            ? `${pendingPreset.frequencyLabel} · ${pendingPreset.equipmentTags.join(' / ')}`
            : undefined
        }
        onClose={() => setPendingPreset(null)}
        footer={
          <View style={styles.sheetFooterRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel switch"
              onPress={() => setPendingPreset(null)}
              style={[
                styles.sheetSecondaryBtn,
                {
                  backgroundColor: tokens.color.bg.surface2,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetBtnText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm switch split"
              onPress={handleConfirmPresetSwitch}
              style={[
                styles.sheetPrimaryBtn,
                {
                  backgroundColor: tokens.color.control.primaryBg,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetBtnText,
                  {
                    color: tokens.color.control.primaryInk,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                Apply Preset
              </Text>
            </Pressable>
          </View>
        }
      >
        <Text
          style={[
            styles.confirmCopy,
            { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
          ]}
        >
          {pendingPreset
            ? `${pendingPreset.tagline} Replacing your active split will not affect any past logged workouts in History.`
            : ''}
        </Text>
      </SheetScaffold>

      {/* Delete Day Confirmation Sheet */}
      <SheetScaffold
        visible={pendingDeleteDay !== null}
        title={pendingDeleteDay ? `Remove ${pendingDeleteDay.title}?` : 'Remove Day'}
        subtitle="Past workout history is preserved"
        onClose={() => setPendingDeleteDayId(null)}
        footer={
          <View style={styles.sheetFooterRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setPendingDeleteDayId(null)}
              style={[
                styles.sheetSecondaryBtn,
                {
                  backgroundColor: tokens.color.bg.surface2,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetBtnText,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleConfirmDeleteDay}
              style={[
                styles.sheetPrimaryBtn,
                {
                  backgroundColor: tokens.color.semantic.danger,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.sheetBtnText,
                  {
                    color: tokens.color.accent.onEmber,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                Delete Day
              </Text>
            </Pressable>
          </View>
        }
      >
        <Text
          style={[
            styles.confirmCopy,
            { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
          ]}
        >
          Any weekdays currently scheduled for this day will automatically become Rest days.
        </Text>
      </SheetScaffold>

      {/* Lift Prescription Editor Sheet */}
      <SheetScaffold
        visible={editingLiftObj !== null}
        title={editingLiftObj?.def?.name ?? 'Edit Exercise'}
        subtitle={editingLiftObj ? editingLiftObj.day.title : undefined}
        onClose={() => setEditingLiftRef(null)}
        footer={
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditingLiftRef(null)}
            style={[
              styles.sheetPrimaryBtn,
              {
                backgroundColor: tokens.color.control.primaryBg,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text
              style={[
                styles.sheetBtnText,
                {
                  color: tokens.color.control.primaryInk,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              Done
            </Text>
          </Pressable>
        }
      >
        {editingLiftObj && editingLiftRef && (
          <View style={styles.editorStack}>
            {/* Target Sets (1–10) */}
            <View style={styles.editorBlock}>
              <Text
                style={[
                  styles.kicker,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                TARGET WORKING SETS
              </Text>
              <View style={styles.stepperRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease sets"
                  onPress={() =>
                    handleUpdateLift(editingLiftRef.dayId, editingLiftRef.liftIndex, {
                      sets: Math.max(1, editingLiftObj.lift.sets - 1),
                    })
                  }
                  style={[
                    styles.stepperBtn,
                    {
                      backgroundColor: tokens.color.bg.surface2,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stepperGlyph,
                      { color: tokens.color.text.primary, fontFamily: tokens.typography.family.monoBold },
                    ]}
                  >
                    −
                  </Text>
                </Pressable>
                <Text
                  style={[
                    styles.stepperValue,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`${editingLiftObj.lift.sets} sets`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase sets"
                  onPress={() =>
                    handleUpdateLift(editingLiftRef.dayId, editingLiftRef.liftIndex, {
                      sets: Math.min(10, editingLiftObj.lift.sets + 1),
                    })
                  }
                  style={[
                    styles.stepperBtn,
                    {
                      backgroundColor: tokens.color.bg.surface2,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stepperGlyph,
                      { color: tokens.color.text.primary, fontFamily: tokens.typography.family.monoBold },
                    ]}
                  >
                    +
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Target Rep Range */}
            <View style={styles.editorBlock}>
              <Text
                style={[
                  styles.kicker,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                TARGET REP RANGE
              </Text>
              <View style={styles.pillWrapGrid}>
                {REP_RANGE_PRESETS.map((preset) => {
                  const selected =
                    editingLiftObj.lift.repMin === preset.min &&
                    editingLiftObj.lift.repMax === preset.max;
                  return (
                    <Pressable
                      key={`${preset.min}-${preset.max}`}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() =>
                        handleUpdateLift(editingLiftRef.dayId, editingLiftRef.liftIndex, {
                          repMin: preset.min,
                          repMax: preset.max,
                        })
                      }
                      style={[
                        styles.editorPill,
                        {
                          backgroundColor: selected
                            ? tokens.color.control.primaryBg
                            : tokens.color.bg.surface2,
                          borderColor: selected
                            ? tokens.color.control.primaryBg
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editorPillText,
                          {
                            color: selected
                              ? tokens.color.control.primaryInk
                              : tokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {`${preset.min}–${preset.max}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Target RIR */}
            <View style={styles.editorBlock}>
              <Text
                style={[
                  styles.kicker,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                TARGET RIR
              </Text>
              <View style={styles.pillWrapGrid}>
                {RIR_CHOICES.map((rirVal) => {
                  const selected = (editingLiftObj.lift.targetRir ?? 2) === rirVal;
                  return (
                    <Pressable
                      key={rirVal}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() =>
                        handleUpdateLift(editingLiftRef.dayId, editingLiftRef.liftIndex, {
                          targetRir: rirVal,
                        })
                      }
                      style={[
                        styles.editorPill,
                        {
                          backgroundColor: selected
                            ? tokens.color.accent.emberTint
                            : tokens.color.bg.surface2,
                          borderColor: selected
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editorPillText,
                          {
                            color: selected
                              ? tokens.color.accent.ember
                              : tokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {`@${rirVal}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Rest Timer */}
            <View style={styles.editorBlock}>
              <Text
                style={[
                  styles.kicker,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                REST TIMER
              </Text>
              <View style={styles.pillWrapGrid}>
                {REST_CHOICES.map((sec) => {
                  const selected = editingLiftObj.lift.restSec === sec;
                  return (
                    <Pressable
                      key={sec}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() =>
                        handleUpdateLift(editingLiftRef.dayId, editingLiftRef.liftIndex, {
                          restSec: sec,
                        })
                      }
                      style={[
                        styles.editorPill,
                        {
                          backgroundColor: selected
                            ? tokens.color.control.primaryBg
                            : tokens.color.bg.surface2,
                          borderColor: selected
                            ? tokens.color.control.primaryBg
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editorPillText,
                          {
                            color: selected
                              ? tokens.color.control.primaryInk
                              : tokens.color.text.primary,
                            fontFamily: tokens.typography.family.monoBold,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {formatRestChip(sec)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        )}
      </SheetScaffold>

      {/* Searchable & Filterable Exercise Picker Sheet */}
      <SheetScaffold
        visible={pickerDayId !== null}
        title="Add Exercise"
        subtitle={`${filteredExercises.length} exercises available`}
        onClose={() => setPickerDayId(null)}
      >
        <View style={styles.pickerStack}>
          <TextInput
            accessibilityLabel="Search exercises"
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search exercise, muscle, or equipment…"
            placeholderTextColor={tokens.color.text.muted}
            style={[
              styles.searchInput,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                color: tokens.color.text.primary,
                borderRadius: tokens.radius.md,
                fontFamily: tokens.typography.family.body,
              },
            ]}
          />

          {/* Equipment Filter Rail */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRail}
          >
            {EQUIPMENT_FILTERS.map((eq) => {
              const selected = equipmentFilter === eq;
              return (
                <Pressable
                  key={eq}
                  accessibilityRole="button"
                  accessibilityLabel={eq === 'all' ? 'All equipment' : eq}
                  onPress={() => {
                    haptics.lightTick();
                    setEquipmentFilter(eq);
                  }}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: selected
                        ? tokens.color.control.primaryBg
                        : tokens.color.bg.surface2,
                      borderColor: selected
                        ? tokens.color.control.primaryBg
                        : tokens.color.border.hairline,
                      borderRadius: tokens.radius.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color: selected
                          ? tokens.color.control.primaryInk
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {eq === 'all' ? 'ALL EQUIP' : eq.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Muscle Filter Rail */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRail}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="All muscles"
              onPress={() => {
                haptics.lightTick();
                setMuscleFilter('all');
              }}
              style={[
                styles.filterChip,
                {
                  backgroundColor:
                    muscleFilter === 'all'
                      ? tokens.color.accent.emberTint
                      : tokens.color.bg.surface2,
                  borderColor:
                    muscleFilter === 'all'
                      ? tokens.color.accent.ember
                      : tokens.color.border.hairline,
                  borderRadius: tokens.radius.pill,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  {
                    color:
                      muscleFilter === 'all'
                        ? tokens.color.accent.ember
                        : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                ALL MUSCLES
              </Text>
            </Pressable>
            {CANONICAL_MUSCLE_ORDER.map((m) => {
              const selected = muscleFilter === m;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityLabel={m}
                  onPress={() => {
                    haptics.lightTick();
                    setMuscleFilter(m);
                  }}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: selected
                        ? tokens.color.accent.emberTint
                        : tokens.color.bg.surface2,
                      borderColor: selected
                        ? tokens.color.accent.ember
                        : tokens.color.border.hairline,
                      borderRadius: tokens.radius.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      {
                        color: selected
                          ? tokens.color.accent.ember
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {formatMuscleLabel(m).toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Matching Exercise Rows */}
          <View style={styles.pickerList}>
            {filteredExercises.slice(0, 40).map((ex, idx) => (
              <Pressable
                key={ex.id}
                accessibilityRole="button"
                accessibilityLabel={`Add ${ex.name}`}
                onPress={() => handleAddExerciseToDay(ex.id)}
                style={({ pressed }) => [
                  styles.pickerRow,
                  {
                    backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                  },
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <View style={styles.flexOne}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.pickerRowName,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {ex.name}
                  </Text>
                  <Text
                    style={[
                      styles.pickerRowMeta,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                    ]}
                  >
                    {`${formatMuscleLabel(ex.primaryMuscle)} · ${ex.equipment}`}
                  </Text>
                </View>
                <PlusIcon size={16} color={tokens.color.accent.ember} />
              </Pressable>
            ))}
          </View>
        </View>
      </SheetScaffold>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontSize: 15,
  },
  topTitle: {
    fontSize: 17,
  },
  addDayTopBtn: {
    minHeight: 38,
    minWidth: 68,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addDayTopText: {
    fontSize: 13,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
    gap: 16,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  kicker: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  statusNote: {
    fontSize: 10.5,
  },
  presetRail: {
    gap: 8,
    paddingEnd: 16,
  },
  presetChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  presetChipText: {
    fontSize: 13,
  },
  programNameCard: {
    padding: 16,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  programNameInput: {
    fontSize: 22,
    letterSpacing: -0.4,
    paddingVertical: 2,
  },
  programSummaryMeta: {
    fontSize: 11,
  },
  dayCard: {
    padding: 16,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dayHeaderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayTitleInput: {
    fontSize: 18,
    letterSpacing: -0.2,
    paddingVertical: 2,
  },
  dayMetaSub: {
    fontSize: 11,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  dayActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  miniIconBtn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayPillRow: {
    flexDirection: 'row',
    gap: 6,
  },
  wdPill: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  wdPillText: {
    fontSize: 11,
  },
  liftsList: {
    gap: 0,
  },
  emptyDayHint: {
    fontSize: 13,
    paddingVertical: 8,
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    minHeight: 54,
    gap: 8,
  },
  liftMainPress: {
    flex: 1,
    gap: 2,
  },
  liftName: {
    fontSize: 14.5,
  },
  liftMeta: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  liftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  liftActionBtn: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExerciseBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addExerciseText: {
    fontSize: 13.5,
  },
  addDayBottomBtn: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  addDayBottomText: {
    fontSize: 15,
  },
  sheetFooterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  sheetSecondaryBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetPrimaryBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBtnText: {
    fontSize: 15,
  },
  confirmCopy: {
    fontSize: 14,
    lineHeight: 21,
  },
  editorStack: {
    gap: 16,
  },
  editorBlock: {
    gap: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  stepperBtn: {
    width: 56,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  stepperGlyph: {
    fontSize: 20,
  },
  stepperValue: {
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  pillWrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  editorPill: {
    minHeight: 44,
    minWidth: 66,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  editorPillText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  pickerStack: {
    gap: 12,
  },
  searchInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterRail: {
    gap: 6,
    paddingEnd: 8,
  },
  filterChip: {
    minHeight: 34,
    paddingHorizontal: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipText: {
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  pickerList: {
    gap: 0,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 54,
    gap: 10,
  },
  pickerRowName: {
    fontSize: 14.5,
  },
  pickerRowMeta: {
    fontSize: 11,
    marginTop: 2,
  },
});
