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
 * Self-Comparison Recent PRs Card (replaces legacy cross-exercise Best Lifts):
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
          backgroundColor: tokens.color.bg.card,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.card,
          borderCurve: 'continuous',
          boxShadow: tokens.shadow.card,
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
            },
          ]}
        >
          Recent PRs
        </Text>
        {onViewAll && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all personal records"
            hitSlop={10}
            onPress={() => {
              haptics.lightTick();
              onViewAll();
            }}
          >
            <Text style={[styles.linkText, { color: tokens.color.text.secondary }]}>
              All PRs ›
            </Text>
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <Text style={[styles.emptyCopy, { color: tokens.color.text.secondary }]}>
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
              style={[
                styles.row,
                idx > 0 && {
                  borderTopWidth: 1,
                  borderTopColor: tokens.color.border.hairline,
                },
              ]}
            >
              <View style={styles.leftCol}>
                <Text
                  numberOfLines={2}
                  style={[styles.exName, { color: tokens.color.text.primary }]}
                >
                  {item.exerciseName}
                </Text>
                <Text
                  style={[
                    styles.metaMono,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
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
                      },
                    ]}
                  >
                    Est. 1RM {formatE1RM(item.e1rmKg, unit)}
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
    borderWidth: 1,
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
    fontWeight: '600',
  },
  linkText: {
    fontSize: 14,
    fontWeight: '500',
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 18,
  },
  list: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    minHeight: 52,
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  exName: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  setMono: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metaMono: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
