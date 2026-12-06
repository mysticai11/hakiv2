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
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import {
  addDaysToDateKey,
  computeE1RM,
  computePeriodAnalytics,
  computeWorkoutVolumeKg,
  getDaysInCalendarMonth,
  getMonthlyTotals,
  getTopMuscles,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  getIsoWeekStartKey,
  isWorkingSet,
  type MonthlyRollup,
} from '../../src/domain/analytics';
import {
  computeSystemicFatigueReport,
  getSystemicReadiness,
  getWeeklyMuscleTargets,
} from '../../src/domain/fatigue';
import {
  formatDateShort,
  formatDuration,
  formatMonthYear,
  formatMuscleLabel,
  formatSessionCount,
  formatSetCount,
  formatTonnage,
} from '../../src/domain/formatters';
import {
  getActiveProgramTargets,
  getLocalDateKey,
  getScheduledProgramDay,
} from '../../src/domain/program';
import type { CanonicalMuscleId, WorkoutRecord } from '../../src/domain/types';
import { MuscleHeatmap, type AnatomyAtlasMode } from '../../src/graphics/anatomy/MuscleHeatmap';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../src/graphics/charts/WeeklyVolumeChart';
import { selectSessionVolumeTrend } from '../../src/domain/selectors/history';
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
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ShareIcon,
  XIcon,
} from '../../src/ui/icons/HakiIcons';
import { RecapSheet } from '../../src/ui/posters/RecapSheet';
import { Button } from '../../src/ui/primitives/Button';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';

