import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduler } from '../../src/domain';
import {
  addDaysToDateKey,
  buildExerciseSummaryIndex,
  getExerciseHistorySeries,
  getIsoWeekStartKey,
  resolveCanonicalBodyweightKg,
} from '../../src/domain/analytics';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import { computeAnatomy14Recovery, type FatigueRegionId } from '../../src/domain/fatigue';
import {
  formatBodyweight,
  formatElapsedClock,
  formatSetCount,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { selectTodayDashboardModel } from '../../src/domain/selectors/today';
import { computeSessionElapsedSeconds } from '../../src/domain/timers';
import type { ActiveSession, ProgramDay } from '../../src/domain/types';
import {
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../../src/graphics/anatomy/anatomyVectors';
import {
  CardSurface,
  MuscleDiveSheet,
  ScaleIcon,
  SculptedAnatomyStage,
  TactileButton,
  useBottomOverlayHeight,
  WidgetErrorBoundary,
} from '../../src/kit';
import { AnimatedProgressBar, Press, press, useClockNow, useScrollDepth } from '../../src/motion';
import { subscribeTabScrollToTop } from '../../src/navigation/tabScrollEvents';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { WeighInSheet } from '../history/WeighInSheet';
import { PreWorkoutPreviewSheet } from '../workout/PreWorkoutPreviewSheet';
import { CatchUpSheet } from './CatchUpSheet';

export interface TrainScreenProps {
  readonly onStartWorkout: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenFreshGuide: () => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
  readonly onOpenHistory?: () => void;
  readonly onOpenBodyTrend?: () => void;
}

const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

function HeroActiveResumeButton({
  session,
  completedSets,
  totalSets,
  onPress,
}: {
  readonly session: ActiveSession;
  readonly completedSets: number;
  readonly totalSets: number;
  readonly onPress: () => void;
}): React.JSX.Element {
  const nowMs = useClockNow(!session.isPaused, 1000);
  const elapsedSec = computeSessionElapsedSeconds(session, nowMs);
  const elapsedText = `${formatElapsedClock(elapsedSec)}${session.isPaused ? ' Paused' : ''}`;
  return (
    <TactileButton
      testID="train-start-workout-btn"
      label={`Resume ${session.name}`}
      secondaryMeta={`${completedSets}/${totalSets} sets   ${elapsedText}`}
      variant="primary"
      onPress={onPress}
    />
  );
}

/**
 * 1-to-1 Serene Home (`TrainScreen`):
 * - Minimal top bar: `HAKI` (Newsreader 26dp) + `Week N` left; canonical bodyweight pill + 36x36 Avatar orb right
 * - Dominant machined Hero Focus Card (`CardSurface`, radius 24): readiness % badge, preview/progress,
 *   single warm ivory Start/Resume CTA, quiet `+ Empty Workout` row (zero duplicate floating mini-bar)
 * - 3-State Studio Anatomy (`SculptedAnatomyStage`) inside `CardSurface` + `WidgetErrorBoundary`
 * - Exact `M T W T F S S` Weekly Progress card aligned to real logged dates
 */
export function TrainScreen({
  onStartWorkout,
  onOpenSettings,
  onOpenLiftDossier,
  onOpenHistory,
  onOpenBodyTrend,
}: TrainScreenProps): React.JSX.Element {
  const { palette, fonts, radii, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bottomOverlayPadding = useBottomOverlayHeight({
    hasTabBar: true,
    hideResumeStrip: true,
  });
  const scrollDepth = useScrollDepth({ baseSpotX: 0.5, baseSpotY: 0.36 });

  useEffect(() => {
    return subscribeTabScrollToTop('Train', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);

  const unit = usePreferencesStore((s) => s.unit);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profileAvatarUri = usePreferencesStore((s) => s.profileAvatarUri);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startEmptySession = useActiveSessionStore((s) => s.startEmptySession);
  const scheduleOverrides = useV3EnginesStore((s) => s.scheduleOverrides);
  const resolvedMisses = useV3EnginesStore((s) => s.resolvedMisses);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);

  const [side, setSide] = useState<AnatomySide>('front');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('chest');
  const [inspectRegion, setInspectRegion] = useState<AnatomyRegionSpec | null>(null);
  const [weighInVisible, setWeighInVisible] = useState(false);
  const [previewDay, setPreviewDay] = useState<ProgramDay | null>(null);
  const [catchUpVisible, setCatchUpVisible] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNowMs(Date.now());
    }, [])
  );

  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const todayKey = useMemo(() => getLocalDateKey(nowMs), [nowMs]);

  const dashboard = useMemo(() => {
    if (!profile) return null;
    return selectTodayDashboardModel({
      profile,
      activeSession,
      todayKey,
      nowMs,
      unit,
      volumeLandmarkPreset,
      availablePlatesKg,
    });
  }, [profile, activeSession, todayKey, nowMs, unit, volumeLandmarkPreset, availablePlatesKg]);

  const plannedDay = useMemo(() => {
    const program = profile?.program;
    if (!program) return null;
    const source: scheduler.ScheduleSource = rollingCycle
      ? { kind: 'rolling', cycle: rollingCycle, days: program.days }
      : { kind: 'weekly', program };
    return scheduler.getPlannedDay(source, scheduleOverrides, todayKey) ?? program.days[0] ?? null;
  }, [profile?.program, rollingCycle, scheduleOverrides, todayKey]);

  const firstMissedSession = useMemo(() => {
    const program = profile?.program;
    if (!program) return null;
    const source: scheduler.ScheduleSource = rollingCycle
      ? { kind: 'rolling', cycle: rollingCycle, days: program.days }
      : { kind: 'weekly', program };
    const misses = scheduler.detectMissedWorkouts({
      source,
      overrides: scheduleOverrides,
      resolved: resolvedMisses,
      workouts,
      todayKey,
      lookbackDays: 7,
    });
    return misses[0] ?? null;
  }, [profile?.program, rollingCycle, scheduleOverrides, resolvedMisses, workouts, todayKey]);

  const recoveryByRegion = useMemo(
    () => computeAnatomy14Recovery({ workouts, nowMs, customExercises }),
    [workouts, customExercises, nowMs]
  );

  const avgFreshnessPct = useMemo(() => {
    const entries = Object.values(recoveryByRegion);
    if (entries.length === 0) return 100;
    const total = entries.reduce((sum, item) => sum + item.freshnessPct, 0);
    return Math.round(total / entries.length);
  }, [recoveryByRegion]);

  const recoveringCount = useMemo(
    () => Object.values(recoveryByRegion).filter((r) => r.freshnessPct < 85).length,
    [recoveryByRegion]
  );

  const readinessTone = useMemo(() => {
    if (avgFreshnessPct >= 85) {
      return { label: 'Rested', color: palette.sage };
    }
    if (avgFreshnessPct >= 60) {
      return { label: 'Ready', color: palette.inkPrimary };
    }
    return { label: 'Recovering', color: palette.muscleRecovering };
  }, [avgFreshnessPct, palette]);

  const weeklyDots = useMemo(() => {
    const weekStart = getIsoWeekStartKey(todayKey);
    const loggedDates = new Set(workouts.map((w) => w.dateKey));
    return WEEKDAY_LETTERS.map((letter, idx) => {
      const dateKey = addDaysToDateKey(weekStart, idx);
      return {
        letter,
        dateKey,
        isToday: dateKey === todayKey,
        isDone: loggedDates.has(dateKey),
      };
    });
  }, [todayKey, workouts]);

  const weekNumber = useMemo(() => {
    const createdDate = profile?.createdAt?.slice(0, 10) ?? todayKey;
    const startMs = Date.parse(`${createdDate}T12:00:00Z`);
    const todayMs = Date.parse(`${todayKey}T12:00:00Z`);
    if (!Number.isFinite(startMs) || !Number.isFinite(todayMs) || todayMs < startMs) return 1;
    return Math.max(1, Math.floor((todayMs - startMs) / (7 * 86_400_000)) + 1);
  }, [profile?.createdAt, todayKey]);

  const summaryIndex = useMemo(
    () => buildExerciseSummaryIndex(workouts, customExercises),
    [workouts, customExercises]
  );

  const selectedRegionSummary = useMemo(() => {
    const rec = recoveryByRegion[selectedRegionId as FatigueRegionId];
    if (!rec) {
      return { setsSummary: formatSetCount(0), restSummary: 'Fresh today' };
    }
    const spec = [...FRONT_ANATOMY_REGIONS, ...BACK_ANATOMY_REGIONS].find((r) => r.id === selectedRegionId);
    if (spec && excludedMuscles.includes(spec.canonicalMuscle)) {
      return { setsSummary: 'Skipped by plan', restSummary: 'No deficit tracked' };
    }
    const setsLabel = formatSetCount(Math.round(rec.stimulusSets));
    const restHours = rec.hoursSinceStimulus !== null ? `${Math.round(rec.hoursSinceStimulus)}h rested` : 'Fresh today';
    return { setsSummary: setsLabel, restSummary: restHours };
  }, [recoveryByRegion, selectedRegionId, excludedMuscles]);

  const plannedPreviewNames = useMemo(() => {
    if (!plannedDay) return '';
    return plannedDay.lifts
      .slice(0, 4)
      .map((l) => getExerciseById(l.exerciseId, customExercises)?.name ?? l.exerciseId)
      .join('   ');
  }, [plannedDay, customExercises]);

  const diveExercises = useMemo(() => {
    if (!inspectRegion) return [];
    const pool = [...EXERCISE_CATALOG, ...customExercises];
    return pool
      .filter((ex) => ex.primaryMuscle === inspectRegion.canonicalMuscle)
      .slice(0, 4)
      .map((ex) => ({
        id: ex.id,
        name: ex.name,
        setsLabel: `${ex.sets} sets   ${ex.reps} reps`,
      }));
  }, [inspectRegion, customExercises]);

  const diveMetrics = useMemo(() => {
    if (!inspectRegion) {
      return { bestE1rmKg: null, lastWeightKg: null, lastReps: 0 };
    }
    const pool = [...EXERCISE_CATALOG, ...customExercises];
    const muscleExercises = pool.filter((ex) => ex.primaryMuscle === inspectRegion.canonicalMuscle);
    let bestE1rmKg: number | null = null;
    let bestDateKey = '';
    let lastWeightKg: number | null = null;
    let lastReps = 0;

    for (const ex of muscleExercises) {
      const summary = summaryIndex.get(ex.id);
      if (summary?.bestE1rmKg !== null && summary?.bestE1rmKg !== undefined) {
        if (bestE1rmKg === null || summary.bestE1rmKg > bestE1rmKg) {
          bestE1rmKg = summary.bestE1rmKg;
        }
      }
      const latestSession = getExerciseHistorySeries(workouts, ex.id, customExercises).slice(-1)[0];
      if (latestSession && latestSession.dateKey >= bestDateKey) {
        const lastSet = latestSession.sets[latestSession.sets.length - 1];
        if (lastSet) {
          bestDateKey = latestSession.dateKey;
          lastWeightKg = lastSet.weightKg ?? null;
          lastReps = lastSet.reps ?? 0;
        }
      }
    }

    return {
      bestE1rmKg,
      lastWeightKg,
      lastReps,
    };
  }, [inspectRegion, customExercises, summaryIndex, workouts]);

  const handleSideChange = useCallback((nextSide: AnatomySide) => {
    setSide(nextSide);
    const regions = nextSide === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;
    setSelectedRegionId((prev) => {
      if (regions.some((r) => r.id === prev)) return prev;
      return nextSide === 'front' ? 'chest' : 'lats';
    });
  }, []);

  const launchingRef = useRef(false);

  const handlePrimaryLaunch = async () => {
    if (launchingRef.current) return;
    if (activeSession) {
      onStartWorkout();
      return;
    }
    const day = plannedDay ?? profile?.program?.days[0] ?? null;
    if (day) {
      haptics.lightTick();
      setPreviewDay(day);
      return;
    }
    launchingRef.current = true;
    try {
      await startEmptySession('Open Workout', todayKey, Date.now());
      onStartWorkout();
    } finally {
      launchingRef.current = false;
    }
  };

  const handleEmptyLaunch = async () => {
    if (launchingRef.current || activeSession) return;
    launchingRef.current = true;
    try {
      await startEmptySession('Empty Workout', todayKey, Date.now());
      onStartWorkout();
    } finally {
      launchingRef.current = false;
    }
  };

  const sessionTitle = activeSession?.name ?? plannedDay?.title ?? 'Open Gym';
  const liftsCount = plannedDay?.lifts.length ?? activeSession?.exercises.length ?? 0;
  const primaryMeta =
    liftsCount > 0
      ? `${liftsCount} ${liftsCount === 1 ? 'exercise' : 'exercises'}`
      : 'Empty session';

  const latestWeightKg = useMemo(
    () => resolveCanonicalBodyweightKg(profile?.weights ?? []),
    [profile?.weights]
  );

  const weighInLabel =
    latestWeightKg !== null ? formatBodyweight(latestWeightKg, unit) : 'Body weight';

  const streakWeeks = dashboard?.streakWeeks ?? 0;
  const weeklyDone = dashboard?.weeklySessionCount ?? 0;
  const weeklyTarget = dashboard?.weeklySessionTarget ?? 5;
  const sevenDayLoad = dashboard?.sevenDayTonnage.compact ?? `0\u00A0${unit}`;
  const avatarMonogram = (profile?.name?.trim().slice(0, 2) || 'HK').toUpperCase();

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.root}
      onScroll={scrollDepth.onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, spacing.sm),
        paddingBottom: bottomOverlayPadding,
        paddingHorizontal: spacing.xl,
        gap: spacing.lg,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Clean Minimal Top Bar: HAKI (Newsreader 26dp) + Week N left; Bodyweight Pill + 36x36 Avatar orb right */}
      <View style={styles.headerBar}>
        <View style={styles.brandGroup}>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: 26,
              lineHeight: 28,
              letterSpacing: -0.4,
            }}
          >
            HAKI
          </Text>
          <Text
            style={[
              styles.tabnum,
              {
                color: palette.inkTertiary,
                fontFamily: fonts.sansMedium,
                fontSize: 12,
                marginStart: 8,
              },
            ]}
          >
            {`Week ${weekNumber}`}
          </Text>
        </View>

        <View style={styles.headerControls}>
          <Press
            testID="train-weigh-in-btn"
            depth={press.button}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel={`Log body weight. Current: ${weighInLabel}`}
            onPress={() => {
              haptics.lightTick();
              setWeighInVisible(true);
            }}
            style={[
              styles.weighInPill,
              {
                minHeight: 40,
                borderRadius: radii.pill,
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                paddingHorizontal: 12,
              },
            ]}
          >
            <ScaleIcon size={14} color={palette.inkTertiary} />
            <Text
              numberOfLines={1}
              style={[
                styles.tabnum,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoBold,
                  fontSize: 12,
                },
              ]}
            >
              {weighInLabel}
            </Text>
          </Press>

          <Press
            testID="train-settings-btn"
            depth={press.button}
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel="Open profile and settings"
            onPress={() => {
              haptics.lightTick();
              onOpenSettings();
            }}
            style={[
              styles.avatarOrb,
              {
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
              },
            ]}
          >
            {profileAvatarUri ? (
              <Image source={{ uri: profileAvatarUri }} style={styles.avatarImage} />
            ) : (
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoBold,
                  fontSize: 11.5,
                  letterSpacing: 0.6,
                }}
              >
                {avatarMonogram}
              </Text>
            )}
          </Press>
        </View>
      </View>

      {/* Dominant Hero Focus Card (L1 Machined CardSurface, radius 24, padding 20) */}
      <CardSurface
        level="surface"
        radius={24}
        padding={20}
        borderColor={activeSession ? palette.hairlineStrong : palette.hairline}
        style={{ gap: spacing.md }}
      >
        <View style={styles.heroHeaderRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              style={{
                color: activeSession ? palette.sage : palette.inkTertiary,
                fontFamily: fonts.sansSemiBold,
                fontSize: 11.5,
                letterSpacing: 0.9,
                textTransform: 'uppercase',
              }}
            >
              {activeSession ? 'Session Active' : "Today's Session"}
            </Text>
            <Text
              numberOfLines={2}
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: 28,
                lineHeight: 31,
                letterSpacing: -0.4,
                marginTop: 2,
              }}
            >
              {sessionTitle}
            </Text>
          </View>

          <View
            style={[
              styles.readinessWell,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: 12,
              },
            ]}
          >
            <Text
              style={[
                styles.tabnum,
                {
                  color: readinessTone.color,
                  fontFamily: fonts.monoBold,
                  fontSize: 14,
                },
              ]}
            >
              {`${avgFreshnessPct}%`}
            </Text>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.sansMedium,
                fontSize: 10.5,
              }}
            >
              {readinessTone.label}
            </Text>
          </View>
        </View>

        {/* Active Progress OR Clean Planned Lift Preview */}
        {activeSession && dashboard?.activeSessionProgress ? (
          <View style={{ gap: 6 }}>
            <View style={styles.activeProgressRow}>
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: 12.5,
                }}
              >
                {dashboard.activeSessionProgress.preview}
              </Text>
              <Text
                style={[
                  styles.tabnum,
                  {
                    color: palette.inkPrimary,
                    fontFamily: fonts.monoBold,
                    fontSize: 12,
                  },
                ]}
              >
                {`${dashboard.activeSessionProgress.completed}/${dashboard.activeSessionProgress.total} sets`}
              </Text>
            </View>
            <AnimatedProgressBar
              progress={Math.max(0.04, dashboard.activeSessionProgress.pct / 100)}
              tone="sage"
              height={5}
            />
          </View>
        ) : plannedPreviewNames ? (
          <Text
            numberOfLines={2}
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {plannedPreviewNames}
          </Text>
        ) : null}

        {/* Tier-1 Warm Ivory Start / Resume CTA */}
        <View style={{ gap: spacing.xs }}>
          {activeSession ? (
            <HeroActiveResumeButton
              session={activeSession}
              completedSets={dashboard?.activeSessionProgress?.completed ?? 0}
              totalSets={dashboard?.activeSessionProgress?.total ?? 0}
              onPress={() => void handlePrimaryLaunch()}
            />
          ) : (
            <TactileButton
              testID="train-start-workout-btn"
              label={`Start ${sessionTitle}`}
              secondaryMeta={primaryMeta}
              variant="primary"
              onPress={() => void handlePrimaryLaunch()}
            />
          )}

          {!activeSession ? (
            <Press
              testID="train-empty-workout-btn"
              depth={press.button}
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Start an empty workout"
              onPress={() => void handleEmptyLaunch()}
              style={[styles.quietEmptyBtn, { minHeight: targets.min }]}
            >
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansMedium,
                  fontSize: 13,
                }}
              >
                + Empty Workout
              </Text>
            </Press>
          ) : null}
        </View>
      </CardSurface>

      {/* 3-State Studio Body Recovery Card */}
      <CardSurface level="surface" radius={24} padding={16} style={{ gap: spacing.xs }}>
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: 20,
                lineHeight: 24,
              }}
            >
              Body Recovery
            </Text>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.sansRegular,
                fontSize: 12,
              }}
            >
              Tap any muscle to inspect exercises or drag to rotate
            </Text>
          </View>
          <View
            style={[
              styles.countBadge,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.pill,
              },
            ]}
          >
            <Text
              style={[
                styles.tabnum,
                {
                  color: recoveringCount > 0 ? palette.muscleRecovering : palette.sage,
                  fontFamily: fonts.monoMedium,
                  fontSize: 11,
                },
              ]}
            >
              {recoveringCount > 0 ? `${recoveringCount} recovering` : 'All fresh'}
            </Text>
          </View>
        </View>

        <View style={styles.atlasStage}>
          <WidgetErrorBoundary
            label="Body Recovery Map"
            fallbackHint="Your planned workout and logger remain ready above."
          >
            <SculptedAnatomyStage
              hideSubHeader
              side={side}
              onChangeSide={handleSideChange}
              selectedRegionId={selectedRegionId}
              focusSetsSummary={selectedRegionSummary.setsSummary}
              focusRestSummary={selectedRegionSummary.restSummary}
              recoveryMap={recoveryByRegion}
              onInspectMuscle={(region) => {
                setSelectedRegionId(region.id);
                setInspectRegion(region);
              }}
            />
          </WidgetErrorBoundary>
        </View>
      </CardSurface>

      {/* Weekly Progress Card (Exact M T W T F S S Logged Weekday Circles) */}
      <CardSurface level="surface" radius={24} padding={18} style={{ gap: spacing.sm }}>
        <View style={styles.sectionHeaderRow}>
          <Press
            testID="train-telemetry-strip"
            inScrollList
            haptics={false}
            accessibilityRole="button"
            accessibilityLabel="Open training history and weekly recap"
            onPress={() => {
              haptics.lightTick();
              onOpenHistory?.();
            }}
            style={{ flex: 1 }}
          >
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: 11,
                letterSpacing: 0.7,
              }}
            >
              WEEKLY PROGRESS
            </Text>
            <Text
              style={[
                styles.tabnum,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: 14,
                  marginTop: 2,
                },
              ]}
            >
              {`${weeklyDone} of ${weeklyTarget} workouts   ${sevenDayLoad} 7d   ${streakWeeks}w streak`}
            </Text>
          </Press>

          {firstMissedSession ? (
            <Press
              testID="train-catchup-pill"
              depth={press.button}
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel={`Resolve missed session ${firstMissedSession.dayTitle}`}
              onPress={() => {
                haptics.lightTick();
                setCatchUpVisible(true);
              }}
              style={[
                styles.catchUpBadge,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.hairlineStrong,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.sm,
                  minHeight: 36,
                },
              ]}
            >
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoMedium,
                  fontSize: 11,
                }}
              >
                Catch up ›
              </Text>
            </Press>
          ) : null}
        </View>

        <View
          style={[
            styles.weekDotsWell,
            {
              backgroundColor: palette.well,
              borderColor: palette.wellBorder,
              borderRadius: radii.md,
            },
          ]}
        >
          {weeklyDots.map((dot) => (
            <View key={dot.dateKey} style={styles.weekDotCell}>
              <View
                style={[
                  styles.weekDotCircle,
                  {
                    backgroundColor: dot.isDone ? palette.sage : 'transparent',
                    borderColor: dot.isDone
                      ? palette.sage
                      : dot.isToday
                        ? palette.inkPrimary
                        : palette.hairlineStrong,
                  },
                ]}
              />
              <Text
                style={{
                  color: dot.isToday ? palette.inkPrimary : palette.inkTertiary,
                  fontFamily: dot.isToday ? fonts.monoBold : fonts.monoRegular,
                  fontSize: 10.5,
                }}
              >
                {dot.letter}
              </Text>
            </View>
          ))}
        </View>
      </CardSurface>

      <MuscleDiveSheet
        visible={inspectRegion !== null}
        muscleTitle={inspectRegion?.label ?? 'Chest'}
        bestE1rmKg={diveMetrics.bestE1rmKg}
        lastWeightKg={diveMetrics.lastWeightKg}
        lastReps={diveMetrics.lastReps}
        unit={unit}
        exercises={diveExercises}
        onDismiss={() => setInspectRegion(null)}
        onStartMuscle={() => {
          const region = inspectRegion;
          setInspectRegion(null);
          if (region && !activeSession && profile?.program?.days.length) {
            const pool = [...EXERCISE_CATALOG, ...customExercises];
            const matchingIds = new Set(
              pool.filter((ex) => ex.primaryMuscle === region.canonicalMuscle).map((ex) => ex.id)
            );
            const matchingDay = profile.program.days.find((d) =>
              d.lifts.some((l) => matchingIds.has(l.exerciseId))
            );
            if (matchingDay) {
              setPreviewDay(matchingDay);
              return;
            }
          }
          void handlePrimaryLaunch();
        }}
        onOpenHistory={() => {
          setInspectRegion(null);
          onOpenHistory?.();
        }}
        onSelectExercise={(exerciseId) => {
          setInspectRegion(null);
          if (onOpenLiftDossier) {
            onOpenLiftDossier(exerciseId);
          } else {
            void handlePrimaryLaunch();
          }
        }}
      />

      <PreWorkoutPreviewSheet
        visible={previewDay !== null}
        day={previewDay}
        dateKey={todayKey}
        onDismiss={() => setPreviewDay(null)}
        onBeganWorkout={onStartWorkout}
      />

      <WeighInSheet
        visible={weighInVisible}
        onDismiss={() => setWeighInVisible(false)}
        onOpenBodyTrend={onOpenBodyTrend}
      />

      <CatchUpSheet
        visible={catchUpVisible}
        missed={firstMissedSession}
        todayKey={todayKey}
        onDismiss={() => setCatchUpVisible(false)}
        onRunTodayStarted={onStartWorkout}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingTop: 4,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  weighInPill: {
    flexDirection: 'row',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    maxWidth: 168,
  },
  avatarOrb: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  readinessWell: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  activeProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  quietEmptyBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  countBadge: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  atlasStage: {
    minHeight: 336,
  },
  weekDotsWell: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekDotCell: {
    alignItems: 'center',
    gap: 5,
    minWidth: 28,
  },
  weekDotCircle: {
    width: 11,
    height: 11,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  catchUpBadge: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
