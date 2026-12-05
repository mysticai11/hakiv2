import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { EXERCISE_CATALOG } from '../../domain/exercises/catalog';
import { formatMuscleLabel } from '../../domain/formatters';
import type { ExerciseDefinition } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { PlatformKeyboardAwareScrollView } from '../primitives/KeyboardShell';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface ExercisePickerSheetProps {
  readonly visible: boolean;
  readonly title?: string;
  readonly customExercises?: readonly ExerciseDefinition[];
  readonly onSelect: (exerciseId: string) => void;
  readonly onClose: () => void;
}

/**
 * Unwrapped 2-Line Exercise Picker Sheet (Stage 6 M6.3):
 * - Uses `KeyboardAwareScrollView` with `bottomOffset={24}` for smooth keyboard insets.
 * - Zero truncated exercise names (`numberOfLines={2}`).
 */
export function ExercisePickerSheet({
  visible,
  title = 'Select exercise',
  customExercises = [],
  onSelect,
  onClose,
}: ExercisePickerSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const all = [...customExercises, ...EXERCISE_CATALOG];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
    );
  }, [customExercises, query]);

  return (
    <SheetScaffold visible={visible} title={title} onClose={onClose}>
      <PlatformKeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.stack}
      >
        <TextInput
          accessibilityLabel="Filter exercises"
          placeholder="Search lifts by name or muscle…"
          placeholderTextColor={tokens.color.text.muted}
          value={query}
          onChangeText={setQuery}
          style={[
            styles.input,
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

        {items.slice(0, 40).map((ex, idx) => (
          <Pressable
            key={ex.id}
            accessibilityRole="button"
            accessibilityLabel={`Pick ${ex.name}`}
            onPress={() => {
              haptics.lightTick();
              onSelect(ex.id);
              setQuery('');
              onClose();
            }}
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
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              {ex.name}
            </Text>
            <Text
              style={[
                styles.meta,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {`${formatMuscleLabel(ex.primaryMuscle)} · ${ex.equipment.toUpperCase()}`}
            </Text>
          </Pressable>
        ))}
      </PlatformKeyboardAwareScrollView>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 2,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    marginBottom: 8,
  },
  row: {
    paddingHorizontal: 4,
    paddingVertical: 12,
    minHeight: 54,
    gap: 2,
  },
  name: {
    fontSize: 15,
    lineHeight: 20,
  },
  meta: {
    fontSize: 11,
    letterSpacing: 0.4,
  },
});
