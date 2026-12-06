import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { SystemicReadinessStatus } from '../../domain/fatigue';
import type { ReadinessMode } from '../../state/readinessStore';
import { useTheme } from '../../theme/ThemeProvider';
import { SheetScaffold } from '../primitives/SheetScaffold';

const MODES: ReadonlyArray<{
  readonly value: ReadinessMode;
  readonly title: string;
  readonly description: string;
  readonly targetRir: number;
}> = [
  {
    value: 'recover',
    title: 'RECOVER',
    description: "Leave extra room today; target 3 reps in reserve.",
    targetRir: 3,
  },
  {
    value: 'steady',
    title: 'STEADY',
    description: 'Use the standard progression target of 2 reps in reserve.',
    targetRir: 2,
  },
  {
    value: 'push',
    title: 'PUSH',
    description: 'Use 1 rep in reserve before increasing load.',
    targetRir: 1,
  },
];

export interface ReadinessDialSheetProps {
  readonly visible: boolean;
  readonly valuePct?: number;
  readonly status?: SystemicReadinessStatus;
  readonly mode: ReadinessMode;
  readonly onSelect: (mode: ReadinessMode) => void;
  readonly onClose: () => void;
}

export function ReadinessDialSheet({
  visible,
  valuePct,
  status,
  mode,
  onSelect,
  onClose,
}: ReadinessDialSheetProps): React.JSX.Element {
  const tokens = useTheme();

  return (
    <SheetScaffold
      visible={visible}
      title="Training readiness"
      subtitle={
        valuePct === undefined
          ? "Adjust today's progression target"
          : `${valuePct}% · ${status?.toUpperCase() ?? 'READINESS'} recovery estimate`
      }
      onClose={onClose}
    >
      <View style={styles.options}>
        {MODES.map((option) => {
          const selected = mode === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${option.title}, target ${option.targetRir} reps in reserve`}
              onPress={() => onSelect(option.value)}
              style={[
                styles.option,
                {
                  backgroundColor: selected
                    ? tokens.color.accent.emberTint
                    : tokens.color.bg.surface1,
                  borderColor: selected
                    ? tokens.color.accent.ember
                    : tokens.color.border.hairline,
                },
              ]}
            >
              <View style={styles.copy}>
                <Text
                  style={[
                    styles.title,
                    {
                      color: selected
                        ? tokens.color.accent.ember
                        : tokens.color.text.primary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {option.title}
                </Text>
                <Text
                  style={[
                    styles.description,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {option.description}
                </Text>
              </View>
              <Text
                style={[
                  styles.rir,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                @{option.targetRir}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  options: {
    gap: 10,
  },
  option: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  copy: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 11,
    letterSpacing: 0.9,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  rir: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