type HistoryListItem =
  | {
      readonly kind: 'month_header';
      readonly id: string;
      readonly rollup: MonthlyRollup;
      readonly isFirstMonth: boolean;
    }
  | {
      readonly kind: 'workout_row';
      readonly id: string;
      readonly workout: WorkoutRecord;
      readonly isLatest: boolean;
      readonly isFirstInMonth: boolean;
    };

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function buildMonthGrid(monthPrefix: string): Array<string | null> {
  const [yStr, mStr] = monthPrefix.split('-');
  const year = Number(yStr) || 2026;
  const month = Number(mStr) || 1;
  const firstDow = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)).getUTCDay();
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
  const dt = new Date(
    Date.UTC(Number(yStr) || 2026, (Number(mStr) || 1) - 1 + deltaMonths, 1, 12, 0, 0)
  );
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
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const [subTab, setSubTab] = useState<HistorySubTab>(route.params?.initialTab ?? 'workouts');
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => todayKey.slice(0, 7));
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [statsWindowDays, setStatsWindowDays] = useState<7 | 30 | 90>(30);
  const [readinessNowMs] = useState(() => Date.now());
  const [recapVisible, setRecapVisible] = useState(false);
  const [focusedMuscle, setFocusedMuscle] = useState<CanonicalMuscleId | null>(
    route.params?.focusMuscle ?? null
  );
  const [atlasMode, setAtlasMode] = useState<AnatomyAtlasMode>(
    route.params?.initialAtlasMode ?? 'volume'
  );
  const [analyticsTarget, setAnalyticsTarget] = useState<{
    readonly id: string;
    readonly name: string;
  } | null>(null);

  const statsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const historySwipeGesture = useMemo(() => {
    const swipeHistoryTab = (direction: -1 | 1): void => {
      const tabs: readonly HistorySubTab[] = ['workouts', 'calendar', 'stats'];
      const currentIndex = tabs.indexOf(subTab);
      const nextIndex = Math.max(0, Math.min(tabs.length - 1, currentIndex + direction));
      if (nextIndex === currentIndex) return;
      haptics.clockTick();
      setSubTab(tabs[nextIndex]!);
    };
    return Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (Math.abs(event.translationX) >= 50) {
          scheduleOnRN(swipeHistoryTab, event.translationX < 0 ? 1 : -1);
        }
      });
  }, [subTab]);

  useEffect(() => {
    if (route.params?.initialTab) {
      setSubTab(route.params.initialTab);
    }
    if (route.params?.initialAtlasMode) {
      setAtlasMode(route.params.initialAtlasMode);
    }
    if (route.params?.focusMuscle) {
      setFocusedMuscle(route.params.focusMuscle);
      setSubTab('stats');
      setTimeout(() => {
        statsScrollRef.current?.scrollTo({ y: 240, animated: true });
      }, 140);
    } else if (route.params?.focusMuscles) {
      setSubTab('stats');
      setTimeout(() => {
        statsScrollRef.current?.scrollTo({ y: 240, animated: true });
      }, 140);
    }
  }, [
    route.params?.initialTab,
    route.params?.focusMuscles,
    route.params?.focusMuscle,
    route.params?.initialAtlasMode,
  ]);

  const workouts = useMemo(
    () => (profile?.workouts ?? []).filter(hasCompletedWorkingSets),
    [profile?.workouts]
  );
  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return workouts;
    return workouts.filter((w) => {
      if (w.name.toLowerCase().includes(q)) return true;
      if (w.notes?.toLowerCase().includes(q)) return true;
      return w.exercises.some((ex) => ex.name.toLowerCase().includes(q));
    });
  }, [workouts, searchQuery]);

  const monthlyRollups = useMemo(() => getMonthlyTotals(filteredWorkouts), [filteredWorkouts]);

  const flatHistoryItems = useMemo<HistoryListItem[]>(() => {
    const out: HistoryListItem[] = [];
    let latestAssigned = false;
    monthlyRollups.forEach((rollup, monthIdx) => {
      out.push({
        kind: 'month_header',
        id: `m_${rollup.monthKey}`,
        rollup,
        isFirstMonth: monthIdx === 0,
      });
      rollup.workouts.forEach((w, wIdx) => {
        const isLatest = !latestAssigned && searchQuery.trim().length === 0;
        if (isLatest) latestAssigned = true;
        out.push({
          kind: 'workout_row',
          id: `w_${w.id}`,
          workout: w,
          isLatest,
          isFirstInMonth: wIdx === 0,
        });
      });
    });
    return out;
  }, [monthlyRollups, searchQuery]);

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

  const periodStats = useMemo(
    () => computePeriodAnalytics(workouts, statsWindowDays, todayKey, customExercises),
    [workouts, statsWindowDays, todayKey, customExercises]
  );

  const systemicReadiness = useMemo(
    () => getSystemicReadiness(workouts, readinessNowMs, volumeLandmarkPreset, customExercises),
    [workouts, readinessNowMs, volumeLandmarkPreset, customExercises]
  );
  const recoveryMap = systemicReadiness.recoveryMap;

  const fatigueReport = useMemo(
    () =>
      computeSystemicFatigueReport({
        workouts,
        anchorDateKey: todayKey,
        nowMs: Date.now(),
        preset: volumeLandmarkPreset,
        customExercises,
        availablePlatesKg,
        unit,
      }),
    [workouts, todayKey, volumeLandmarkPreset, customExercises, availablePlatesKg, unit]
  );

  const volumeChartPoints = useMemo<ChartDataPoint[]>(
    () => selectSessionVolumeTrend(workouts, statsWindowDays, todayKey),
    [workouts, todayKey, statsWindowDays]
  );

  const muscleTargets = useMemo(
    () =>
      getWeeklyMuscleTargets(
        getActiveProgramTargets(profile?.program, profile?.muscleTargets, customExercises),
        volumeLandmarkPreset
      ),
    [profile?.program, profile?.muscleTargets, customExercises, volumeLandmarkPreset]
  );

  const weeklyHardSetPoints = useMemo<ChartDataPoint[]>(() => {
    const currentWeek = getIsoWeekStartKey(todayKey);
    return Array.from({ length: 6 }, (_, index) => {
      const weekStart = addDaysToDateKey(currentWeek, (index - 5) * 7);
      const weekEnd = addDaysToDateKey(weekStart, 6);
      const sets = workouts
        .filter(
          (workout) =>
            workout.dateKey >= weekStart &&
            workout.dateKey <= weekEnd &&
            hasCompletedWorkingSets(workout)
        )
        .reduce((sum, workout) => sum + getWorkingSetsCount(workout), 0);
      return {
        id: weekStart,
        dateKey: weekStart,
        value: sets,
        label: formatSetCount(sets),
      };
    });
  }, [workouts, todayKey]);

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

  const headerSubtitle = useMemo(() => {
    if (subTab === 'calendar') {
      const monthCount = workouts.filter((w) => w.dateKey.startsWith(calendarMonth)).length;
      return `${formatMonthYear(calendarMonth)} · ${formatSessionCount(monthCount)}`;
    }
    if (subTab === 'stats') {
      const vol = formatTonnage(periodStats.volumeKg, unit, { compactTonnes: true }).compact;
      return `${statsWindowDays}d · ${formatSessionCount(periodStats.sessions)} · ${vol}`;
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
                fontSize: tokens.typography.size.screenTitle,
                lineHeight: tokens.typography.lineHeight.screenTitle,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            History
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.subtitle,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          >
            {headerSubtitle}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open weekly and monthly recap"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            setRecapVisible(true);
          }}
          style={({ pressed }) => [
            styles.recapBtn,
            {
              backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
              borderRadius: tokens.radius.md,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <ShareIcon size={16} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.recapBtnText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            Recap
          </Text>
        </Pressable>
      </View>

      <GestureDetector gesture={historySwipeGesture}>
        <View style={styles.flexOne}>
      {/* Spring-Animated Sub-Tabs (Workouts | Calendar | Stats) */}
      <View style={styles.subTabWrap}>
        <SegmentedControl<HistorySubTab>
          accessibilityLabel="History view"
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
                accessibilityLabel="Search workouts or exercises"
                placeholder="Search workouts or lifts…"
                placeholderTextColor={tokens.color.text.muted}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={[
                  styles.searchInput,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              />
              {searchQuery.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                  hitSlop={6}
                  onPress={() => {
                    haptics.lightTick();
                    setSearchQuery('');
                  }}
                  style={styles.searchClearBtn}
                >
                  <XIcon size={16} color={tokens.color.text.muted} />
                </Pressable>
              )}
            </View>
          </View>

          {flatHistoryItems.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text
                style={[
                  styles.emptyTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                {searchQuery.trim() ? 'No matching sessions' : 'No completed sessions yet'}
              </Text>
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
                {searchQuery.trim()
                  ? 'Try another lift name or clear the search filter.'
                  : 'Complete your first workout to populate monthly volume rollups and session history.'}
              </Text>
            </View>
          ) : (
            <FlashList
              data={flatHistoryItems}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              getItemType={(item) => item.kind}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                if (item.kind === 'month_header') {
                  const r = item.rollup;
                  const vol = formatTonnage(r.totalVolumeKg, unit, { compactTonnes: true }).compact;
                  return (
                    <View
                      style={[
                        styles.monthHeader,
                        !item.isFirstMonth && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: tokens.color.border.hairline,
                          marginTop: 12,
                          paddingTop: 16,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.monthTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.bold,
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
                            fontFamily: tokens.typography.family.body,
                            fontWeight: tokens.typography.weight.regular,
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
                const hasPR = w.exercises.some((ex) =>
                  ex.sets.some((s) => isWorkingSet(s) && s.isPR)
                );

                const metricChips: Array<{ readonly key: string; readonly label: string }> = [
                  { key: 'sets', label: formatSetCount(workingSets) },
                ];
                if (w.durationMinutes > 0) {
                  metricChips.push({ key: 'dur', label: formatDuration(w.durationMinutes) });
                }
                metricChips.push({ key: 'vol', label: tonnage });

                const visibleLiftNames = w.exercises.slice(0, 2).map((e) => e.name);
                const liftOverflow = Math.max(0, w.exercises.length - visibleLiftNames.length);
                const liftSummaryText =
                  visibleLiftNames.length > 0
                    ? `${visibleLiftNames.join(' · ')}${liftOverflow > 0 ? ` +${liftOverflow}` : ''}`
                    : '';

                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open workout ${w.name} on ${formatDateShort(w.dateKey)}`}
                    onPress={() => {
                      haptics.lightTick();
                      navigation.navigate('WorkoutDetail', { workoutId: w.id });
                    }}
                    style={({ pressed }) => [
                      styles.workoutCard,
                      {
                        backgroundColor: pressed
                          ? tokens.color.bg.surface2
                          : tokens.color.bg.surface1,
                        borderRadius: tokens.radius.card,
                        boxShadow: tokens.shadow.surface,
                      },
                    ]}
                  >
                    {item.isLatest && (
                      <View
                        style={[
                          styles.latestDatumRail,
                          styles.pointerNone,
                          {
                            width: 3,
                            backgroundColor: tokens.color.accent.ember,
                          },
                        ]}
                      />
                    )}

                    <View style={styles.rowTop}>
                      <View style={styles.rowTitleWrap}>
                        <View style={styles.titleWithPrRow}>
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.rowTitle,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.heading,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {w.name}
                          </Text>
                          {hasPR && (
                            <View
                              accessibilityLabel="Contains personal record"
                              style={[
                                styles.prBadgePill,
                                {
                                  backgroundColor: tokens.color.accent.emberTint,
                                  borderRadius: tokens.radius.pill,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.prBadgeText,
                                  {
                                    color: tokens.color.accent.ember,
                                    fontFamily: tokens.typography.family.heading,
                                    fontWeight: tokens.typography.weight.bold,
                                  },
                                ]}
                              >
                                PR
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.rowDate,
                          {
                            color: tokens.color.text.muted,
                            fontFamily: tokens.typography.family.body,
                            fontWeight: tokens.typography.weight.medium,
                          },
                        ]}
                      >
                        {formatDateShort(w.dateKey)}
                      </Text>
                    </View>

                    <View style={styles.metricPillsRow}>
                      {metricChips.map((chip) => (
                        <View
                          key={chip.key}
                          style={[
                            styles.metricPill,
                            {
                              backgroundColor: tokens.color.bg.well,
                              borderRadius: tokens.radius.sm,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.metricPillText,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.heading,
                                fontWeight: tokens.typography.weight.semibold,
                              },
                            ]}
                          >
                            {chip.label}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {liftSummaryText.length > 0 && (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.liftSummaryText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.body,
                          },
                        ]}
                      >
                        {liftSummaryText}
                      </Text>
                    )}

                    {topMuscles.length > 0 && (
                      <View style={styles.muscleChipRow}>
                        {topMuscles.map((m) => (
                          <View
                            key={m}
                            style={[
                              styles.muscleChip,
                              {
                                backgroundColor: tokens.color.bg.well,
                                borderRadius: tokens.radius.pill,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.muscleChipText,
                                {
                                  color: tokens.color.text.muted,
                                  fontFamily: tokens.typography.family.body,
                                  fontWeight: tokens.typography.weight.medium,
                                },
                              ]}
                            >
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
          showsHorizontalScrollIndicator={false}
        >
          <View
            style={[
              styles.surfacePanel,
              {
                backgroundColor: tokens.color.bg.surface1,
                borderRadius: tokens.radius.card,
                boxShadow: tokens.shadow.surface,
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
                style={({ pressed }) => [
                  styles.calNavBtn,
                  {
                    backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <ChevronLeftIcon size={18} color={tokens.color.text.primary} />
              </Pressable>
              <Text
                style={[
                  styles.calMonthLabel,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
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
                style={({ pressed }) => [
                  styles.calNavBtn,
                  {
                    backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <ChevronRightIcon size={18} color={tokens.color.text.primary} />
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
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  {wd}
                </Text>
              ))}
            </View>

            {/* Borderless 7-Column Day Grid */}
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
                    style={styles.calCell}
                  >
                    <View
                      style={[
                        styles.calTile,
                        hasWorkout &&
                          !isSelected && {
                            backgroundColor: tokens.color.accent.emberTint,
                            borderRadius: tokens.radius.sm,
                          },
                        isSelected && {
                          backgroundColor: tokens.color.bg.surface2,
                          borderColor: tokens.color.accent.ember,
                          borderWidth: 1.5,
                          borderRadius: tokens.radius.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.calDayNum,
                          {
                            color: tokens.color.text.primary,
                            fontFamily:
                              isSelected || hasWorkout
                                ? tokens.typography.family.heading
                                : tokens.typography.family.body,
                            fontWeight:
                              isSelected || hasWorkout
                                ? tokens.typography.weight.bold
                                : tokens.typography.weight.regular,
                          },
                        ]}
                      >
                        {dayNum}
                      </Text>

                      {/* Today 14 dp hairline underline */}
                      {isToday && !isSelected ? (
                        <View
                          style={[
                            styles.todayUnderline,
                            { backgroundColor: tokens.color.border.control },
                          ]}
                        />
                      ) : (
                        <View style={styles.todayUnderlineSpacer} />
                      )}

                      {/* Fixed 8 dp Marker Row: Workout = 4.5 dp Ember dot, PR = 5.5 dp diamond, Weigh-in = 7x1.5 dp bar */}
                      <View style={styles.markerRow}>
                        {hasWorkout && (
                          <View
                            style={[
                              styles.markerCircle,
                              { backgroundColor: tokens.color.accent.ember },
                            ]}
                          />
                        )}
                        {hasPR && (
                          <View
                            style={[
                              styles.markerDiamond,
                              { backgroundColor: tokens.color.accent.ember },
                            ]}
                          />
                        )}
                        {hasWeighIn && (
                          <View
                            style={[
                              styles.markerBar,
                              { backgroundColor: tokens.color.text.secondary },
                            ]}
                          />
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* Legend */}
            <View style={[styles.legendRow, { borderTopColor: tokens.color.border.hairline }]}>
              <View style={styles.legendItem}>
                <View
                  style={[styles.markerCircle, { backgroundColor: tokens.color.accent.ember }]}
                />
                <Text
                  style={[
                    styles.legendText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  Workout
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View
                  style={[styles.markerDiamond, { backgroundColor: tokens.color.accent.ember }]}
                />
                <Text
                  style={[
                    styles.legendText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  PR
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View
                  style={[styles.markerBar, { backgroundColor: tokens.color.text.secondary }]}
                />
                <Text
                  style={[
                    styles.legendText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  Weigh-in
                </Text>
              </View>
            </View>
          </View>

          {/* Selected Day Drilldown */}
          <View
            style={[
              styles.surfacePanel,
              {
                backgroundColor: tokens.color.bg.surface1,
                borderRadius: tokens.radius.card,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            <View style={styles.drillHeader}>
              <View style={styles.flexOne}>
                <Text
                  style={[
                    styles.rowTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {formatDateShort(selectedDateKey)}
                </Text>
                <Text
                  style={[
                    styles.rowStats,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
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

            {selectedDayWorkouts.map((w, idx) => {
              const parts = [formatSetCount(getWorkingSetsCount(w))];
              if (w.durationMinutes > 0) parts.push(formatDuration(w.durationMinutes));
              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Inspect ${w.name}`}
                  onPress={() => {
                    haptics.lightTick();
                    navigation.navigate('WorkoutDetail', { workoutId: w.id });
                  }}
                  style={({ pressed }) => [
                    styles.drillRow,
                    {
                      backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                    },
                    idx === 0 && styles.drillRowFirst,
                  ]}
                >
                  <View style={styles.flexOne}>
                    <Text
                      style={[
                        styles.drillName,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {w.name}
                    </Text>
                    <Text
                      style={[
                        styles.rowStats,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.body,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {parts.join(' · ')}
                    </Text>
                  </View>
                  <ChevronRightIcon size={16} color={tokens.color.text.muted} />
                </Pressable>
              );
            })}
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
          showsHorizontalScrollIndicator={false}
        >
          <SegmentedControl<'7' | '30' | '90'>
            compact
            value={String(statsWindowDays) as '7' | '30' | '90'}
            onChange={(val) => setStatsWindowDays(Number(val) as 7 | 30 | 90)}
            options={[
              { value: '7', label: '7D' },
              { value: '30', label: '30D' },
              { value: '90', label: '90D' },
            ]}
          />

          <WeeklyVolumeChart
            title="Weekly hard sets"
            points={weeklyHardSetPoints}
            unit={unit}
            minRequired={2}
            valueFormatter={(value) => `${Math.round(value)} sets`}
            accentLine
            displayMode="weekly-bars"
          />

          <WeeklyVolumeChart
            title="Precision volume"
            points={volumeChartPoints}
            unit={unit}
            minRequired={2}
          />

          {/* Strength & Fatigue Insights (borderless hairline section) */}
          <View
            style={[
              styles.insightsSection,
              {
                borderTopColor: tokens.color.border.hairline,
                borderBottomColor: tokens.color.border.hairline,
              },
            ]}
          >
            <View style={styles.insightsTopRow}>
              <Text
                style={[
                  styles.insightsKicker,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                Systemic readiness
              </Text>
              <Text
                style={[
                  styles.insightsReadinessPct,
                  {
                    color: fatigueReport.deloadRecommended
                      ? tokens.color.accent.ember
                      : tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`${systemicReadiness.percentage}% · ${systemicReadiness.status.toUpperCase()}`}
              </Text>
            </View>

            {fatigueReport.deloadRecommended && fatigueReport.reason ? (
              <Text
                style={[
                  styles.insightsBody,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.body,
                  },
                ]}
              >
                {fatigueReport.reason}
              </Text>
            ) : (
              <Text
                style={[
                  styles.insightsBody,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                  },
                ]}
              >
                {systemicReadiness.status === 'recover'
                  ? 'Muscular fatigue is elevated — prioritize recovery or ease loads by 5% at @3 RIR.'
                  : fatigueReport.plateauedExercises.length > 0
                    ? `${fatigueReport.plateauedExercises.length} lift holding steady across 3 sessions.`
                    : 'Progression and weekly volume landmarks are on track.'}
              </Text>
            )}

            {fatigueReport.plateauedExercises.map((pl) => (
              <Pressable
                key={pl.exerciseId}
                accessibilityRole="button"
                accessibilityLabel={`Inspect plateaued lift ${pl.name}`}
                onPress={() => {
                  haptics.lightTick();
                  setAnalyticsTarget({ id: pl.exerciseId, name: pl.name });
                }}
                style={({ pressed }) => [
                  styles.plateauRow,
                  {
                    borderTopColor: tokens.color.border.hairline,
                    backgroundColor: pressed ? tokens.color.bg.surface1 : 'transparent',
                  },
                ]}
              >
                <View style={styles.flexOne}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.plateauName,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {pl.name}
                  </Text>
                  <Text
                    style={[
                      styles.plateauTag,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.body,
                        fontWeight: tokens.typography.weight.medium,
                      },
                    ]}
                  >
                    3-session plateau · Tap for trend
                  </Text>
                </View>
                <ChevronRightIcon size={16} color={tokens.color.text.muted} />
              </Pressable>
            ))}
          </View>

          <MuscleHeatmap
            muscleSets={periodStats.muscleSets}
            targets={muscleTargets}
            workouts={workouts}
            customExercises={customExercises}
            anchorDateKey={todayKey}
            windowLabel={`${statsWindowDays}D`}
            title="Muscle distribution"
            subtitle={`Last ${statsWindowDays} days · working sets`}
            focusedMuscle={focusedMuscle}
            initialMode={atlasMode}
            recoveryMap={recoveryMap}
          />

          <RecentPRsCard
            items={recentPRs}
            unit={unit}
            onSelectExercise={(id, name) => setAnalyticsTarget({ id, name })}
            onViewAll={() => navigation.navigate('PRsList')}
          />
        </ScrollView>
      )}
        </View>
      </GestureDetector>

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
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  recapBtn: {
    height: 44,
    minWidth: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  recapBtnText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  subTabWrap: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  pointerNone: {
    pointerEvents: 'none',
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 10,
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
  searchClearBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 136,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 148,
    gap: 20,
  },
  monthHeader: {
    paddingTop: 8,
    paddingBottom: 10,
    gap: 2,
  },
  monthTitle: {
    fontSize: 16,
    letterSpacing: -0.2,
  },
  monthMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  workoutCard: {
    position: 'relative',
    overflow: 'hidden',
    paddingVertical: 15,
    paddingHorizontal: 16,
    marginBottom: 12,
    gap: 10,
  },
  latestDatumRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  titleWithPrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  prBadgePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  prBadgeText: {
    fontSize: 11,
    includeFontPadding: false,
  },
  rowTitle: {
    fontSize: 16.5,
    lineHeight: 22,
    flexShrink: 1,
  },
  rowDate: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    paddingTop: 3,
    flexShrink: 0,
  },
  metricPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metricPillText: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  liftSummaryText: {
    fontSize: 13,
    lineHeight: 18,
  },
  muscleChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  muscleChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  muscleChipText: {
    fontSize: 11.5,
    includeFontPadding: false,
  },
  rowStats: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  emptyWrap: {
    padding: 32,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
  },
  emptyCopy: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  surfacePanel: {
    padding: 18,
    gap: 14,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calNavBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthLabel: {
    fontSize: 16,
  },
  calRow: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  calWeekday: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    letterSpacing: 0.6,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.285%',
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  calTile: {
    width: 40,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  calDayNum: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  todayUnderline: {
    width: 14,
    height: 1.5,
    borderRadius: 1,
  },
  todayUnderlineSpacer: {
    width: 14,
    height: 1.5,
  },
  markerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 8,
  },
  markerCircle: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
  },
  markerDiamond: {
    width: 5.5,
    height: 5.5,
    transform: [{ rotate: '45deg' }],
  },
  markerBar: {
    width: 7,
    height: 1.5,
    borderRadius: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    marginTop: 4,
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
    gap: 12,
  },
  drillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    minHeight: 56,
    gap: 10,
  },
  drillRowFirst: {
    marginTop: 4,
  },
  drillName: {
    fontSize: 15,
    marginBottom: 2,
  },
  insightsSection: {
    borderTopWidth: 0.75,
    borderBottomWidth: 0.75,
    paddingVertical: 18,
    gap: 10,
  },
  insightsTopRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  insightsKicker: {
    fontSize: 11,
    letterSpacing: 0.9,
    includeFontPadding: false,
  },
  insightsReadinessPct: {
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  insightsBody: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  plateauRow: {
    borderTopWidth: 0.75,
    paddingTop: 10,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 48,
  },
  plateauName: {
    fontSize: 14.5,
    includeFontPadding: false,
  },
  plateauTag: {
    fontSize: 12,
    marginTop: 2,
    includeFontPadding: false,
  },
});
