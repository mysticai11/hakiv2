import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeBodyWeightProgress,
  computePeriodAnalytics,
  computeWeeklySplitStreak,
  getIsoWeekStartKey,
} from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER } from '../../src/domain/exercises/catalog';
import {
  formatBodyweight,
  formatBodyweightDelta,
  formatDateShort,
  formatMuscleLabel,
  formatTonnage,
} from '../../src/domain/formatters';
import { getProgramTrainingDaysCount } from '../../src/domain/program';
import { haptics } from '../../src/native/haptics';
import type { MainTabParamList, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { OnboardingFlow } from '../../src/ui/onboarding/OnboardingFlow';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { StatStrip, type StatStripItem } from '../../src/ui/primitives/StatStrip';
import { ProfileSheet } from '../../src/ui/profile/ProfileSheet';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Today'>,
  NativeStackScreenProps<RootStackParamList>
>;

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Today Dashboard (`app/(tabs)/today.tsx`):
 * - Single hero active-session card (single `<LiveSessionClock />`, single set progress line,
 *   clean `Continue <Workout>` CTA — zero triple `0/16` repetition).
 * - 3-metric `StatStrip`: Streak (DEC-1 weekly target), This week (progress bar), 7d load.
 * - `Weekly muscle targets` card sourced exclusively from `activeProgram?.targets`.
 * - `Body weight` card with `Body ›` link (never `History ›`) and neutral `—` on `0.0` delta.
 * - <= 3 taps from cold launch to first logged set.
 */
export function TodayScreen({ navigation }: Props): React.JSX.Element {
  const tokens = useTheme();
  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const hydrate = useActiveSessionStore((s) => s.hydrate);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const unit = usePreferencesStore((s) => s.unit);
  const [profileSheetVisible, setProfileSheetVisible] = useState(false);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const activeProgram = profile?.program ?? null;

  const targetDaysPerWeek = useMemo(
    () => (activeProgram ? Math.max(1, getProgramTrainingDaysCount(activeProgram)) : 3),
    [activeProgram]
  );

  const streak = useMemo(
    () => computeWeeklySplitStreak(workouts, targetDaysPerWeek, todayKey),
    [workouts, targetDaysPerWeek, todayKey]
  );

  const period7d = useMemo(
    () => computePeriodAnalytics(workouts, 7, todayKey, profile?.customExercises ?? []),
    [workouts, todayKey, profile?.customExercises]
  );

  // Current ISO week muscle working sets (Monday..Today)
  const weeklyMuscleDone = useMemo(() => {
    const weekStart = getIsoWeekStartKey(todayKey);
    const inWeek = workouts.filter((w) => w.dateKey >= weekStart && w.dateKey <= todayKey);
    return computePeriodAnalytics(inWeek, 7, todayKey, profile?.customExercises ?? []).muscleSets;
  }, [workouts, todayKey, profile?.customExercises]);

  const bwProgress = useMemo(
    () => computeBodyWeightProgress(profile?.weights ?? [], profile?.weightGoal ?? null),
    [profile?.weights, profile?.weightGoal]
  );

  const nextScheduledDay = useMemo(() => {
    if (!activeProgram || activeProgram.days.length === 0) return null;
    const slot = activeProgram.weekSchedule[String(new Date().getDay())];
    const matched =
      slot && !slot.rest && slot.dayId
        ? activeProgram.days.find((d) => d.id === slot.dayId) ?? null
        : null;
    return matched ?? activeProgram.days[0] ?? null;
  }, [activeProgram]);

  const activeSessionProgress = useMemo(() => {
    if (!activeSession) return { completed: 0, total: 0 };
    let completed = 0;
    let total = 0;
    for (const ex of activeSession.exercises) {
      for (const s of ex.sets) {
        if (s.setType === 'warmup') continue;
        total += 1;
        if (s.isCompleted) completed += 1;
      }
    }
    return { completed, total };
  }, [activeSession]);

  const statItems: readonly StatStripItem[] = useMemo(() => {
    const weekFrac =
      streak.targetDaysPerWeek > 0
        ? Math.min(1, streak.currentWeekCompletedDays / streak.targetDaysPerWeek)
        : 0;
    const load = formatTonnage(period7d.volumeKg, unit, { compactTonnes: true });
    return [
      {
        id: 'streak',
        label: 'Streak',
        value: `${streak.currentStreakWeeks} wk`,
        subLabel: `${streak.targetDaysPerWeek}/wk goal`,
        accent: streak.currentStreakWeeks > 0,
      },
      {
        id: 'this_week',
        label: 'This week',
        value: `${streak.currentWeekCompletedDays}/${streak.targetDaysPerWeek}`,
        progressFraction: weekFrac,
      },
      {
        id: 'load_7d',
        label: '7d load',
        value: load.compact,
        subLabel:
          period7d.volumeDeltaPct !== null
            ? `${period7d.volumeDeltaPct > 0 ? '+' : ''}${period7d.volumeDeltaPct}%`
            : undefined,
      },
    ];
  }, [streak, period7d, unit]);

  const targetedMuscles = useMemo(() => {
    const targets = activeProgram?.targets ?? {};
    return CANONICAL_MUSCLE_ORDER.filter((m) => (targets[m] ?? 0) > 0).map((m) => ({
      id: m,
      label: formatMuscleLabel(m),
      done: weeklyMuscleDone[m] ?? 0,
      target: targets[m] ?? 0,
    }));
  }, [activeProgram?.targets, weeklyMuscleDone]);

  const handleStartToday = async (): Promise<void> => {
    if (!nextScheduledDay) {
      navigation.navigate('Train');
      return;
    }
    const created = await startProgramDaySession(nextScheduledDay, todayKey);
    navigation.navigate('WorkoutLogger', { id: created.id });
  };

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
          {/* Editorial Date & Greeting Header with Profile + Settings actions */}
          <View style={styles.headerRow}>
            <View style={styles.header}>
              <Text
                style={[
                  styles.dateLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {formatDateShort(todayKey).toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.screenTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.h1,
                  },
                ]}
              >
                Today
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open profile"
                hitSlop={8}
                onPress={() => {
                  haptics.lightTick();
                  setProfileSheetVisible(true);
                }}
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: tokens.color.control.secondaryBg,
                    borderColor: tokens.color.control.secondaryBorder,
                    borderRadius: tokens.radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.iconBtnText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                    },
                  ]}
                >
                  {(profile?.name ?? 'H').trim().slice(0, 1).toUpperCase()}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open settings"
                hitSlop={8}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Settings');
                }}
                style={[
                  styles.iconBtn,
                  {
                    backgroundColor: tokens.color.control.secondaryBg,
                    borderColor: tokens.color.control.secondaryBorder,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={[styles.iconBtnText, { color: tokens.color.text.primary }]}>⚙</Text>
              </Pressable>
            </View>
          </View>

          {/* Single Hero Session Card */}
          {activeSession ? (
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.accent,
                  borderRadius: tokens.radius.card,
                },
              ]}
            >
              <View style={styles.heroTopRow}>
                <Text
                  style={[
                    styles.heroKicker,
                    { color: tokens.color.accent.ember },
                  ]}
                >
                  {activeSession.isPaused ? 'Paused session' : 'Active session'}
                </Text>
                <LiveSessionClock />
              </View>

              <Text
                numberOfLines={2}
                style={[
                  styles.heroTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.h2,
                  },
                ]}
              >
                {activeSession.name}
              </Text>

              <Text
                style={[
                  styles.heroSub,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {activeSessionProgress.completed} of {activeSessionProgress.total} working sets logged
              </Text>

              <Button
                label={`Continue ${activeSession.name}`}
                tier="primary"
                fullWidth
                onPress={() =>
                  navigation.navigate('WorkoutLogger', { id: activeSession.id })
                }
              />
            </View>
          ) : (
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.card,
                },
              ]}
            >
              <Text style={[styles.heroKicker, { color: tokens.color.text.muted }]}>
                {activeProgram?.name ?? 'Training plan'}
              </Text>

              <Text
                numberOfLines={2}
                style={[
                  styles.heroTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.h2,
                  },
                ]}
              >
                {nextScheduledDay ? nextScheduledDay.title : 'Ready to lift'}
              </Text>

              <Text style={[styles.heroSub, { color: tokens.color.text.secondary }]}>
                {nextScheduledDay
                  ? `${nextScheduledDay.lifts.length} lifts scheduled · tap once to open logger`
                  : 'Pick a program day or start an empty workout from Train.'}
              </Text>

              <Button
                label={
                  nextScheduledDay ? `Start ${nextScheduledDay.title}` : 'Open Train'
                }
                tier="primary"
                fullWidth
                onPress={() => void handleStartToday()}
              />
            </View>
          )}

          {/* 3-Metric StatStrip */}
          <StatStrip items={statItems} />

          {/* Weekly Muscle Targets Card (sourced from activeProgram?.targets) */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.color.bg.card,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.card,
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Text
                style={[
                  styles.cardTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.body,
                  },
                ]}
              >
                Weekly muscle targets
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Inspect muscle distribution in Stats"
                hitSlop={10}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('History', { initialTab: 'stats', focusMuscles: true });
                }}
                style={styles.linkBtn}
              >
                <Text style={[styles.linkText, { color: tokens.color.text.secondary }]}>
                  Stats ›
                </Text>
              </Pressable>
            </View>

            {targetedMuscles.length === 0 ? (
              <Text style={[styles.emptyCopy, { color: tokens.color.text.secondary }]}>
                Configure your program schedule in Train to track weekly muscle set targets.
              </Text>
            ) : (
              <View style={styles.muscleList}>
                {targetedMuscles.map((row) => {
                  const pct =
                    row.target > 0 ? Math.min(100, Math.round((row.done / row.target) * 100)) : 0;
                  return (
                    <View key={row.id} style={styles.muscleRow}>
                      <View style={styles.muscleRowTop}>
                        <Text
                          style={[
                            styles.muscleName,
                            { color: tokens.color.text.primary },
                          ]}
                        >
                          {row.label}
                        </Text>
                        <Text
                          style={[
                            styles.muscleCount,
                            {
                              color:
                                row.done >= row.target
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.secondary,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {row.done}/{row.target}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.track,
                          {
                            backgroundColor: tokens.color.bg.well,
                            borderRadius: tokens.radius.full,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.fill,
                            {
                              width: `${pct}%`,
                              backgroundColor:
                                row.done >= row.target
                                  ? tokens.color.accent.ember
                                  : tokens.color.border.selected,
                              borderRadius: tokens.radius.full,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Body Weight Card (Body > link, neutral em-dash on 0.0 delta, zero calories) */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: tokens.color.bg.card,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.card,
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Text
                style={[
                  styles.cardTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.body,
                  },
                ]}
              >
                Body weight
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Body tracker"
                hitSlop={10}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Body');
                }}
                style={styles.linkBtn}
              >
                <Text style={[styles.linkText, { color: tokens.color.text.secondary }]}>
                  Body ›
                </Text>
              </Pressable>
            </View>

            <View style={styles.bwRow}>
              <Text
                style={[
                  styles.bwValue,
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
                  styles.bwDelta,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {formatBodyweightDelta(bwProgress.weeklyDeltaKg, unit)}
              </Text>
            </View>

            <Text style={[styles.bwSummary, { color: tokens.color.text.secondary }]}>
              {bwProgress.summary}
            </Text>
          </View>
        </ScrollView>
      </ScreenStateFrame>

      <ProfileSheet
        visible={profileSheetVisible}
        onClose={() => setProfileSheetVisible(false)}
      />

      <OnboardingFlow
        visible={status === 'ready' && Boolean(profile) && !profile?.hasCompletedSetup}
        onStartFirstWorkout={() => void handleStartToday()}
        onFinishLater={() => undefined}
      />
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 2,
  },
  header: {
    gap: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  dateLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  screenTitle: {
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  heroCard: {
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroKicker: {
    fontSize: 13,
    fontWeight: '600',
  },
  heroTitle: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 4,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontWeight: '600',
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 18,
  },
  muscleList: {
    gap: 10,
  },
  muscleRow: {
    gap: 5,
  },
  muscleRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  muscleName: {
    fontSize: 14,
    fontWeight: '500',
  },
  muscleCount: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 5,
    overflow: 'hidden',
  },
  fill: {
    height: 5,
  },
  linkBtn: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '500',
  },
  bwRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  bwValue: {
    fontSize: 26,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bwDelta: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bwSummary: {
    fontSize: 13,
    lineHeight: 18,
  },
});
