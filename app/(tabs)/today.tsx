import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addDaysToDateKey,
  computeBodyWeightProgress,
  computePeriodAnalytics,
  getIsoWeekStartKey,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
} from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER, getExerciseById } from '../../src/domain/exercises/catalog';
import {
  computeSystemicFatigueReport,
  computeWeightedWeeklyVolume,
  getSystemicReadiness,
  getWeeklyMuscleTargets,
  type RecoveryStatus,
  type VolumeLandmarkStatus,
} from '../../src/domain/fatigue';
import {
  EMPTY_METRIC,
  formatBodyweight,
  formatBodyweightDelta,
  formatDateShort,
  formatTonnage,
  kgToUnit,
} from '../../src/domain/formatters';
import {
  getActiveProgramTargets,
  getLocalDateKey,
  getScheduledProgramDay,
} from '../../src/domain/program';
import { buildConsistencyGridModel } from '../../src/domain/selectors/consistency';
import type { CanonicalMuscleId, ProgramDay } from '../../src/domain/types';
import { RecoveryAnatomyPreview } from '../../src/graphics/anatomy/MuscleHeatmap';
import { SkiaTrendSparkline, type SparklinePoint } from '../../src/graphics/charts/SkiaTrendSparkline';
import { WeeklyCadenceDial } from '../../src/graphics/instruments/WeeklyCadenceDial';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { ChevronRightIcon, ScaleIcon } from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { ForgedSurface } from '../../src/ui/primitives/ForgedSurface';
import { ReadinessDialSheet } from '../../src/ui/workout/ReadinessDialSheet';

const WEEKDAYS_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const CADENCE_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const ICON_HIT_SLOP = { top: 6, bottom: 6, left: 6, right: 6 } as const;

function formatCompactDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return dateKey;
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS_FULL[date.getDay()] ?? 'Today';
  const monthLabel = MONTHS_SHORT[date.getMonth()] ?? '';
  return `${weekday}, ${monthLabel} ${day}`;
}

function formatLiftPreview(names: readonly string[]): string {
  const clean = names.filter((n) => n.trim().length > 0);
  if (clean.length === 0) return 'Select a template in Train';
  const head = clean.slice(0, 3).join(', ');
  const rest = clean.length - 3;
  return rest > 0 ? `${head} +${rest}` : head;
}

function formatPercentDeltaLabel(currentKg: number, priorKg: number): {
  readonly label: string;
  readonly isPositive: boolean;
} {
  if (!Number.isFinite(priorKg) || priorKg <= 0) {
    return {
      label: currentKg > 0 ? 'Baseline week' : 'No sets logged yet',
      isPositive: false,
    };
  }
  const rawPct = ((currentKg - priorKg) / priorKg) * 100;
  if (!Number.isFinite(rawPct)) {
    return { label: 'Baseline week', isPositive: false };
  }
  const rounded = Math.round(Math.abs(rawPct) * 10) / 10;
  const sign = rawPct >= 0 ? '+' : '−';
  return {
    label: `${sign}${rounded}% vs prev wk`,
    isPositive: rawPct > 0,
  };
}

interface MuscleTileRow {
  readonly muscle: CanonicalMuscleId;
  readonly completed: number;
  readonly target: number;
  readonly landmarkStatus: VolumeLandmarkStatus;
}

interface ReadinessChip {
  readonly muscle: CanonicalMuscleId;
  readonly freshnessPct: number;
  readonly status: RecoveryStatus;
}

interface CadenceDaySlot {
  readonly dateKey: string;
  readonly letter: string;
  readonly isToday: boolean;
  readonly isCompleted: boolean;
  readonly isActive: boolean;
  readonly workingSets: number;
}

/**
 * Pure OLED Today command deck with weekly cadence, workout controls,
 * readiness, bodyweight, recovery, and a real-history consistency heatmap.
 */
