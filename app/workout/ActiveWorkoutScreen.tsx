import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeRestTimerSnapshot, computeSessionElapsedSeconds } from '../../src/domain/timers';
import { formatElapsedClock } from '../../src/domain/formatters';
import {
  EditorialSurface,
  EffortlessLoggerStage,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface ActiveWorkoutScreenProps {
  readonly onMinimize: () => void;
  readonly onWorkoutFinished: () => void;
}

/**
 * Full-Screen Active Workout Modal (`AGENTS.md` §6, Phase 3A):
 * Bridges `useActiveSessionStore` & `computeRestTimerSnapshot` into `EffortlessLoggerStage`
 * with calm minimize + finish controls.
 */
export function ActiveWorkoutScreen({
  onMinimize,
  onWorkoutFinished,
}: ActiveWorkoutScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const insets = useSafeAreaInsets();

  const unit = usePreferencesStore((s) => s.unit);
  const autoStartRest = usePreferencesStore((s) => s.autoStartRest);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const restTimer = useActiveSessionStore((s) => s.restTimer);
  const logSet = useActiveSessionStore((s) => s.logSet);
  const updateSetValues = useActiveSessionStore((s) => s.updateSetValues);
  const addSetToExercise = useActiveSessionStore((s) => s.addSetToExercise);
  const adjustRest = useActiveSessionStore((s) => s.adjustRest);
  const dismissRest = useActiveSessionStore((s) => s.dismissRest);
  const finishWorkout = useActiveSessionStore((s) => s.finishWorkout);
  const undoDeleteSet = useActiveSessionStore((s) => s.undoDeleteSet);
  const lastDeletedSet = useActiveSessionStore((s) => s.lastDeletedSet);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [activeSetIndex, setActiveSetIndex] = useState(0);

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

  const draftExercises: readonly LoggerExerciseDraft[] = useMemo(() => {
    if (!activeSession) return [];
    return activeSession.exercises.map((ex) => ({
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscleGroup: ex.primaryMuscle ?? 'chest',
      lastWeightKg: ex.sets[0]?.plannedWeightKg ?? ex.sets[0]?.weightKg ?? 0,
      lastReps: ex.sets[0]?.plannedReps ?? ex.sets[0]?.reps ?? 8,
      targetWeightKg: ex.sets[0]?.plannedWeightKg ?? ex.sets[0]?.weightKg ?? 0,
      targetReps: ex.sets[0]?.plannedReps ?? ex.sets[0]?.reps ?? 8,
      defaultRestSec: ex.restSeconds ?? 90,
      sets: ex.sets.map((s) => ({
        id: s.id,
        weightKg: s.weightKg ?? 0,
        reps: s.reps,
        rir: s.rir ?? 2,
        setType: s.setType === 'warmup' ? 'warmup' : 'working',
        isCompleted: s.isCompleted,
      })),
    }));
  }, [activeSession]);

  const handleFinish = async () => {
    haptics.prPulse();
    await finishWorkout({ nowMs: Date.now() });
    onWorkoutFinished();
  };

  if (!activeSession) {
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
    <EditorialSurface spotX={0.5} spotY={0.28}>
      <View
        style={[
          styles.flex,
          { paddingTop: Math.max(insets.top, spacing.sm), paddingBottom: Math.max(insets.bottom, spacing.xs) },
        ]}
      >
        {/* Top Modal Header: Minimize + Elapsed Clock + Finish */}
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
            style={[styles.modalActionBtn, { minHeight: targets.min }]}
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
            accessibilityLabel="Finish and save workout"
            onPress={() => void handleFinish()}
            style={[
              styles.finishChip,
              {
                minHeight: targets.min - 4,
                backgroundColor: palette.surfaceElevated,
                borderColor: palette.hairlineStrong,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
              Finish
            </Text>
          </Pressable>
        </View>

        <EffortlessLoggerStage
          sessionTitle={activeSession.name}
          unit={unit}
          exercises={draftExercises}
          activeExerciseIndex={Math.min(activeExerciseIndex, Math.max(0, draftExercises.length - 1))}
          activeSetIndex={activeSetIndex}
          restRemainingSec={restSnapshot.isActive ? restSnapshot.remainingSeconds : 0}
          restTotalSec={restSnapshot.totalSeconds}
          canUndoLastLog={lastDeletedSet !== null}
          onSelectSet={(exIdx, sIdx) => {
            setActiveExerciseIndex(exIdx);
            setActiveSetIndex(sIdx);
          }}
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
            const ex = activeSession.exercises[activeExerciseIndex];
            const setRow = ex?.sets[activeSetIndex];
            if (!ex || !setRow) return;
            void logSet({
              exerciseIndex: activeExerciseIndex,
              setIndex: activeSetIndex,
              weightKg: setRow.weightKg,
              reps: setRow.reps,
              rir: setRow.rir ?? 2,
              autoStartRest,
            }).then(() => {
              if (activeSetIndex + 1 < ex.sets.length) {
                setActiveSetIndex(activeSetIndex + 1);
              } else if (activeExerciseIndex + 1 < activeSession.exercises.length) {
                setActiveExerciseIndex(activeExerciseIndex + 1);
                setActiveSetIndex(0);
              }
            });
          }}
          onUndoLastLog={() => void undoDeleteSet()}
          onAddRestSeconds={(delta) => void adjustRest(delta)}
          onSkipRest={() => void dismissRest()}
        />
      </View>
    </EditorialSurface>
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
