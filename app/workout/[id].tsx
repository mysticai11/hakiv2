import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeWorkoutVolumeKg,
  suggestNextProgression,
} from '../../src/domain/analytics';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import {
  EMPTY_METRIC,
  formatLoadNumber,
  formatLoadWithUnit,
  formatPrevSet,
  formatTonnage,
} from '../../src/domain/formatters';
import type { SetType, WorkoutExercise, WorkoutSet } from '../../src/domain/types';
import { getPreviousExerciseSets } from '../../src/domain/workout';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useKeypadStore } from '../../src/state/keypadStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveRestTimerPill } from '../../src/ui/clocks/LiveRestTimerPill';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { CustomKeypad } from '../../src/ui/keypad/CustomKeypad';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';
import { FinishWorkoutChainSheet } from '../../src/ui/workout/FinishWorkoutChainSheet';

type Props = NativeStackScreenProps<RootStackParamList, 'WorkoutLogger'>;

const SET_TYPE_OPTIONS: ReadonlyArray<{
  readonly value: SetType;
  readonly label: string;
  readonly badge: string;
  readonly hint: string;
}> = [
  { value: 'working', label: 'Working set', badge: '1', hint: 'Counts toward volume, PRs, and weekly muscle sets.' },
  { value: 'warmup', label: 'Warm-up', badge: 'W', hint: 'Excluded from working sets, volume, and E1RM.' },
  { value: 'drop', label: 'Drop set', badge: 'D', hint: 'Logged working set at reduced load.' },
  { value: 'failure', label: 'Failure set', badge: 'F', hint: 'Logged working set taken to muscular failure.' },
];

function getSetBadgeLabel(setRow: WorkoutSet, workingIndex: number): string {
  if (setRow.setType === 'warmup') return 'W';
  if (setRow.setType === 'drop') return 'D';
  if (setRow.setType === 'failure') return 'F';
  return String(workingIndex);
}

/**
 * Active Workout Logger (`app/workout/[id].tsx`):
 * - FlashList v2 virtualization over `WorkoutExercise` cards.
 * - Single-line tabular sticky header (`10/16 · 2,916 kg`, never wraps "kg" on 360dp).
 * - Guarded Pause/Resume button in header (never an accidental tap on the clock).
 * - Unwrapped 2-line exercise titles + reserved progression badge slot (zero jump on focus).
 * - Fixed single-line `SetRow` in opaque rigid `SwipeRow`: zero inline `- / +` or `RIR` controls;
 *   dimmed ~55% planned values vs 100% logged sets; high-contrast `Prev` (`50×14 @0`).
 * - Persistent `FinishWorkoutChainSheet` (`Finish Workout -> Session Complete`, zero Today flash).
 */
