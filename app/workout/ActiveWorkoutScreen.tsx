import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadModes, readiness, strategies } from '../../src/domain';
import { getExerciseById } from '../../src/domain/exercises/catalog';
import { formatElapsedClock, unitToKg } from '../../src/domain/formatters';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import { computeRestTimerSnapshot, computeSessionElapsedSeconds } from '../../src/domain/timers';
import { findNextAutoAdvanceTarget } from '../../src/domain/workout/loggerTransitions';
import {
  AmbientSurfaceProvider,
  EditorialSurface,
  EffortlessLoggerStage,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { FinishWorkoutChainSheet } from './FinishWorkoutChainSheet';
import { LiftMenuSheet } from './LiftMenuSheet';

export interface ActiveWorkoutScreenProps {
  readonly onMinimize: () => void;
  readonly onWorkoutFinished: () => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
  readonly onShareDayPoster?: (workoutId: string) => void;
}

/**
 * Full-Screen Active Workout Modal (`AGENTS.md` §6, Brick 0 Hardened):
 * - Restores persisted focus cursor across Minimize <-> Resume.
 * - Enforces `>= 48 dp` `Minimize` & `Finish` controls and clean nullable/unit-exact stepping.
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

  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const focusedExerciseIndex = useActiveSessionStore((s) => s.focusedExerciseIndex);
  const focusedSetIndex = useActiveSessionStore((s) => s.focusedSetIndex);
  const exerciseStickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const setActiveFocusCursor = useActiveSessionStore((s) => s.setActiveFocusCursor);
  const logSet = useActiveSessionStore((s) => s.logSet);
  const updateSetValues = useActiveSessionStore((s) => s.updateSetValues);
  const updateSetLoadMode = useActiveSessionStore((s) => s.updateSetLoadMode);
  const addSetToExercise = useActiveSessionStore((s) => s.addSetToExercise);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);
  const undoDeleteSet = useActiveSessionStore((s) => s.undoDeleteSet);
  const lastDeletedSet = useActiveSessionStore((s) => s.lastDeletedSet);

  const strategyAssignments = useV3EnginesStore((s) => s.strategyAssignments);
  const readinessMode = useReadinessStore((s) => s.mode);
  const readinessTargetRir = useReadinessStore((s) => s.targetRir);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [liftMenuVisible, setLiftMenuVisible] = useState(false);
  const [finishSheetVisible, setFinishSheetVisible] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const restSnapshot = useMemo(
    () => computeRestTimerSnapshot(restTimer, nowMs),
    [restTimer, nowMs]
  );

  const elapsedSec = useMemo(
    () => computeSessionElapsedSeconds(activeSession, nowMs),
    [activeSession, nowMs]
  );

  const weightStepKg = useMemo(
    () => (unit === 'lb' ? unitToKg(weightIncrementLb, 'lb') : weightIncrementKg),
    [unit, weightIncrementLb, weightIncrementKg]
  );

  const draftExercises: readonly LoggerExerciseDraft[] = useMemo(() => {
    if (!activeSession) return [];
    return activeSession.exercises.map((ex) => ({
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscleGroup: ex.primaryMuscle ?? 'chest',
      lastWeightKg: ex.sets[0]?.plannedWeightKg ?? ex.sets[0]?.weightKg ?? null,
      lastReps: ex.sets[0]?.plannedReps ?? ex.sets[0]?.reps ?? 8,
      targetWeightKg: ex.sets[0]?.plannedWeightKg ?? ex.sets[0]?.weightKg ?? null,
      targetReps: ex.sets[0]?.plannedReps ?? ex.sets[0]?.reps ?? 8,
      defaultRestSec: ex.restSeconds ?? 90,
      sets: ex.sets.map((s) => ({
        id: s.id,
        weightKg: s.weightKg ?? s.plannedWeightKg ?? null,
        reps: s.reps,
        rir: s.rir ?? 2,
        setType: s.setType === 'warmup' ? 'warmup' : 'working',
        isCompleted: s.isCompleted,
      })),
    }));
  }, [activeSession]);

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

    let hint: string | null = null;
    if (trainingInsightsEnabled && profile) {
      const basePrescription = evaluateExerciseProgression({
        exercise: activeExRecord,
        workouts: profile.workouts,
        customExercises: custom,
        availablePlatesKg,
        unit,
        targetRir: readinessTargetRir,
      });
      const strategy = strategies.resolveStrategyForExercise(
        strategyAssignments,
        activeExRecord.exerciseId
      );
      const repRangeParts = (activeExRecord.targetReps ?? '8-12')
        .split('-')
        .map((p) => Number.parseInt(p.trim(), 10));
      const repMin = Number.isFinite(repRangeParts[0]) ? repRangeParts[0]! : 8;
      const repMax = Number.isFinite(repRangeParts[1]) ? repRangeParts[1]! : repMin + 4;
      const ctx = strategies.buildStrategyContext({
        workouts: profile.workouts,
        exerciseId: activeExRecord.exerciseId,
        repMin,
        repMax,
        targetSets: activeExRecord.targetSets ?? Math.max(1, activeExRecord.sets.length),
        unit,
        customExercises: custom,
        availablePlatesKg,
        explicitIncrementKg: activeExRecord.incrementKg ?? null,
      });
      const evalResult = strategy.evaluate(ctx);
      const adjusted = readiness.applyReadinessToStrategyPrescription({
        basePrescription,
        strategyPrescription: evalResult,
        band: readiness.readinessModeToBand(readinessMode),
        stepKg: ctx.stepKg,
        unit,
        isBodyweight: ctx.isBodyweight,
      });
      hint = adjusted.summaryText;
    }

    return {
      prescriptionHint: hint,
      loadModeLabel: showModePill ? (modeLabels[mode] ?? null) : null,
      currentLoadMode: mode,
    };
  }, [
    activeExRecord,
    activeSetRecord,
    availablePlatesKg,
    profile,
    readinessMode,
    readinessTargetRir,
    strategyAssignments,
    trainingInsightsEnabled,
    unit,
  ]);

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
            }}
          >
            Start a workout from Train or build a quick session to start logging sets.
          </Text>
          <Pressable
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
          </Pressable>
        </View>
      </EditorialSurface>
    );
  }

  return (
    <AmbientSurfaceProvider initialSpotX={0.5} initialSpotY={0.28}>
      <EditorialSurface spotX={0.5} spotY={0.28}>
        <View
          style={[
            styles.flex,
            { paddingTop: Math.max(insets.top, spacing.sm), paddingBottom: Math.max(insets.bottom, spacing.xs) },
          ]}
        >
          {/* Top Modal Header: >= 48dp Minimize + Elapsed Clock + >= 48dp Finish */}
          <View
            style={[
              styles.modalBar,
              {
                paddingHorizontal: spacing.xl,
                paddingBottom: spacing.xs,
                gap: spacing.sm,
              },
            ]}
          >
            <Pressable
              testID="workout-minimize-btn"
              accessibilityRole="button"
              accessibilityLabel="Minimize active workout"
              hitSlop={6}
              onPress={() => {
                haptics.lightTick();
                onMinimize();
              }}
              style={[styles.modalActionBtn, { minHeight: targets.stepper }]}
            >
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                ‹ Minimize
              </Text>
            </Pressable>

            <Text
              style={[
                styles.tabnum,
                {
                  color: palette.inkSecondary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMeta.fontSize,
                },
              ]}
            >
              {formatElapsedClock(elapsedSec)}
            </Text>

            <Pressable
              testID="workout-finish-btn"
              accessibilityRole="button"
              accessibilityLabel="Finish and review workout"
              onPress={() => {
                haptics.lightTick();
                setFinishSheetVisible(true);
              }}
              style={[
                styles.finishChip,
                {
                  minHeight: targets.stepper,
                  backgroundColor: palette.surfaceElevated,
                  borderColor: palette.hairlineStrong,
                  borderTopColor: palette.bevelTop,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.lg,
                },
              ]}
            >
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                Finish
              </Text>
            </Pressable>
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
              canUndoLastLog={lastDeletedSet !== null}
              onSelectSet={(exIdx, sIdx) => setActiveFocusCursor(exIdx, sIdx)}
              onAddSet={(exIdx) => void addSetToExercise(exIdx)}
              onChangeWeightKg={(exIdx, sIdx, nextKg) =>
                void updateSetValues(exIdx, sIdx, { weightKg: nextKg })
              }
              onChangeReps={(exIdx, sIdx, nextReps) =>
                void updateSetValues(exIdx, sIdx, { reps: nextReps })
              }
              onChangeRir={(exIdx, sIdx, nextRir) =>
                void updateSetValues(exIdx, sIdx, { rir: nextRir })
              }
              onLogActiveSet={() => {
                const ex = activeSession.exercises[clampedExIdx];
                const setRow = ex?.sets[clampedSetIdx];
                if (!ex || !setRow) return;
                const resolvedWeight = setRow.weightKg ?? setRow.plannedWeightKg ?? null;
                void logSet({
                  exerciseIndex: clampedExIdx,
                  setIndex: clampedSetIdx,
                  weightKg: resolvedWeight,
                  reps: setRow.reps,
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
              onUndoLastLog={() => void undoDeleteSet()}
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
            elapsedSeconds={elapsedSec}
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
  modalBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalActionBtn: {
    justifyContent: 'center',
  },
  finishChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
