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
import { computeExercisePRRecords } from '../../src/domain/analytics';
import {
  CANONICAL_MUSCLE_ORDER,
  EXERCISE_CATALOG,
} from '../../src/domain/exercises/catalog';
import { formatE1RM, formatMuscleLabel } from '../../src/domain/formatters';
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
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  XIcon,
} from '../../src/ui/icons/HakiIcons';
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
 * Borderless 2026 Exercise Library Screen:
 * - Recessed search well + hairline-separated FlashList ledger (zero per-row card outlines).
 * - Unwrapped 1–2 line exercise names + equipment metadata.
 */
export function ExerciseLibraryScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const addCustomExercise = useActiveSessionStore((s) => s.addCustomExercise);
  const unit = usePreferencesStore((s) => s.unit);

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<CanonicalMuscleId | 'all'>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentType | 'all'>('all');
  const [analyticsTarget, setAnalyticsTarget] = useState<{
    readonly id: string;
    readonly name: string;
  } | null>(null);

  const [createVisible, setCreateVisible] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<CanonicalMuscleId>('chest');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('dumbbell');

  const allExercises = useMemo<ExerciseDefinition[]>(
    () => [...(profile?.customExercises ?? []), ...EXERCISE_CATALOG],
    [profile?.customExercises]
  );

  const bestE1rmByExercise = useMemo(() => {
    const map = new Map<string, number>();
    const workouts = profile?.workouts ?? [];
    const custom = profile?.customExercises ?? [];
    if (workouts.length === 0) return map;
    const seen = new Set<string>();
    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (seen.has(ex.exerciseId)) continue;
        seen.add(ex.exerciseId);
        const rec = computeExercisePRRecords(workouts, ex.exerciseId, custom);
        if (rec.bestE1rm) {
          map.set(ex.exerciseId, rec.bestE1rm.e1rmKg);
        }
      }
    }
    return map;
  }, [profile?.workouts, profile?.customExercises]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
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
  }, [allExercises, query, muscleFilter, equipmentFilter]);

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
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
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
        <View
          style={[
            styles.searchWell,
            {
              backgroundColor: tokens.color.bg.well,
              borderRadius: tokens.radius.sm,
              boxShadow: tokens.shadow.well,
            },
          ]}
        >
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
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={6}
              onPress={() => {
                haptics.lightTick();
                setQuery('');
              }}
              style={styles.clearBtn}
            >
              <XIcon size={16} color={tokens.color.text.muted} />
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsVerticalScrollIndicator={false}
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
                      ? tokens.color.bg.surface2
                      : tokens.color.bg.well,
                    borderColor: selected
                      ? tokens.color.accent.ember
                      : tokens.color.border.hairline,
                    borderWidth: 1,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: selected
                        ? tokens.color.text.primary
                        : tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: selected
                        ? tokens.typography.weight.semibold
                        : tokens.typography.weight.medium,
                    },
                  ]}
                >
                  {m === 'all' ? 'All' : formatMuscleLabel(m)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <ScrollView
          horizontal
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(['all', ...EQUIPMENT_OPTIONS] as const).map((eq) => {
            const selected = equipmentFilter === eq;
            const label =
              eq === 'all' ? 'All gear' : eq.charAt(0).toUpperCase() + eq.slice(1);
            return (
              <Pressable
                key={eq}
                accessibilityRole="button"
                accessibilityLabel={`Filter by equipment ${label}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  haptics.lightTick();
                  setEquipmentFilter(eq);
                }}
                style={[
                  styles.equipChip,
                  {
                    backgroundColor: selected
                      ? tokens.color.bg.surface2
                      : tokens.color.bg.well,
                    borderColor: selected
                      ? tokens.color.accent.ember
                      : tokens.color.border.hairline,
                    borderWidth: 1,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.equipChipText,
                    {
                      color: selected
                        ? tokens.color.text.primary
                        : tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: selected
                        ? tokens.typography.weight.semibold
                        : tokens.typography.weight.medium,
                    },
                  ]}
                >
                  {label}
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
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          renderItem={({ item, index }) => {
            const bestE1rmKg = bestE1rmByExercise.get(item.id);
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View analytics for ${item.name}`}
                onPress={() => {
                  haptics.lightTick();
                  setAnalyticsTarget({ id: item.id, name: item.name });
                }}
                style={({ pressed }) => [
                  styles.rowItem,
                  {
                    backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                  },
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <View style={styles.flexOne}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.exName,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      styles.exMeta,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {`${formatMuscleLabel(item.primaryMuscle)} · ${item.equipment.toUpperCase()} · ${item.reps}${item.isCustom ? ' · CUSTOM' : ''}`}
                  </Text>
                </View>
                {bestE1rmKg !== undefined && (
                  <View
                    style={[
                      styles.e1rmBadge,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderRadius: tokens.radius.xs,
                        boxShadow: tokens.shadow.well,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.e1rmBadgeText,
                        {
                          color: tokens.color.accent.ember,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {formatE1RM(bestE1rmKg, unit)}
                    </Text>
                  </View>
                )}
                <ChevronRightIcon size={16} color={tokens.color.text.muted} />
              </Pressable>
            );
          }}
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
          <Text
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Name
          </Text>
          <TextInput
            accessibilityLabel="Custom exercise name"
            placeholder="e.g. Chest-Supported T-Bar Row"
            placeholderTextColor={tokens.color.text.muted}
            value={customName}
            onChangeText={setCustomName}
            style={[
              styles.modalInput,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.sm,
                boxShadow: tokens.shadow.well,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          />

          <Text
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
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
                  onPress={() => {
                    haptics.lightTick();
                    setCustomMuscle(m);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? tokens.color.accent.emberTint
                        : tokens.color.bg.well,
                      borderRadius: tokens.radius.sm,
                      boxShadow: selected ? undefined : tokens.shadow.well,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? tokens.color.accent.ember
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: selected
                          ? tokens.typography.weight.semibold
                          : tokens.typography.weight.medium,
                      },
                    ]}
                  >
                    {formatMuscleLabel(m)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Equipment
          </Text>
          <View style={styles.wrapRow}>
            {EQUIPMENT_OPTIONS.map((eq) => {
              const selected = customEquipment === eq;
              return (
                <Pressable
                  key={eq}
                  accessibilityRole="button"
                  accessibilityLabel={`Select equipment ${eq}`}
                  onPress={() => {
                    haptics.lightTick();
                    setCustomEquipment(eq);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? tokens.color.accent.emberTint
                        : tokens.color.bg.well,
                      borderRadius: tokens.radius.sm,
                      boxShadow: selected ? undefined : tokens.shadow.well,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? tokens.color.accent.ember
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: selected
                          ? tokens.typography.weight.semibold
                          : tokens.typography.weight.medium,
                      },
                    ]}
                  >
                    {eq}
                  </Text>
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
  screenTitle: {
    fontSize: 17,
  },
  filterBlock: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  searchWell: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: 14,
    paddingEnd: 6,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    fontSize: 15,
  },
  clearBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInput: {
    minHeight: 48,
    paddingHorizontal: 14,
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
    minHeight: 40,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
  },
  equipChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipChipText: {
    fontSize: 11,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 48,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    minHeight: 56,
    gap: 10,
  },
  exName: {
    fontSize: 15,
    lineHeight: 20,
  },
  exMeta: {
    fontSize: 11,
    marginTop: 3,
    letterSpacing: 0.4,
  },
  e1rmBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  e1rmBadgeText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  modalStack: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 13,
  },
});
