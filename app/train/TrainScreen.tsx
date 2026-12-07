import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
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
  SculptedAnatomyStage,
  TactileButton,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore, type ReadinessMode } from '../../src/state/readinessStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { WeighInSheet } from '../history/WeighInSheet';
import { CatchUpSheet } from './CatchUpSheet';
import { TrainFreshSheet } from './TrainFreshSheet';

const READINESS_ORDER: readonly ReadinessMode[] = ['recover', 'steady', 'push'];
const READINESS_LABELS: Readonly<Record<ReadinessMode, string>> = {
  recover: 'Take it easy',
  steady: 'Steady',
  push: 'Push today',
};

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

  const unit = usePreferencesStore((s) => s.unit);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const startEmptySession = useActiveSessionStore((s) => s.startEmptySession);
  const readinessMode = useReadinessStore((s) => s.mode);
  const setReadinessMode = useReadinessStore((s) => s.setMode);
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
        setsLabel: `${ex.sets} sets  /  ${ex.reps} reps`,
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
    if (launchingRef.current) return;
    launchingRef.current = true;
    try {
      await startEmptySession('Freestyle Workout', todayKey, Date.now());
      onStartWorkout();
    } finally {
      launchingRef.current = false;
    }
  };

  const cycleReadiness = () => {
    const idx = READINESS_ORDER.indexOf(readinessMode);
    const next = READINESS_ORDER[(idx + 1) % READINESS_ORDER.length] ?? 'steady';
    haptics.lightTick();
    setReadinessMode(next);
  };

  const sessionTitle = activeSession?.name ?? plannedDay?.title ?? 'Today';
  const liftsCount = plannedDay?.lifts.length ?? activeSession?.exercises.length ?? 0;
  const primaryLabel = activeSession ? `Resume ${sessionTitle}` : `Start ${sessionTitle}`;
  const primaryMeta = dashboard?.activeSessionProgress
    ? `${dashboard.activeSessionProgress.completed}/${dashboard.activeSessionProgress.total} sets`
    : liftsCount > 0
      ? `${liftsCount} exercises`
      : 'Empty session';

  const latestWeightKg = profile?.weights[0]?.weightKg ?? null;
  const weighInLabel =
    latestWeightKg !== null
      ? dashboard?.weightProgress.weeklyDeltaKg !== null &&
        dashboard?.weightProgress.weeklyDeltaKg !== undefined
        ? `${formatBodyweight(latestWeightKg, unit)} (${formatLoadDelta(dashboard.weightProgress.weeklyDeltaKg, unit)})`
        : formatBodyweight(latestWeightKg, unit)
      : 'Weigh-In';

  const streakWeeks = dashboard?.streakWeeks ?? 0;
  const weeklyDone = dashboard?.weeklySessionCount ?? 0;
  const weeklyTarget = dashboard?.weeklySessionTarget ?? 5;
  const sevenDayLoad = dashboard?.sevenDayTonnage.compact ?? `0 ${unit}`;

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
      {/* Top Instrument Header Bar: Brand + Weigh-In Pill + Quiet Settings Orb */}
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
          <Pressable
            testID="train-weigh-in-btn"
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
          </Pressable>

          <Pressable
            testID="train-settings-btn"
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
            <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
              <Circle cx="9" cy="9" r="3" stroke={palette.inkPrimary} strokeWidth="1.5" />
              <Circle
                cx="9"
                cy="9"
                r="6.5"
                stroke={palette.inkSecondary}
                strokeWidth="1.3"
                strokeDasharray="2.5 2.5"
              />
            </Svg>
          </Pressable>
        </View>
      </View>

      {/* Hero Title + Quiet 1-Line Factual Telemetry Strip */}
      <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xs }}>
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
            styles.telemetryStrip,
            {
              minHeight: targets.min,
              borderBottomColor: palette.hairline,
            },
          ]}
        >
          <Pressable
            testID="train-telemetry-strip"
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
              numberOfLines={1}
              style={[
                styles.tabnum,
                {
                  color: palette.inkSecondary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                },
              ]}
            >
              {`${streakWeeks}w streak  /  ${weeklyDone} of ${weeklyTarget} wk  /  ${sevenDayLoad} 7d`}
            </Text>
          </Pressable>
          {firstMissedSession ? (
            <Pressable
              testID="train-catchup-pill"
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
            </Pressable>
          ) : null}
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
          paddingBottom: spacing.md,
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

        <View style={[styles.secondaryRow, { gap: spacing.sm }]}>
          <TactileButton
            testID="train-quick-fresh-btn"
            label="Quick Fresh Workout"
            variant="secondary"
            style={styles.secondaryCol}
            onPress={() => setFreshSheetVisible(true)}
          />
          <TactileButton
            testID="train-readiness-cycle-btn"
            label={`Energy: ${READINESS_LABELS[readinessMode]}`}
            variant="secondary"
            style={styles.secondaryCol}
            onPress={cycleReadiness}
          />
        </View>

        {!activeSession ? (
          <TactileButton
            testID="train-empty-workout-btn"
            label="+ Empty Workout"
            secondaryMeta="Build set-by-set"
            variant="secondary"
            onPress={() => void handleEmptyLaunch()}
          />
        ) : null}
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
    </View>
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
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 185,
  },
  settingsBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  telemetryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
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
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  secondaryCol: {
    flex: 1,
  },
});
