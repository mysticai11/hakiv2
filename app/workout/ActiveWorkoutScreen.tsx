import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { loadModes, readiness, strategies } from '../../src/domain';
import { EXERCISE_CATALOG, getExerciseById, searchExercises } from '../../src/domain/exercises/catalog';
import { formatElapsedClock, formatMuscleLabel, unitToKg } from '../../src/domain/formatters';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import { computeRestTimerSnapshot, computeSessionElapsedSeconds } from '../../src/domain/timers';
import { getPreviousExerciseSets } from '../../src/domain/workout';
import { findNextAutoAdvanceTarget } from '../../src/domain/workout/loggerTransitions';
import {
  AmbientSurfaceProvider,
  EditorialSheet,
  EditorialSurface,
  EffortlessLoggerStage,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { AnimatedProgressBar, Press, haptic, useClockNow, useRestTimer } from '../../src/motion';
import { playRestCompleteCue } from '../../src/native/audio';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { FinishWorkoutChainSheet } from './FinishWorkoutChainSheet';
import { LiftMenuSheet } from './LiftMenuSheet';

import type { ActiveSession } from '../../src/domain/types';

export interface ActiveWorkoutScreenProps {
  readonly onMinimize: () => void;
  readonly onWorkoutFinished: () => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
  readonly onShareDayPoster?: (workoutId: string) => void;
}

function ActiveElapsedClock({
  session,
}: {
  readonly session: ActiveSession | null;
}): React.JSX.Element {
  const { palette, fonts, typeScale } = useTheme();
  const nowMs = useClockNow(Boolean(session) && !session?.isPaused, 1000);
  const elapsedSec = computeSessionElapsedSeconds(session, nowMs);
  return (
    <Text
      style={[
        styles.tabnum,
        {
          color: session?.isPaused ? palette.inkPrimary : palette.inkTertiary,
          fontFamily: fonts.monoMedium,
          fontSize: typeScale.monoMicro.fontSize,
        },
      ]}
    >
      {session?.isPaused ? `${formatElapsedClock(elapsedSec)}   Paused` : formatElapsedClock(elapsedSec)}
    </Text>
  );
}

/**
 * Full-Screen Active Workout Modal (1-to-1 Machined Rebuild):
 * - Single opaque matte sticky header (zero duplicate session title rows).
 * - Row 1: Minimize + Stable Session Title (minWidth 44%) + Pocket Guard Lock + Pause + Finish.
 * - Row 2: Leaf-isolated 1Hz Elapsed Clock + completed/total sets + 2.5dp sage progress hairline.
 */
export function ActiveWorkoutScreen({
  onMinimize,
  onWorkoutFinished,
  onOpenLiftDossier,
  onShareDayPoster,
}: ActiveWorkoutScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();

  const unit = usePreferencesStore((s) => s.unit);
  const weightIncrementKg = usePreferencesStore((s) => s.weightIncrementKg);
  const weightIncrementLb = usePreferencesStore((s) => s.weightIncrementLb);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const autoStartRest = usePreferencesStore((s) => s.autoStartRest);
  const trainingInsightsEnabled = usePreferencesStore((s) => s.trainingInsightsEnabled);
  const soundEnabled = usePreferencesStore((s) => s.soundEnabled);
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);

  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const focusedExerciseIndex = useActiveSessionStore((s) => s.focusedExerciseIndex);
  const focusedSetIndex = useActiveSessionStore((s) => s.focusedSetIndex);
  const exerciseStickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const exerciseSetupPins = useActiveSessionStore((s) => s.exerciseSetupPins);
  const saveExerciseSetupPin = useActiveSessionStore((s) => s.saveExerciseSetupPin);
  const setActiveFocusCursor = useActiveSessionStore((s) => s.setActiveFocusCursor);
  const logSet = useActiveSessionStore((s) => s.logSet);
  const updateSetValues = useActiveSessionStore((s) => s.updateSetValues);
  const updateSetLoadMode = useActiveSessionStore((s) => s.updateSetLoadMode);
  const addSetToExercise = useActiveSessionStore((s) => s.addSetToExercise);
  const addExerciseToSession = useActiveSessionStore((s) => s.addExerciseToSession);
  const pauseSession = useActiveSessionStore((s) => s.pauseSession);
  const resumeSession = useActiveSessionStore((s) => s.resumeSession);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);
  const undoDeleteSet = useActiveSessionStore((s) => s.undoDeleteSet);
  const unlogLastCompletedSet = useActiveSessionStore((s) => s.unlogLastCompletedSet);
  const lastDeletedSet = useActiveSessionStore((s) => s.lastDeletedSet);
  const lastLoggedSetCursor = useActiveSessionStore((s) => s.lastLoggedSetCursor);

  const strategyAssignments = useV3EnginesStore((s) => s.strategyAssignments);

  const [liftMenuVisible, setLiftMenuVisible] = useState(false);
  const [finishSheetVisible, setFinishSheetVisible] = useState(false);
  const [finishElapsedSec, setFinishElapsedSec] = useState(0);
  const [addFirstLiftOpen, setAddFirstLiftOpen] = useState(false);
  const [firstLiftSearch, setFirstLiftSearch] = useState('');
  const [pocketGuardLocked, setPocketGuardLocked] = useState(false);
  const addFirstScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const prevRestStatusRef = useRef<'idle' | 'running' | 'expired'>('idle');

  const restTimerClock = useRestTimer(restTimer.totalSeconds || 90, restTimer.endsAtMs);

  const restSnapshot = useMemo(
    () => computeRestTimerSnapshot(restTimer, Date.now()),
    // Re-evaluate whenever drift-free useRestTimer ticks
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [restTimer, restTimerClock.remaining, restTimerClock.running]
  );

  useEffect(() => {
    const prev = prevRestStatusRef.current;
    prevRestStatusRef.current = restSnapshot.status;
    if (prev !== 'expired' && restSnapshot.status === 'expired') {
      if (hapticsEnabled) haptics.restComplete();
      if (soundEnabled) void playRestCompleteCue();
    }
  }, [restSnapshot.status, hapticsEnabled, soundEnabled]);

  const weightStepKg = useMemo(
    () => (unit === 'lb' ? unitToKg(weightIncrementLb, 'lb') : weightIncrementKg),
    [unit, weightIncrementLb, weightIncrementKg]
  );

  const exerciseGuidanceById = useMemo(() => {
    const map = new Map<
      string,
      {
        readonly lastWeightKg: number | null;
        readonly lastReps: number;
        readonly targetWeightKg: number | null;
        readonly targetReps: number;
        readonly hint: string | null;
      }
    >();
    if (!activeSession) return map;
    const custom = profile?.customExercises ?? [];
    const workouts = profile?.workouts ?? [];

    for (const ex of activeSession.exercises) {
      const prevSets = getPreviousExerciseSets(workouts, ex.exerciseId, custom);
      const repRangeParts = (ex.targetReps ?? '8-12')
        .split('-')
        .map((p) => Number.parseInt(p.trim(), 10));
      const repMin = Number.isFinite(repRangeParts[0]) ? repRangeParts[0]! : 8;
      const repMax = Number.isFinite(repRangeParts[1]) ? repRangeParts[1]! : repMin + 4;
      const prevFirst = prevSets[0] ?? null;

      let targetWeightKg = ex.sets[0]?.plannedWeightKg ?? prevFirst?.weightKg ?? null;
      let targetReps = ex.sets[0]?.plannedReps ?? prevFirst?.reps ?? repMin;
      let hint: string | null = null;

      if (trainingInsightsEnabled && profile) {
        const basePrescription = evaluateExerciseProgression({
          exercise: ex,
          workouts,
          customExercises: custom,
          availablePlatesKg,
          unit,
          targetRir: 2,
        });
        const strategy = strategies.resolveStrategyForExercise(
          strategyAssignments,
          ex.exerciseId
        );
        const ctx = strategies.buildStrategyContext({
          workouts,
          exerciseId: ex.exerciseId,
          repMin,
          repMax,
          targetSets: ex.targetSets ?? Math.max(1, ex.sets.length),
          unit,
          customExercises: custom,
          availablePlatesKg,
          explicitIncrementKg: ex.incrementKg ?? null,
        });
        const evalResult = strategy.evaluate(ctx);
        const adjusted = readiness.applyReadinessToStrategyPrescription({
          basePrescription,
          strategyPrescription: evalResult,
          band: 'STEADY',
          stepKg: ctx.stepKg,
          unit,
          isBodyweight: ctx.isBodyweight,
        });
        targetWeightKg = adjusted.targetKg ?? targetWeightKg;
        targetReps = adjusted.targetReps ?? targetReps;
        hint = adjusted.summaryText;
      }

      map.set(ex.id, {
        lastWeightKg: prevFirst?.weightKg ?? ex.sets[0]?.plannedWeightKg ?? null,
        lastReps: prevFirst?.reps ?? ex.sets[0]?.plannedReps ?? repMin,
        targetWeightKg,
        targetReps,
        hint,
      });
    }
    return map;
  }, [activeSession, availablePlatesKg, profile, strategyAssignments, trainingInsightsEnabled, unit]);

  const draftExercises: readonly LoggerExerciseDraft[] = useMemo(() => {
    if (!activeSession) return [];
    const custom = profile?.customExercises ?? [];
    return activeSession.exercises.map((ex) => {
      const guidance = exerciseGuidanceById.get(ex.id);
      const catDef = getExerciseById(ex.exerciseId, custom);
      return {
        id: ex.id,
        exerciseId: ex.exerciseId,
        name: ex.name,
        muscleGroup: ex.primaryMuscle ?? 'chest',
        equipment: ex.equipment ?? catDef?.equipment,
        bilateralDumbbell: catDef?.bilateralDumbbell,
        bodyweight: Boolean(ex.bodyweight),
        lastWeightKg: guidance?.lastWeightKg ?? ex.sets[0]?.plannedWeightKg ?? null,
        lastReps: guidance?.lastReps ?? ex.sets[0]?.plannedReps ?? 8,
        targetWeightKg: guidance?.targetWeightKg ?? ex.sets[0]?.plannedWeightKg ?? null,
        targetReps: guidance?.targetReps ?? ex.sets[0]?.plannedReps ?? 8,
        defaultRestSec: ex.restSeconds ?? 90,
        sets: ex.sets.map((s) => ({
          id: s.id,
          weightKg: s.weightKg ?? s.plannedWeightKg ?? null,
          reps: s.reps,
          rir: s.rir ?? 2,
          setType: s.setType,
          isCompleted: s.isCompleted,
        })),
      };
    });
  }, [activeSession, exerciseGuidanceById, profile?.customExercises]);

  const { completedSetsTotal, totalSetsCount } = useMemo(() => {
    let done = 0;
    let total = 0;
    for (const ex of draftExercises) {
      for (const s of ex.sets) {
        total += 1;
        if (s.isCompleted) done += 1;
      }
    }
    return { completedSetsTotal: done, totalSetsCount: total };
  }, [draftExercises]);

  const allSetsCompleted = totalSetsCount > 0 && completedSetsTotal >= totalSetsCount;
  const sessionProgressRatio = totalSetsCount > 0 ? completedSetsTotal / totalSetsCount : 0;

  const clampedExIdx = Math.min(
    focusedExerciseIndex,
    Math.max(0, draftExercises.length - 1)
  );
  const clampedSetIdx = Math.min(
    focusedSetIndex,
    Math.max(0, (draftExercises[clampedExIdx]?.sets.length ?? 1) - 1)
  );

  const activeExRecord = activeSession?.exercises[clampedExIdx] ?? null;
  const activeSetRecord = activeExRecord?.sets[clampedSetIdx] ?? null;

  const { prescriptionHint, loadModeLabel, currentLoadMode } = useMemo(() => {
    if (!activeExRecord || !activeSetRecord) {
      return { prescriptionHint: null, loadModeLabel: null, currentLoadMode: 'external' as const };
    }
    const custom = profile?.customExercises ?? [];
    const cat = getExerciseById(activeExRecord.exerciseId, custom);
    const mode = loadModes.resolveSetLoadMode(activeSetRecord, activeExRecord, custom, cat);
    const modeLabels: Readonly<Record<string, string | null>> = {
      external: null,
      per_side: 'Per side (each hand)',
      bw: 'Bodyweight',
      bw_plus: 'Bodyweight + added',
      assisted: 'Assisted',
    };
    const showModePill =
      mode !== 'external' || cat?.bodyweight === true || cat?.bilateralDumbbell === true;
    const hint = exerciseGuidanceById.get(activeExRecord.id)?.hint ?? null;

    return {
      prescriptionHint: hint,
      loadModeLabel: showModePill ? (modeLabels[mode] ?? null) : null,
      currentLoadMode: mode,
    };
  }, [activeExRecord, activeSetRecord, exerciseGuidanceById, profile]);

  const handleCycleLoadMode = () => {
    if (!activeExRecord || !activeSetRecord) return;
    const cycle: readonly ('external' | 'per_side' | 'bw' | 'bw_plus' | 'assisted')[] =
      activeExRecord.bodyweight
        ? ['bw', 'bw_plus', 'assisted']
        : ['external', 'per_side'];
    const idx = cycle.indexOf(currentLoadMode);
    const next = cycle[(idx + 1) % cycle.length] ?? cycle[0]!;
    haptics.lightTick();
    void updateSetLoadMode(clampedExIdx, clampedSetIdx, next);
  };

  if (!activeSession && !finishSheetVisible) {
    return (
      <EditorialSurface>
        <View
          style={[
            styles.emptyRoot,
            { paddingTop: Math.max(insets.top, spacing.xl), paddingHorizontal: spacing.xl },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.sheetTitle.fontSize,
            }}
          >
            No active workout
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              marginTop: spacing.xs,
              textAlign: 'center',
            }}
          >
            Start a workout from Train or build a quick session to start logging sets.
          </Text>
          <Press
            accessibilityRole="button"
            accessibilityLabel="Return to Train screen"
            onPress={onMinimize}
            style={[
              styles.backPill,
              {
                minHeight: targets.primary,
                backgroundColor: palette.ctaFill,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.xl,
                marginTop: spacing.xl,
              },
            ]}
          >
            <Text style={{ color: palette.ctaInk, fontFamily: fonts.sansSemiBold, fontSize: typeScale.ctaLabel.fontSize }}>
              Back to Train
            </Text>
          </Press>
        </View>
      </EditorialSurface>
    );
  }

  return (
    <AmbientSurfaceProvider initialSpotX={0.5} initialSpotY={0.28}>
      <EditorialSurface spotX={0.5} spotY={0.28}>
        <View style={styles.flex}>
          {/* Opaque Matte Sticky Top Header + Progress Hairline */}
          <View
            style={[
              styles.stickyHeader,
              {
                paddingTop: Math.max(insets.top, spacing.xs),
                backgroundColor: palette.ground,
                borderBottomColor: palette.hairline,
              },
            ]}
          >
            <View style={[styles.headerRow1, { paddingHorizontal: spacing.xl }]}>
              <Press
                testID="workout-minimize-btn"
                accessibilityRole="button"
                accessibilityLabel="Minimize active workout"
                hitSlop={6}
                onPress={onMinimize}
                style={[
                  styles.iconSquareBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderRadius: 11,
                  },
                ]}
              >
                <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
                  <Path
                    d="M4 6L8 10L12 6"
                    stroke={palette.inkSecondary}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              </Press>

              <View style={styles.titleCluster}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: 15,
                  }}
                >
                  {activeSession?.name ?? 'Workout'}
                </Text>
                <View style={styles.metaRibbon}>
                  <ActiveElapsedClock session={activeSession} />
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: completedSetsTotal > 0 ? palette.sage : palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: typeScale.monoMicro.fontSize,
                      },
                    ]}
                  >
                    {`${completedSetsTotal} of ${totalSetsCount} sets`}
                  </Text>
                </View>
              </View>

              <View style={styles.rightCluster}>
                <Press
                  testID="logger-pocket-guard-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Engage Pocket Guard screen lock"
                  haptics={false}
                  onPress={() => {
                    haptic.tick();
                    setPocketGuardLocked(true);
                  }}
                  style={[
                    styles.iconSquareBtn,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.hairline,
                      borderRadius: 11,
                    },
                  ]}
                >
                  <Svg width={14} height={14} viewBox="0 0 16 16" fill="none">
                    <Rect
                      x="3.2"
                      y="7.2"
                      width="9.6"
                      height="6.8"
                      rx="1.8"
                      stroke={palette.inkSecondary}
                      strokeWidth="1.6"
                    />
                    <Path
                      d="M5.2 7.2V5.2C5.2 3.65 6.45 2.4 8 2.4C9.55 2.4 10.8 3.65 10.8 5.2V7.2"
                      stroke={palette.inkSecondary}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </Svg>
                </Press>

                <Press
                  testID="workout-pause-toggle-btn"
                  accessibilityRole="button"
                  accessibilityLabel={activeSession?.isPaused ? 'Resume workout clock' : 'Pause workout clock'}
                  onPress={() => {
                    if (activeSession?.isPaused) {
                      void resumeSession(Date.now());
                    } else {
                      void pauseSession(Date.now());
                    }
                  }}
                  style={[
                    styles.iconSquareBtn,
                    {
                      backgroundColor: palette.surface,
                      borderColor: activeSession?.isPaused ? palette.inkPrimary : palette.hairline,
                      borderRadius: 11,
                    },
                  ]}
                >
                  {activeSession?.isPaused ? (
                    <Svg width={13} height={13} viewBox="0 0 14 14" fill="none">
                      <Path d="M4 2.5L11.5 7L4 11.5V2.5Z" fill={palette.inkPrimary} />
                    </Svg>
                  ) : (
                    <Svg width={13} height={13} viewBox="0 0 14 14" fill="none">
                      <Rect x="3.2" y="2.5" width="2.6" height="9" rx="0.8" fill={palette.inkSecondary} />
                      <Rect x="8.2" y="2.5" width="2.6" height="9" rx="0.8" fill={palette.inkSecondary} />
                    </Svg>
                  )}
                </Press>

                <Press
                  testID="workout-finish-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Finish and review workout"
                  onPress={() => {
                    setFinishElapsedSec(computeSessionElapsedSeconds(activeSession, Date.now()));
                    setFinishSheetVisible(true);
                  }}
                  style={[
                    styles.finishChip,
                    {
                      backgroundColor: allSetsCompleted ? palette.ctaFill : palette.surfaceElevated,
                      borderColor: allSetsCompleted ? palette.ctaFill : palette.hairlineStrong,
                      borderTopColor: allSetsCompleted ? palette.ctaFill : palette.bevelTop,
                      borderRadius: 11,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: allSetsCompleted ? palette.ctaInk : palette.inkPrimary,
                      fontFamily: fonts.sansSemiBold,
                      fontSize: 12.5,
                    }}
                  >
                    Finish
                  </Text>
                </Press>
              </View>
            </View>

            {/* 2.5dp Live Session Progress Hairline */}
            <View style={{ marginTop: 6 }}>
              <AnimatedProgressBar
                progress={Math.max(0.02, sessionProgressRatio)}
                tone="sage"
                height={2.5}
              />
            </View>
          </View>

          {activeSession ? (
            <EffortlessLoggerStage
              sessionTitle={activeSession.name}
              unit={unit}
              weightStepKg={weightStepKg}
              exercises={draftExercises}
              activeExerciseIndex={clampedExIdx}
              activeSetIndex={clampedSetIdx}
              restRemainingSec={restSnapshot.isActive ? restSnapshot.remainingSeconds : 0}
              restTotalSec={restSnapshot.totalSeconds}
              canUndoLastLog={lastDeletedSet !== null || lastLoggedSetCursor !== null}
              hideHeaderMeta
              pocketGuardLocked={pocketGuardLocked}
              onUnlockPocketGuard={() => setPocketGuardLocked(false)}
              onSelectSet={(exIdx, sIdx) => setActiveFocusCursor(exIdx, sIdx)}
              onSelectExercise={(exIdx) => {
                const ex = activeSession.exercises[exIdx];
                const nextSet = ex?.sets.findIndex((s) => !s.isCompleted) ?? 0;
                setActiveFocusCursor(exIdx, nextSet >= 0 ? nextSet : 0);
              }}
              onSwapExercise={(exIdx) => {
                const ex = activeSession.exercises[exIdx];
                const nextSet = ex?.sets.findIndex((s) => !s.isCompleted) ?? 0;
                setActiveFocusCursor(exIdx, nextSet >= 0 ? nextSet : 0);
                setLiftMenuVisible(true);
              }}
              onAddSet={(exIdx) => void addSetToExercise(exIdx)}
              onAddFirstExercise={() => setAddFirstLiftOpen(true)}
              onChangeWeightKg={(exIdx, sIdx, nextKg) =>
                void updateSetValues(exIdx, sIdx, { weightKg: nextKg })
              }
              onChangeReps={(exIdx, sIdx, nextReps) =>
                void updateSetValues(exIdx, sIdx, { reps: nextReps })
              }
              onChangeRir={(exIdx, sIdx, nextRir) =>
                void updateSetValues(exIdx, sIdx, { rir: nextRir })
              }
              onLogActiveSet={(overrides) => {
                const ex = activeSession.exercises[clampedExIdx];
                const setRow = ex?.sets[clampedSetIdx];
                if (!ex || !setRow) return;
                const resolvedWeight =
                  overrides && 'weightKg' in overrides
                    ? overrides.weightKg ?? null
                    : setRow.weightKg ?? setRow.plannedWeightKg ?? null;
                const resolvedReps = Math.max(1, overrides?.reps ?? setRow.reps);
                void logSet({
                  exerciseIndex: clampedExIdx,
                  setIndex: clampedSetIdx,
                  weightKg: resolvedWeight,
                  reps: resolvedReps,
                  rir: setRow.rir ?? 2,
                  autoStartRest,
                }).then(() => {
                  const updatedSession = useActiveSessionStore.getState().activeSession;
                  if (!updatedSession) return;
                  const nextTarget = findNextAutoAdvanceTarget(
                    updatedSession.exercises,
                    clampedExIdx,
                    clampedSetIdx
                  );
                  if (nextTarget.action === 'focus_set') {
                    setActiveFocusCursor(nextTarget.exerciseIndex, nextTarget.setIndex);
                  }
                });
              }}
              onUndoLastLog={(boundSetId) => {
                const state = useActiveSessionStore.getState();
                if (boundSetId) {
                  if (state.lastLoggedSetCursor?.setId === boundSetId) {
                    void unlogLastCompletedSet();
                  }
                  return;
                }
                if (state.lastDeletedSet) {
                  void undoDeleteSet();
                } else if (state.lastLoggedSetCursor) {
                  void unlogLastCompletedSet();
                }
              }}
              onAddRestSeconds={(delta) => void adjustRest(delta)}
              onSkipRest={() => void dismissRest()}
              onOpenLiftMenu={() => {
                haptics.lightTick();
                setLiftMenuVisible(true);
              }}
              prescriptionHint={prescriptionHint}
              loadModeLabel={loadModeLabel}
              onCycleLoadMode={loadModeLabel ? handleCycleLoadMode : undefined}
              exerciseNote={activeExRecord ? exerciseStickyNotes[activeExRecord.exerciseId] ?? null : null}
              supersetBadge={activeExRecord?.supersetGroupId ? 'SUPERSET' : null}
              setupPin={activeExRecord ? exerciseSetupPins[activeExRecord.exerciseId] ?? null : null}
              onSaveSetupPin={
                activeExRecord
                  ? (text) => void saveExerciseSetupPin(activeExRecord.exerciseId, text)
                  : undefined
              }
            />
          ) : null}

          <LiftMenuSheet
            visible={liftMenuVisible}
            exerciseIndex={clampedExIdx}
            setIndex={clampedSetIdx}
            onDismiss={() => setLiftMenuVisible(false)}
            onOpenLiftDossier={onOpenLiftDossier}
          />

          <FinishWorkoutChainSheet
            visible={finishSheetVisible}
            elapsedSeconds={finishElapsedSec}
            onDismiss={() => setFinishSheetVisible(false)}
            onCompletedDone={() => {
              setFinishSheetVisible(false);
              onWorkoutFinished();
            }}
            onShareDayPoster={(workoutId: string) => {
              setFinishSheetVisible(false);
              onShareDayPoster?.(workoutId);
            }}
          />

          <EditorialSheet
            sheetId="workout-add-first-sheet"
            visible={addFirstLiftOpen}
            onDismiss={() => setAddFirstLiftOpen(false)}
            title="Add Exercise"
            subtitle="Pick a movement to start logging sets"
            detents={[0.78]}
            scrollableRef={addFirstScrollRef}
            scrollableOptions={{ scrollingExpandsSheet: false }}
            testID="workout-add-first-sheet"
          >
            <View style={{ gap: spacing.sm }}>
              <TextInput
                testID="workout-first-lift-search"
                accessibilityLabel="Search exercises to add"
                accessibilityHint="Type an exercise or muscle name"
                placeholder="Search 90+ exercises…"
                placeholderTextColor={palette.inkTertiary}
                value={firstLiftSearch}
                onChangeText={setFirstLiftSearch}
                style={[
                  styles.searchInput,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansRegular,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              />
              <ScrollView
                ref={addFirstScrollRef}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={{ maxHeight: 360 }}
              >
                <View style={{ gap: spacing.xs }}>
                  {(firstLiftSearch.trim()
                    ? searchExercises(firstLiftSearch.trim(), '', profile?.customExercises ?? []).slice(0, 16)
                    : [...EXERCISE_CATALOG, ...(profile?.customExercises ?? [])].slice(0, 14)
                  ).map((ex) => (
                    <Press
                      key={ex.id}
                      testID={`workout-pick-first-${ex.id}`}
                      haptics={false}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${ex.name} to active workout`}
                      onPress={() => {
                        haptics.confirm();
                        void addExerciseToSession(ex.id);
                        setAddFirstLiftOpen(false);
                        setFirstLiftSearch('');
                      }}
                      style={[
                        styles.pickCard,
                        {
                          minHeight: targets.min,
                          backgroundColor: palette.surface,
                          borderColor: palette.hairline,
                          borderRadius: radii.md,
                          paddingHorizontal: spacing.md,
                          paddingVertical: spacing.xs,
                        },
                      ]}
                    >
                      <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                        {ex.name}
                      </Text>
                      <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                        {formatMuscleLabel(ex.primaryMuscle)}
                      </Text>
                    </Press>
                  ))}
                </View>
              </ScrollView>
            </View>
          </EditorialSheet>
        </View>
      </EditorialSurface>
    </AmbientSurfaceProvider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  emptyRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyHeader: {
    borderBottomWidth: 1,
  },
  headerRow1: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  titleCluster: {
    flex: 1,
    minWidth: '44%',
  },
  metaRibbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 1,
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  iconSquareBtn: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishChip: {
    height: 36,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    borderWidth: 1,
    minHeight: 46,
  },
  pickCard: {
    borderWidth: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
