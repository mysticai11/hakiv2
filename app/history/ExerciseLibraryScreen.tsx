import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildExerciseSummaryIndex } from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER, searchExercises } from '../../src/domain/exercises/catalog';
import { formatLoadWithUnit, formatMuscleLabel } from '../../src/domain/formatters';
import type { CanonicalMuscleId, EquipmentType, ExerciseDefinition } from '../../src/domain/types';
import { EditorialSheet, EditorialSurface, SlidingTrackSelector, TactileButton } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface ExerciseLibraryScreenProps {
  readonly onBack: () => void;
  readonly onOpenLiftDossier: (exerciseId: string) => void;
}

const EQUIPMENT_OPTIONS: { readonly value: EquipmentType; readonly label: string }[] = [
  { value: 'barbell', label: 'Barbell' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'cable', label: 'Cable' },
  { value: 'machine', label: 'Machine' },
  { value: 'bodyweight', label: 'Bodyweight' },
];

/**
 * Searchable 82+ Exercise Catalog + Custom Lift Creator (`AGENTS.md` §6):
 * Displays personal best estimated 1-rep max inline and opens `LiftDossierScreen` on tap.
 */
export function ExerciseLibraryScreen({
  onBack,
  onOpenLiftDossier,
}: ExerciseLibraryScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const addCustomExercise = useActiveSessionStore((s) => s.addCustomExercise);

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<CanonicalMuscleId | ''>('');
  const [customSheetOpen, setCustomSheetOpen] = useState(false);

  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<CanonicalMuscleId>('chest');
  const [newEquipment, setNewEquipment] = useState<EquipmentType>('dumbbell');

  const summaryIndex = useMemo(
    () => buildExerciseSummaryIndex(profile?.workouts ?? [], profile?.customExercises ?? []),
    [profile?.workouts, profile?.customExercises]
  );

  const filteredExercises = useMemo(
    () => searchExercises(query, muscleFilter, profile?.customExercises ?? []),
    [query, muscleFilter, profile?.customExercises]
  );

  const handleCreateCustom = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const def: ExerciseDefinition = {
      id: `custom_${slug || Date.now()}`,
      name: trimmed,
      primaryMuscle: newMuscle,
      movementPattern: 'isolation',
      equipment: newEquipment,
      bodyweight: newEquipment === 'bodyweight',
      swapGroup: 'custom',
      sets: 3,
      reps: '8-12',
      rest: 90,
      cue: '',
      isCustom: true,
    };
    await addCustomExercise(def);
    haptics.confirm();
    setNewName('');
    setCustomSheetOpen(false);
  };

  const listHeader = (
    <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
      <View style={styles.topRow}>
        <Pressable
          testID="library-back-btn"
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
          testID="library-add-custom-btn"
          accessibilityRole="button"
          accessibilityLabel="Create custom exercise"
          onPress={() => {
            haptics.keyTap();
            setCustomSheetOpen(true);
          }}
          style={[
            styles.addPill,
            {
              minHeight: targets.min,
              backgroundColor: palette.surface,
              borderColor: palette.hairlineStrong,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.md,
            },
          ]}
        >
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
            + Custom Lift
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
          Exercise Library
        </Text>
        <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize, marginTop: 2 }}>
          {`${filteredExercises.length} exercises available offline`}
        </Text>
      </View>

      <TextInput
        testID="library-search-input"
        accessibilityLabel="Search exercise catalog"
        accessibilityHint="Filter exercises by name, muscle group, or equipment"
        placeholder="Search by lift, muscle, or equipment…"
        placeholderTextColor={palette.inkTertiary}
        value={query}
        onChangeText={setQuery}
        style={[
          styles.searchInput,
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

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.filterRow, { gap: spacing.xs }]}>
          <Pressable
            testID="library-filter-all"
            accessibilityRole="button"
            accessibilityState={{ selected: muscleFilter === '' }}
            onPress={() => {
              haptics.lightTick();
              setMuscleFilter('');
            }}
            style={[
              styles.filterChip,
              {
                minHeight: targets.min,
                backgroundColor: muscleFilter === '' ? palette.ctaFill : palette.well,
                borderColor: muscleFilter === '' ? palette.accentBorder : palette.wellBorder,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text style={{ color: muscleFilter === '' ? palette.ctaInk : palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              All Muscles
            </Text>
          </Pressable>
          {CANONICAL_MUSCLE_ORDER.map((muscle) => {
            const active = muscleFilter === muscle;
            return (
              <Pressable
                key={muscle}
                testID={`library-filter-${muscle}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  haptics.lightTick();
                  setMuscleFilter(muscle);
                }}
                style={[
                  styles.filterChip,
                  {
                    minHeight: targets.min,
                    backgroundColor: active ? palette.ctaFill : palette.well,
                    borderColor: active ? palette.accentBorder : palette.wellBorder,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <Text style={{ color: active ? palette.ctaInk : palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                  {formatMuscleLabel(muscle)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );

  return (
    <EditorialSurface>
      <FlashList
        data={filteredExercises}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingHorizontal: spacing.xl,
          paddingBottom: Math.max(insets.bottom, spacing.xxl * 2),
        }}
        renderItem={({ item }) => {
          const entry = summaryIndex.get(item.id);
          return (
            <Pressable
              testID={`library-item-${item.id}`}
              accessibilityRole="button"
              accessibilityLabel={`Open progress dossier for ${item.name}`}
              onPress={() => {
                haptics.keyTap();
                onOpenLiftDossier(item.id);
              }}
              style={[
                styles.rowCard,
                elevation.surface,
                {
                  minHeight: targets.primary * 1.15,
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderTopColor: palette.specularRim,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  marginBottom: spacing.xs,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                  {item.name}
                </Text>
                <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize, marginTop: 2 }}>
                  {`${formatMuscleLabel(item.primaryMuscle)}  /  ${item.equipment}`}
                </Text>
              </View>
              {entry?.bestE1rmKg ? (
                <Text style={[styles.tabnum, { color: palette.accent, fontFamily: fonts.monoBold, fontSize: typeScale.monoMeta.fontSize }]}>
                  {`Est. ${formatLoadWithUnit(entry.bestE1rmKg, unit)}`}
                </Text>
              ) : (
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                  View ›
                </Text>
              )}
            </Pressable>
          );
        }}
      />

      <EditorialSheet
        sheetId="custom-exercise-sheet"
        visible={customSheetOpen}
        onDismiss={() => setCustomSheetOpen(false)}
        detents={['auto', 0.72]}
        testID="custom-exercise-sheet"
      >
        <View style={{ gap: spacing.md }}>
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: typeScale.sheetTitle.fontSize }}>
            New Custom Exercise
          </Text>
          <TextInput
            testID="custom-ex-name-input"
            accessibilityLabel="Custom exercise name"
            accessibilityHint="Name for your custom exercise"
            placeholder="e.g. Chest-Supported T-Bar Row"
            placeholderTextColor={palette.inkTertiary}
            value={newName}
            onChangeText={setNewName}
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

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              PRIMARY MUSCLE
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={[styles.filterRow, { gap: spacing.xs }]}>
                {CANONICAL_MUSCLE_ORDER.map((m) => (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    accessibilityState={{ selected: newMuscle === m }}
                    onPress={() => {
                      haptics.lightTick();
                      setNewMuscle(m);
                    }}
                    style={[
                      styles.filterChip,
                      {
                        minHeight: targets.min,
                        backgroundColor: newMuscle === m ? palette.ctaFill : palette.well,
                        borderColor: newMuscle === m ? palette.accentBorder : palette.wellBorder,
                        borderRadius: radii.pill,
                        paddingHorizontal: spacing.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: newMuscle === m ? palette.ctaInk : palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      {formatMuscleLabel(m)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              EQUIPMENT TYPE
            </Text>
            <SlidingTrackSelector
              selectedValue={newEquipment}
              onChange={(val) => setNewEquipment(val as EquipmentType)}
              options={EQUIPMENT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </View>

          <TactileButton
            testID="custom-ex-save-btn"
            label="Save Custom Exercise"
            variant="primary"
            disabled={!newName.trim()}
            onPress={() => void handleCreateCustom()}
          />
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
  addPill: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchInput: {
    borderWidth: 1,
    minHeight: 46,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterChip: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
