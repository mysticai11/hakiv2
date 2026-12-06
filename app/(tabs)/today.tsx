import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addDaysToDateKey,
  computeBodyWeightProgress,
  computePeriodAnalytics,
  getIsoWeekStartKey,
  hasCompletedWorkingSets,
} from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER, getExerciseById } from '../../src/domain/exercises/catalog';
import {
  computeSystemicFatigueReport,
  computeWeightedWeeklyVolume,
  getReadinessBand,
  getSystemicReadiness,
  getWeeklyMuscleTargets,
  type RecoveryStatus,
  type VolumeLandmarkStatus,
} from '../../src/domain/fatigue';
import {
  EMPTY_METRIC,
  formatBodyweight,
  formatBodyweightDelta,
  formatMuscleLabel,
  formatTonnage,
} from '../../src/domain/formatters';
import {
  getActiveProgramTargets,
  getLocalDateKey,
  getScheduledProgramDay,
} from '../../src/domain/program';
import { buildConsistencyGridModel } from '../../src/domain/selectors/consistency';
import type { CanonicalMuscleId, ProgramDay } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { RecoveryAnatomyPreview } from '../../src/graphics/anatomy/MuscleHeatmap';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { ScaleIcon } from '../../src/ui/icons/HakiIcons';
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
  if (!year || !month || !day) return dateKey.toUpperCase();
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS_FULL[date.getDay()]?.slice(0, 3).toUpperCase() ?? 'DAY';
  const monthLabel = MONTHS_SHORT[date.getMonth()]?.toUpperCase() ?? '';
  return `${weekday} · ${String(day).padStart(2, '0')} ${monthLabel}`;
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
}

/**
 * Pure OLED Today command deck with weekly cadence, workout controls,
 * readiness, bodyweight, recovery, and a real-history consistency heatmap.
 */
