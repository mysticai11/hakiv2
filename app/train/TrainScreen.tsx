import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { buildExerciseSummaryIndex, getExerciseHistorySeries } from '../../src/domain/analytics';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import { computeAnatomy14Recovery, type FatigueRegionId } from '../../src/domain/fatigue';
import { formatSetCount } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { AnatomyRegionSpec, AnatomySide } from '../../src/graphics/anatomy/anatomyVectors';
import { scheduler } from '../../src/domain';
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
}

/**
 * Primary Flagship Train Atlas (`AGENTS.md` §6, Phase 3A/3B):
 * - Header-docked Front|Back switch & Settings away from callouts
 * - Complete head-to-toe SculptedAnatomyStage (zero cropped feet)
 * - Anti-accidental-touch >= 12dp separation across Start, Quick Fresh, Energy & Tabs
 */
export function TrainScreen({
  onStartWorkout,
  onOpenSettings,
  onOpenFreshGuide,
}: TrainScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();

  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const readinessMode = useReadinessStore((s) => s.mode);
  const setReadinessMode = useReadinessStore((s) => s.setMode);
  const scheduleOverrides = useV3EnginesStore((s) => s.scheduleOverrides);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);

  const [side, setSide] = useState<AnatomySide>('front');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('chest');
  const [inspectRegion, setInspectRegion] = useState<AnatomyRegionSpec | null>(null);

  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);
  const todayKey = useMemo(() => getLocalDateKey(Date.now()), []);

  const plannedDay = useMemo(() => {
    const program = profile?.program;
    if (!program) return null;
    const source: scheduler.ScheduleSource = rollingCycle
      ? { kind: 'rolling', cycle: rollingCycle, days: program.days }
      : { kind: 'weekly', program };
    return scheduler.getPlannedDay(source, scheduleOverrides, todayKey) ?? program.days[0] ?? null;
  }, [profile?.program, rollingCycle, scheduleOverrides, todayKey]);

  const recoveryByRegion = useMemo(
    () => computeAnatomy14Recovery({ workouts, nowMs: Date.now(), customExercises }),
    [workouts, customExercises]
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
    const setsLabel = formatSetCount(Math.round(rec.stimulusSets));
    const restHours = rec.hoursSinceStimulus !== null ? `${Math.round(rec.hoursSinceStimulus)}h rested` : 'Fresh today';
    return { setsSummary: setsLabel, restSummary: restHours };
  }, [recoveryByRegion, selectedRegionId]);

  const diveExercises = useMemo(() => {
    if (!inspectRegion) return [];
    const pool = [...EXERCISE_CATALOG, ...customExercises];
    return pool
      .filter((ex) => ex.primaryMuscle === inspectRegion.canonicalMuscle)
      .slice(0, 3)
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
    const primaryMatch = pool.find((ex) => ex.primaryMuscle === inspectRegion.canonicalMuscle);
    const summary = primaryMatch ? summaryIndex.get(primaryMatch.id) : undefined;
    const latestSession = primaryMatch
      ? getExerciseHistorySeries(workouts, primaryMatch.id, customExercises).slice(-1)[0]
      : undefined;
    const lastSet = latestSession?.sets[latestSession.sets.length - 1];
    return {
      bestE1rmKg: summary?.bestE1rmKg ?? null,
      lastWeightKg: lastSet?.weightKg ?? null,
      lastReps: lastSet?.reps ?? 0,
    };
  }, [inspectRegion, customExercises, summaryIndex, workouts]);

  const handlePrimaryLaunch = async () => {
    if (activeSession) {
      onStartWorkout();
      return;
    }
    const day = plannedDay ?? profile?.program?.days[0];
    if (day) {
      await startProgramDaySession(day, todayKey, Date.now(), false);
    }
    onStartWorkout();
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
  const primaryMeta = liftsCount > 0 ? `${liftsCount} exercises` : 'Empty session';

  return (
    <View style={[styles.root, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
      {/* Top Instrument Header Bar: Brand + Docked Front|Back + Settings */}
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
          <View
            style={[
              styles.sideToggleTrack,
              {
                backgroundColor: palette.surfaceSubtle,
                borderColor: palette.hairline,
                borderRadius: radii.pill,
              },
            ]}
          >
            {(['front', 'back'] as const).map((targetSide) => {
              const selected = side === targetSide;
              return (
                <Pressable
                  key={targetSide}
                  testID={`train-side-${targetSide}`}
                  accessibilityRole="tab"
                  accessibilityLabel={targetSide === 'front' ? 'Front body view' : 'Back body view'}
                  accessibilityState={{ selected }}
                  hitSlop={4}
                  onPress={() => {
                    if (side !== targetSide) {
                      haptics.lightTick();
                      setSide(targetSide);
                      setSelectedRegionId(targetSide === 'front' ? 'chest' : 'lats');
                    }
                  }}
                  style={[
                    styles.sideToggleBtn,
                    {
                      backgroundColor: selected ? palette.surface : palette.ground,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.md,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: selected ? palette.inkPrimary : palette.inkSecondary,
                      fontFamily: selected ? fonts.sansSemiBold : fonts.sansMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {targetSide === 'front' ? 'Front' : 'Back'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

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

      {/* Hero Title */}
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
        <Text
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.meta.fontSize,
            marginTop: spacing.xxs,
          }}
        >
          {`Energy: ${READINESS_LABELS[readinessMode]}  /  Tap any muscle to explore`}
        </Text>
      </View>

      {/* Full Head-to-Toe Sculpted Figure (Zero Feet Clipping) */}
      <View style={styles.atlasStage}>
        <SculptedAnatomyStage
          hideSubHeader
          side={side}
          onChangeSide={setSide}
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
            onPress={onOpenFreshGuide}
          />
          <TactileButton
            testID="train-readiness-cycle-btn"
            label={`Energy: ${READINESS_LABELS[readinessMode]}`}
            variant="secondary"
            style={styles.secondaryCol}
            onPress={cycleReadiness}
          />
        </View>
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
          setInspectRegion(null);
          void handlePrimaryLaunch();
        }}
        onOpenHistory={() => setInspectRegion(null)}
        onSelectExercise={() => {
          setInspectRegion(null);
          void handlePrimaryLaunch();
        }}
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
  sideToggleTrack: {
    flexDirection: 'row',
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  sideToggleBtn: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
