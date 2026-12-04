import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeBodyWeightProgress,
  computeWorkoutVolumeKg,
  getMonthlyTotals,
  getTopMuscles,
  getWorkingSetsCount,
} from '../../src/domain/analytics';
import {
  formatBodyweight,
  formatBodyweightDelta,
  formatDateShort,
  formatDuration,
  formatMuscleLabel,
  formatSessionCount,
  formatSetCount,
  formatTonnage,
} from '../../domain/formatters';
import type { MainTabParamList } from '../../navigation/types';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { ScreenStateFrame } from '../../ui/primitives/ChartLowData';
import { SegmentedControl } from '../../ui/primitives/SegmentedControl';

type Props = BottomTabScreenProps<MainTabParamList, 'History'>;
type HistorySection = 'sessions' | 'body';

/**
 * History & Body Preview Screen (Stage 4 foundation — expanded with Skia charts & calendar in Stage 5):
 * - Uses canonical `getMonthlyTotals()` (always includes latest session) and `getTopMuscles(workout, 3)`.
 * - Supports deep navigation from Today's `Body ›` link directly to the `Body` segment.
 */
export function HistoryScreen({ route }: Props): React.JSX.Element {
  const tokens = useTheme();
  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const hydrate = useActiveSessionStore((s) => s.hydrate);
  const unit = usePreferencesStore((s) => s.unit);

  const [section, setSection] = useState<HistorySection>(
    route.params?.initialSection ?? 'sessions'
  );

  useEffect(() => {
    if (route.params?.initialSection) {
      setSection(route.params.initialSection);
    }
  }, [route.params?.initialSection]);

  const monthlyRollups = useMemo(
    () => getMonthlyTotals(profile?.workouts ?? []),
    [profile?.workouts]
  );

  const bwProgress = useMemo(
    () => computeBodyWeightProgress(profile?.weights ?? [], profile?.weightGoal ?? null),
    [profile?.weights, profile?.weightGoal]
  );

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: tokens.color.bg.canvas }]}
    >
      <ScreenStateFrame
        status={
          status === 'loading'
            ? 'loading'
            : status === 'error'
              ? 'error'
              : !profile
                ? 'empty'
                : 'content'
        }
        errorMessage={errorMessage ?? undefined}
        onRetry={() => void hydrate()}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text
              style={[
                styles.title,
                {
                  color: tokens.color.text.primary,
                  fontSize: tokens.typography.size.h1,
                },
              ]}
            >
              History
            </Text>
          </View>

          <SegmentedControl<HistorySection>
            value={section}
            onChange={setSection}
            options={[
              { value: 'sessions', label: 'Sessions' },
              { value: 'body', label: 'Body' },
            ]}
          />

          {section === 'sessions' ? (
            monthlyRollups.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
                  },
                ]}
              >
                <Text style={[styles.emptyTitle, { color: tokens.color.text.primary }]}>
                  No completed workouts yet
                </Text>
                <Text style={[styles.emptyBody, { color: tokens.color.text.secondary }]}>
                  Finish your first workout in Train to populate monthly totals, muscle breakdowns, and progression trends.
                </Text>
              </View>
            ) : (
              monthlyRollups.map((month) => (
                <View key={month.monthKey} style={styles.monthSection}>
                  <View style={styles.monthHeader}>
                    <Text
                      style={[
                        styles.monthLabel,
                        { color: tokens.color.text.primary },
                      ]}
                    >
                      {month.label}
                    </Text>
                    <Text
                      style={[
                        styles.monthMeta,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {formatSessionCount(month.sessionCount)} · {formatSetCount(month.workingSets)} ·{' '}
                      {formatTonnage(month.totalVolumeKg, unit, { compactTonnes: true }).compact}
                    </Text>
                  </View>

                  {month.workouts.map((w) => {
                    const topMuscles = getTopMuscles(w, 3, profile?.customExercises ?? []);
                    return (
                      <View
                        key={w.id}
                        style={[
                          styles.workoutCard,
                          {
                            backgroundColor: tokens.color.bg.card,
                            borderColor: tokens.color.border.hairline,
                            borderRadius: tokens.radius.card,
                          },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.workoutName,
                              { color: tokens.color.text.primary },
                            ]}
                          >
                            {w.name}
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
                            {formatDateShort(w.dateKey)}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.metaMono,
                            {
                              color: tokens.color.text.secondary,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {formatDuration(w.durationMinutes)} · {formatSetCount(getWorkingSetsCount(w))} ·{' '}
                          {formatTonnage(computeWorkoutVolumeKg(w), unit).compact}
                        </Text>
                        {topMuscles.length > 0 && (
                          <Text style={[styles.muscleLine, { color: tokens.color.text.muted }]}>
                            {topMuscles.map(formatMuscleLabel).join(' · ')}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))
            )
          ) : (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.card,
                },
              ]}
            >
              <Text style={[styles.monthLabel, { color: tokens.color.text.primary }]}>
                Body weight trend
              </Text>
              <View style={styles.rowBetween}>
                <Text
                  style={[
                    styles.bwBig,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatBodyweight(bwProgress.latestKg, unit)}
                </Text>
                <Text
                  style={[
                    styles.metaMono,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {formatBodyweightDelta(bwProgress.weeklyDeltaKg, unit)}
                </Text>
              </View>
              <Text style={[styles.emptyBody, { color: tokens.color.text.secondary }]}>
                {bwProgress.summary}
              </Text>
            </View>
          )}
        </ScrollView>
      </ScreenStateFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  header: {
    gap: 2,
  },
  title: {
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  monthSection: {
    gap: 10,
  },
  monthHeader: {
    gap: 2,
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  monthMeta: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  workoutCard: {
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  workoutName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  metaMono: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  muscleLine: {
    fontSize: 12,
  },
  emptyCard: {
    borderWidth: 1,
    padding: 18,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  bwBig: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