export function TodayScreen(): React.JSX.Element {
  const tokens = useTheme();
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
    for (const workout of workouts) {
      if (!hasCompletedWorkingSets(workout)) continue;
      workoutCountByDate.set(
        workout.dateKey,
        (workoutCountByDate.get(workout.dateKey) ?? 0) + 1
      );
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
      return { dateKey, letter, isToday, isCompleted, isActive };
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

  const primaryLabel = activeSession ? 'Continue Workout' : 'Start Workout';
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
    () => (profile?.weights ?? []).slice().sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-7),
    [profile?.weights]
  );
  const weightSparkline = useMemo(() => {
    if (latestWeights.length < 2) return null;
    const values = latestWeights.map((entry) => entry.weightKg);
    const min = Math.min(...values);
    const range = Math.max(0.01, Math.max(...values) - min);
    const points = latestWeights
      .map((entry, index) => {
        const x = 6 + (index * 108) / (latestWeights.length - 1);
        const y = 47 - ((entry.weightKg - min) / range) * 26;
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      });
    return {
      path: points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' '),
      lastY: points[points.length - 1]?.y ?? 22,
    };
  }, [latestWeights]);

  const bwDeltaLabel = useMemo(() => {
    const wp = metrics?.weightProgress;
    if (!wp || wp.latestKg === null) return 'Log weigh-in ›';
    if (wp.weeklyDeltaKg !== null) {
      return `${formatBodyweightDelta(wp.weeklyDeltaKg, unit)} 7d avg`;
    }
    return 'View trend ›';
  }, [metrics?.weightProgress, unit]);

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
          {/* Compact brand, date, and global actions */}
          <View style={styles.topHeader}>
            <View style={styles.brandLine}>
              <View
                style={[
                  styles.brandMark,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.brandText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.monoBold,
                    },
                  ]}
                >
                  HAKI
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.dateLine,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {headerDateLabel}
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
                    borderColor: tokens.color.border.hairline,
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
                    borderColor: tokens.color.border.control,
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
                        fontFamily: tokens.typography.family.monoBold,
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

          <View style={styles.titleHeader}>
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
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.programMeta,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {`WK ${programWeek} · ${(metrics?.nextDay?.title ?? 'STRENGTH').toUpperCase()}`}
            </Text>
          </View>

          {/* Hero session card */}
          <ForgedSurface
            variant="surface1"
            radius={tokens.radius.hero}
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
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {activeSession.isPaused ? 'Paused ·' : 'Active ·'}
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
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    TODAY · ~48 MIN
                  </Text>
                )}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Change workout template"
                onPress={() => navigation.navigate('MainTabs', { screen: 'Train' })}
                style={[
                  styles.changeWorkoutPill,
                  {
                    backgroundColor: tokens.color.bg.surface2,
                    borderColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <Text style={[styles.changeWorkoutText, { color: tokens.color.text.secondary }]}>
                  Change ⇄
                </Text>
              </Pressable>
            </View>

            <Text
              numberOfLines={2}
              style={[
                styles.heroTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                  fontSize: 22,
                  lineHeight: 28,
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
                  ? `Next: ${getExerciseById(metrics.nextDay.lifts[0].exerciseId, profile?.customExercises ?? [])?.name ?? metrics.nextDay.lifts[0].exerciseId} · ${metrics.nextDay.lifts[0].sets} × ${metrics.nextDay.lifts[0].repMin}–${metrics.nextDay.lifts[0].repMax} reps`
                  : 'Choose a workout template in Train'}
            </Text>

            {/* Smooth 7 dp recessed bg.well progress track */}
            <View
              style={[
                styles.heroProgressTrack,
                {
                  backgroundColor: tokens.color.bg.surface2,
                },
              ]}
            >
              <View
                style={[
                  styles.heroProgressFill,
                  {
                    width: `${activeSessionProgress ? Math.max(4, activeSessionProgress.pct) : 0}%`,
                    backgroundColor: tokens.color.accent.ember,
                  },
                ]}
              />
            </View>

            <View style={styles.heroActionWrap}>
              <Button
                label={`${primaryLabel} →`}
                tier="primary"
                fullWidth
                onPress={() => void handlePrimaryHeroPress()}
              />
            </View>
          </ForgedSurface>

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
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  DELOAD ADVISORY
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
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Dismiss
                </Text>
              </Pressable>
            </View>
          )}

          {/* Weekly goal and live recovery snapshot */}
          {metrics && (
            <View style={styles.bentoRow}>
              <View
                accessibilityLabel="Weekly training cadence Monday through Sunday"
                style={[
                  styles.cadenceWell,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: 18,
                  },
                ]}
              >
                <View style={styles.weekGoalHeading}>
                  <Text
                    style={[
                      styles.bentoTitle,
                      { color: tokens.color.text.primary, fontFamily: tokens.typography.family.body },
                    ]}
                  >
                    Weekly goal
                  </Text>
                </View>
                <View style={styles.weekGoalRing}>
                  <Svg width={68} height={68} viewBox="0 0 68 68">
                    <Circle
                      cx={34}
                      cy={34}
                      r={29}
                      fill="none"
                      stroke={tokens.color.bg.surface2}
                      strokeWidth={4}
                    />
                    <Circle
                      cx={34}
                      cy={34}
                      r={29}
                      fill="none"
                      stroke={tokens.color.accent.ember}
                      strokeWidth={4}
                      strokeLinecap="round"
                      strokeDasharray={`${Math.round(Math.min(1, metrics.weeklySessionCount / Math.max(1, metrics.weeklySessionTarget)) * 182)} 182`}
                      rotation={-90}
                      origin="34, 34"
                    />
                  </Svg>
                  <Text
                    style={[
                      styles.weekGoalRingLabel,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {`${metrics.weeklySessionCount}/${metrics.weeklySessionTarget}`}
                  </Text>
                </View>
                <View style={styles.weekGoalSubrow}>
                  <Text style={[styles.bentoSubtext, { color: tokens.color.text.secondary }]}>
                    {`${metrics.streakWeeks} wk streak`}
                  </Text>
                  <Text style={[styles.bentoSubtext, { color: tokens.color.text.muted }]}>Sessions</Text>
                </View>
                <View style={styles.cadenceRow}>
              {metrics.cadenceDays.map((slot) => {
                const barColor =
                  slot.isActive || slot.isToday
                    ? tokens.color.accent.ember
                    : slot.isCompleted
                      ? tokens.color.text.primary
                      : tokens.color.border.hairline;
                const letterColor =
                  slot.isToday || slot.isActive
                    ? tokens.color.accent.ember
                    : slot.isCompleted
                      ? tokens.color.text.primary
                      : tokens.color.text.muted;

                return (
                  <View key={slot.dateKey} style={styles.cadenceSlot}>
                    <Text
                      style={[
                        styles.cadenceLetter,
                        {
                          color: letterColor,
                          fontFamily:
                            slot.isToday || slot.isCompleted
                              ? tokens.typography.family.monoBold
                              : tokens.typography.family.mono,
                          fontWeight:
                            slot.isToday || slot.isCompleted
                              ? tokens.typography.weight.bold
                              : tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {slot.letter}
                    </Text>
                    <View
                      style={[
                        styles.cadenceBar,
                        { backgroundColor: slot.isCompleted ? tokens.color.accent.ember : barColor },
                      ]}
                    />
                  </View>
                );
              })}
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open recovery stats"
                onPress={() =>
                  navigation.navigate('MainTabs', {
                    screen: 'History',
                    params: { initialTab: 'stats', focusMuscles: true, initialAtlasMode: 'recovery' },
                  })
                }
                style={[
                  styles.recoveryCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <Text style={[styles.bentoTitle, { color: tokens.color.text.primary }]}>
                  Recovering
                </Text>
                <View style={styles.recoveryFigureRow}>
                  <RecoveryAnatomyPreview
                    recoveryMap={metrics.recoveryMap}
                    anchorDateKey={todayKey}
                    width={48}
                    height={82}
                  />
                </View>
                <Text
                  numberOfLines={2}
                  style={[styles.bentoSubtext, { color: tokens.color.text.secondary }]}
                >
                  {metrics.readinessChips[0]?.status === 'fresh'
                    ? 'All fresh'
                    : `${formatMuscleLabel(metrics.readinessChips[0]?.muscle ?? 'chest')} ${metrics.readinessChips[0]?.freshnessPct ?? 100}% · ${formatMuscleLabel(metrics.readinessChips[1]?.muscle ?? 'back')} ${metrics.readinessChips[1]?.freshnessPct ?? 100}%`}
                </Text>
              </Pressable>
            </View>
          )}

          {metrics && (
            <>
              <View style={styles.bentoRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open bodyweight log"
                  onPress={() => navigation.navigate('Body', { initialTab: 'weight' })}
                  style={[
                    styles.bentoCard,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <View style={styles.bentoHeader}>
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
                    <Text
                      style={[
                        styles.smallAction,
                        {
                          color: tokens.color.accent.ember,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      Log
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.bentoValue,
                      {
                        color: metrics.weightProgress.latestKg === null
                          ? tokens.color.text.muted
                          : tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {metrics.weightProgress.latestKg === null
                      ? EMPTY_METRIC
                      : formatBodyweight(metrics.weightProgress.latestKg, unit)}
                  </Text>
                  <Text style={[styles.bentoSubtext, { color: tokens.color.text.muted }]}>
                    {bwDeltaLabel}
                  </Text>
                  <View style={styles.weightTrend}>
                    {weightSparkline ? (
                      <Svg
                        width="100%"
                        height={54}
                        viewBox="0 0 120 54"
                        preserveAspectRatio="none"
                      >
                        <Line
                          x1={4}
                          x2={116}
                          y1={44}
                          y2={44}
                          stroke={tokens.color.border.hairline}
                          strokeWidth={1}
                          strokeDasharray="2 3"
                        />
                        <Path
                          d={weightSparkline.path}
                          fill="none"
                          stroke={tokens.color.accent.ember}
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <Circle
                          cx={114}
                          cy={weightSparkline.lastY}
                          r={2.5}
                          fill={tokens.color.accent.ember}
                        />
                      </Svg>
                    ) : (
                      <View style={styles.weightBaselinePlaceholder}>
                        <Svg width="100%" height={18} viewBox="0 0 120 18" preserveAspectRatio="none">
                          <Line
                            x1={2}
                            x2={118}
                            y1={9}
                            y2={9}
                            stroke={tokens.color.border.control}
                            strokeWidth={1}
                            strokeDasharray="3 4"
                          />
                          {latestWeights.length === 1 && (
                            <Circle cx={60} cy={9} r={3} fill={tokens.color.accent.ember} />
                          )}
                        </Svg>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.weightBaselineHint,
                            {
                              color: tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {latestWeights.length === 1
                            ? 'Add 1 more weigh-in for trend'
                            : 'Log weight to start trend'}
                        </Text>
                      </View>
                    )}
                  </View>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Readiness ${metrics.readinessPct} percent; change training readiness`}
                  onPress={() => setReadinessSheetVisible(true)}
                  style={[
                    styles.bentoCard,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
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
                    Readiness
                  </Text>
                  <View style={styles.readinessArcWrap}>
                    <Svg width={112} height={60} viewBox="0 0 112 60">
                      <Path
                        d="M 12 50 A 44 44 0 0 1 100 50"
                        fill="none"
                        stroke={tokens.color.bg.surface2}
                        strokeWidth={7}
                        strokeLinecap="butt"
                        strokeLinejoin="bevel"
                        strokeDasharray="4 4"
                      />
                      <Path
                        d="M 12 50 A 44 44 0 0 1 100 50"
                        fill="none"
                        stroke={tokens.color.accent.ember}
                        strokeWidth={7}
                        strokeLinecap="butt"
                        strokeLinejoin="bevel"
                        strokeDasharray={`${Math.round(metrics.readinessPct * 1.382)} 138.2`}
                      />
                    </Svg>
                    <Text
                      style={[
                        styles.readinessArcLabel,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                        },
                      ]}
                    >
                      {`${metrics.readinessPct}%`}
                    </Text>
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.bentoSubtext,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {getReadinessBand(metrics.readinessPct) === 'RECOVER' ||
                    readinessMode === 'recover'
                      ? 'RECOVER · ease load -5% · @3 RIR'
                      : readinessMode === 'push'
                        ? `PUSH · +2.5% load · @${targetRir} RIR`
                        : `${getReadinessBand(metrics.readinessPct)} · steady · @${targetRir} RIR`}
                  </Text>
                </Pressable>
              </View>

              <View
                style={[
                  styles.heatmapCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                  },
                ]}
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
                          fontFamily: tokens.typography.family.mono,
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
                  {/* Week headers for early progressive 4–6 week view */}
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
                                fontFamily: tokens.typography.family.mono,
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
                                fontFamily: tokens.typography.family.mono,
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
              </View>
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
  brandLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandMark: {
    height: 28,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 9,
  },
  brandText: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  titleHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  programMeta: {
    fontSize: 10,
    letterSpacing: 0.6,
    textAlign: 'right',
    flexShrink: 1,
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  dateLine: {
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
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  avatarIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerAvatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerAvatarMonogram: {
    fontSize: 12.5,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 12,
  },
  bentoCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 140,
    padding: 12,
    borderWidth: 1,
    borderRadius: 18,
    gap: 5,
  },
  bentoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bentoTitle: {
    fontSize: 13,
    includeFontPadding: false,
  },
  bentoValue: {
    fontSize: 19,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  bentoSubtext: {
    fontSize: 10,
    lineHeight: 14,
    includeFontPadding: false,
  },
  smallAction: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  weightTrend: {
    height: 60,
    width: '100%',
    marginTop: 'auto',
  },
  readinessArcWrap: {
    width: 112,
    height: 60,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  readinessArcLabel: {
    position: 'absolute',
    top: 31,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heatmapCard: {
    padding: 14,
    borderWidth: 1,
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
    fontSize: 9,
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
    width: 12,
  },
  heatmapWeekLabelsTrack: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  heatmapWeekLabel: {
    flex: 1,
    fontSize: 9,
    letterSpacing: 0.3,
    includeFontPadding: false,
  },
  heatmapMatrixRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  heatmapDayRail: {
    width: 12,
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
    fontSize: 8.5,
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
    fontSize: 11,
    lineHeight: 15,
  },
  weekGoalHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekGoalRing: {
    width: 68,
    height: 68,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekGoalRingLabel: {
    position: 'absolute',
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  weekGoalSubrow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cadenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  cadenceWell: {
    flex: 1,
    minHeight: 176,
    padding: 12,
    borderWidth: 1,
    justifyContent: 'space-between',
    gap: 8,
  },
  cadenceSlot: {
    width: 14,
    alignItems: 'center',
    gap: 5,
  },
  cadenceLetter: {
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
  },
  cadenceBar: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  recoveryCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 136,
    padding: 12,
    borderWidth: 1,
    borderRadius: 18,
    justifyContent: 'space-between',
    gap: 4,
  },
  recoveryFigureRow: {
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: 16,
    gap: 12,
  },
  changeWorkoutPill: {
    minHeight: 28,
    paddingHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
  },
  changeWorkoutText: {
    fontSize: 10,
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
    fontSize: 10,
    includeFontPadding: false,
  },
  deloadBody: {
    flex: 1,
    gap: 3,
  },
  deloadKicker: {
    fontSize: 10,
    letterSpacing: 0.9,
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
    fontSize: 11.5,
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