export function WorkoutLoggerScreen({ navigation }: Props): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();

  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const lastDeletedSet = useActiveSessionStore((s) => s.lastDeletedSet);

  const logSet = useActiveSessionStore((s) => s.logSet);
  const toggleSetCompleted = useActiveSessionStore((s) => s.toggleSetCompleted);
  const updateSetType = useActiveSessionStore((s) => s.updateSetType);
  const duplicateSet = useActiveSessionStore((s) => s.duplicateSet);
  const deleteSet = useActiveSessionStore((s) => s.deleteSet);
  const undoDeleteSet = useActiveSessionStore((s) => s.undoDeleteSet);
  const clearUndoBanner = useActiveSessionStore((s) => s.clearUndoBanner);
  const addSetToExercise = useActiveSessionStore((s) => s.addSetToExercise);
  const insertWarmupRamp = useActiveSessionStore((s) => s.insertWarmupRamp);
  const logAllExerciseSets = useActiveSessionStore((s) => s.logAllExerciseSets);
  const swapExercise = useActiveSessionStore((s) => s.swapExercise);
  const togglePairSuperset = useActiveSessionStore((s) => s.togglePairSuperset);
  const addExerciseToSession = useActiveSessionStore((s) => s.addExerciseToSession);
  const pauseSession = useActiveSessionStore((s) => s.pauseSession);
  const resumeSession = useActiveSessionStore((s) => s.resumeSession);

  const unit = usePreferencesStore((s) => s.unit);
  const weightIncrementKg = usePreferencesStore((s) => s.weightIncrementKg);
  const weightIncrementLb = usePreferencesStore((s) => s.weightIncrementLb);

  const draft = useKeypadStore((s) => s.draft);
  const openKeypad = useKeypadStore((s) => s.open);
  const closeKeypad = useKeypadStore((s) => s.close);
  const pressDigit = useKeypadStore((s) => s.pressDigit);
  const pressBackspace = useKeypadStore((s) => s.backspace);
  const pressStep = useKeypadStore((s) => s.step);
  const switchField = useKeypadStore((s) => s.switchField);
  const selectRir = useKeypadStore((s) => s.setRir);
  const validateAndPrepareLog = useKeypadStore((s) => s.validateAndPrepareLog);

  const [finishSheetVisible, setFinishSheetVisible] = useState(false);
  const [setOptionsTarget, setSetOptionsTarget] = useState<{
    exerciseIndex: number;
    setIndex: number;
  } | null>(null);
  const [exerciseOptionsIndex, setExerciseOptionsIndex] = useState<number | null>(null);
  const [swapPickerIndex, setSwapPickerIndex] = useState<number | null>(null);
  const [addExerciseSheetOpen, setAddExerciseSheetOpen] = useState(false);
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>({});

  // Register sheet-dismiss hook on window/global ref for back-arbiter consistency
  useEffect(() => {
    return () => {
      closeKeypad();
    };
  }, [closeKeypad]);

  // Summary metrics for single-line sticky header
  const headerMetrics = useMemo(() => {
    if (!activeSession) {
      return { completedWorking: 0, totalWorking: 0, tonnageCompact: '0' };
    }
    let completedWorking = 0;
    let totalWorking = 0;
    for (const ex of activeSession.exercises) {
      for (const s of ex.sets) {
        if (s.setType === 'warmup') continue;
        totalWorking += 1;
        if (s.isCompleted) completedWorking += 1;
      }
    }
    const volKg = computeWorkoutVolumeKg({
      id: activeSession.id,
      dateKey: activeSession.dateKey,
      name: activeSession.name,
      durationMinutes: 1,
      exercises: activeSession.exercises,
    });
    return {
      completedWorking,
      totalWorking,
      tonnageCompact: formatTonnage(volKg, unit).compact,
    };
  }, [activeSession, unit]);

  const stepValue = unit === 'lb' ? weightIncrementLb : weightIncrementKg;

  const focusedSetRow =
    draft && activeSession
      ? activeSession.exercises[draft.exerciseIndex]?.sets[draft.setIndex] ?? null
      : null;

  const handleKeypadLogSet = async (): Promise<void> => {
    const activeDraft = useKeypadStore.getState().draft;
    if (!activeDraft) return;
    const committed = validateAndPrepareLog(unit);
    if (!committed || !committed.ok) {
      haptics.destructiveConfirm();
      return;
    }
    haptics.logSet();
    await logSet({
      exerciseIndex: activeDraft.exerciseIndex,
      setIndex: activeDraft.setIndex,
      weightKg: committed.weightKg,
      reps: committed.reps,
      rir: activeDraft.rir,
    });

    // Advance focus smoothly to the next unlogged set in this exercise, or close keypad
    const updatedSession = useActiveSessionStore.getState().activeSession;
    const ex = updatedSession?.exercises[activeDraft.exerciseIndex];
    if (ex) {
      const nextUnloggedIdx = ex.sets.findIndex(
        (s, idx) => idx > activeDraft.setIndex && !s.isCompleted
      );
      if (nextUnloggedIdx >= 0) {
        const nextSet = ex.sets[nextUnloggedIdx]!;
        openKeypad({
          exerciseIndex: activeDraft.exerciseIndex,
          setIndex: nextUnloggedIdx,
          field: 'weight',
          weightKg: nextSet.weightKg,
          reps: nextSet.reps,
          rir: nextSet.rir ?? null,
          isBodyweight: Boolean(ex.bodyweight),
          unit,
        });
        return;
      }
      // Exercise completed -> defer collapse until focus leaves (right now!)
      const allWorkingDone = ex.sets
        .filter((s) => s.setType !== 'warmup')
        .every((s) => s.isCompleted);
      if (allWorkingDone) {
        setCollapsedMap((prev) => ({ ...prev, [ex.id]: true }));
      }
    }
    closeKeypad();
  };

  const renderExerciseCard = ({
    item: ex,
    index: exIdx,
  }: {
    item: WorkoutExercise;
    index: number;
  }): React.JSX.Element => {
    const prevSets = getPreviousExerciseSets(
      profile?.workouts ?? [],
      ex.exerciseId,
      profile?.customExercises ?? []
    );
    const progression = suggestNextProgression(
      prevSets,
      ex.targetReps ?? '8-12',
      ex.incrementKg ?? weightIncrementKg
    );

    const workingSets = ex.sets.filter((s) => s.setType !== 'warmup');
    const completedWorkingCount = workingSets.filter((s) => s.isCompleted).length;
    const allDone = workingSets.length > 0 && completedWorkingCount === workingSets.length;
    const hasActiveKeypadFocus = draft?.exerciseIndex === exIdx;
    const isCollapsed = Boolean(collapsedMap[ex.id]) && !hasActiveKeypadFocus;

    const progressionLabel = allDone
      ? 'Done'
      : progression?.action === 'add_weight'
        ? `+${formatLoadWithUnit(ex.incrementKg ?? weightIncrementKg, unit)}`
        : progression?.action === 'add_reps'
          ? '+1 rep'
          : ex.targetReps ?? `${workingSets.length}×`;

    let workingCounter = 0;

    return (
      <Animated.View
        layout={
          reducedMotion
            ? undefined
            : LinearTransition.duration(tokens.motion.durationMs.collapse)
        }
        style={[
          styles.exerciseCard,
          {
            backgroundColor: tokens.color.bg.card,
            borderColor: ex.supersetGroupId
              ? tokens.color.border.accent
              : tokens.color.border.hairline,
            borderRadius: tokens.radius.card,
          },
        ]}
      >
        {/* Exercise Card Header: Unwrapped 2-line title + Reserved badge slot + Menu */}
        <View style={styles.exerciseHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Toggle ${ex.name}`}
            onPress={() =>
              setCollapsedMap((prev) => ({ ...prev, [ex.id]: !isCollapsed }))
            }
            style={styles.exerciseTitlePress}
          >
            <View style={styles.titleRow}>
              <Text
                numberOfLines={2}
                style={[
                  styles.exerciseName,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.body,
                  },
                ]}
              >
                {ex.name}
              </Text>
            </View>
            <View style={styles.exerciseMetaRow}>
              <Text
                style={[
                  styles.exerciseMeta,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {completedWorkingCount}/{workingSets.length} sets
                {ex.supersetGroupId ? ' · Superset' : ''}
              </Text>
            </View>
          </Pressable>

          {/* Reserved badge slot prevents any horizontal/vertical jump on focus */}
          <View style={styles.headerRight}>
            <View
              style={[
                styles.progressionBadge,
                {
                  backgroundColor: allDone
                    ? tokens.color.accent.emberSoft
                    : tokens.color.bg.well,
                  borderColor: allDone
                    ? tokens.color.border.accent
                    : tokens.color.border.hairline,
                  borderRadius: tokens.radius.xs,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.progressionText,
                  {
                    color: allDone
                      ? tokens.color.accent.ember
                      : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {progressionLabel}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Exercise options for ${ex.name}`}
              hitSlop={8}
              onPress={() => {
                haptics.lightTick();
                closeKeypad();
                setExerciseOptionsIndex(exIdx);
              }}
              style={[
                styles.menuBtn,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <Text style={[styles.menuDots, { color: tokens.color.text.secondary }]}>
                ⋯
              </Text>
            </Pressable>
          </View>
        </View>

        {!isCollapsed && (
          <Animated.View
            entering={
              reducedMotion
                ? undefined
                : FadeIn.duration(tokens.motion.durationMs.fast)
            }
            exiting={
              reducedMotion
                ? undefined
                : FadeOut.duration(tokens.motion.durationMs.fast)
            }
          >
            {/* Column labels */}
            <View
              style={[
                styles.colHeaderRow,
                { borderTopColor: tokens.color.border.hairline },
              ]}
            >
              <Text style={[styles.colHeader, styles.colSet, { color: tokens.color.text.muted }]}>
                SET
              </Text>
              <Text style={[styles.colHeader, styles.colPrev, { color: tokens.color.text.muted }]}>
                PREV
              </Text>
              <Text style={[styles.colHeader, styles.colInput, { color: tokens.color.text.muted }]}>
                {unit.toUpperCase()}
              </Text>
              <Text style={[styles.colHeader, styles.colInput, { color: tokens.color.text.muted }]}>
                REPS
              </Text>
              <Text style={[styles.colHeader, styles.colCheck, { color: tokens.color.text.muted }]}>
                LOG
              </Text>
            </View>

            {/* Fixed single-line SetRows in opaque rigid SwipeRow */}
            {ex.sets.map((setRow, sIdx) => {
              if (setRow.setType !== 'warmup') workingCounter += 1;
              const badge = getSetBadgeLabel(setRow, workingCounter);
              const isRowFocused =
                draft?.exerciseIndex === exIdx && draft?.setIndex === sIdx;
              const isWeightFocused = isRowFocused && draft?.field === 'weight';
              const isRepsFocused = isRowFocused && draft?.field === 'reps';

              const prevSet =
                setRow.setType === 'warmup'
                  ? null
                  : prevSets[Math.max(0, workingCounter - 1)] ?? null;
              const prevBase = formatPrevSet(prevSet, Boolean(ex.bodyweight), unit);
              const prevText =
                prevSet && prevSet.rir !== null && prevSet.rir !== undefined && prevBase !== EMPTY_METRIC
                  ? `${prevBase} @${prevSet.rir}`
                  : prevBase;

              // Display live keypad draft when focused, else exact stored value
              const weightValueText = isRowFocused
                ? draft?.weightText || (ex.bodyweight ? 'BW' : EMPTY_METRIC)
                : setRow.weightKg !== null && setRow.weightKg > 0
                  ? formatLoadNumber(setRow.weightKg, unit)
                  : ex.bodyweight
                    ? 'BW'
                    : EMPTY_METRIC;

              const repsValueText = isRowFocused
                ? draft?.repsText || EMPTY_METRIC
                : setRow.reps > 0
                  ? String(setRow.reps)
                  : EMPTY_METRIC;

              const valueColor = setRow.isCompleted || isRowFocused
                ? tokens.color.text.primary
                : tokens.color.text.dimmed;

              return (
                <SwipeRow
                  key={setRow.id}
                  onSwipeRightLog={() => {
                    void toggleSetCompleted(exIdx, sIdx);
                  }}
                  onSwipeLeftDelete={() => {
                    if (isRowFocused) closeKeypad();
                    void deleteSet(exIdx, sIdx);
                  }}
                >
                  <View
                    style={[
                      styles.setRow,
                      {
                        backgroundColor: isRowFocused
                          ? tokens.color.bg.surface2
                          : tokens.color.bg.card,
                        borderTopColor: tokens.color.border.hairline,
                      },
                    ]}
                  >
                    {/* Set type / number badge */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Set ${sIdx + 1} options`}
                      onPress={() => {
                        haptics.lightTick();
                        closeKeypad();
                        setSetOptionsTarget({ exerciseIndex: exIdx, setIndex: sIdx });
                      }}
                      style={[
                        styles.setBadgeBtn,
                        styles.colSet,
                        {
                          backgroundColor:
                            setRow.setType === 'warmup'
                              ? tokens.color.bg.well
                              : setRow.setType === 'drop' || setRow.setType === 'failure'
                                ? tokens.color.accent.emberSoft
                                : tokens.color.bg.well,
                          borderColor: tokens.color.border.hairline,
                          borderRadius: tokens.radius.xs,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.monoCell,
                          {
                            color:
                              setRow.setType === 'warmup'
                                ? tokens.color.text.muted
                                : setRow.setType === 'drop' || setRow.setType === 'failure'
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {badge}
                      </Text>
                    </Pressable>

                    {/* High-contrast Prev reference */}
                    <View style={styles.colPrev}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.prevText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {prevText}
                      </Text>
                    </View>

                    {/* Weight well */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit weight for set ${sIdx + 1}`}
                      onPress={() => {
                        haptics.lightTick();
                        openKeypad({
                          exerciseIndex: exIdx,
                          setIndex: sIdx,
                          field: 'weight',
                          weightKg: setRow.weightKg,
                          reps: setRow.reps,
                          rir: setRow.rir ?? null,
                          isBodyweight: Boolean(ex.bodyweight),
                          unit,
                        });
                      }}
                      style={[
                        styles.inputWell,
                        styles.colInput,
                        {
                          backgroundColor: tokens.color.bg.well,
                          borderColor: isWeightFocused
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.xs,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.monoValue,
                          {
                            color: valueColor,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {weightValueText}
                      </Text>
                    </Pressable>

                    {/* Reps well */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit reps for set ${sIdx + 1}`}
                      onPress={() => {
                        haptics.lightTick();
                        openKeypad({
                          exerciseIndex: exIdx,
                          setIndex: sIdx,
                          field: 'reps',
                          weightKg: setRow.weightKg,
                          reps: setRow.reps,
                          rir: setRow.rir ?? null,
                          isBodyweight: Boolean(ex.bodyweight),
                          unit,
                        });
                      }}
                      style={[
                        styles.inputWell,
                        styles.colInput,
                        {
                          backgroundColor: tokens.color.bg.well,
                          borderColor: isRepsFocused
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.xs,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.monoValue,
                          {
                            color: valueColor,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {repsValueText}
                      </Text>
                    </Pressable>

                    {/* Neutral unlogged check circle -> ember orange ONLY when logged */}
                    <View style={styles.colCheck}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: setRow.isCompleted }}
                        accessibilityLabel={
                          setRow.isCompleted
                            ? `Unmark set ${sIdx + 1}`
                            : `Log set ${sIdx + 1}`
                        }
                        hitSlop={6}
                        onPress={() => {
                          const canQuickLog =
                            setRow.isCompleted ||
                            ((ex.bodyweight || (setRow.weightKg !== null && setRow.weightKg > 0)) &&
                              setRow.reps > 0);
                          if (!canQuickLog) {
                            openKeypad({
                              exerciseIndex: exIdx,
                              setIndex: sIdx,
                              field: 'weight',
                              weightKg: setRow.weightKg,
                              reps: setRow.reps,
                              rir: setRow.rir ?? null,
                              isBodyweight: Boolean(ex.bodyweight),
                              unit,
                            });
                            return;
                          }
                          haptics.logSet();
                          void toggleSetCompleted(exIdx, sIdx);
                        }}
                        style={[
                          styles.checkCircle,
                          {
                            backgroundColor: setRow.isCompleted
                              ? tokens.color.control.logSetBg
                              : tokens.color.bg.well,
                            borderColor: setRow.isCompleted
                              ? tokens.color.control.logSetBg
                              : tokens.color.border.strong,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.checkMark,
                            {
                              color: setRow.isCompleted
                                ? tokens.color.control.logSetInk
                                : tokens.color.text.muted,
                            },
                          ]}
                        >
                          ✓
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                </SwipeRow>
              );
            })}

            {/* Add set footer inside exercise card */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add set to ${ex.name}`}
              onPress={() => {
                haptics.lightTick();
                void addSetToExercise(exIdx);
              }}
              style={[
                styles.addSetRow,
                { borderTopColor: tokens.color.border.hairline },
              ]}
            >
              <Text style={[styles.addSetText, { color: tokens.color.text.secondary }]}>
                + Add set
              </Text>
            </Pressable>
          </Animated.View>
        )}
      </Animated.View>
    );
  };

  const targetExerciseForOptions =
    exerciseOptionsIndex !== null && activeSession
      ? activeSession.exercises[exerciseOptionsIndex] ?? null
      : null;

  const targetSetForOptions =
    setOptionsTarget && activeSession
      ? activeSession.exercises[setOptionsTarget.exerciseIndex]?.sets[
          setOptionsTarget.setIndex
        ] ?? null
      : null;

  const swapCandidates = useMemo(() => {
    if (swapPickerIndex === null || !activeSession) return [];
    const currentEx = activeSession.exercises[swapPickerIndex];
    const all = [...EXERCISE_CATALOG, ...(profile?.customExercises ?? [])];
    if (!currentEx) return all.slice(0, 20);
    const sameMuscle = all.filter(
      (c) => c.primaryMuscle === currentEx.primaryMuscle && c.id !== currentEx.exerciseId
    );
    return sameMuscle.length > 0 ? sameMuscle : all.slice(0, 20);
  }, [swapPickerIndex, activeSession, profile?.customExercises]);

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: tokens.color.bg.canvas }]}
    >
      <ScreenStateFrame
        status={
          status === 'loading'
            ? 'loading'
            : status === 'error'
              ? 'error'
              : !activeSession
                ? 'empty'
                : 'content'
        }
        errorMessage={errorMessage ?? undefined}
        emptyTitle="No active workout"
        emptySubtitle="Start a scheduled session from Train or Today to begin logging sets."
        emptyActionLabel="Back to Today"
        onEmptyAction={() => navigation.goBack()}
      >
        {activeSession && (
          <View style={styles.flexOne}>
            {/* Sticky Single-Line Tabular Header */}
            <View
              style={[
                styles.stickyHeader,
                {
                  backgroundColor: tokens.color.bg.canvas,
                  borderBottomColor: tokens.color.border.hairline,
                },
              ]}
            >
              <View style={styles.headerTopRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to Today"
                  hitSlop={8}
                  onPress={() => {
                    closeKeypad();
                    navigation.goBack();
                  }}
                  style={[
                    styles.backBtn,
                    {
                      backgroundColor: tokens.color.bg.card,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.backChevron, { color: tokens.color.text.primary }]}>
                    ‹
                  </Text>
                </Pressable>

                <View style={styles.sessionTitleCol}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.sessionTitle,
                      {
                        color: tokens.color.text.primary,
                        fontSize: tokens.typography.size.body,
                      },
                    ]}
                  >
                    {activeSession.name}
                  </Text>
                  <View style={styles.metricsLine}>
                    <LiveSessionClock compact />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={[
                        styles.headerMetricsText,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      · {headerMetrics.completedWorking}/{headerMetrics.totalWorking} · {headerMetrics.tonnageCompact}
                    </Text>
                  </View>
                </View>

                {/* Guarded Pause/Resume button (separate from tiny clock) + Finish */}
                <View style={styles.headerActions}>
                  <Button
                    label={activeSession.isPaused ? 'Resume' : 'Pause'}
                    tier="secondary"
                    compact
                    onPress={() => {
                      if (activeSession.isPaused) {
                        void resumeSession();
                      } else {
                        void pauseSession();
                      }
                    }}
                  />
                  <Button
                    label="Finish"
                    tier={draft ? 'secondary' : 'primary'}
                    compact
                    onPress={() => {
                      closeKeypad();
                      setFinishSheetVisible(true);
                    }}
                  />
                </View>
              </View>
            </View>

            {/* Undo deleted set toast */}
            {lastDeletedSet && (
              <View
                style={[
                  styles.undoBanner,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.strong,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.undoText, { color: tokens.color.text.secondary }]}
                >
                  Removed set from {lastDeletedSet.exerciseName}
                </Text>
                <View style={styles.undoActions}>
                  <Button
                    label="Undo"
                    tier="tertiary"
                    compact
                    onPress={() => void undoDeleteSet()}
                  />
                  <Button
                    label="✕"
                    tier="tertiary"
                    compact
                    onPress={clearUndoBanner}
                  />
                </View>
              </View>
            )}

            {/* FlashList v2 Virtualized Exercise Stream */}
            <View style={styles.flexOne}>
              <FlashList
                data={activeSession.exercises}
                keyExtractor={(item) => item.id}
                renderItem={renderExerciseCard}
                contentContainerStyle={styles.listContent}
                keyboardShouldPersistTaps="handled"
                ListFooterComponent={
                  <View style={styles.listFooter}>
                    <Button
                      label="+ Add exercise"
                      tier="secondary"
                      fullWidth
                      onPress={() => {
                        closeKeypad();
                        setAddExerciseSheetOpen(true);
                      }}
                    />
                  </View>
                }
              />
            </View>

            {/* Anchored Compact Rest Timer Pill + Custom Lifting Keypad */}
            <View style={styles.bottomDock}>
              <LiveRestTimerPill />
              <CustomKeypad
                draft={draft}
                unit={unit}
                stepValue={stepValue}
                isSetAlreadyLogged={Boolean(focusedSetRow?.isCompleted)}
                onDigit={pressDigit}
                onBackspace={pressBackspace}
                onStep={(dir) => pressStep(dir, stepValue)}
                onSwitchField={switchField}
                onSelectRir={selectRir}
                onLogSet={() => void handleKeypadLogSet()}
                onDismiss={closeKeypad}
              />
            </View>

            {/* Set Options Sheet */}
            <SheetScaffold
              visible={Boolean(setOptionsTarget && targetSetForOptions)}
              title="Set options"
              subtitle={
                setOptionsTarget
                  ? `Set ${setOptionsTarget.setIndex + 1}`
                  : undefined
              }
              onClose={() => setSetOptionsTarget(null)}
              footer={
                setOptionsTarget && (
                  <View style={styles.sheetFooterStack}>
                    <Button
                      label="Duplicate set"
                      tier="secondary"
                      fullWidth
                      onPress={() => {
                        void duplicateSet(
                          setOptionsTarget.exerciseIndex,
                          setOptionsTarget.setIndex
                        );
                        setSetOptionsTarget(null);
                      }}
                    />
                    <Button
                      label="Delete set"
                      tier="destructive"
                      fullWidth
                      onPress={() => {
                        void deleteSet(
                          setOptionsTarget.exerciseIndex,
                          setOptionsTarget.setIndex
                        );
                        setSetOptionsTarget(null);
                      }}
                    />
                  </View>
                )
              }
            >
              {setOptionsTarget && targetSetForOptions && (
                <View style={styles.optionList}>
                  {SET_TYPE_OPTIONS.map((opt) => {
                    const selected = targetSetForOptions.setType === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          haptics.lightTick();
                          void updateSetType(
                            setOptionsTarget.exerciseIndex,
                            setOptionsTarget.setIndex,
                            opt.value
                          );
                          setSetOptionsTarget(null);
                        }}
                        style={[
                          styles.optionRow,
                          {
                            backgroundColor: selected
                              ? tokens.color.control.selectedBg
                              : tokens.color.bg.well,
                            borderColor: selected
                              ? tokens.color.control.selectedBorder
                              : tokens.color.border.hairline,
                            borderRadius: tokens.radius.md,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.optionBadge,
                            {
                              backgroundColor: tokens.color.bg.card,
                              borderColor: tokens.color.border.hairline,
                              borderRadius: tokens.radius.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.monoCell,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.mono,
                              },
                            ]}
                          >
                            {opt.badge}
                          </Text>
                        </View>
                        <View style={styles.optionTextCol}>
                          <Text
                            style={[
                              styles.optionTitle,
                              { color: tokens.color.text.primary },
                            ]}
                          >
                            {opt.label}
                          </Text>
                          <Text
                            style={[
                              styles.optionHint,
                              { color: tokens.color.text.secondary },
                            ]}
                          >
                            {opt.hint}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </SheetScaffold>

            {/* Exercise Options Sheet */}
            <SheetScaffold
              visible={Boolean(exerciseOptionsIndex !== null && targetExerciseForOptions)}
              title={targetExerciseForOptions?.name ?? 'Exercise options'}
              subtitle={
                targetExerciseForOptions?.cue ?? 'Adjust sets, warm-ups, or pairing'
              }
              onClose={() => setExerciseOptionsIndex(null)}
            >
              {exerciseOptionsIndex !== null && targetExerciseForOptions && (
                <View style={styles.optionList}>
                  <Button
                    label="Insert 3-step warm-up ramp (50% · 70% · 90%)"
                    tier="secondary"
                    fullWidth
                    onPress={() => {
                      const workingWeight =
                        targetExerciseForOptions.sets.find(
                          (s) => s.setType !== 'warmup' && (s.weightKg ?? 0) > 0
                        )?.weightKg ?? 40;
                      void insertWarmupRamp(exerciseOptionsIndex, workingWeight);
                      setExerciseOptionsIndex(null);
                    }}
                  />
                  <Button
                    label="Swap lift"
                    tier="secondary"
                    fullWidth
                    onPress={() => {
                      const idx = exerciseOptionsIndex;
                      setExerciseOptionsIndex(null);
                      setSwapPickerIndex(idx);
                    }}
                  />
                  <Button
                    label="Log all filled sets"
                    tier="secondary"
                    fullWidth
                    onPress={() => {
                      void logAllExerciseSets(exerciseOptionsIndex);
                      setExerciseOptionsIndex(null);
                    }}
                  />
                  <Button
                    label={
                      targetExerciseForOptions.supersetGroupId
                        ? 'Unpair superset'
                        : 'Pair superset with next exercise'
                    }
                    tier="secondary"
                    fullWidth
                    disabled={
                      !targetExerciseForOptions.supersetGroupId &&
                      exerciseOptionsIndex >= activeSession.exercises.length - 1
                    }
                    onPress={() => {
                      void togglePairSuperset(exerciseOptionsIndex);
                      setExerciseOptionsIndex(null);
                    }}
                  />
                  <Button
                    label="+ Add set"
                    tier="secondary"
                    fullWidth
                    onPress={() => {
                      void addSetToExercise(exerciseOptionsIndex);
                      setExerciseOptionsIndex(null);
                    }}
                  />
                </View>
              )}
            </SheetScaffold>

            {/* Swap Exercise Picker Sheet */}
            <SheetScaffold
              visible={swapPickerIndex !== null}
              title="Swap lift"
              subtitle="Same primary muscle group"
              onClose={() => setSwapPickerIndex(null)}
            >
              <View style={styles.optionList}>
                {swapCandidates.map((cand) => (
                  <Pressable
                    key={cand.id}
                    accessibilityRole="button"
                    onPress={() => {
                      haptics.lightTick();
                      if (swapPickerIndex !== null) {
                        void swapExercise(swapPickerIndex, cand.id);
                      }
                      setSwapPickerIndex(null);
                    }}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderColor: tokens.color.border.hairline,
                        borderRadius: tokens.radius.md,
                      },
                    ]}
                  >
                    <View style={styles.optionTextCol}>
                      <Text
                        numberOfLines={2}
                        style={[styles.optionTitle, { color: tokens.color.text.primary }]}
                      >
                        {cand.name}
                      </Text>
                      <Text
                        style={[styles.optionHint, { color: tokens.color.text.secondary }]}
                      >
                        {cand.equipment} · {cand.reps} reps
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            </SheetScaffold>

            {/* Add Exercise Picker Sheet */}
            <SheetScaffold
              visible={addExerciseSheetOpen}
              title="Add exercise"
              subtitle="Tap any movement to append to this session"
              onClose={() => setAddExerciseSheetOpen(false)}
            >
              <View style={styles.optionList}>
                {EXERCISE_CATALOG.slice(0, 24).map((ex) => {
                  const resolved = getExerciseById(ex.id, profile?.customExercises ?? []) ?? ex;
                  return (
                    <Pressable
                      key={resolved.id}
                      accessibilityRole="button"
                      onPress={() => {
                        haptics.lightTick();
                        void addExerciseToSession(resolved.id);
                        setAddExerciseSheetOpen(false);
                      }}
                      style={[
                        styles.optionRow,
                        {
                          backgroundColor: tokens.color.bg.well,
                          borderColor: tokens.color.border.hairline,
                          borderRadius: tokens.radius.md,
                        },
                      ]}
                    >
                      <View style={styles.optionTextCol}>
                        <Text
                          numberOfLines={2}
                          style={[styles.optionTitle, { color: tokens.color.text.primary }]}
                        >
                          {resolved.name}
                        </Text>
                        <Text
                          style={[styles.optionHint, { color: tokens.color.text.secondary }]}
                        >
                          {resolved.primaryMuscle} · {resolved.equipment}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </SheetScaffold>

            {/* Persistent Finish Workout -> Session Complete Sheet */}
            <FinishWorkoutChainSheet
              visible={finishSheetVisible}
              onCancel={() => setFinishSheetVisible(false)}
              onCompleteDismiss={() => {
                setFinishSheetVisible(false);
                navigation.goBack();
              }}
              onDiscardComplete={() => {
                setFinishSheetVisible(false);
                navigation.goBack();
              }}
            />
          </View>
        )}
      </ScreenStateFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  stickyHeader: {
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    fontSize: 24,
    lineHeight: 26,
    fontWeight: '600',
  },
  sessionTitleCol: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  sessionTitle: {
    fontWeight: '700',
  },
  metricsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerMetricsText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  undoBanner: {
    marginHorizontal: 12,
    marginTop: 8,
    paddingStart: 12,
    paddingEnd: 4,
    paddingVertical: 4,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  undoText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  undoActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listContent: {
    padding: 12,
    paddingBottom: 24,
  },
  exerciseCard: {
    borderWidth: 1,
    marginBottom: 12,
    overflow: 'hidden',
  },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 14,
    gap: 10,
  },
  exerciseTitlePress: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  exerciseName: {
    fontWeight: '700',
    lineHeight: 22,
  },
  exerciseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exerciseMeta: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressionBadge: {
    minWidth: 66,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    alignItems: 'center',
  },
  progressionText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  menuBtn: {
    width: 36,
    height: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDots: {
    fontSize: 18,
    fontWeight: '700',
  },
  colHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    gap: 8,
  },
  colHeader: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  colSet: {
    width: 36,
  },
  colPrev: {
    flex: 1.2,
    minWidth: 68,
  },
  colInput: {
    flex: 1,
    minWidth: 64,
  },
  colCheck: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 54,
    borderTopWidth: 1,
    gap: 8,
  },
  setBadgeBtn: {
    height: 38,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monoCell: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  prevText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  inputWell: {
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  monoValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  checkCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontSize: 16,
    fontWeight: '700',
  },
  addSetRow: {
    minHeight: 46,
    borderTopWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSetText: {
    fontSize: 14,
    fontWeight: '600',
  },
  listFooter: {
    paddingTop: 4,
    paddingBottom: 24,
  },
  bottomDock: {
    width: '100%',
  },
  sheetFooterStack: {
    gap: 8,
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    minHeight: 54,
    gap: 12,
  },
  optionBadge: {
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextCol: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  optionHint: {
    fontSize: 12,
    lineHeight: 16,
  },
});
