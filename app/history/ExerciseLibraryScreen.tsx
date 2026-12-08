import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { buildExerciseSummaryIndex } from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER, searchExercises } from '../../src/domain/exercises/catalog';
import { formatLoadWithUnit, formatMuscleLabel } from '../../src/domain/formatters';
import type { CanonicalMuscleId, EquipmentType, ExerciseDefinition } from '../../src/domain/types';
import {
  EditorialSheet,
  EditorialSurface,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
} from '../../src/kit';
import { MotionInput, Press, press, useScrollDepth } from '../../src/motion';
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
  const scrollDepth = useScrollDepth({ baseSpotX: 0.42, baseSpotY: 0.3 });
  const bottomOverlayPadding = useBottomOverlayHeight();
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
      <ScreenHeader
        title="Exercise Library"
        subtitle={`${filteredExercises.length} exercises available offline`}
        backLabel="Programs"
        backTestID="library-back-btn"
        onBack={onBack}
        scrollDividerStyle={scrollDepth.headerDividerStyle}
        rightActions={
          <Press
            testID="library-add-custom-btn"
            depth={press.button}
            haptics={false}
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
                borderTopColor: palette.bevelTop,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
              + Custom Exercise
            </Text>
          </Press>
        }
      />

      <MotionInput
        testID="library-search-input"
        accessibilityLabel="Search exercise catalog"
        accessibilityHint="Filter exercises by name, muscle group, or equipment"
        placeholder="Search by exercise, muscle, or equipment…"
        value={query}
        onChangeText={setQuery}
      />

      <View style={styles.chipScrollWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingEnd: spacing.xxl }}
        >
          <View style={[styles.filterRow, { gap: spacing.xs }]}>
            <Press
              testID="library-filter-all"
              depth={press.button}
              haptics={false}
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
            </Press>
            {CANONICAL_MUSCLE_ORDER.map((muscle) => {
              const active = muscleFilter === muscle;
              return (
                <Press
                  key={muscle}
                  testID={`library-filter-${muscle}`}
                  depth={press.button}
                  haptics={false}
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
                </Press>
              );
            })}
          </View>
        </ScrollView>
        <View pointerEvents="none" style={styles.chipEdgeFade}>
          <Svg width={28} height={48} viewBox="0 0 28 48">
            <Defs>
              <LinearGradient id="libFilterFade" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={palette.ground} stopOpacity="0" />
                <Stop offset="1" stopColor={palette.ground} stopOpacity="0.96" />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={28} height={48} fill="url(#libFilterFade)" />
          </Svg>
        </View>
      </View>
    </View>
  );

  return (
    <EditorialSurface>
      <FlashList
        data={filteredExercises}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
        }}
        renderItem={({ item }) => {
          const entry = summaryIndex.get(item.id);
          return (
            <Press
              testID={`library-item-${item.id}`}
              depth={press.card}
              scaleOnTap="card"
              tilt={0}
              haptics={false}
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
                  borderTopColor: palette.bevelTop,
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
                  {`${formatMuscleLabel(item.primaryMuscle)}   ${item.equipment}`}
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
            </Press>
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
          <MotionInput
            testID="custom-ex-name-input"
            accessibilityLabel="Custom exercise name"
            accessibilityHint="Name for your custom exercise"
            placeholder="e.g. Chest-Supported T-Bar Row"
            value={newName}
            onChangeText={setNewName}
          />

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              PRIMARY MUSCLE
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={[styles.filterRow, { gap: spacing.xs }]}>
                {CANONICAL_MUSCLE_ORDER.map((m) => (
                  <Press
                    key={m}
                    depth={press.button}
                    haptics={false}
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
                  </Press>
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
