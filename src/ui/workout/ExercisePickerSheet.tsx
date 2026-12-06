import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CANONICAL_MUSCLE_ORDER, EXERCISE_CATALOG } from '../../domain/exercises/catalog';
import { formatMuscleLabel } from '../../domain/formatters';
import type { CanonicalMuscleId, EquipmentType, ExerciseDefinition } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { PlatformKeyboardAwareScrollView } from '../primitives/KeyboardShell';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface ExercisePickerSheetProps {
  readonly visible: boolean;
  readonly title?: string;
  readonly subtitle?: string;
  readonly customExercises?: readonly ExerciseDefinition[];
  readonly recentExerciseIds?: readonly string[];
  readonly onSelect: (exerciseId: string) => void;
  readonly onClose: () => void;
}

const EQUIPMENT_FILTERS: readonly { readonly value: '' | EquipmentType; readonly label: string }[] = [
  { value: '', label: 'All equip' },
  { value: 'barbell', label: 'Barbell' },
  { value: 'dumbbell', label: 'Dumbbell' },
  { value: 'cable', label: 'Cable' },
  { value: 'machine', label: 'Machine' },
  { value: 'bodyweight', label: 'Bodyweight' },
];

/**
 * Full Searchable Exercise Picker Sheet (`Sprint 2.4`):
 * - Includes ALL built-in + user `customExercises` (no 24/40-item truncation).
 * - Text search + muscle filter chips + equipment filter chips + recent lifts row.
 * - Minimum 48 dp touch rows with unwrapped 2-line exercise titles.
 */
