import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeE1RM,
  computePeriodAnalytics,
  computeWorkoutVolumeKg,
  getDaysInCalendarMonth,
  getMonthlyTotals,
  getTopMuscles,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  isWorkingSet,
  type MonthlyRollup,
} from '../../src/domain/analytics';
import {
  formatDateShort,
  formatDuration,
  formatMonthYear,
  formatMuscleLabel,
  formatSessionCount,
  formatSetCount,
  formatTonnage,
} from '../../src/domain/formatters';
import { getLocalDateKey, getScheduledProgramDay } from '../../src/domain/program';
import type { WorkoutRecord } from '../../src/domain/types';
import { MuscleHeatmap } from '../../src/graphics/anatomy/MuscleHeatmap';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../src/graphics/charts/WeeklyVolumeChart';
import { haptics } from '../../src/native/haptics';
import type {
  HistorySubTab,
  MainTabParamList,
  RootStackParamList,
} from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ExerciseAnalyticsSheet } from '../../src/ui/analytics/ExerciseAnalyticsSheet';
import { RecentPRsCard, type RecentPRItem } from '../../src/ui/history/RecentPRsCard';
import { RecapSheet } from '../../src/ui/posters/RecapSheet';
import { Button } from '../../src/ui/primitives/Button';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';

type HistoryListItem =
  | { readonly kind: 'month_header'; readonly id: string; readonly rollup: MonthlyRollup }
  | { readonly kind: 'workout_card'; readonly id: string; readonly workout: WorkoutRecord; readonly isLatest: boolean };

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function buildMonthGrid(monthPrefix: string): Array<string | null> {
  const [yStr, mStr] = monthPrefix.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const firstDow = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)).getUTCDay(); // 0=Sun..6=Sat
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;
  const totalDays = getDaysInCalendarMonth(monthPrefix);
  const cells: Array<string | null> = [];
  for (let i = 0; i < leadingBlanks; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) {
    cells.push(`${String(year)}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function shiftMonthPrefix(monthPrefix: string, deltaMonths: number): string {
  const [yStr, mStr] = monthPrefix.split('-');
  const dt = new Date(Date.UTC(Number(yStr) || 2026, (Number(mStr) || 1) - 1 + deltaMonths, 1, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function HistoryScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<MainTabParamList, 'History'>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const startEmptySession = useActiveSessionStore((s) => s.startEmptySession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const unit = usePreferencesStore((s) => s.unit);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const [subTab, setSubTab] = useState<HistorySubTab>(route.params?.initialTab ?? 'workouts');
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => todayKey.slice(0, 7));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [statsWindowDays, setStatsWindowDays] = useState<7 | 30 | 90>(30);
  const [recapVisible, setRecapVisible] = useState(false);
  const [analyticsTarget, setAnalyticsTarget] = useState<{
    readonly id: string;
    readonly name: string;
  } | null>(null);

  const statsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (route.params?.initialTab) {
      setSubTab(route.params.initialTab);
    }
    if (route.params?.focusMuscles) {
      setSubTab('stats');
      setTimeout(() => {
        statsScrollRef.current?.scrollTo({ y: 240, animated: true });
      }, 140);
    }
  }, [route.params?.initialTab, route.params?.focusMuscles]);

  const workouts = useMemo(
    () => (profile?.workouts ?? []).filter(hasCompletedWorkingSets),
    [profile?.workouts]
  );
  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  // Filtered workouts for the Workouts list
  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return workouts;
    return workouts.filter((w) => {
      if (w.name.toLowerCase().includes(q)) return true;
      if (w.notes?.toLowerCase().includes(q)) return true;
      return w.exercises.some((ex) => ex.name.toLowerCase().includes(q));
    });
  }, [workouts, searchQuery]);

  // Canonical monthly rollups — ALWAYS includes the featured Latest session inside its month header
  const monthlyRollups = useMemo(() => getMonthlyTotals(filteredWorkouts), [filteredWorkouts]);

  const flatHistoryItems = useMemo<HistoryListItem[]>(() => {
    const out: HistoryListItem[] = [];
    let latestAssigned = false;
    for (const rollup of monthlyRollups) {
      out.push({ kind: 'month_header', id: `m_${rollup.monthKey}`, rollup });
      for (const w of rollup.workouts) {
        const isLatest = !latestAssigned && searchQuery.trim().length === 0;
        if (isLatest) latestAssigned = true;
        out.push({ kind: 'workout_card', id: `w_${w.id}`, workout: w, isLatest });
      }
    }
    return out;
  }, [monthlyRollups, searchQuery]);

  // Calendar maps
  const workoutsByDate = useMemo(() => {
    const map = new Map<string, WorkoutRecord[]>();
    for (const w of workouts) {
      const list = map.get(w.dateKey) ?? [];
      list.push(w);
      map.set(w.dateKey, list);
    }
    return map;
  }, [workouts]);

  const prDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const w of workouts) {
      const hasPr = w.exercises.some((ex) => ex.sets.some((s) => isWorkingSet(s) && s.isPR));
      if (hasPr) set.add(w.dateKey);
    }
    return set;
  }, [workouts]);

  const weighInDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const wt of weights) {
      set.add(wt.dateKey);
    }
    return set;
  }, [weights]);

  const monthCells = useMemo(() => buildMonthGrid(calendarMonth), [calendarMonth]);
  const selectedDayWorkouts = workoutsByDate.get(selectedDateKey) ?? [];
  const selectedDayPlan = useMemo(
    () => getScheduledProgramDay(profile?.program ?? null, selectedDateKey),
    [profile?.program, selectedDateKey]
  );

  // Stats data
  const periodStats = useMemo(
    () => computePeriodAnalytics(workouts, statsWindowDays, todayKey, customExercises),
    [workouts, statsWindowDays, todayKey, customExercises]
  );

  const volumeChartPoints = useMemo<ChartDataPoint[]>(() => {
    return workouts
      .slice()
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
      .slice(-14)
      .map((w) => ({
        id: w.id,
        dateKey: w.dateKey,
        value: computeWorkoutVolumeKg(w),
      }));
  }, [workouts]);

  const recentPRs = useMemo<RecentPRItem[]>(() => {
    const items: RecentPRItem[] = [];
    for (const w of workouts) {
      for (const ex of w.exercises) {
        for (const s of ex.sets) {
          if (!isWorkingSet(s) || !s.isPR) continue;
          items.push({
            id: `${w.id}_${ex.id}_${s.id}`,
            exerciseId: ex.exerciseId,
            exerciseName: ex.name,
            isBodyweight: Boolean(ex.bodyweight),
            weightKg: s.weightKg,
            reps: s.reps,
            e1rmKg: computeE1RM(s.weightKg, s.reps),
            dateKey: w.dateKey,
          });
        }
      }
    }
    return items.slice(0, 6);
  }, [workouts]);

  // Dynamic tab-aware header subtitle
  const headerSubtitle = useMemo(() => {
    if (subTab === 'calendar') {
      const monthCount = workouts.filter((w) => w.dateKey.startsWith(calendarMonth)).length;
      return `${formatMonthYear(calendarMonth)} · ${formatSessionCount(monthCount)}`;
    }
    if (subTab === 'stats') {
      const vol = formatTonnage(periodStats.volumeKg, unit, { compactTonnes: true }).compact;
      return `Last ${statsWindowDays} days · ${formatSessionCount(periodStats.sessions)} · ${vol}`;
    }
    return `${formatSessionCount(workouts.length)} logged`;
  }, [subTab, workouts, calendarMonth, periodStats, statsWindowDays, unit]);

  const handleBackfillLogSession = async (): Promise<void> => {
    haptics.logSet();
    const session = selectedDayPlan
      ? await startProgramDaySession(selectedDayPlan, selectedDateKey)
      : await startEmptySession('Workout', selectedDateKey);
    navigation.navigate('WorkoutLogger', { id: session.id });
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top']}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text
            accessibilityRole="header"
            style={[
              styles.title,
              {
                color: tokens.color.text.primary,
                fontSize: tokens.typography.size.h1,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            History
          </Text>
          <Text
            style={[
              styles.subtitle,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.mono,
              },
            ]}
          >
            {headerSubtitle}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open weekly and monthly recap"
          hitSlop={8}
          onPress={() => {
            haptics.lightTick();
            setRecapVisible(true);
          }}
          style={[
            styles.recapBtn,
            {
              backgroundColor: tokens.color.control.secondaryBg,
              borderColor: tokens.color.control.secondaryBorder,
              borderRadius: tokens.radius.sm,
              borderCurve: 'continuous',
            },
          ]}
        >
          <Text style={[styles.recapBtnText, { color: tokens.color.control.secondaryInk }]}>
            Recap
          </Text>
        </Pressable>
      </View>

      {/* 3-Tab Segmented Switch */}
      <View style={styles.segmentWrap}>
        <SegmentedControl<HistorySubTab>
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'workouts', label: 'Workouts' },
            { value: 'calendar', label: 'Calendar' },
            { value: 'stats', label: 'Stats' },
          ]}
        />
      </View>

      {/* TAB 1: WORKOUTS */}
      {subTab === 'workouts' && (
        <View style={styles.flexOne}>
          <View style={styles.searchWrap}>
            <TextInput
              accessibilityLabel="Search workouts or exercises"
              placeholder="Search workouts or lifts…"
              placeholderTextColor={tokens.color.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
              style={[
                styles.searchInput,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  color: tokens.color.text.primary,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            />
          </View>

          {flatHistoryItems.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyTitle, { color: tokens.color.text.primary }]}>
                {searchQuery.trim() ? 'No matching sessions' : 'No completed sessions yet'}
              </Text>
              <Text style={[styles.emptyCopy, { color: tokens.color.text.secondary }]}>
                {searchQuery.trim()
                  ? 'Try another lift name or clear the search filter.'
                  : 'Complete your first workout to populate monthly volume rollups and session history.'}
              </Text>
            </View>
          ) : (
            <FlashList
              data={flatHistoryItems}
              keyExtractor={(item) => item.id}
              getItemType={(item) => item.kind}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                if (item.kind === 'month_header') {
                  const r = item.rollup;
                  const vol = formatTonnage(r.totalVolumeKg, unit, { compactTonnes: true }).compact;
                  return (
                    <View style={styles.monthHeader}>
                      <Text
                        style={[
                          styles.monthTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                          },
                        ]}
                      >
                        {r.label}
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
                        {`${formatSessionCount(r.sessionCount)} · ${formatSetCount(r.workingSets)} · ${vol}`}
                      </Text>
                    </View>
                  );
                }

                const w = item.workout;
                const workingSets = getWorkingSetsCount(w);
                const tonnage = formatTonnage(computeWorkoutVolumeKg(w), unit).compact;
                const topMuscles = getTopMuscles(w, 3, customExercises);
                const metaParts = [formatSetCount(workingSets)];
                if (w.durationMinutes > 0) {
                  metaParts.push(formatDuration(w.durationMinutes));
                }
                metaParts.push(tonnage);

                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open workout ${w.name} on ${formatDateShort(w.dateKey)}`}
                    onPress={() => {
                      haptics.lightTick();
                      navigation.navigate('WorkoutDetail', { workoutId: w.id });
                    }}
                    style={[
                      styles.workoutCard,
                      {
                        backgroundColor: tokens.color.bg.card,
                        borderColor: item.isLatest
                          ? tokens.color.border.selected
                          : tokens.color.border.hairline,
                        borderRadius: tokens.radius.card,
                        borderCurve: 'continuous',
                        boxShadow: tokens.shadow.card,
                      },
                    ]}
                  >
                    <View style={styles.cardTopRow}>
                      <View style={styles.cardTitleWrap}>
                        {item.isLatest && (
                          <Text
                            style={[
                              styles.latestLabel,
                              {
                                color: tokens.color.accent.ember,
                                fontFamily: tokens.typography.family.monoBold,
                              },
                            ]}
                          >
                            LATEST SESSION
                          </Text>
                        )}
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.cardTitle,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.heading,
                            },
                          ]}
                        >
                          {w.name}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.cardDate,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {formatDateShort(w.dateKey)}
                      </Text>
                    </View>

                    <Text
                      style={[
                        styles.cardStats,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {metaParts.join(' · ')}
                    </Text>

                    {topMuscles.length > 0 && (
                      <View style={styles.muscleRow}>
                        {topMuscles.map((m) => (
                          <View
                            key={m}
                            style={[
                              styles.muscleChip,
                              {
                                backgroundColor: tokens.color.bg.well,
                                borderColor: tokens.color.border.hairline,
                                borderRadius: tokens.radius.xs,
                              },
                            ]}
                          >
                            <Text style={[styles.muscleText, { color: tokens.color.text.secondary }]}>
                              {formatMuscleLabel(m)}
                            </Text>
                          </View>
                        ))}
                      </View>
                    )}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      )}

      {/* TAB 2: CALENDAR */}
      {subTab === 'calendar' && (
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: tokens.color.bg.card,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.card,
                borderCurve: 'continuous',
                boxShadow: tokens.shadow.card,
              },
            ]}
          >
            {/* Month Switcher */}
            <View style={styles.calHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => {
                  haptics.lightTick();
                  setCalendarMonth((m) => shiftMonthPrefix(m, -1));
                }}
                style={[
                  styles.calNavBtn,
                  {
                    backgroundColor: tokens.color.control.secondaryBg,
                    borderColor: tokens.color.control.secondaryBorder,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={{ color: tokens.color.text.primary, fontSize: 16 }}>‹</Text>
              </Pressable>
              <Text
                style={[
                  styles.calMonthLabel,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {formatMonthYear(calendarMonth)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => {
                  haptics.lightTick();
                  setCalendarMonth((m) => shiftMonthPrefix(m, 1));
                }}
                style={[
                  styles.calNavBtn,
                  {
                    backgroundColor: tokens.color.control.secondaryBg,
                    borderColor: tokens.color.control.secondaryBorder,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={{ color: tokens.color.text.primary, fontSize: 16 }}>›</Text>
              </Pressable>
            </View>

            {/* Weekday Header Row */}
            <View style={styles.calRow}>
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <Text
                  key={`${wd}_${idx}`}
                  style={[
                    styles.calWeekday,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {wd}
                </Text>
              ))}
            </View>

            {/* Day Grid */}
            <View style={styles.calGrid}>
              {monthCells.map((dateKey, idx) => {
                if (!dateKey) {
                  return <View key={`blank_${idx}`} style={styles.calCell} />;
                }
                const dayNum = Number(dateKey.slice(8, 10));
                const isSelected = dateKey === selectedDateKey;
                const isToday = dateKey === todayKey;
                const hasWorkout = workoutsByDate.has(dateKey);
                const hasPR = prDateSet.has(dateKey);
                const hasWeighIn = weighInDateSet.has(dateKey);
                const isPlanned = Boolean(getScheduledProgramDay(profile?.program ?? null, dateKey));

                return (
                  <Pressable
                    key={dateKey}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${formatDateShort(dateKey)}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      haptics.lightTick();
                      setSelectedDateKey(dateKey);
                    }}
                    style={[
                      styles.calCell,
                      {
                        backgroundColor: isSelected
                          ? tokens.color.control.selectedBg
                          : 'transparent',
                        borderColor: isSelected
                          ? tokens.color.control.selectedBorder
                          : isToday
                            ? tokens.color.border.accent
                            : 'transparent',
                        borderWidth: 1,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.calDayNum,
                        {
                          color: isSelected
                            ? tokens.color.control.selectedInk
                            : tokens.color.text.primary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {dayNum}
                    </Text>

                    {/* Distinct Marker Dots: Workout (solid ink), PR (ember), Weigh-in (hollow ring) */}
                    <View style={styles.markerRow}>
                      {hasWorkout && (
                        <View
                          style={[
                            styles.markerDot,
                            { backgroundColor: tokens.color.text.primary },
                          ]}
                        />
                      )}
                      {hasPR && (
                        <View
                          style={[
                            styles.markerDot,
                            { backgroundColor: tokens.color.accent.ember },
                          ]}
                        />
                      )}
                      {hasWeighIn && (
                        <View
                          style={[
                            styles.markerRing,
                            { borderColor: tokens.color.text.secondary },
                          ]}
                        />
                      )}
                    </View>

                    {/* Planned split day subtle underline */}
                    {isPlanned && !hasWorkout && (
                      <View
                        style={[
                          styles.plannedLine,
                          { backgroundColor: tokens.color.border.strong },
                        ]}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>

            {/* Legend */}
            <View style={[styles.legendRow, { borderTopColor: tokens.color.border.hairline }]}>
              <View style={styles.legendItem}>
                <View style={[styles.markerDot, { backgroundColor: tokens.color.text.primary }]} />
                <Text style={[styles.legendText, { color: tokens.color.text.secondary }]}>
                  Workout
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.markerDot, { backgroundColor: tokens.color.accent.ember }]} />
                <Text style={[styles.legendText, { color: tokens.color.text.secondary }]}>PR</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.markerRing, { borderColor: tokens.color.text.secondary }]} />
                <Text style={[styles.legendText, { color: tokens.color.text.secondary }]}>
                  Weigh-in
                </Text>
              </View>
            </View>
          </View>

          {/* Selected Day Drilldown */}
          <View
            style={[
              styles.cardBox,
              {
                backgroundColor: tokens.color.bg.card,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.card,
                borderCurve: 'continuous',
              },
            ]}
          >
            <View style={styles.drillHeader}>
              <View style={styles.flexOne}>
                <Text
                  style={[
                    styles.cardTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                    },
                  ]}
                >
                  {formatDateShort(selectedDateKey)}
                </Text>
                <Text style={[styles.cardStats, { color: tokens.color.text.secondary }]}>
                  {selectedDayWorkouts.length > 0
                    ? `${formatSessionCount(selectedDayWorkouts.length)} recorded`
                    : selectedDayPlan
                      ? `Scheduled: ${selectedDayPlan.title}`
                      : 'Rest day'}
                </Text>
              </View>
              <Button
                label="+ Log session"
                tier="secondary"
                compact
                onPress={() => void handleBackfillLogSession()}
              />
            </View>

            {selectedDayWorkouts.map((w) => (
              <Pressable
                key={w.id}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${w.name}`}
                onPress={() => navigation.navigate('WorkoutDetail', { workoutId: w.id })}
                style={[
                  styles.drillRow,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={[styles.drillName, { color: tokens.color.text.primary }]}>
                  {w.name}
                </Text>
                <Text
                  style={[
                    styles.cardStats,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`${formatSetCount(getWorkingSetsCount(w))} · ${formatDuration(w.durationMinutes)}`}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}

      {/* TAB 3: STATS */}
      {subTab === 'stats' && (
        <ScrollView
          ref={statsScrollRef}
          style={styles.flexOne}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <SegmentedControl<'7' | '30' | '90'>
            compact
            value={String(statsWindowDays) as '7' | '30' | '90'}
            onChange={(val) => setStatsWindowDays(Number(val) as 7 | 30 | 90)}
            options={[
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
            ]}
          />

          <WeeklyVolumeChart
            title="Session volume trend"
            points={volumeChartPoints}
            unit={unit}
            minRequired={3}
          />

          <MuscleHeatmap
            muscleSets={periodStats.muscleSets}
            targets={statsWindowDays === 7 ? profile?.program?.targets ?? null : null}
            title="Muscle distribution"
            subtitle={`Last ${statsWindowDays} days · completed working sets`}
          />

          <RecentPRsCard
            items={recentPRs}
            unit={unit}
            onSelectExercise={(id, name) => setAnalyticsTarget({ id, name })}
            onViewAll={() => navigation.navigate('PRsList')}
          />
        </ScrollView>
      )}

      <RecapSheet visible={recapVisible} onClose={() => setRecapVisible(false)} />

      <ExerciseAnalyticsSheet
        visible={analyticsTarget !== null}
        exerciseId={analyticsTarget?.id ?? null}
        exerciseName={analyticsTarget?.name ?? null}
        workouts={workouts}
        customExercises={customExercises}
        unit={unit}
        onClose={() => setAnalyticsTarget(null)}
      />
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  recapBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recapBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  segmentWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  searchInput: {
    minHeight: 46,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 112,
    gap: 14,
  },
  monthHeader: {
    paddingTop: 12,
    paddingBottom: 8,
    gap: 2,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  monthMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  workoutCard: {
    borderWidth: 1,
    padding: 16,
    marginBottom: 10,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 3,
  },
  latestLabel: {
    fontSize: 11,
    letterSpacing: 0.8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
  },
  cardDate: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  cardStats: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  muscleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  muscleChip: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  muscleText: {
    fontSize: 12,
    fontWeight: '500',
  },
  emptyWrap: {
    padding: 28,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  emptyCopy: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  cardBox: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calNavBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  calRow: {
    flexDirection: 'row',
  },
  calWeekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  calDayNum: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  markerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 6,
  },
  markerDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  markerRing: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1.5,
  },
  plannedLine: {
    width: 14,
    height: 2,
    borderRadius: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendText: {
    fontSize: 12,
  },
  drillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  drillRow: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  drillName: {
    fontSize: 15,
    fontWeight: '600',
  },
});
