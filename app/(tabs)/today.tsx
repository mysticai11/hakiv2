import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  computeAnatomy14Recovery,
  computeSystemicFatigueReport,
  computeWeightedWeeklyVolume,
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
import type { CanonicalMuscleId, ProgramDay } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import {
  ChevronRightIcon,
  ScaleIcon,
  SettingsIcon,
} from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { ForgedSurface } from '../../src/ui/primitives/ForgedSurface';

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
const ICON_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 } as const;

function formatSentenceCaseDate(dateKey: string): string {
  const parts = dateKey.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateKey;
  }
  const dt = new Date(parts[0]!, parts[1]! - 1, parts[2]!);
  const dow = WEEKDAYS_FULL[dt.getDay()] ?? 'Today';
  const mon = MONTHS_SHORT[dt.getMonth()] ?? '';
  return `${dow}, ${mon} ${parts[2]!}`;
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

function formatLandmarkBadge(status: VolumeLandmarkStatus): string {
  switch (status) {
    case 'under_mev':
      return 'Below MEV';
    case 'optimal':
      return 'Optimal';
    case 'near_mrv':
      return 'Near MRV';
    case 'over_mrv':
      return 'Over MRV';
  }
}

/**
 * HAKI Iron Ledger (Option 02) Today Screen:
 * 1. Calm Header: Sentence-case local date over `32 sp` Bold `Today` + circular `44 dp` (`48 dp` hitSlop) Scale & Settings buttons.
 * 2. 7-Day Weekly Cadence Strip (Recessed `bg.well`, `M T W T F S S`, strictly local calendar dates).
 * 3. Conditional Deload Advisory (hidden completely unless `deloadRecommended === true`).
 * 4. Hero Session Card (`<ForgedSurface showcase radius={24}>` with Skia LinearGradient + 2.5% matte grain).
 * 5. Spacious 2-Column Borderless Telemetry Ledger (`7-Day Tonnage` w/ zero-division safe delta | tappable `Bodyweight`).
 * 6. Compact Muscle Readiness Strip (single horizontal scrollable chip row -> `History → Stats` Recovery Atlas).
 * 7. Weekly Volume 2×2 Sculpted Grid (strictly top 4 priority muscles + MEV/MAV/MRV status caption).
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

  const [deloadDismissed, setDeloadDismissed] = useState(false);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const headerDateLabel = useMemo(() => formatSentenceCaseDate(todayKey), [todayKey]);

  const activeProgram = profile?.program ?? null;

  const metrics = useMemo(() => {
    if (!profile) return null;

    const workouts = profile.workouts;
    const completedDateKeys = new Set(
      workouts.filter(hasCompletedWorkingSets).map((w) => w.dateKey)
    );

    // Local-calendar Monday..Sunday cadence strip (zero UTC ISO slicing)
    const weekStartKey = getIsoWeekStartKey(todayKey);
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

    const recoveryMap = computeAnatomy14Recovery({
      workouts,
      nowMs: Date.now(),
      customExercises: profile.customExercises,
    });

    const fatigueReport = computeSystemicFatigueReport({
      workouts,
      anchorDateKey: todayKey,
      nowMs: Date.now(),
      preset: volumeLandmarkPreset,
      customExercises: profile.customExercises,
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

    const configuredTargets = getActiveProgramTargets(
      activeProgram,
      profile.muscleTargets
    );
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
          target: configuredTargets[muscle] ?? 0,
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
        target: weeklyLandmarks[muscle].mav,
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
      hasConfiguredTargets,
      nextDay: scheduledToday,
      weightProgress,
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

  const nextDaySummary = useMemo(() => {
    const day = metrics?.nextDay;
    if (!day) return null;
    const totalSets = day.lifts.reduce((acc, lift) => acc + lift.sets, 0);
    const liftNames = day.lifts.map((l) => {
      const cat = getExerciseById(l.exerciseId, profile?.customExercises ?? []);
      return cat?.name ?? l.exerciseId;
    });
    return {
      totalSets,
      preview: formatLiftPreview(liftNames),
    };
  }, [metrics?.nextDay, profile?.customExercises]);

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
        >
          {/* 1. Calm Editorial Header */}
          <View style={styles.topHeader}>
            <View style={styles.headerTitleCol}>
              <Text
                numberOfLines={1}
                style={[
                  styles.dateLine,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                    fontSize: tokens.typography.size.date,
                  },
                ]}
              >
                {headerDateLabel}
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
                accessibilityLabel="Open Settings"
                hitSlop={ICON_HIT_SLOP}
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Settings');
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
                <SettingsIcon size={20} color={tokens.color.text.primary} />
              </Pressable>
            </View>
          </View>

          {/* 2. 7-Day Weekly Cadence Strip (Recessed bg.well, local calendar M..S) */}
          {metrics && (
            <View
              accessibilityLabel="Weekly training cadence Monday through Sunday"
              style={[
                styles.cadenceWell,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderRadius: tokens.radius.lg,
                  boxShadow: tokens.shadow.well,
                },
              ]}
            >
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
                        { backgroundColor: barColor },
                      ]}
                    />
                  </View>
                );
              })}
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

          {/* 3. Hero Session Card (ForgedSurface showcase + Skia 2.5% grain) */}
          <ForgedSurface
            variant="surface1"
            showcase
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
                    Next up
                  </Text>
                )}
              </View>

              <Text
                style={[
                  styles.heroSetsMeta,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {activeSessionProgress
                  ? `${activeSessionProgress.completed} of ${activeSessionProgress.total} sets`
                  : nextDaySummary
                    ? `${nextDaySummary.totalSets} sets planned`
                    : ''}
              </Text>
            </View>

            <Text
              numberOfLines={2}
              style={[
                styles.heroTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                  fontSize: tokens.typography.size.heroTitle,
                  lineHeight: tokens.typography.lineHeight.heroTitle,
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
              {activeSessionProgress?.preview ??
                nextDaySummary?.preview ??
                'Choose a workout template in Train'}
            </Text>

            {/* Smooth 7 dp recessed bg.well progress track */}
            <View
              style={[
                styles.heroProgressTrack,
                {
                  backgroundColor: tokens.color.bg.well,
                  boxShadow: tokens.shadow.well,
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
                label={primaryLabel}
                tier="primary"
                fullWidth
                onPress={() => void handlePrimaryHeroPress()}
              />
            </View>
          </ForgedSurface>

          {/* 4. Spacious 2-Column Borderless Telemetry Ledger (Zero Card Box) */}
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
              {/* Left: 7-Day Tonnage */}
              <View style={styles.telemetryColStart}>
                <Text
                  style={[
                    styles.telemetryLabel,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.medium,
                    },
                  ]}
                >
                  7-Day Tonnage
                </Text>
                <View style={styles.telemetryValueRow}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[
                      styles.telemetryNumber,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                        fontSize: tokens.typography.size.telemetry,
                      },
                    ]}
                  >
                    {metrics.sevenDayTonnage.value}
                  </Text>
                  <Text
                    style={[
                      styles.telemetryUnit,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {metrics.sevenDayTonnage.unit}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.telemetrySub,
                    {
                      color: metrics.tonnageDelta.isPositive
                        ? tokens.color.accent.ember
                        : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {metrics.tonnageDelta.label}
                </Text>
              </View>

              <View
                style={[
                  styles.telemetryCenterRule,
                  { backgroundColor: tokens.color.border.hairline },
                ]}
              />

              {/* Right: Bodyweight (tappable -> Body) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Body & Weigh-In"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('Body', { initialTab: 'weight' });
                }}
                style={({ pressed }) => [
                  styles.telemetryColEnd,
                  pressed && styles.pressedDim,
                ]}
              >
                <View style={styles.telemetryLabelRow}>
                  <Text
                    style={[
                      styles.telemetryLabel,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.body,
                        fontWeight: tokens.typography.weight.medium,
                      },
                    ]}
                  >
                    Bodyweight
                  </Text>
                  <ChevronRightIcon size={14} color={tokens.color.text.muted} />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[
                    styles.telemetryNumber,
                    {
                      color:
                        metrics.weightProgress.latestKg !== null
                          ? tokens.color.text.primary
                          : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                      fontSize: tokens.typography.size.telemetry,
                    },
                  ]}
                >
                  {metrics.weightProgress.latestKg !== null
                    ? formatBodyweight(metrics.weightProgress.latestKg, unit)
                    : EMPTY_METRIC}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.telemetrySub,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {bwDeltaLabel}
                </Text>
              </Pressable>
            </View>
          )}

          {/* 4b. Compact Muscle Readiness Strip (single horizontal chip row -> Recovery Atlas) */}
          {metrics && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.readinessRow}
            >
              {metrics.readinessChips.map((chip) => {
                const dotColor =
                  chip.status === 'fatigued'
                    ? tokens.color.recovery.fatiguedFill
                    : chip.status === 'recovering'
                      ? tokens.color.recovery.recoveringFill
                      : tokens.color.recovery.freshFill;
                const pctColor =
                  chip.status === 'fatigued'
                    ? tokens.color.recovery.fatiguedText
                    : chip.status === 'recovering'
                      ? tokens.color.recovery.recoveringText
                      : tokens.color.recovery.freshText;
                const chipBg =
                  chip.status === 'fatigued'
                    ? tokens.color.recovery.fatiguedTint
                    : chip.status === 'recovering'
                      ? tokens.color.recovery.recoveringTint
                      : tokens.color.bg.surface1;

                return (
                  <Pressable
                    key={chip.muscle}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatMuscleLabel(chip.muscle)} recovery ${chip.freshnessPct} percent`}
                    onPress={() => {
                      haptics.lightTick();
                      navigation.navigate('MainTabs', {
                        screen: 'History',
                        params: {
                          initialTab: 'stats',
                          focusMuscles: true,
                          focusMuscle: chip.muscle,
                          initialAtlasMode: 'recovery',
                        },
                      });
                    }}
                    style={({ pressed }) => [
                      styles.readinessChip,
                      {
                        backgroundColor: chipBg,
                        borderRadius: tokens.radius.pill,
                      },
                      pressed && styles.pressedDim,
                    ]}
                  >
                    <View style={[styles.readinessDot, { backgroundColor: dotColor }]} />
                    <Text
                      style={[
                        styles.readinessName,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.body,
                        },
                      ]}
                    >
                      {formatMuscleLabel(chip.muscle)}
                    </Text>
                    <Text
                      style={[
                        styles.readinessPct,
                        {
                          color: pctColor,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {`${chip.freshnessPct}%`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* 5. Weekly Volume 2×2 Sculpted Grid (Strictly Top 4 Priority Muscles) */}
          {metrics && (
            <View style={styles.volumeSection}>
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
                  Weekly Volume
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open interactive muscle map"
                  hitSlop={10}
                  onPress={() => {
                    haptics.lightTick();
                    navigation.navigate('MainTabs', {
                      screen: 'History',
                      params: { initialTab: 'stats', focusMuscles: true },
                    });
                  }}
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
                    Muscle map
                  </Text>
                  <ChevronRightIcon size={15} color={tokens.color.accent.ember} />
                </Pressable>
              </View>

              <View style={styles.muscleGrid}>
                {metrics.muscleTiles.map((tile) => {
                  const pct =
                    tile.target > 0
                      ? Math.min(100, Math.round((tile.completed / tile.target) * 100))
                      : 0;
                  const metTarget = tile.target > 0 && tile.completed >= tile.target;
                  const fillColor = metTarget
                    ? tokens.color.accent.ember
                    : tokens.color.text.primary;

                  return (
                    <Pressable
                      key={tile.muscle}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatMuscleLabel(tile.muscle)}, ${tile.completed} of ${tile.target} sets`}
                      onPress={() => {
                        haptics.lightTick();
                        navigation.navigate('MainTabs', {
                          screen: 'History',
                          params: {
                            initialTab: 'stats',
                            focusMuscles: true,
                            focusMuscle: tile.muscle,
                          },
                        });
                      }}
                      style={({ pressed }) => [
                        styles.muscleTilePressable,
                        pressed && styles.pressedDim,
                      ]}
                    >
                      <ForgedSurface
                        variant="surface1"
                        radius={tokens.radius.lg}
                        style={styles.muscleTileSurface}
                      >
                        <View style={styles.muscleTileTop}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.muscleTileName,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.heading,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {formatMuscleLabel(tile.muscle)}
                          </Text>
                          <Text
                            style={[
                              styles.muscleTileRatio,
                              {
                                color: metTarget
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.secondary,
                                fontFamily: tokens.typography.family.monoBold,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {`${tile.completed}/${tile.target}`}
                          </Text>
                        </View>

                        <View
                          style={[
                            styles.muscleBarTrack,
                            { backgroundColor: tokens.color.bg.well },
                          ]}
                        >
                          <View
                            style={[
                              styles.muscleBarFill,
                              {
                                width: `${pct}%`,
                                backgroundColor: fillColor,
                              },
                            ]}
                          />
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.landmarkCaption,
                            {
                              color:
                                tile.landmarkStatus === 'over_mrv'
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {formatLandmarkBadge(tile.landmarkStatus)}
                        </Text>
                      </ForgedSurface>
                    </Pressable>
                  );
                })}
              </View>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 36,
    gap: 20,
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
  cadenceWell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  cadenceSlot: {
    flex: 1,
    alignItems: 'center',
    gap: 7,
  },
  cadenceLetter: {
    fontSize: 11,
    lineHeight: 13,
    includeFontPadding: false,
  },
  cadenceBar: {
    width: 22,
    height: 6,
    borderRadius: 3,
  },
  heroCard: {
    padding: 20,
    gap: 12,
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