export function ExercisePickerSheet({
  visible,
  title = 'Select exercise',
  subtitle,
  customExercises = [],
  recentExerciseIds = [],
  onSelect,
  onClose,
}: ExercisePickerSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<'' | CanonicalMuscleId>('');
  const [equipmentFilter, setEquipmentFilter] = useState<'' | EquipmentType>('');

  const allExercises = useMemo(() => {
    const map = new Map<string, ExerciseDefinition>();
    for (const ex of customExercises) {
      map.set(ex.id, ex);
    }
    for (const ex of EXERCISE_CATALOG) {
      if (!map.has(ex.id)) map.set(ex.id, ex);
    }
    return Array.from(map.values());
  }, [customExercises]);

  const recentItems = useMemo(() => {
    if (query.trim() || muscleFilter || equipmentFilter || recentExerciseIds.length === 0) {
      return [];
    }
    const byId = new Map(allExercises.map((ex) => [ex.id, ex]));
    const out: ExerciseDefinition[] = [];
    for (const id of recentExerciseIds) {
      const found = byId.get(id);
      if (found && !out.some((item) => item.id === found.id)) {
        out.push(found);
      }
      if (out.length >= 4) break;
    }
    return out;
  }, [allExercises, recentExerciseIds, query, muscleFilter, equipmentFilter]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (muscleFilter && ex.primaryMuscle !== muscleFilter) return false;
      if (equipmentFilter && ex.equipment !== equipmentFilter) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });
  }, [allExercises, query, muscleFilter, equipmentFilter]);

  const handlePick = (exId: string): void => {
    haptics.lightTick();
    onSelect(exId);
    setQuery('');
    onClose();
  };

  return (
    <SheetScaffold visible={visible} title={title} subtitle={subtitle} onClose={onClose}>
      <PlatformKeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.stack}
      >
        <TextInput
          accessibilityLabel="Filter exercises"
          placeholder="Search lifts by name, muscle, or equipment…"
          placeholderTextColor={tokens.color.text.muted}
          value={query}
          onChangeText={setQuery}
          style={[
            styles.input,
            {
              color: tokens.color.text.primary,
              backgroundColor: tokens.color.bg.well,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.sm,
              fontFamily: tokens.typography.family.body,
            },
          ]}
        />

        {/* Muscle Filter Rail */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRail}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="All muscles"
            onPress={() => {
              haptics.clockTick();
              setMuscleFilter('');
            }}
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  muscleFilter === '' ? tokens.color.control.selectedBg : tokens.color.bg.well,
                borderColor:
                  muscleFilter === '' ? tokens.color.accent.ember : tokens.color.border.hairline,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: muscleFilter === '' ? tokens.color.text.primary : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              All muscles
            </Text>
          </Pressable>
          {CANONICAL_MUSCLE_ORDER.map((m) => {
            const active = muscleFilter === m;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityLabel={`Filter by ${formatMuscleLabel(m)}`}
                onPress={() => {
                  haptics.clockTick();
                  setMuscleFilter(active ? '' : m);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? tokens.color.control.selectedBg
                      : tokens.color.bg.well,
                    borderColor: active
                      ? tokens.color.accent.ember
                      : tokens.color.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: active ? tokens.color.text.primary : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatMuscleLabel(m)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Equipment Filter Rail */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRail}
        >
          {EQUIPMENT_FILTERS.map((eq) => {
            const active = equipmentFilter === eq.value;
            return (
              <Pressable
                key={eq.value || 'all_eq'}
                accessibilityRole="button"
                accessibilityLabel={eq.label}
                onPress={() => {
                  haptics.clockTick();
                  setEquipmentFilter(active && eq.value !== '' ? '' : eq.value);
                }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active
                      ? tokens.color.control.selectedBg
                      : tokens.color.bg.well,
                    borderColor: active
                      ? tokens.color.accent.ember
                      : tokens.color.border.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color: active ? tokens.color.text.primary : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {eq.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {recentItems.length > 0 && (
          <View style={styles.recentBlock}>
            <Text
              style={[
                styles.sectionLabel,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.monoBold },
              ]}
            >
              RECENT LIFTS
            </Text>
            {recentItems.map((ex) => (
              <Pressable
                key={`recent_${ex.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Pick recent ${ex.name}`}
                onPress={() => handlePick(ex.id)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: pressed ? tokens.color.bg.surface2 : tokens.color.bg.well,
                    borderRadius: tokens.radius.sm,
                    paddingHorizontal: 10,
                  },
                ]}
              >
                <Text
                  numberOfLines={2}
                  style={[
                    styles.name,
                    { color: tokens.color.text.primary, fontFamily: tokens.typography.family.heading },
                  ]}
                >
                  {ex.name}
                </Text>
                <Text
                  style={[
                    styles.meta,
                    { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.mono },
                  ]}
                >
                  {`${formatMuscleLabel(ex.primaryMuscle)} · ${ex.equipment.toUpperCase()}`}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <Text
          style={[
            styles.sectionLabel,
            { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
          ]}
        >
          {`${items.length} ${items.length === 1 ? 'MOVEMENT' : 'MOVEMENTS'}`}
        </Text>

        {items.length === 0 ? (
          <Text
            style={[
              styles.emptyState,
              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.body },
            ]}
          >
            No matching exercises found.
          </Text>
        ) : (
          items.map((ex, idx) => (
            <Pressable
              key={ex.id}
              accessibilityRole="button"
              accessibilityLabel={`Pick ${ex.name}`}
              onPress={() => handlePick(ex.id)}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                },
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: tokens.color.border.hairline,
                },
              ]}
            >
              <Text
                numberOfLines={2}
                style={[
                  styles.name,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {ex.name}
              </Text>
              <Text
                style={[
                  styles.meta,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {`${formatMuscleLabel(ex.primaryMuscle)} · ${ex.equipment.toUpperCase()}${ex.isCustom ? ' · CUSTOM' : ''}`}
              </Text>
            </Pressable>
          ))
        )}
      </PlatformKeyboardAwareScrollView>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 8,
    paddingBottom: 24,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
  },
  chipRail: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 11,
    includeFontPadding: false,
  },
  recentBlock: {
    gap: 6,
    paddingTop: 4,
  },
  sectionLabel: {
    fontSize: 10.5,
    letterSpacing: 0.7,
    paddingTop: 4,
    includeFontPadding: false,
  },
  row: {
    minHeight: 52,
    paddingVertical: 10,
    gap: 3,
    justifyContent: 'center',
  },
  name: {
    fontSize: 15,
    lineHeight: 20,
    includeFontPadding: false,
  },
  meta: {
    fontSize: 11,
    letterSpacing: 0.5,
    includeFontPadding: false,
  },
  emptyState: {
    paddingVertical: 20,
    textAlign: 'center',
    fontSize: 13.5,
  },
});