export function TodayScreen(): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const unit = usePreferencesStore((s) => s.unit);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profileDisplayName = usePreferencesStore((s) => s.profileDisplayName);
  const profileAvatarUri = usePreferencesStore((s) => s.profileAvatarUri);
  const readinessMode = useReadinessStore((s) => s.mode);
  const targetRir = useReadinessStore((s) => s.targetRir);
  const setReadinessMode = useReadinessStore((s) => s.setMode);

  const [deloadDismissed, setDeloadDismissed] = useState(false);
  const [readinessSheetVisible, setReadinessSheetVisible] = useState(false);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const headerDateLabel = useMemo(() => formatCompactDate(todayKey), [todayKey]);

  const activeProgram = profile?.program ?? null;

  const metrics = useMemo(() => {
    if (!profile) return null;

    const workouts = profile.workouts;
    const completedDateKeys = new Set(
      workouts.filter(hasCompletedWorkingSets).map((w) => w.dateKey)
    );
    const workoutCountByDate = new Map<string, number>();
    const setsByDate = new Map<string, number>();
    for (const workout of workouts) {
      if (!hasCompletedWorkingSets(workout)) continue;
      workoutCountByDate.set(
        workout.dateKey,
        (workoutCountByDate.get(workout.dateKey) ?? 0) + 1
      );
      setsByDate.set(
        workout.dateKey,
        (setsByDate.get(workout.dateKey) ?? 0) + getWorkingSetsCount(workout)
      );
    }
    if (activeSession) {
      let activeCompletedSets = 0;
      for (const ex of activeSession.exercises) {
        for (const s of ex.sets) {
          if (s.isCompleted && s.setType !== 'warmup') activeCompletedSets += 1;
        }
      }
      if (activeCompletedSets > 0) {
        setsByDate.set(
          activeSession.dateKey,
          (setsByDate.get(activeSession.dateKey) ?? 0) + activeCompletedSets
        );
      }
    }
    const weekStartKey = getIsoWeekStartKey(todayKey);
    const weeklySessionCount = Array.from({ length: 7 }, (_, index) =>
      addDaysToDateKey(weekStartKey, index)
    ).reduce((sum, dateKey) => sum + (workoutCountByDate.get(dateKey) ?? 0), 0);
    const weeklySessionTarget = Math.max(1, activeProgram?.days.length ?? 3);
    const consistency = buildConsistencyGridModel({
      workouts,
      todayKey,
      installedOrCreatedAt: profile.createdAt,
    });
    let streakWeeks = 0;
    const streakWeekOffset = weeklySessionCount >= weeklySessionTarget ? 0 : 1;
    for (let weekOffset = streakWeekOffset; weekOffset < 52; weekOffset += 1) {
      const start = addDaysToDateKey(weekStartKey, -weekOffset * 7);
      const count = Array.from({ length: 7 }, (_, index) =>
        addDaysToDateKey(start, index)
      ).reduce((sum, dateKey) => sum + (workoutCountByDate.get(dateKey) ?? 0), 0);
      if (count < weeklySessionTarget) break;
      streakWeeks += 1;
    }

    // Local-calendar Monday..Sunday cadence strip (zero UTC ISO slicing)
    const cadenceDays: CadenceDaySlot[] = CADENCE_LETTERS.map((letter, idx) => {
      const dateKey = addDaysToDateKey(weekStartKey, idx);
      const isToday = dateKey === todayKey;
      const isCompleted = completedDateKeys.has(dateKey);
      const isActive = Boolean(activeSession && activeSession.dateKey === dateKey);
      const workingSets = setsByDate.get(dateKey) ?? 0;
      return { dateKey, letter, isToday, isCompleted, isActive, workingSets };
    });

    // Current 7-day window & prior 7-day baseline window (days -13..-7)
    const period7d = computePeriodAnalytics(
      workouts,
      7,
      todayKey,
      profile.customExercises
    );
    const priorAnchorKey = addDaysToDateKey(todayKey, -7);
    const prior7d = computePeriodAnalytics(
      workouts,
      7,
      priorAnchorKey,
      profile.customExercises
    );
    const tonnageDelta = formatPercentDeltaLabel(period7d.volumeKg, prior7d.volumeKg);

    const weeklyLandmarks = computeWeightedWeeklyVolume({
      workouts,
      anchorDateKey: todayKey,
      preset: volumeLandmarkPreset,
      customExercises: profile.customExercises,
    });

    const nowMs = Date.now();
    const systemicReadiness = getSystemicReadiness(
      workouts,
      nowMs,
      volumeLandmarkPreset,
      profile.customExercises
    );
    const recoveryMap = systemicReadiness.recoveryMap;
    const fatigueReport = computeSystemicFatigueReport({
      workouts,
      nowMs,
      preset: volumeLandmarkPreset,
      customExercises: profile.customExercises,
      anchorDateKey: todayKey,
      availablePlatesKg,
      unit,
    });

    // Aggregate lowest freshness per canonical muscle for compact Readiness Strip
    const freshnessByMuscle = new Map<CanonicalMuscleId, { freshnessPct: number; status: RecoveryStatus }>();
    for (const regionState of Object.values(recoveryMap)) {
      const prev = freshnessByMuscle.get(regionState.canonicalMuscle);
      if (!prev || regionState.freshnessPct < prev.freshnessPct) {
        freshnessByMuscle.set(regionState.canonicalMuscle, {
          freshnessPct: regionState.freshnessPct,
          status: regionState.status,
        });
      }
    }
    const readinessChips: ReadinessChip[] = CANONICAL_MUSCLE_ORDER.map((muscle) => {
      const rec = freshnessByMuscle.get(muscle) ?? { freshnessPct: 100, status: 'fresh' as const };
      return { muscle, freshnessPct: rec.freshnessPct, status: rec.status };
    }).sort((a, b) => a.freshnessPct - b.freshnessPct);
    const readinessPct = systemicReadiness.percentage;

    const configuredTargets = getActiveProgramTargets(
      activeProgram,
      profile.muscleTargets,
      profile.customExercises
    );
    const weeklyTargets = getWeeklyMuscleTargets(configuredTargets, volumeLandmarkPreset);
    const configuredKeys = (Object.keys(configuredTargets) as CanonicalMuscleId[]).filter(
      (m) => (configuredTargets[m] ?? 0) > 0
    );
    const hasConfiguredTargets = configuredKeys.length > 0;

    let muscleTiles: MuscleTileRow[];
    if (hasConfiguredTargets) {
      muscleTiles = configuredKeys
        .map((muscle) => ({
          muscle,
          completed: period7d.muscleSets[muscle] ?? 0,
          target: weeklyTargets[muscle],
          landmarkStatus: weeklyLandmarks[muscle].status,
        }))
        .sort((a, b) => {
          // Prioritize muscles with active sets logged this week, then highest weekly target
          if ((b.completed > 0 ? 1 : 0) !== (a.completed > 0 ? 1 : 0)) {
            return (b.completed > 0 ? 1 : 0) - (a.completed > 0 ? 1 : 0);
          }
          if (b.completed !== a.completed) return b.completed - a.completed;
          return b.target - a.target;
        })
        .slice(0, 4);
    } else {
      const defaultOrder: readonly CanonicalMuscleId[] = ['chest', 'back', 'quads', 'shoulders'];
      const activeMuscles = (Object.keys(period7d.muscleSets) as CanonicalMuscleId[])
        .filter((m) => (period7d.muscleSets[m] ?? 0) > 0)
        .sort((a, b) => (period7d.muscleSets[b] ?? 0) - (period7d.muscleSets[a] ?? 0));

      const chosen: CanonicalMuscleId[] = [...activeMuscles];
      for (const fallback of defaultOrder) {
        if (chosen.length >= 4) break;
        if (!chosen.includes(fallback)) chosen.push(fallback);
      }
      muscleTiles = chosen.slice(0, 4).map((muscle) => ({
        muscle,
        completed: period7d.muscleSets[muscle] ?? 0,
        target: weeklyTargets[muscle],
        landmarkStatus: weeklyLandmarks[muscle].status,
      }));
    }

    const scheduledToday: ProgramDay | null =
      getScheduledProgramDay(activeProgram, todayKey) ??
      activeProgram?.days[0] ??
      null;

    const weightProgress = computeBodyWeightProgress(
      profile.weights,
      profile.weightGoal ?? null
    );

    return {
      cadenceDays,
      sevenDayTonnage: formatTonnage(period7d.volumeKg, unit),
      tonnageDelta,
      muscleTiles,
      readinessChips,
      fatigueReport,
      recoveryMap,
      hasConfiguredTargets,
      nextDay: scheduledToday,
      weightProgress,
      weeklySessionCount,
      weeklySessionTarget,
      streakWeeks,
      consistency,
      readinessPct,
      readinessStatus: systemicReadiness.status,
    };
  }, [
    profile,
    activeProgram,
    activeSession,
    todayKey,
    unit,
    volumeLandmarkPreset,
    availablePlatesKg,
  ]);

  const activeSessionProgress = useMemo(() => {
    if (!activeSession) return null;
    let completed = 0;
    let total = 0;
    for (const ex of activeSession.exercises) {
      for (const s of ex.sets) {
        if (s.setType === 'warmup') continue;
        total += 1;
        if (s.isCompleted) completed += 1;
      }
    }
    const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
    return {
      completed,
      total,
      pct,
      preview: formatLiftPreview(activeSession.exercises.map((e) => e.name)),
    };
  }, [activeSession]);

  const handlePrimaryHeroPress = async (): Promise<void> => {
    if (activeSession) {
      navigation.navigate('WorkoutLogger', { id: activeSession.id });
      return;
    }
    const nextDay = metrics?.nextDay;
    if (!nextDay) {
      navigation.navigate('MainTabs', { screen: 'Train' });
      return;
    }
    const session = await startProgramDaySession(nextDay, todayKey);
    navigation.navigate('WorkoutLogger', { id: session.id });
  };

  const primaryLabel = activeSession ? 'Continue workout' : 'Start workout';
  const programWeek = useMemo(() => {
    const startDate = activeProgram?.block.startDate;
    if (!startDate) return 1;
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const [todayYear, todayMonth, todayDay] = todayKey.split('-').map(Number);
    if (!startYear || !startMonth || !startDay || !todayYear || !todayMonth || !todayDay) {
      return 1;
    }
    const start = new Date(startYear, startMonth - 1, startDay).getTime();
    const today = new Date(todayYear, todayMonth - 1, todayDay).getTime();
    return Math.max(1, Math.floor((today - start) / 604_800_000) + 1);
  }, [activeProgram?.block.startDate, todayKey]);
  const latestWeights = useMemo(
    () => (profile?.weights ?? []).slice().sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-14),
    [profile?.weights]
  );
  const weightSparklinePoints = useMemo<readonly SparklinePoint[]>(() => {
    if (latestWeights.length < 2) return [];
    return latestWeights.map((entry) => ({
      dateKey: entry.dateKey,
      value: kgToUnit(entry.weightKg, unit),
      formattedValue: formatBodyweight(entry.weightKg, unit),
      formattedDate: formatDateShort(entry.dateKey),
    }));
  }, [latestWeights, unit]);

  const heroDialProps = useMemo(() => {
    if (activeSessionProgress) {
      return {
        progress:
          activeSessionProgress.total > 0
            ? activeSessionProgress.completed / activeSessionProgress.total
            : 0,
        primaryValue: `${activeSessionProgress.completed}/${activeSessionProgress.total}`,
        label: 'sets done',
      };
    }
    const done = metrics?.weeklySessionCount ?? 0;
    const target = Math.max(1, metrics?.weeklySessionTarget ?? 3);
    return {
      progress: Math.min(1, done / target),
      primaryValue: `${done}/${target}`,
      label: 'this week',
    };
  }, [activeSessionProgress, metrics?.weeklySessionCount, metrics?.weeklySessionTarget]);

  const bwDeltaLabel = useMemo(() => {
    const wp = metrics?.weightProgress;
    if (!wp || wp.latestKg === null) return 'Tap to log your first weigh-in';
    if (wp.weeklyDeltaKg !== null) {
      return `${formatBodyweightDelta(wp.weeklyDeltaKg, unit)} over 7 days`;
    }
    return 'Log another entry to see your trend';
  }, [metrics?.weightProgress, unit]);

  const heroLiftPills = useMemo(() => {
    const names = activeSession
      ? activeSession.exercises.map((e) => e.name)
      : (metrics?.nextDay?.lifts ?? []).map(
          (l) => getExerciseById(l.exerciseId, profile?.customExercises ?? [])?.name ?? l.exerciseId
        );
    const visible = names.slice(0, 2);
    const overflow = Math.max(0, names.length - visible.length);
    return { visible, overflow };
  }, [activeSession, metrics?.nextDay?.lifts, profile?.customExercises]);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: tokens.color.bg.canvas }]}
    >
      <ScreenStateFrame
        status={status === 'loading' ? 'loading' : status === 'error' ? 'error' : 'content'}
        errorMessage={errorMessage ?? undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
        >
          {/* Editorial Masthead */}
          <View style={styles.topHeader}>
            <View style={styles.headerTitleCol}>
              <Text
                numberOfLines={1}
                style={[
                  styles.dateLine,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                  },
                ]}
              >
                {`${headerDateLabel} · Week ${programWeek}`}
              </Text>
              <Text
                accessibilityRole="header"
                style={[
                  styles.screenTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                    fontSize: tokens.typography.size.screenTitle,
                    lineHeight: tokens.typography.lineHeight.screenTitle,
                  },
                ]}
              >
                Today
              </Text>
            </View>

            <View style={styles.headerIcons}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Body & Weigh-In"
                hitSlop={ICON_HIT_SLOP}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Body', { initialTab: 'weight' });
                }}
                style={({ pressed }) => [
                  styles.circleIconBtn,
                  {
                    backgroundColor: pressed
                      ? tokens.color.bg.surface2
                      : tokens.color.bg.surface1,
                    boxShadow: tokens.shadow.surface,
                  },
                ]}
              >
                <ScaleIcon size={20} color={tokens.color.text.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Profile"
                hitSlop={ICON_HIT_SLOP}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Profile');
                }}
                style={({ pressed }) => [
                  styles.avatarIconBtn,
                  {
                    backgroundColor: pressed
                      ? tokens.color.bg.surface2
                      : tokens.color.bg.surface1,
                    boxShadow: tokens.shadow.surface,
                  },
                ]}
              >
                {profileAvatarUri ? (
                  <Image
                    source={{ uri: profileAvatarUri }}
                    resizeMode="cover"
                    style={styles.headerAvatarImg}
                  />
                ) : (
                  <Text
                    style={[
                      styles.headerAvatarMonogram,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {(profileDisplayName || profile?.name || 'HK')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((part) => part[0] ?? '')
                      .join('')
                      .toUpperCase() || 'HK'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>

          {/* Command Instrument Hero */}
          <Animated.View entering={reducedMotion ? undefined : FadeInDown.springify()}>
            <ForgedSurface
              variant="surface1"
              radius={tokens.radius.hero}
              zenithGlow
              style={styles.heroCard}
            >
              <View style={styles.heroMetaRow}>
                <View
                  style={[
                    styles.heroStatusPill,
                    { backgroundColor: tokens.color.accent.emberTint },
                  ]}
                >
                  {activeSession ? (
                    <View style={styles.heroActivePillRow}>
                      <Text
                        style={[
                          styles.heroPillText,
                          {
                            color: tokens.color.accent.ember,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {activeSession.isPaused ? 'Paused' : 'Live session'}
                      </Text>
                      <LiveSessionClock compact fontSize={12} />
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.heroPillText,
                        {
                          color: tokens.color.accent.ember,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      Up next · ~48 min
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.heroSetsMeta,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {activeSession
                    ? `${activeSession.exercises.length} exercises`
                    : metrics?.nextDay?.lifts
                      ? `${metrics.nextDay.lifts.length} planned lifts`
                      : 'Template ready'}
                </Text>
              </View>

              <View style={styles.heroSplitRow}>
                <View style={styles.heroSplitText}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.heroTitle,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                        fontSize: 26,
                        lineHeight: 31,
                      },
                    ]}
                  >
                    {activeSession?.name ?? metrics?.nextDay?.title ?? 'Ready to train'}
                  </Text>

                  <Text
                    numberOfLines={2}
                    style={[
                      styles.heroPreview,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.body,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {activeSessionProgress
                      ? `Next: ${activeSession?.exercises.find((exercise) => !exercise.sets.every((set) => set.isCompleted))?.name ?? activeSessionProgress.preview}`
                      : metrics?.nextDay?.lifts[0]
                        ? `Lead lift: ${getExerciseById(metrics.nextDay.lifts[0].exerciseId, profile?.customExercises ?? [])?.name ?? metrics.nextDay.lifts[0].exerciseId} (${metrics.nextDay.lifts[0].sets} × ${metrics.nextDay.lifts[0].repMin}–${metrics.nextDay.lifts[0].repMax})`
                        : 'Choose a workout template in Train'}
                  </Text>

                  {/* Segmented Exercise Runway Stepper */}
                  {(() => {
                    const totalSegments = activeSession
                      ? activeSession.exercises.length
                      : metrics?.nextDay?.lifts.length ?? 0;
                    if (totalSegments <= 0) return null;
                    const doneStates = activeSession
                      ? activeSession.exercises.map((e) => e.sets.every((s) => s.isCompleted))
                      : Array.from({ length: totalSegments }, () => false);
                    const firstPendingIdx = doneStates.findIndex((done) => !done);
                    return (
                      <View style={styles.runwayRow}>
                        {doneStates.slice(0, 8).map((isDone, idx) => {
                          const isNext = !isDone && idx === firstPendingIdx;
                          return (
                            <View
                              key={`rw_${idx}`}
                              style={[
                                styles.runwaySegment,
                                {
                                  backgroundColor: isDone
                                    ? tokens.color.accent.ember
                                    : isNext
                                      ? tokens.color.accent.emberBorder
                                      : tokens.color.bg.well,
                                },
                              ]}
                            />
                          );
                        })}
                      </View>
                    );
                  })()}
                </View>

                <WeeklyCadenceDial
                  size={116}
                  progress={heroDialProps.progress}
                  primaryValue={heroDialProps.primaryValue}
                  label={heroDialProps.label}
                  accentActive
                />
              </View>

              {heroLiftPills.visible.length > 0 && (
                <View style={styles.heroPreviewChipsRow}>
                  {heroLiftPills.visible.map((liftName, idx) => (
                    <View
                      key={`${liftName}_${idx}`}
                      style={[
                        styles.heroLiftChip,
                        {
                          backgroundColor: tokens.color.bg.well,
                          borderRadius: tokens.radius.pill,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.heroLiftChipText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.body,
                            fontWeight: tokens.typography.weight.medium,
                          },
                        ]}
                      >
                        {liftName}
                      </Text>
                    </View>
                  ))}
                  {heroLiftPills.overflow > 0 && (
                    <View
                      style={[
                        styles.heroLiftChip,
                        {
                          backgroundColor: tokens.color.accent.emberTint,
                          borderRadius: tokens.radius.pill,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.heroLiftChipText,
                          {
                            color: tokens.color.accent.ember,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {`+${heroLiftPills.overflow} more`}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <View style={styles.heroActionRow}>
                <View style={styles.flexOne}>
                  <Button
                    label={primaryLabel}
                    tier="primary"
                    fullWidth
                    onPress={() => void handlePrimaryHeroPress()}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change workout template"
                  onPress={() => {
                    haptics.lightTick();
                    navigation.navigate('MainTabs', { screen: 'Train' });
                  }}
                  style={({ pressed }) => [
                    styles.heroSwitchBtn,
                    {
                      backgroundColor: pressed
                        ? tokens.color.bg.well
                        : tokens.color.bg.surface2,
                      borderRadius: tokens.radius.cta,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.heroSwitchText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    Switch
                  </Text>
                </Pressable>
              </View>
            </ForgedSurface>
          </Animated.View>

          {/* Zero-Box Editorial Telemetry Horizon Strip directly on canvas */}
          {metrics && (
            <View
              style={[
                styles.telemetryLedger,
                {
                  borderTopColor: tokens.color.border.hairline,
                  borderBottomColor: tokens.color.border.hairline,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Readiness ${metrics.readinessPct} percent; change readiness mode`}
                onPress={() => {
                  haptics.lightTick();
                  setReadinessSheetVisible(true);
                }}
                style={({ pressed }) => [
                  styles.horizonColStart,
                  pressed && styles.pressedDim,
                ]}
              >
                <Text
                  style={[
                    styles.telemetryLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Readiness
                </Text>
                <Text
                  style={[
                    styles.horizonNumber,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`${metrics.readinessPct}%`}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.telemetrySub,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {readinessMode === 'recover'
                    ? 'Recover · @3'
                    : readinessMode === 'push'
                      ? `Push · @${targetRir}`
                      : `Steady · @${targetRir}`}
                </Text>
              </Pressable>

              <View style={[styles.telemetryCenterRule, { backgroundColor: tokens.color.border.hairline }]} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open training calendar"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('MainTabs', {
                    screen: 'History',
                    params: { initialTab: 'calendar' },
                  });
                }}
                style={({ pressed }) => [
                  styles.horizonColMid,
                  pressed && styles.pressedDim,
                ]}
              >
                <Text
                  style={[
                    styles.telemetryLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Cadence
                </Text>
                <Text
                  style={[
                    styles.horizonNumber,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`${metrics.weeklySessionCount}/${metrics.weeklySessionTarget}`}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.telemetrySub,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {`${metrics.streakWeeks} wk streak`}
                </Text>
              </Pressable>

              <View style={[styles.telemetryCenterRule, { backgroundColor: tokens.color.border.hairline }]} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open 7-day volume analytics"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('MainTabs', {
                    screen: 'History',
                    params: { initialTab: 'stats' },
                  });
                }}
                style={({ pressed }) => [
                  styles.horizonColEnd,
                  pressed && styles.pressedDim,
                ]}
              >
                <Text
                  style={[
                    styles.telemetryLabel,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  7d volume
                </Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.horizonNumber,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {metrics.sevenDayTonnage.compact}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.telemetrySub,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {metrics.tonnageDelta.label}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Conditional Deload Advisory (hidden completely unless deloadRecommended === true) */}
          {metrics?.fatigueReport.deloadRecommended && !deloadDismissed && (
            <View
              style={[
                styles.deloadBanner,
                {
                  backgroundColor: tokens.color.accent.emberTint,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <View
                style={[
                  styles.deloadRail,
                  { backgroundColor: tokens.color.accent.ember },
                ]}
              />
              <View style={styles.deloadBody}>
                <Text
                  style={[
                    styles.deloadKicker,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Deload advisory
                </Text>
                <Text
                  style={[
                    styles.deloadText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {metrics.fatigueReport.reason}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss deload advisory"
                hitSlop={ICON_HIT_SLOP}
                onPress={() => {
                  haptics.lightTick();
                  setDeloadDismissed(true);
                }}
                style={styles.deloadDismissBtn}
              >
                <Text
                  style={[
                    styles.deloadDismissText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Dismiss
                </Text>
              </Pressable>
            </View>
          )}

          {/* Asymmetric 60/40 Flagship Bento Stage (Weekly Rhythm Equalizer + Recovery Scope) */}
          {metrics && (
            <Animated.View
              entering={reducedMotion ? undefined : FadeInDown.delay(60).springify()}
              style={styles.bentoRow}
            >
              <ForgedSurface
                variant="surface1"
                radius={tokens.radius.card}
                style={styles.rhythmCardWide}
              >
                <View style={styles.rhythmHeaderRow}>
                  <Text
                    style={[
                      styles.bentoTitle,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    Weekly rhythm
                  </Text>
                  <Text
                    style={[
                      styles.rhythmCountBadge,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {`${metrics.weeklySessionCount} / ${metrics.weeklySessionTarget}`}
                  </Text>
                </View>

                <View style={styles.equalizerRow}>
                  {(() => {
                    const maxSets = Math.max(8, ...metrics.cadenceDays.map((d) => d.workingSets));
                    return metrics.cadenceDays.map((slot) => {
                      const hasWork = slot.workingSets > 0 || slot.isCompleted;
                      const barHeight = hasWork
                        ? Math.max(12, Math.round((Math.max(1, slot.workingSets) / maxSets) * 52))
                        : 6;
                      const barColor =
                        slot.isActive || slot.isToday
                          ? hasWork
                            ? tokens.color.accent.ember
                            : tokens.color.accent.emberBorder
                          : hasWork
                            ? tokens.color.text.primary
                            : tokens.color.border.hairline;
                      const letterColor =
                        slot.isToday || slot.isActive
                          ? tokens.color.accent.ember
                          : hasWork
                            ? tokens.color.text.primary
                            : tokens.color.text.muted;

                      return (
                        <View key={slot.dateKey} style={styles.cadenceSlot}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.eqSetLabel,
                              {
                                color: hasWork ? tokens.color.text.secondary : 'transparent',
                                fontFamily: tokens.typography.family.heading,
                              },
                            ]}
                          >
                            {hasWork ? String(slot.workingSets) : '0'}
                          </Text>
                          <View
                            style={[
                              styles.eqGhostTrack,
                              { backgroundColor: tokens.color.bg.well },
                            ]}
                          >
                            <View
                              style={[
                                styles.eqFillBar,
                                {
                                  height: barHeight,
                                  backgroundColor: barColor,
                                },
                              ]}
                            />
                          </View>
                          <Text
                            style={[
                              styles.cadenceLetter,
                              {
                                color: letterColor,
                                fontFamily:
                                  slot.isToday || hasWork
                                    ? tokens.typography.family.heading
                                    : tokens.typography.family.body,
                                fontWeight:
                                  slot.isToday || hasWork
                                    ? tokens.typography.weight.bold
                                    : tokens.typography.weight.regular,
                              },
                            ]}
                          >
                            {slot.letter}
                          </Text>
                        </View>
                      );
                    });
                  })()}
                </View>
              </ForgedSurface>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open recovery stats"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('MainTabs', {
                    screen: 'History',
                    params: { initialTab: 'stats', focusMuscles: true, initialAtlasMode: 'recovery' },
                  });
                }}
                style={styles.recoveryColWrap}
              >
                <ForgedSurface
                  variant="surface1"
                  radius={tokens.radius.card}
                  style={styles.recoveryCardCompact}
                >
                  <View style={styles.recoveryTopRow}>
                    <Text
                      style={[
                        styles.bentoTitle,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      Recovery
                    </Text>
                    <View
                      style={[
                        styles.recoveryPctPill,
                        {
                          backgroundColor: tokens.color.accent.emberTint,
                          borderRadius: tokens.radius.pill,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.recoveryPctText,
                          {
                            color: tokens.color.accent.ember,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        {`${metrics.readinessPct}%`}
                      </Text>
                    </View>
                  </View>
                  <View
                    style={[
                      styles.recoveryScopeWell,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderRadius: tokens.radius.md,
                      },
                    ]}
                  >
                    <RecoveryAnatomyPreview
                      recoveryMap={metrics.recoveryMap}
                      anchorDateKey={todayKey}
                      width={44}
                      height={74}
                    />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.bentoSubtext,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.body,
                      },
                    ]}
                  >
                    {(() => {
                      const recCount = metrics.readinessChips.filter((c) => c.status !== 'fresh').length;
                      return recCount === 0
                        ? 'All fresh'
                        : `${recCount} recovering`;
                    })()}
                  </Text>
                </ForgedSurface>
              </Pressable>
            </Animated.View>
          )}

          {metrics && (
            <>
              {/* Full-Width Interactive Bodyweight Vernier Stage */}
              <Animated.View entering={reducedMotion ? undefined : FadeInDown.delay(110).springify()}>
                <ForgedSurface
                  variant="surface1"
                  radius={tokens.radius.card}
                  style={styles.bodyweightCard}
                >
                  <View style={styles.bentoHeader}>
                    <View style={styles.bodyweightTitleStack}>
                      <Text
                        style={[
                          styles.bentoTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        Bodyweight
                      </Text>
                      <Text style={[styles.bentoSubtext, { color: tokens.color.text.muted }]}>
                        {bwDeltaLabel}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open bodyweight log"
                      hitSlop={ICON_HIT_SLOP}
                      onPress={() => navigation.navigate('Body', { initialTab: 'weight' })}
                      style={[
                        styles.changeWorkoutPill,
                        { backgroundColor: tokens.color.bg.surface2 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallAction,
                          {
                            color: tokens.color.accent.ember,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        + Log
                      </Text>
                    </Pressable>
                  </View>

                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.heroWeightValue,
                      {
                        color: metrics.weightProgress.latestKg === null
                          ? tokens.color.text.muted
                          : tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {metrics.weightProgress.latestKg === null
                      ? EMPTY_METRIC
                      : formatBodyweight(metrics.weightProgress.latestKg, unit)}
                  </Text>

                  {weightSparklinePoints.length >= 2 ? (
                    <SkiaTrendSparkline points={weightSparklinePoints} height={80} />
                  ) : (
                    <View style={styles.caliperRulerWrap}>
                      {(() => {
                        const baseNum =
                          metrics.weightProgress.latestKg !== null
                            ? Math.round(kgToUnit(metrics.weightProgress.latestKg, unit))
                            : null;
                        return (
                          <Svg width="100%" height={46} viewBox="0 0 280 46" preserveAspectRatio="none">
                            <Rect
                              x={0}
                              y={8}
                              width={280}
                              height={24}
                              rx={8}
                              fill={tokens.color.bg.well}
                            />
                            {Array.from({ length: 21 }, (_, idx) => {
                              const x = 14 + idx * 12.6;
                              const isMajor = idx % 5 === 0;
                              return (
                                <Line
                                  key={`cal_${idx}`}
                                  x1={x}
                                  x2={x}
                                  y1={isMajor ? 10 : 15}
                                  y2={isMajor ? 29 : 25}
                                  stroke={
                                    isMajor
                                      ? tokens.color.text.muted
                                      : tokens.color.border.control
                                  }
                                  strokeWidth={isMajor ? 1.5 : 1}
                                />
                              );
                            })}
                            {baseNum !== null &&
                              [-2, -1, 0, 1, 2].map((delta, idx) => (
                                <SvgText
                                  key={`cal_lbl_${delta}`}
                                  x={14 + idx * 5 * 12.6}
                                  y={43}
                                  fill={
                                    delta === 0
                                      ? tokens.color.accent.ember
                                      : tokens.color.text.muted
                                  }
                                  fontSize={10.5}
                                  fontWeight={delta === 0 ? '700' : '500'}
                                  textAnchor="middle"
                                >
                                  {String(baseNum + delta)}
                                </SvgText>
                              ))}
                            {latestWeights.length === 1 && (
                              <>
                                <Line
                                  x1={140}
                                  x2={140}
                                  y1={4}
                                  y2={34}
                                  stroke={tokens.color.accent.ember}
                                  strokeWidth={2.2}
                                />
                                <Circle cx={140} cy={20} r={4.5} fill={tokens.color.accent.ember} />
                              </>
                            )}
                          </Svg>
                        );
                      })()}
                    </View>
                  )}
                </ForgedSurface>
              </Animated.View>

              {/* Unified Weekly Muscle Sets Target Card + Consistency Matrix */}
              <Animated.View
                entering={reducedMotion ? undefined : FadeInDown.delay(160).springify()}
                style={styles.stackGap}
              >
                <ForgedSurface
                  variant="surface1"
                  radius={tokens.radius.card}
                  style={styles.muscleTargetsCard}
                >
                  <View style={styles.sectionHeader}>
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      Weekly volume landmarks
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open full muscle distribution"
                      onPress={() =>
                        navigation.navigate('MainTabs', {
                          screen: 'History',
                          params: { initialTab: 'stats', focusMuscles: true },
                        })
                      }
                      style={styles.muscleMapLink}
                    >
                      <Text
                        style={[
                          styles.muscleMapLinkText,
                          {
                            color: tokens.color.accent.ember,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        Atlas
                      </Text>
                      <ChevronRightIcon size={14} color={tokens.color.accent.ember} />
                    </Pressable>
                  </View>

                  <View style={styles.muscleRowsStack}>
                    {metrics.muscleTiles.map((tile) => {
                      const pct = Math.min(100, Math.round((tile.completed / tile.target) * 100));
                      const labelText = ({
                        chest: 'Chest',
                        back: 'Back',
                        shoulders: 'Shoulders',
                        quads: 'Quads',
                        hamstrings: 'Hamstrings',
                        glutes: 'Glutes',
                        biceps: 'Biceps',
                        triceps: 'Triceps',
                        calves: 'Calves',
                        core: 'Core',
                      } as const)[tile.muscle];
                      return (
                        <View key={tile.muscle} style={styles.muscleGaugeRow}>
                          <View style={styles.muscleGaugeHeader}>
                            <Text
                              style={[
                                styles.muscleTileName,
                                {
                                  color: tokens.color.text.primary,
                                  fontFamily: tokens.typography.family.heading,
                                  fontWeight: tokens.typography.weight.semibold,
                                },
                              ]}
                            >
                              {labelText}
                            </Text>
                            <Text
                              style={[
                                styles.muscleTileRatio,
                                {
                                  color: tokens.color.text.secondary,
                                  fontFamily: tokens.typography.family.heading,
                                },
                              ]}
                            >
                              {`${tile.completed} / ${tile.target} sets`}
                            </Text>
                          </View>
                          <View style={[styles.muscleBarTrack, { backgroundColor: tokens.color.bg.well }]}>
                            <View
                              style={[
                                styles.muscleBarFill,
                                {
                                  width: `${pct}%`,
                                  backgroundColor:
                                    tile.completed > 0
                                      ? tokens.color.accent.ember
                                      : tokens.color.border.hairline,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </ForgedSurface>

                <ForgedSurface
                  variant="surface1"
                  radius={tokens.radius.card}
                  style={styles.heatmapCard}
                >
                  <View style={styles.heatmapHeader}>
                    <View style={styles.heatmapTitleWrap}>
                      <Text
                        style={[
                          styles.bentoTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        Consistency
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.bentoSubtext,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.body,
                          },
                        ]}
                      >
                        {metrics.consistency.subtitle}
                      </Text>
                    </View>
                    <View style={styles.heatmapLegendRow}>
                      <Text style={[styles.heatmapLegend, { color: tokens.color.text.muted }]}>
                        Less
                      </Text>
                      {([0, 1, 2, 3, 4] as const).map((lvl) => {
                        const swatchColor =
                          lvl === 0
                            ? tokens.color.bg.well
                            : lvl === 1
                              ? tokens.color.heat.level1
                              : lvl === 2
                                ? tokens.color.heat.level2
                                : lvl === 3
                                  ? tokens.color.heat.level3
                                  : tokens.color.heat.level4;
                        return (
                          <View
                            key={lvl}
                            style={[
                              styles.heatmapLegendSwatch,
                              {
                                backgroundColor: swatchColor,
                                borderColor:
                                  lvl === 0 ? tokens.color.border.hairline : swatchColor,
                              },
                            ]}
                          />
                        );
                      })}
                      <Text style={[styles.heatmapLegend, { color: tokens.color.text.muted }]}>
                        More
                      </Text>
                    </View>
                  </View>

                  <View
                    accessibilityLabel={metrics.consistency.accessibilityLabel}
                    style={styles.heatmapBody}
                  >
                    {metrics.consistency.windowWeeks <= 6 && (
                      <View style={styles.heatmapWeekLabelsRow}>
                        <View style={styles.heatmapDayRailSpacer} />
                        <View style={styles.heatmapWeekLabelsTrack}>
                          {metrics.consistency.weeks.map((week) => (
                            <Text
                              key={`lbl-${week.weekStartKey}`}
                              numberOfLines={1}
                              style={[
                                styles.heatmapWeekLabel,
                                {
                                  color: tokens.color.text.muted,
                                  fontFamily: tokens.typography.family.body,
                                },
                              ]}
                            >
                              {week.label}
                            </Text>
                          ))}
                        </View>
                      </View>
                    )}

                    <View style={styles.heatmapMatrixRow}>
                      <View style={styles.heatmapDayRail}>
                        {CADENCE_LETTERS.map((letter, idx) => (
                          <View
                            key={`rail-${idx}`}
                            style={
                              metrics.consistency.windowWeeks <= 12
                                ? styles.heatmapDayRailSlotBar
                                : styles.heatmapDayRailSlotCompact
                            }
                          >
                            <Text
                              style={[
                                styles.heatmapDayRailText,
                                {
                                  color: tokens.color.text.muted,
                                  fontFamily: tokens.typography.family.body,
                                },
                              ]}
                            >
                              {letter}
                            </Text>
                          </View>
                        ))}
                      </View>

                      <View
                        style={[
                          styles.heatmapGrid,
                          metrics.consistency.windowWeeks <= 6 && styles.heatmapGridSpacious,
                        ]}
                      >
                        {metrics.consistency.weeks.map((week) => (
                          <View
                            key={week.weekStartKey}
                            style={[
                              styles.heatmapWeek,
                              metrics.consistency.windowWeeks <= 6 && styles.heatmapWeekSpacious,
                            ]}
                          >
                            {week.cells.map((cell) => {
                              const isLogged = cell.state === 'logged';
                              const isFuture = cell.state === 'future';
                              const isPreJourney = cell.state === 'pre_journey';
                              const fillColor = isLogged
                                ? cell.count === 1
                                  ? tokens.color.heat.level1
                                  : cell.count === 2
                                    ? tokens.color.heat.level2
                                    : cell.count === 3
                                      ? tokens.color.heat.level3
                                      : tokens.color.heat.level4
                                : tokens.color.bg.well;

                              const borderColor = cell.isToday
                                ? tokens.color.text.primary
                                : isLogged
                                  ? fillColor
                                  : tokens.color.border.hairline;

                              const cellOpacity = isFuture ? 0.35 : isPreJourney ? 0.22 : 1;

                              return (
                                <View
                                  key={cell.dateKey}
                                  accessibilityLabel={`${cell.dateKey}: ${cell.count} workouts`}
                                  style={[
                                    metrics.consistency.windowWeeks <= 12
                                      ? styles.heatmapCellBar
                                      : styles.heatmapCell,
                                    {
                                      backgroundColor: fillColor,
                                      borderColor,
                                      borderWidth: 1,
                                      borderStyle:
                                        (isFuture || isPreJourney) && !cell.isToday
                                          ? 'dashed'
                                          : 'solid',
                                      opacity: cellOpacity,
                                    },
                                  ]}
                                />
                              );
                            })}
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>

                  {metrics.consistency.totalSessionsInWindow === 0 && (
                    <Text style={[styles.emptyHeatmap, { color: tokens.color.text.muted }]}>
                      Log your first session to light up Week 1
                    </Text>
                  )}
                </ForgedSurface>
              </Animated.View>
            </>
          )}

        </ScrollView>
        <ReadinessDialSheet
          visible={readinessSheetVisible}
          mode={readinessMode}
          valuePct={metrics?.readinessPct}
          status={metrics?.readinessStatus}
          onSelect={(mode) => {
            setReadinessMode(mode);
            setReadinessSheetVisible(false);
          }}
          onClose={() => setReadinessSheetVisible(false)}
        />
      </ScreenStateFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 36,
    gap: 14,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  dateLine: {
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
  },
  screenTitle: {
    letterSpacing: -0.95,
    includeFontPadding: false,
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  circleIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerAvatarImg: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  headerAvatarMonogram: {
    fontSize: 13,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  stackGap: {
    gap: 14,
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 12,
  },
  bentoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bentoTitle: {
    fontSize: 15,
    lineHeight: 20,
    includeFontPadding: false,
  },
  bentoValue: {
    fontSize: 22,
    lineHeight: 26,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  bentoSubtext: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  smallAction: {
    fontSize: 12,
    includeFontPadding: false,
  },
  bodyweightCard: {
    padding: 16,
    gap: 10,
  },
  bodyweightTitleStack: {
    flex: 1,
    gap: 2,
  },
  heroWeightValue: {
    fontSize: 26,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  readinessWideCard: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  readinessTextCol: {
    flex: 1,
    gap: 4,
  },
  readinessArcWrap: {
    width: 108,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  readinessArcLabel: {
    position: 'absolute',
    top: 29,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heatmapCard: {
    padding: 16,
    borderRadius: 20,
    gap: 12,
  },
  heatmapHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heatmapTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heatmapLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  heatmapLegendSwatch: {
    width: 7,
    height: 7,
    borderRadius: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heatmapLegend: {
    fontSize: 12,
    includeFontPadding: false,
  },
  heatmapBody: {
    gap: 6,
  },
  heatmapWeekLabelsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heatmapDayRailSpacer: {
    width: 14,
  },
  heatmapWeekLabelsTrack: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  heatmapWeekLabel: {
    flex: 1,
    fontSize: 12,
    includeFontPadding: false,
  },
  heatmapMatrixRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  heatmapDayRail: {
    width: 14,
    justifyContent: 'space-between',
    gap: 3,
  },
  heatmapDayRailSlotBar: {
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatmapDayRailSlotCompact: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heatmapDayRailText: {
    fontSize: 12,
    includeFontPadding: false,
  },
  heatmapGrid: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 3,
  },
  heatmapGridSpacious: {
    gap: 6,
  },
  heatmapWeek: {
    flex: 1,
    gap: 3,
  },
  heatmapWeekSpacious: {
    gap: 4,
  },
  heatmapCell: {
    aspectRatio: 1,
    width: '100%',
    borderRadius: 2.5,
  },
  heatmapCellBar: {
    height: 16,
    width: '100%',
    borderRadius: 4,
  },
  emptyHeatmap: {
    fontSize: 12,
    lineHeight: 17,
  },
  cadenceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 'auto',
    paddingTop: 4,
  },
  cadenceWell: {
    flex: 1,
    minHeight: 162,
    padding: 14,
    borderRadius: 18,
    justifyContent: 'space-between',
    gap: 5,
  },
  cadenceSlot: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  cadenceLetter: {
    fontSize: 11.5,
    lineHeight: 15,
    includeFontPadding: false,
  },
  rhythmCardWide: {
    flex: 1.45,
    minWidth: 0,
    minHeight: 168,
    padding: 15,
    justifyContent: 'space-between',
    gap: 8,
  },
  rhythmHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rhythmCountBadge: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  equalizerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 4,
  },
  eqSetLabel: {
    fontSize: 10,
    lineHeight: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  eqGhostTrack: {
    width: 14,
    height: 54,
    borderRadius: 7,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  eqFillBar: {
    width: 14,
    borderRadius: 7,
  },
  recoveryColWrap: {
    flex: 1,
    minWidth: 0,
  },
  recoveryCardCompact: {
    flex: 1,
    minHeight: 168,
    padding: 14,
    justifyContent: 'space-between',
    gap: 6,
  },
  recoveryScopeWell: {
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  recoveryPctPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  recoveryPctText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heroCard: {
    padding: 18,
    gap: 14,
  },
  flexOne: {
    flex: 1,
  },
  runwayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  runwaySegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  heroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  heroSwitchBtn: {
    height: 54,
    minWidth: 74,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSwitchText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  horizonColStart: {
    flex: 1,
    paddingEnd: 10,
    gap: 4,
  },
  horizonColMid: {
    flex: 1,
    paddingHorizontal: 10,
    gap: 4,
  },
  horizonColEnd: {
    flex: 1,
    paddingStart: 10,
    gap: 4,
  },
  horizonNumber: {
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  caliperRulerWrap: {
    paddingTop: 4,
  },
  muscleTargetsCard: {
    padding: 16,
    gap: 14,
  },
  muscleRowsStack: {
    gap: 12,
  },
  muscleGaugeRow: {
    gap: 6,
  },
  muscleGaugeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPreviewChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroLiftChip: {
    maxWidth: '62%',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  heroLiftChipText: {
    fontSize: 11.5,
    lineHeight: 15,
    includeFontPadding: false,
  },
  heroSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
  },
  heroSplitText: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  changeWorkoutPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  changeWorkoutText: {
    fontSize: 12,
    includeFontPadding: false,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroStatusPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  heroActivePillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroPillText: {
    fontSize: 12,
    lineHeight: 15,
    includeFontPadding: false,
  },
  heroSetsMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heroTitle: {
    letterSpacing: -0.7,
    includeFontPadding: false,
  },
  heroPreview: {
    fontSize: 14,
    lineHeight: 20,
    includeFontPadding: false,
  },
  heroProgressTrack: {
    height: 7,
    borderRadius: 3.5,
    overflow: 'hidden',
    marginTop: 2,
  },
  heroProgressFill: {
    height: '100%',
    borderRadius: 3.5,
  },
  heroActionWrap: {
    marginTop: 4,
  },
  telemetryLedger: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 0.75,
    borderBottomWidth: 0.75,
    paddingVertical: 16,
  },
  telemetryColStart: {
    flex: 1,
    paddingEnd: 14,
    gap: 5,
  },
  telemetryColEnd: {
    flex: 1,
    paddingStart: 16,
    gap: 5,
  },
  telemetryCenterRule: {
    width: 0.75,
    alignSelf: 'stretch',
  },
  telemetryLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  telemetryLabel: {
    fontSize: 12,
    lineHeight: 16,
    includeFontPadding: false,
  },
  telemetryValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  telemetryNumber: {
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  telemetryUnit: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  telemetrySub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  pressedDim: {
    opacity: 0.78,
  },
  volumeSection: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 28,
  },
  sectionTitle: {
    fontSize: 15,
    includeFontPadding: false,
  },
  muscleMapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  muscleMapLinkText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  muscleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  muscleTilePressable: {
    width: '48.4%',
    flexGrow: 1,
  },
  muscleTileSurface: {
    padding: 14,
    gap: 11,
  },
  muscleTileTop: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 6,
  },
  muscleTileName: {
    fontSize: 14,
    flexShrink: 1,
    includeFontPadding: false,
  },
  muscleTileRatio: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  muscleBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  muscleBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  landmarkCaption: {
    fontSize: 10.5,
    letterSpacing: 0.3,
    includeFontPadding: false,
  },
  deloadBanner: {
    position: 'relative',
    overflow: 'hidden',
    paddingStart: 14,
    paddingEnd: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deloadRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2.5,
  },
  weightBaselinePlaceholder: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
    paddingTop: 6,
  },
  weightBaselineHint: {
    fontSize: 12,
    includeFontPadding: false,
  },
  deloadBody: {
    flex: 1,
    gap: 3,
  },
  deloadKicker: {
    fontSize: 13,
    includeFontPadding: false,
  },
  deloadText: {
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
  },
  deloadDismissBtn: {
    minHeight: 36,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deloadDismissText: {
    fontSize: 12,
    includeFontPadding: false,
  },
  readinessRow: {
    gap: 8,
    paddingVertical: 2,
  },
  readinessChip: {
    minHeight: 34,
    paddingHorizontal: 11,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  readinessDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  readinessName: {
    fontSize: 12.5,
    includeFontPadding: false,
  },
  readinessPct: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
