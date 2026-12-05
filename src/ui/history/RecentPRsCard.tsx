import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatChartDate,
  formatE1RM,
  formatSetSummary,
} from '../../domain/formatters';
import type { WeightUnit } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { useTheme } from '../../theme/ThemeProvider';
import { ChevronRightIcon } from '../icons/HakiIcons';

export interface RecentPRItem {
  readonly id: string;
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly isBodyweight: boolean;
  readonly weightKg: number | null;
  readonly reps: number;
  readonly e1rmKg: number | null;
  readonly dateKey: string;
}

export interface RecentPRsCardProps {
  readonly items: readonly RecentPRItem[];
  readonly unit: WeightUnit;
  readonly onSelectExercise: (exerciseId: string, exerciseName: string) => void;
  readonly onViewAll?: () => void;
}

/**
 * Borderless 2026 Self-Comparison Recent PRs Ledger:
 * - Zero `#1–#6` cross-exercise rank badges.
 * - Unwrapped 1–2 line exercise names.
 * - Tapping any row opens `ExerciseAnalyticsSheet` for that lift.
 */
export function RecentPRsCard({
  items,
  unit,
  onSelectExercise,
  onViewAll,
}: RecentPRsCardProps): React.JSX.Element {
  const tokens = useTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.color.bg.surface1,
          borderRadius: tokens.radius.card,
          boxShadow: tokens.shadow.surface,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <Text
          style={[
            styles.title,
            {
              color: tokens.color.text.primary,
              fontSize: tokens.typography.size.body,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Recent PRs
        </Text>
        {onViewAll && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all personal records"
            hitSlop={8}
            onPress={() => {
              haptics.lightTick();
              onViewAll();
            }}
            style={styles.linkBtn}
          >
            <Text
              style={[
                styles.linkText,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.medium,
                },
              ]}
            >
              All PRs
            </Text>
            <ChevronRightIcon size={14} color={tokens.color.text.secondary} />
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <Text
          style={[
            styles.emptyCopy,
            {
              color: tokens.color.text.secondary,
              fontFamily: tokens.typography.family.body,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          New estimated 1RM milestones (1–10 reps) appear here as you progress across sessions.
        </Text>
      ) : (
        <View style={styles.list}>
          {items.map((item, idx) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`View analytics for ${item.exerciseName}`}
              onPress={() => {
                haptics.lightTick();
                onSelectExercise(item.exerciseId, item.exerciseName);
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
              <View style={styles.leftCol}>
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
                  {item.exerciseName}
                </Text>
                <Text
                  style={[
                    styles.metaMono,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {formatChartDate(item.dateKey)}
                </Text>
              </View>

              <View style={styles.rightCol}>
                <Text
                  style={[
                    styles.setMono,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {formatSetSummary(
                    { weightKg: item.weightKg, reps: item.reps },
                    item.isBodyweight,
                    unit
                  )}
                </Text>
                {item.e1rmKg !== null && (
                  <Text
                    style={[
                      styles.metaMono,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {`Est. 1RM ${formatE1RM(item.e1rmKg, unit)}`}
                  </Text>
                )}
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    letterSpacing: -0.2,
  },
  linkBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  linkText: {
    fontSize: 13,
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 19,
  },
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    minHeight: 54,
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  exName: {
    fontSize: 15,
    lineHeight: 20,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  setMono: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  metaMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
