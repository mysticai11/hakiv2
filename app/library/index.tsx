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
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CANONICAL_MUSCLE_ORDER,
  EXERCISE_CATALOG,
} from '../../src/domain/exercises/catalog';
import { formatMuscleLabel } from '../../src/domain/formatters';
import type {
  CanonicalMuscleId,
  EquipmentType,
  ExerciseDefinition,
} from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ExerciseAnalyticsSheet } from '../../src/ui/analytics/ExerciseAnalyticsSheet';
import { Button } from '../../src/ui/primitives/Button';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

const EQUIPMENT_OPTIONS: readonly EquipmentType[] = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
];

/**
 * Exercise Library Screen (Stage 6 M6.3):
 * - High-speed `FlashList v2` across built-in + custom exercises.
 * - Unwrapped 1–2 line exercise names (zero truncated titles).
 * - Tap any exercise to inspect `ExerciseAnalyticsSheet`; create custom exercises inline.
 */
export function ExerciseLibraryScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const addCustomExercise = useActiveSessionStore((s) => s.addCustomExercise);
  const unit = usePreferencesStore((s) => s.unit);

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<CanonicalMuscleId | 'all'>('all');
  const [analyticsTarget, setAnalyticsTarget] = useState<{
    readonly id: string;
    readonly name: string;
  } | null>(null);

  // Create custom exercise modal
  const [createVisible, setCreateVisible] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<CanonicalMuscleId>('chest');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('dumbbell');

  const allExercises = useMemo<ExerciseDefinition[]>(
    () => [...(profile?.customExercises ?? []), ...EXERCISE_CATALOG],
    [profile?.customExercises]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter !== 'all' && ex.primaryMuscle !== muscleFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });
  }, [allExercises, query, muscleFilter]);

  const handleCreateCustom = async (): Promise<void> => {
    const clean = customName.trim();
    if (!clean) return;
    const def: ExerciseDefinition = {
      id: `custom_${Date.now()}`,
      name: clean,
      primaryMuscle: customMuscle,
      movementPattern: 'custom',
      equipment: customEquipment,
      swapGroup: customMuscle,
      sets: 3,
      reps: '8-12',
      rest: 90,
      cue: 'Controlled eccentric, full range of motion.',
      bodyweight: customEquipment === 'bodyweight',
      isCustom: true,
    };
    haptics.workoutSaved();
    await addCustomExercise(def);
    setCustomName('');
    setCreateVisible(false);
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Text style={[styles.backText, { color: tokens.color.text.primary }]}>‹ Back</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          style={[
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
            },
          ]}
        >
          Exercise library
        </Text>
        <Button
          label="+ Custom"
          tier="secondary"
          compact
          onPress={() => setCreateVisible(true)}
        />
      </View>

      <View style={styles.filterBlock}>
        <TextInput
          accessibilityLabel="Search exercises"
          placeholder="Search exercises or equipment…"
          placeholderTextColor={tokens.color.text.muted}
          value={query}
          onChangeText={setQuery}
          style={[
            styles.searchInput,
            {
              color: tokens.color.text.primary,
              backgroundColor: tokens.color.bg.well,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.sm,
            },
          ]}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(['all', ...CANONICAL_MUSCLE_ORDER] as const).map((m) => {
            const selected = muscleFilter === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityLabel={`Filter by ${m}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  haptics.lightTick();
                  setMuscleFilter(m);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? tokens.color.control.selectedBg
                      : tokens.color.control.secondaryBg,
                    borderColor: selected
                      ? tokens.color.control.selectedBorder
                      : tokens.color.control.secondaryBorder,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selected
                        ? tokens.color.control.selectedInk
                        : tokens.color.control.secondaryInk,
                    },
                  ]}
                >
                  {m === 'all' ? 'All' : formatMuscleLabel(m)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.flexOne}>
        <FlashList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View analytics for ${item.name}`}
              onPress={() => {
                haptics.lightTick();
                setAnalyticsTarget({ id: item.id, name: item.name });
              }}
              style={[
                styles.rowCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <View style={styles.flexOne}>
                <Text
                  numberOfLines={2}
                  style={[styles.exName, { color: tokens.color.text.primary }]}
                >
                  {item.name}
                </Text>
                <Text
                  style={[
                    styles.exMeta,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`${formatMuscleLabel(item.primaryMuscle)} · ${item.equipment}${item.isCustom ? ' · Custom' : ''}`}
                </Text>
              </View>
              <Text style={{ color: tokens.color.text.muted, fontSize: 16 }}>›</Text>
            </Pressable>
          )}
        />
      </View>

      <ExerciseAnalyticsSheet
        visible={analyticsTarget !== null}
        exerciseId={analyticsTarget?.id ?? null}
        exerciseName={analyticsTarget?.name ?? null}
        workouts={profile?.workouts ?? []}
        customExercises={profile?.customExercises ?? []}
        unit={unit}
        onClose={() => setAnalyticsTarget(null)}
      />

      <SheetScaffold
        visible={createVisible}
        title="New custom exercise"
        subtitle="Saved locally in your vault"
        onClose={() => setCreateVisible(false)}
        footer={
          <Button
            label="Add exercise"
            tier="primary"
            fullWidth
            disabled={customName.trim().length < 2}
            onPress={() => void handleCreateCustom()}
          />
        }
      >
        <View style={styles.modalStack}>
          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>Name</Text>
          <TextInput
            accessibilityLabel="Custom exercise name"
            placeholder="e.g. Chest-Supported T-Bar Row"
            placeholderTextColor={tokens.color.text.muted}
            value={customName}
            onChangeText={setCustomName}
            style={[
              styles.searchInput,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
            Primary muscle
          </Text>
          <View style={styles.wrapRow}>
            {CANONICAL_MUSCLE_ORDER.map((m) => {
              const selected = customMuscle === m;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  accessibilityLabel={`Select muscle ${m}`}
                  onPress={() => setCustomMuscle(m)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? tokens.color.control.selectedBg
                        : tokens.color.control.secondaryBg,
                      borderColor: selected
                        ? tokens.color.control.selectedBorder
                        : tokens.color.control.secondaryBorder,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: tokens.color.text.primary }]}>
                    {formatMuscleLabel(m)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>Equipment</Text>
          <View style={styles.wrapRow}>
            {EQUIPMENT_OPTIONS.map((eq) => {
              const selected = customEquipment === eq;
              return (
                <Pressable
                  key={eq}
                  accessibilityRole="button"
                  accessibilityLabel={`Select equipment ${eq}`}
                  onPress={() => setCustomEquipment(eq)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? tokens.color.control.selectedBg
                        : tokens.color.control.secondaryBg,
                      borderColor: selected
                        ? tokens.color.control.selectedBorder
                        : tokens.color.control.secondaryBorder,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: tokens.color.text.primary }]}>{eq}</Text>
                </Pressable>
              );
            })}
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
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    minHeight: 40,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  filterBlock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  searchInput: {
    minHeight: 46,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 4,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 48,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    gap: 10,
  },
  exName: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  exMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  modalStack: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
});
