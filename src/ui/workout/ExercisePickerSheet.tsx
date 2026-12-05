import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { EXERCISE_CATALOG } from '../../domain/exercises/catalog';
import { formatMuscleLabel } from '../../domain/formatters';
import type { ExerciseDefinition } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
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
      <KeyboardAwareScrollView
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
              borderColor: tokens.color.border.strong,
              borderRadius: tokens.radius.sm,
            },
          ]}
        />

        {items.slice(0, 40).map((ex) => (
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
            style={[
              styles.row,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text
              numberOfLines={2}
              style={[styles.name, { color: tokens.color.text.primary }]}
            >
              {ex.name}
            </Text>
            <Text
              style={[
                styles.meta,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {`${formatMuscleLabel(ex.primaryMuscle)} · ${ex.equipment}`}
            </Text>
          </Pressable>
        ))}
      </KeyboardAwareScrollView>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 8,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
    marginBottom: 4,
  },
  row: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  meta: {
    fontSize: 12,
  },
});
