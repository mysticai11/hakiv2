import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduler } from '../../src/domain';
import { buildExerciseSummaryIndex, getExerciseHistorySeries } from '../../src/domain/analytics';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import { computeAnatomy14Recovery, type FatigueRegionId } from '../../src/domain/fatigue';
import { formatBodyweight, formatLoadDelta, formatSetCount } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { selectTodayDashboardModel } from '../../src/domain/selectors/today';
import {
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomyRegionSpec,
  type AnatomySide,
} from '../../src/graphics/anatomy/anatomyVectors';
import {
  BrandMark,
  MuscleDiveSheet,
  ScaleIcon,
  SculptedAnatomyStage,
  SettingsIcon,
  TactileButton,
  useBottomOverlayHeight,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  Press,
  press,
  useScrollDepth,
} from '../../src/motion';
import { subscribeTabScrollToTop } from '../../src/navigation/tabScrollEvents';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { WeighInSheet } from '../history/WeighInSheet';
import { CatchUpSheet } from './CatchUpSheet';
import { TrainFreshSheet } from './TrainFreshSheet';

export interface TrainScreenProps {
  readonly onStartWorkout: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenFreshGuide: () => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
  readonly onOpenHistory?: () => void;
  readonly onOpenBodyTrend?: () => void;
}

/**
 * Primary Flagship Train Atlas (`AGENTS.md` §6, Brick 1 Complete):
 * - Header: Brand left + compact `Weigh-In` pill (`7d` delta) + quiet `Settings` orb
 * - Quiet 1-line hairline rhythm strip (`Streak / x-of-5 wk / 7d load`) -> History
 * - Optional calm missed-session Catch-Up pill when overdue planned workout exists
 * - Full head-to-toe 3D turntable anatomy + `TrainFreshSheet` + `WeighInSheet`
 */
export function TrainScreen({
  onStartWorkout,
  onOpenSettings,
  onOpenLiftDossier,
  onOpenHistory,
  onOpenBodyTrend,
}: TrainScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const bottomOverlayPadding = useBottomOverlayHeight({ hasTabBar: true });
  const scrollDepth = useScrollDepth({ baseSpotX: 0.5, baseSpotY: 0.36 });

  useEffect(() => {
    return subscribeTabScrollToTop('Train', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);

  const unit = usePreferencesStore((s) => s.unit);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const startEmptySession = useActiveSessionStore((s) => s.startEmptySession);
  const scheduleOverrides = useV3EnginesStore((s) => s.scheduleOverrides);
  const resolvedMisses = useV3EnginesStore((s) => s.resolvedMisses);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);

  const [side, setSide] = useState<AnatomySide>('front');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('chest');
  const [inspectRegion, setInspectRegion] = useState<AnatomyRegionSpec | null>(null);
  const [weighInVisible, setWeighInVisible] = useState(false);
  const [freshSheetVisible, setFreshSheetVisible] = useState(false);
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

  const summaryIndex = useMemo(
    () => buildExerciseSummaryIndex(workouts, customExercises),
    [workouts, customExercises]
  );

  const selectedRegionSummary = useMemo(() => {
    const rec = recoveryByRegion[selectedRegionId as FatigueRegionId];
    if (!rec) {
      return { setsSummary: formatSetCount(0), restSummary: 'Ready today' };
    }
    const spec = [...FRONT_ANATOMY_REGIONS, ...BACK_ANATOMY_REGIONS].find((r) => r.id === selectedRegionId);
    if (spec && excludedMuscles.includes(spec.canonicalMuscle)) {
      return { setsSummary: 'Skipped by plan', restSummary: 'No deficit tracked' };
    }
    const setsLabel = formatSetCount(Math.round(rec.stimulusSets));
    const restHours = rec.hoursSinceStimulus !== null ? `${Math.round(rec.hoursSinceStimulus)}h rested` : 'Fresh today';
    return { setsSummary: setsLabel, restSummary: restHours };
  }, [recoveryByRegion, selectedRegionId, excludedMuscles]);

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
    launchingRef.current = true;
    try {
      const day = plannedDay ?? profile?.program?.days[0];
      if (day) {
        await startProgramDaySession(day, todayKey, Date.now(), false);
      } else {
        await startEmptySession('Custom Session', todayKey, Date.now());
      }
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

  const sessionTitle = activeSession?.name ?? plannedDay?.title ?? 'Today';
  const liftsCount = plannedDay?.lifts.length ?? activeSession?.exercises.length ?? 0;
  const primaryLabel = activeSession ? `Resume ${sessionTitle}` : `Start ${sessionTitle}`;
  const primaryMeta = dashboard?.activeSessionProgress
    ? `${dashboard.activeSessionProgress.completed} of ${dashboard.activeSessionProgress.total} sets`
    : liftsCount > 0
      ? `${liftsCount} ${liftsCount === 1 ? 'exercise' : 'exercises'}`
      : 'Empty session';

  const latestWeightKg = profile?.weights[0]?.weightKg ?? null;
  const weighInLabel =
    latestWeightKg !== null
      ? dashboard?.weightProgress.weeklyDeltaKg !== null &&
        dashboard?.weightProgress.weeklyDeltaKg !== undefined
        ? `${formatBodyweight(latestWeightKg, unit)} (${formatLoadDelta(dashboard.weightProgress.weeklyDeltaKg, unit)})`
        : formatBodyweight(latestWeightKg, unit)
      : 'Body weight';

  const streakWeeks = dashboard?.streakWeeks ?? 0;
  const weeklyDone = dashboard?.weeklySessionCount ?? 0;
  const weeklyTarget = dashboard?.weeklySessionTarget ?? 5;
  const sevenDayLoad = dashboard?.sevenDayTonnage.compact ?? `0 ${unit}`;

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.root}
      onScroll={scrollDepth.onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: Math.max(insets.top, spacing.sm),
        paddingBottom: bottomOverlayPadding,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Instrument Header Bar: Brand + Body weight Pill + Quiet Settings Orb */}
      <View style={[styles.headerBar, { paddingHorizontal: spacing.xl, gap: spacing.sm }]}>
        <View style={styles.brandGroup}>
          <BrandMark size={18} />
          <Text
            style={[
              styles.brandText,
              {
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.body.fontSize,
                marginStart: spacing.xs,
              },
            ]}
          >
            HAKI
          </Text>
        </View>

        <View style={[styles.headerControls, { gap: spacing.sm }]}>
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
                minHeight: targets.min,
                borderRadius: radii.pill,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
                borderTopColor: palette.bevelTop,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <ScaleIcon size={15} color={palette.inkSecondary} />
            <Text
              numberOfLines={1}
              style={[
                styles.tabnum,
                {
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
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
            accessibilityLabel="Open preferences and backup settings"
            onPress={() => {
              haptics.lightTick();
              onOpenSettings();
            }}
            style={[
              styles.settingsBtn,
              {
                minWidth: targets.min,
                minHeight: targets.min,
                borderRadius: radii.pill,
                backgroundColor: palette.surface,
                borderColor: palette.hairlineStrong,
              },
            ]}
          >
            <SettingsIcon size={18} color={palette.inkPrimary} />
          </Press>
        </View>
      </View>

      {/* Hero Title + Structured Recessed Telemetry Strip */}
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm, gap: spacing.xs }}>
        <Text
          style={{
            color: palette.inkTertiary,
            fontFamily: fonts.monoMedium,
            fontSize: typeScale.monoMicro.fontSize,
            letterSpacing: 0.6,
          }}
        >
          {activeSession ? 'LIVE WORKOUT IN PROGRESS' : "TODAY'S SESSION"}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: typeScale.heroTitle.fontSize,
            lineHeight: typeScale.heroTitle.lineHeight,
            letterSpacing: typeScale.heroTitle.letterSpacing,
          }}
        >
          {sessionTitle}
        </Text>
        <View
          style={[
            styles.telemetryWell,
            {
              backgroundColor: palette.well,
              borderColor: palette.wellBorder,
              borderRadius: radii.md,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          <View style={styles.telemetryStrip}>
            <Press
              testID="train-telemetry-strip"
              depth={press.card}
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Open training history and weekly recap"
              onPress={() => {
                haptics.lightTick();
                onOpenHistory?.();
              }}
              style={{
                flex: 1,
                minHeight: targets.min,
                justifyContent: 'center',
              }}
            >
              <Text
                numberOfLines={2}
                style={[
                  styles.tabnum,
                  {
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                    lineHeight: 16,
                  },
                ]}
              >
                {`${streakWeeks}w streak   ${weeklyDone} of ${weeklyTarget} workouts\n${sevenDayLoad} past 7 days`}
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
                    backgroundColor: palette.accentSoft,
                    borderColor: palette.accentBorder,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.sm,
                    minHeight: targets.min,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.accent,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Catch up ›
                </Text>
              </Press>
            ) : null}
          </View>
          <AnimatedProgressBar
            progress={weeklyTarget > 0 ? Math.min(1, weeklyDone / weeklyTarget) : 0}
            tone="sage"
            height={4}
          />
        </View>
      </View>

      {/* Full Head-to-Toe Sculpted 3D Turntable Anatomy */}
      <View style={styles.atlasStage}>
        <SculptedAnatomyStage
          hideSubHeader
          side={side}
          onChangeSide={handleSideChange}
          selectedRegionId={selectedRegionId}
          focusSetsSummary={selectedRegionSummary.setsSummary}
          focusRestSummary={selectedRegionSummary.restSummary}
          onInspectMuscle={(region) => {
            setSelectedRegionId(region.id);
            setInspectRegion(region);
          }}
        />
      </View>

      {/* Anti-Accidental-Touch Launch Dock (>= 12dp gap everywhere) */}
      <View
        style={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xs,
          paddingBottom: spacing.sm,
          gap: spacing.sm,
        }}
      >
        <TactileButton
          testID="train-start-workout-btn"
          label={primaryLabel}
          secondaryMeta={primaryMeta}
          variant="primary"
          onPress={() => void handlePrimaryLaunch()}
        />

        {!activeSession ? (
          <View style={[styles.secondaryDockRow, { gap: spacing.sm }]}>
            <TactileButton
              testID="train-quick-fresh-btn"
              label="Quick Fresh"
              variant="secondary"
              style={styles.secondaryDockBtn}
              onPress={() => setFreshSheetVisible(true)}
            />
            <TactileButton
              testID="train-empty-workout-btn"
              label="+ Empty Workout"
              variant="secondary"
              style={styles.secondaryDockBtn}
              onPress={() => void handleEmptyLaunch()}
            />
          </View>
        ) : (
          <TactileButton
            testID="train-quick-fresh-btn"
            label="Quick Fresh Workout"
            secondaryMeta="Active workout running"
            variant="secondary"
            onPress={() => setFreshSheetVisible(true)}
          />
        )}
      </View>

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
            if (matchingDay && !launchingRef.current) {
              launchingRef.current = true;
              void startProgramDaySession(matchingDay, todayKey, Date.now(), false)
                .then(onStartWorkout)
                .finally(() => {
                  launchingRef.current = false;
                });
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

      <WeighInSheet
        visible={weighInVisible}
        onDismiss={() => setWeighInVisible(false)}
        onOpenBodyTrend={onOpenBodyTrend}
      />

      <TrainFreshSheet
        visible={freshSheetVisible}
        onDismiss={() => setFreshSheetVisible(false)}
        onStarted={onStartWorkout}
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
    minHeight: 48,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandText: {
    letterSpacing: 1.4,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  weighInPill: {
    flexDirection: 'row',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    maxWidth: 196,
  },
  settingsBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  telemetryWell: {
    borderWidth: 1,
  },
  telemetryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catchUpBadge: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
  atlasStage: {
    flex: 1,
    minHeight: 330,
  },
  secondaryDockRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryDockBtn: {
    flex: 1,
  },
});
