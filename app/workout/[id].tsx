import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  initialWindowMetrics,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { computeWorkoutVolumeKg } from '../../src/domain/analytics';
import {
  EXERCISE_CATALOG,
  getExerciseById,
} from '../../src/domain/exercises/catalog';
import {
  EMPTY_METRIC,
  formatLoadNumber,
  formatMuscleLabel,
  formatPrevSet,
  formatVolume,
  kgToUnit,
  unitToKg,
} from '../../src/domain/formatters';
import { getSystemicReadiness } from '../../src/domain/fatigue';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import type { SetType, WorkoutExercise, WorkoutSet } from '../../src/domain/types';
import { getPreviousExerciseSets } from '../../src/domain/workout';
import {
  isExerciseCompleted,
} from '../../src/domain/workout/loggerTransitions';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveRestTimerPill } from '../../src/ui/clocks/LiveRestTimerPill';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import {
  CheckIcon,
  ChevronLeftIcon,
  HistoryIcon,
  MoreIcon,
} from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';
import { FinishWorkoutChainSheet } from '../../src/ui/workout/FinishWorkoutChainSheet';
import { QuickLiftHistorySheet } from '../../src/ui/workout/QuickLiftHistorySheet';
import { ReadinessDialSheet } from '../../src/ui/workout/ReadinessDialSheet';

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

const HIT_SLOP_48 = { top: 8, bottom: 8, left: 8, right: 8 } as const;

function getSetBadgeLabel(setRow: WorkoutSet, workingIndex: number): string {
  if (setRow.setType === 'warmup') return 'W';
  if (setRow.setType === 'drop') return 'D';
  if (setRow.setType === 'failure') return 'F';
  return String(workingIndex);
}

function getInitialLoggerCollapsedMap(exercises: readonly WorkoutExercise[]): Record<string, boolean> {
  const firstIncomplete = exercises.findIndex((exercise) => !isExerciseCompleted(exercise));
  return Object.fromEntries(
    exercises.map((exercise, index) => [
      exercise.id,
      isExerciseCompleted(exercise) || (firstIncomplete >= 0 && index !== firstIncomplete),
    ])
  );
}

function InlineSetInput({
  value,
  placeholder,
  keyboardType,
  style,
  onCommit,
}: {
  readonly value: string;
  readonly placeholder: string;
  readonly keyboardType: 'decimal-pad' | 'number-pad';
  readonly style: TextStyle;
  readonly onCommit: (value: string) => void;
}): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const editingRef = useRef(false);

  useEffect(() => {
    if (!editingRef.current) setDraft(value);
  }, [value]);

  return (
    <TextInput
      accessibilityRole="text"
      keyboardType={keyboardType}
      returnKeyType="done"
      selectTextOnFocus
      maxLength={7}
      value={editing ? draft : value}
      placeholder={placeholder}
      onFocus={() => {
        editingRef.current = true;
        setEditing(true);
        setDraft(value === EMPTY_METRIC ? '' : value);
        haptics.keyTap();
      }}
      onChangeText={setDraft}
      onEndEditing={(event) => {
        editingRef.current = false;
        setEditing(false);
        onCommit(event.nativeEvent.text);
      }}
      style={style}
    />
  );
}

/**
 * Active Workout Logger (`app/workout/[id].tsx` — `DESIGN_SYSTEM_2026.md` §6):
 * - Synchronous safe-area top inset (`insets.top || initialWindowMetrics?.insets.top || 0`)
 *   prevents 1-frame Android status-bar flash on mount.
 * - Uncluttered `60 dp` header + `2 dp` Ember progress hairline: Back `<` (`48×48`),
 *   two-line title + mono stats (`>= 13 sp`, wraps cleanly at 200% scale), icon-only Pause/Play
 *   (`44×40`, `48 dp` hitSlop), explicit text `Finish` (`bg.surface2`, NEVER Ember).
 * - Borderless ledger directly on `bg.canvas` (`24 dp` gaps + top `0.75 dp` hairline),
 *   fixed 6-column grid (`SET 32 | PREV 78 | KG flex | REPS flex | RIR 38 | DONE 48`),
 *   `2.5 dp` vertical Ember Datum Rail on focused row, recessed single active cell with `2 dp`
 *   bottom Ember laser rule, direct inline number entry, and swipe-to-delete set rows.
 */
export function WorkoutLoggerScreen({ navigation }: Props): React.JSX.Element {
  const tokens = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const listRef = useRef<FlashListRef<WorkoutExercise>>(null);

  // Synchronous top safe-area inset avoids 1-frame status-bar paint flash on Android
  const topInset = insets.top || initialWindowMetrics?.insets.top || 0;

  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const lastDeletedSet = useActiveSessionStore((s) => s.lastDeletedSet);
  const exerciseStickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);

  const applyExercisePrescription = useActiveSessionStore((s) => s.applyExercisePrescription);
  const updateSetValues = useActiveSessionStore((s) => s.updateSetValues);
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
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const readinessMode = useReadinessStore((s) => s.mode);
  const targetRir = useReadinessStore((s) => s.targetRir);
  const setReadinessMode = useReadinessStore((s) => s.setMode);

  const systemicReadiness = useMemo(
    () =>
      getSystemicReadiness(
        profile?.workouts ?? [],
        Date.now(),
        volumeLandmarkPreset,
        profile?.customExercises ?? []
      ),
    [profile?.workouts, profile?.customExercises, volumeLandmarkPreset]
  );

  const [finishSheetVisible, setFinishSheetVisible] = useState(false);
  const [readinessSheetVisible, setReadinessSheetVisible] = useState(false);
  const [coachCollapsedMap, setCoachCollapsedMap] = useState<Record<string, boolean>>({});
  const [setOptionsTarget, setSetOptionsTarget] = useState<{
    exerciseIndex: number;
    setIndex: number;
  } | null>(null);
  const [exerciseOptionsIndex, setExerciseOptionsIndex] = useState<number | null>(null);
  const [historyPeekExercise, setHistoryPeekExercise] = useState<WorkoutExercise | null>(null);
  const [swapPickerIndex, setSwapPickerIndex] = useState<number | null>(null);
  const [addExerciseSheetOpen, setAddExerciseSheetOpen] = useState(false);

  // Completed (`Done`) exercises initialize collapsed on reopen
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>(() =>
    activeSession ? getInitialLoggerCollapsedMap(activeSession.exercises) : {}
  );
  const initializedSessionIdRef = useRef<string | null>(activeSession?.id ?? null);

  useEffect(() => {
    if (!activeSession) return;
    if (initializedSessionIdRef.current !== activeSession.id) {
      initializedSessionIdRef.current = activeSession.id;
      setCollapsedMap(getInitialLoggerCollapsedMap(activeSession.exercises));
      setCoachCollapsedMap({});
    }
  }, [activeSession]);

  // Header telemetry + progress ratio
  const headerMetrics = useMemo(() => {
    if (!activeSession) {
      return {
        completedWorking: 0,
        totalWorking: 0,
        tonnageCompact: formatVolume(0, unit),
        progressPct: 0,
      };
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
      tonnageCompact: formatVolume(volKg, unit),
      progressPct:
        totalWorking > 0 ? Math.min(100, Math.round((completedWorking / totalWorking) * 100)) : 0,
    };
  }, [activeSession, unit]);

  const stepSetValue = async (
    exerciseIndex: number,
    setIndex: number,
    field: 'weight' | 'reps',
    direction: -1 | 1
  ): Promise<void> => {
    const setRow = activeSession?.exercises[exerciseIndex]?.sets[setIndex];
    if (!setRow) return;
    haptics.clockTick();
    if (field === 'reps') {
      await updateSetValues(exerciseIndex, setIndex, {
        reps: Math.max(0, setRow.reps + direction),
      });
      return;
    }
    const step = unit === 'lb' ? weightIncrementLb : weightIncrementKg;
    const currentDisplay = setRow.weightKg === null ? 0 : kgToUnit(setRow.weightKg, unit);
    const nextDisplay = Math.max(0, Math.round((currentDisplay + step * direction) * 100) / 100);
    await updateSetValues(exerciseIndex, setIndex, {
      weightKg: nextDisplay === 0 ? null : unitToKg(nextDisplay, unit),
    });
  };

  const commitSetValue = async (
    exerciseIndex: number,
    setIndex: number,
    field: 'weight' | 'reps',
    rawValue: string
  ): Promise<void> => {
    const raw = rawValue.trim();
    if (field === 'weight') {
      if (!raw) {
        await updateSetValues(exerciseIndex, setIndex, { weightKg: null });
        return;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        haptics.destructiveConfirm();
        return;
      }
      await updateSetValues(exerciseIndex, setIndex, {
        weightKg: value === 0 ? null : unitToKg(value, unit),
      });
      return;
    }

    if (!raw) {
      await updateSetValues(exerciseIndex, setIndex, { reps: 0 });
      return;
    }
    const reps = Number(raw);
    if (!Number.isInteger(reps) || reps < 0 || reps > 999) {
      haptics.destructiveConfirm();
      return;
    }
    await updateSetValues(exerciseIndex, setIndex, { reps });
  };

  const moveToExercise = (index: number): void => {
    if (!activeSession || index < 0 || index >= activeSession.exercises.length) return;
    const target = activeSession.exercises[index];
    if (!target) return;
    haptics.clockTick();
    setCollapsedMap(
      Object.fromEntries(activeSession.exercises.map((exercise, idx) => [exercise.id, idx !== index]))
    );
    try {
      listRef.current?.scrollToIndex({
        index,
        animated: !reducedMotion,
        viewPosition: 0.08,
      });
    } catch {
      // The target stays expanded if FlashList has not measured it yet.
    }
  };

  const cycleSetRir = async (exerciseIndex: number, setIndex: number): Promise<void> => {
    const setRow = activeSession?.exercises[exerciseIndex]?.sets[setIndex];
    if (!setRow) return;
    const options: readonly (number | null)[] = [null, 0, 1, 2, 3];
    const currentIndex = options.findIndex((value) => value === (setRow.rir ?? null));
    const next = options[(currentIndex + 1) % options.length] ?? null;
    haptics.lightTick();
    await updateSetValues(exerciseIndex, setIndex, { rir: next });
  };

  const renderExerciseSection = ({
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
    const prescription = evaluateExerciseProgression({
      exercise: ex,
      workouts: profile?.workouts ?? [],
      customExercises: profile?.customExercises ?? [],
      availablePlatesKg,
      unit,
      targetRir,
    });
    const progressionDue =
      prescription.status === 'progress_load' || prescription.status === 'progress_reps';
    const hasApplyableTarget = ex.sets.some(
      (s) => !s.isCompleted && s.setType !== 'warmup'
    );

    const workingSets = ex.sets.filter((s) => s.setType !== 'warmup');
    const completedWorkingCount = workingSets.filter((s) => s.isCompleted).length;
    const allDone = isExerciseCompleted(ex);
    const isCollapsed = Boolean(collapsedMap[ex.id]);
    const hasPR = workingSets.some((s) => s.isCompleted && s.isPR);

    const stickyNote = exerciseStickyNotes[ex.exerciseId] ?? '';

    const targetLabel = isCollapsed
      ? `${completedWorkingCount}/${workingSets.length}${allDone ? ' ✓' : ''}`
      : allDone
        ? 'Done'
        : ex.targetReps ?? `${workingSets.length}×`;

    const catalogEntry = getExerciseById(ex.exerciseId, profile?.customExercises ?? []);
    const resolvedMuscle = ex.primaryMuscle ?? catalogEntry?.primaryMuscle;
    const muscleTag = resolvedMuscle ? formatMuscleLabel(resolvedMuscle).toUpperCase() : 'FULL BODY';

    let workingCounter = 0;
    const exerciseSwipeGesture = Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (event.translationX <= -56) {
          scheduleOnRN(moveToExercise, exIdx + 1);
        } else if (event.translationX >= 56) {
          scheduleOnRN(moveToExercise, exIdx - 1);
        }
      });

    return (
      <Animated.View
        layout={
          reducedMotion
            ? undefined
            : LinearTransition.duration(tokens.motion.durationMs.collapse)
        }
        style={[
          styles.forgedDeck,
          {
            backgroundColor: tokens.color.bg.surface1,
            borderRadius: tokens.radius.card,
            borderColor: tokens.color.border.hairline,
          },
          isCollapsed && styles.forgedDeckCollapsed,
        ]}
      >
        {/* Superset 3dp Copper-Ember Side Bracket */}
        {Boolean(ex.supersetGroupId) && (
          <View
            style={[
              styles.supersetBracket,
              { backgroundColor: tokens.color.accent.ember },
            ]}
          />
        )}

        {!isCollapsed && (
          <View style={styles.exerciseMetaRow}>
            <Text
              style={[
                styles.exerciseMetaText,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {`E${exIdx + 1} / ${activeSession?.exercises.length ?? 1} · ${muscleTag}`}
            </Text>
            <View style={styles.exerciseMetaActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Lift history and notes for ${ex.name}`}
                onPress={() => {
                  haptics.lightTick();
                  setHistoryPeekExercise(ex);
                }}
                style={styles.headerIconBtn}
              >
                <HistoryIcon
                  size={17}
                  color={stickyNote ? tokens.color.accent.ember : tokens.color.text.secondary}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Exercise options for ${ex.name}`}
                onPress={() => setExerciseOptionsIndex(exIdx)}
                style={styles.headerIconBtn}
              >
                <MoreIcon size={18} color={tokens.color.text.secondary} />
              </Pressable>
            </View>
          </View>
        )}

        {/* Exercise deck header */}
        <View style={[styles.exerciseHeader, isCollapsed && styles.exerciseHeaderCollapsed]}>
          <GestureDetector gesture={exerciseSwipeGesture}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isCollapsed
                ? `Expand ${ex.name}`
                : `Open lift history for ${ex.name}`
            }
            onPress={() => {
              haptics.lightTick();
              if (isCollapsed) {
                setCollapsedMap(
                  Object.fromEntries(
                    (activeSession?.exercises ?? []).map((item, index) => [
                      item.id,
                      index !== exIdx,
                    ])
                  )
                );
              } else {
                setHistoryPeekExercise(ex);
              }
            }}
            style={styles.exerciseTitlePress}
          >
            {Boolean(ex.supersetGroupId) && !isCollapsed && (
              <Text
                style={[
                  styles.supersetTag,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                SUPERSET
              </Text>
            )}
            <View style={styles.titleLineRow}>
              {isCollapsed && (
                <View
                  style={[
                    styles.exerciseIndexBadge,
                    { backgroundColor: tokens.color.bg.surface2 },
                  ]}
                >
                  <Text
                    style={[
                      styles.exerciseIndexText,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {`E${exIdx + 1}`}
                  </Text>
                </View>
              )}
              <Text
                numberOfLines={2}
                style={[
                  styles.exerciseName,
                  {
                    color: allDone && isCollapsed
                      ? tokens.color.text.secondary
                      : tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                    fontSize: isCollapsed ? 16.5 : tokens.typography.size.exercise,
                    lineHeight: isCollapsed ? 21 : tokens.typography.lineHeight.exercise,
                  },
                ]}
              >
                {ex.name}
              </Text>
              {hasPR && isCollapsed && (
                <View
                  style={[
                    styles.prMicroBadge,
                    { backgroundColor: tokens.color.accent.emberTint },
                  ]}
                >
                  <Text
                    style={[
                      styles.prMicroText,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    PR
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
          </GestureDetector>

          <View style={styles.exerciseHeaderRight}>
            {isCollapsed && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Expand ${ex.name}; ${targetLabel}`}
                onPress={() => {
                  haptics.lightTick();
                  setCollapsedMap((prev) => ({ ...prev, [ex.id]: false }));
                }}
                style={styles.targetToggleBtn}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.targetMono,
                    {
                      color: allDone
                        ? tokens.color.accent.ember
                        : tokens.color.text.muted,
                      fontFamily: allDone
                        ? tokens.typography.family.monoBold
                        : tokens.typography.family.mono,
                      fontWeight: allDone
                        ? tokens.typography.weight.bold
                        : tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {targetLabel}
                </Text>
              </Pressable>
            )}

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
            {!coachCollapsedMap[ex.id] && (
              <View
                style={[
                  styles.coachCard,
                  {
                    backgroundColor: tokens.color.accent.coachTint,
                    borderColor: tokens.color.accent.emberBorder,
                    borderRadius: 14,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.coachText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {prescription.status === 'baseline'
                    ? `Log a working set to establish a baseline. Aim for ${prescription.targetReps} reps at @${targetRir}.`
                    : prescription.status === 'progress_load'
                      ? `Hit ${prescription.targetReps} reps across all sets at ${prescription.targetKg === null ? 'bodyweight' : formatLoadNumber(prescription.targetKg, unit)}. Hold @${targetRir}, add ${prescription.deltaLabel} next week if clean.`
                      : prescription.status === 'progress_reps'
                        ? `Build to ${prescription.targetReps} reps at the current load. Hold @${targetRir}; increase load after all sets reach the target.`
                        : prescription.status === 'deload'
                          ? prescription.reason
                          : `Repeat ${prescription.targetReps} reps at the current load. Hold @${targetRir} until the reps stabilize.`}
                </Text>
                {stickyNote.trim().length > 0 && (
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.stickyNoteText,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {`CUE · ${stickyNote}`}
                  </Text>
                )}
                <Button
                  label="Use these sets"
                  tier="primary"
                  fullWidth
                  compact
                  confirmHaptics
                  style={styles.coachApplyButton}
                  disabled={!hasApplyableTarget}
                  onPress={() => {
                    void applyExercisePrescription(exIdx, {
                      weightKg: prescription.targetKg,
                      reps: prescription.targetReps,
                      rir: targetRir,
                    });
                    setCoachCollapsedMap((previous) => ({
                      ...previous,
                      [ex.id]: true,
                    }));
                  }}
                />
              </View>
            )}

            {/* Fixed-width ledger headings preserve the 360 dp stepper budget. */}
            <View style={styles.colHeaderRow}>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colSet,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                SET
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colPrevHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                PREV
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.weightHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {unit.toUpperCase()}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.repsHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                REPS
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colRir,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                RIR
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colDoneHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                LOG
              </Text>
            </View>

            {/* Set Rows */}
            {ex.sets.map((setRow, sIdx) => {
              if (setRow.setType !== 'warmup') workingCounter += 1;
              const badge = getSetBadgeLabel(setRow, workingCounter);

              const prevSet =
                setRow.setType === 'warmup'
                  ? null
                  : prevSets[Math.max(0, workingCounter - 1)] ?? null;
              const prevBase = formatPrevSet(prevSet, Boolean(ex.bodyweight), unit);
              const hasPrevData = prevBase !== EMPTY_METRIC && Boolean(prevSet);

              const weightValueText =
                setRow.weightKg !== null && setRow.weightKg > 0
                  ? formatLoadNumber(setRow.weightKg, unit)
                  : ex.bodyweight
                    ? 'BW'
                    : '';
              const repsValueText = setRow.reps > 0 ? String(setRow.reps) : '';
              const activeRir = setRow.rir;
              const rirText =
                activeRir !== null && activeRir !== undefined
                  ? `@${activeRir}`
                  : EMPTY_METRIC;

              const rowBgColor = tokens.color.bg.well;
              const activeWeightKg = setRow.weightKg;
              const weightDeltaKg =
                !ex.bodyweight &&
                prevSet?.weightKg != null &&
                activeWeightKg != null &&
                activeWeightKg - prevSet.weightKg >= 0.05
                  ? activeWeightKg - prevSet.weightKg
                  : null;

              const isSpecialSetType = setRow.setType !== 'working';
              const isIntensityType = setRow.setType === 'drop' || setRow.setType === 'failure';

              return (
                <SwipeRow
                  key={setRow.id}
                  foregroundColor={rowBgColor}
                  onSwipeRightLog={() => {
                    haptics.confirm();
                    void toggleSetCompleted(exIdx, sIdx);
                  }}
                  onSwipeLeftDelete={() => {
                    haptics.destructiveConfirm();
                    void deleteSet(exIdx, sIdx);
                  }}
                >
                  <View
                    style={[
                      styles.setRowOuter,
                      {
                        backgroundColor: rowBgColor,
                        borderColor: tokens.color.border.hairline,
                      },
                    ]}
                  >
                    <View style={styles.setRowInner}>
                      {/* SET type badge */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Set ${badge} type options`}
                        hitSlop={HIT_SLOP_48}
                        onPress={() => {
                          haptics.lightTick();
                          setSetOptionsTarget({ exerciseIndex: exIdx, setIndex: sIdx });
                        }}
                        style={styles.colSet}
                      >
                        <View
                          style={[
                            styles.setTypeBadgeBox,
                            isSpecialSetType && {
                              backgroundColor: isIntensityType
                                ? tokens.color.accent.emberTint
                                : tokens.color.bg.well,
                              borderRadius: tokens.radius.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.setIndexText,
                              {
                                color: isIntensityType
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.muted,
                                fontFamily: isSpecialSetType
                                  ? tokens.typography.family.monoBold
                                  : tokens.typography.family.mono,
                                fontWeight: isSpecialSetType
                                  ? tokens.typography.weight.bold
                                  : tokens.typography.weight.regular,
                              },
                            ]}
                          >
                            {badge}
                          </Text>
                        </View>
                      </Pressable>

                      {/* PREV (44 dp) */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          hasPrevData
                            ? `Copy previous set ${prevBase}`
                            : 'No previous set'
                        }
                        disabled={!hasPrevData}
                        onPress={() => {
                          if (!prevSet) return;
                          haptics.clockTick();
                          void updateSetValues(exIdx, sIdx, {
                            weightKg: prevSet.weightKg,
                            reps: prevSet.reps,
                            rir: prevSet.rir ?? null,
                          });
                        }}
                        style={[styles.colPrev, styles.prevCell]}
                      >
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={[
                            styles.prevMono,
                            {
                              color: tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                              fontWeight: tokens.typography.weight.regular,
                            },
                          ]}
                        >
                          {prevBase}
                          {hasPrevData && progressionDue && !setRow.isCompleted && weightDeltaKg === null
                            ? ' ↑'
                            : ''}
                        </Text>
                        {weightDeltaKg !== null && (
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.prevDeltaMono,
                              {
                                color: tokens.color.accent.ember,
                                fontFamily: tokens.typography.family.monoBold,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {`+${formatLoadNumber(weightDeltaKg, unit)}↑`}
                          </Text>
                        )}
                      </Pressable>

                      {/* Unit-aware load stepper */}
                      <View
                        style={[
                          styles.weightStepper,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                            borderColor: tokens.color.border.hairline,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease load for set ${badge}`}
                          hitSlop={4}
                          onPress={() => void stepSetValue(exIdx, sIdx, 'weight', -1)}
                          style={styles.stepperButton}
                        >
                          <Text style={[styles.stepperSign, { color: tokens.color.text.secondary }]}>−</Text>
                        </Pressable>
                        {ex.bodyweight ? (
                          <Text style={[styles.stepperNumber, { color: tokens.color.text.secondary }]}>BW</Text>
                        ) : (
                          <InlineSetInput
                            value={weightValueText}
                            placeholder="—"
                            keyboardType="decimal-pad"
                            onCommit={(value) => void commitSetValue(exIdx, sIdx, 'weight', value)}
                            style={[
                              styles.stepperNumber,
                              {
                                color: setRow.isCompleted
                                  ? tokens.color.text.primary
                                  : tokens.color.text.dimmed,
                                fontFamily: tokens.typography.family.monoBold,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          />
                        )}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Increase load for set ${badge}`}
                          hitSlop={4}
                          onPress={() => void stepSetValue(exIdx, sIdx, 'weight', 1)}
                          style={styles.stepperButton}
                        >
                          <Text style={[styles.stepperSign, { color: tokens.color.text.secondary }]}>+</Text>
                        </Pressable>
                      </View>

                      {/* Repetition stepper */}
                      <View
                        style={[
                          styles.repsStepper,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                            borderColor: tokens.color.border.hairline,
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease reps for set ${badge}`}
                          hitSlop={4}
                          onPress={() => void stepSetValue(exIdx, sIdx, 'reps', -1)}
                          style={styles.repsStepperButton}
                        >
                          <Text style={[styles.stepperSign, { color: tokens.color.text.secondary }]}>−</Text>
                        </Pressable>
                        <InlineSetInput
                          value={repsValueText}
                          placeholder="—"
                          keyboardType="number-pad"
                          onCommit={(value) => void commitSetValue(exIdx, sIdx, 'reps', value)}
                          style={[
                            styles.stepperNumber,
                            {
                              color: setRow.isCompleted
                                ? tokens.color.text.primary
                                : tokens.color.text.dimmed,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Increase reps for set ${badge}`}
                          hitSlop={4}
                          onPress={() => void stepSetValue(exIdx, sIdx, 'reps', 1)}
                          style={styles.repsStepperButton}
                        >
                          <Text style={[styles.stepperSign, { color: tokens.color.text.secondary }]}>+</Text>
                        </Pressable>
                      </View>

                      {/* Tap-cycle RIR */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`RIR ${rirText}; tap to change`}
                        onPress={() => void cycleSetRir(exIdx, sIdx)}
                        style={[
                          styles.colRir,
                          styles.rirPill,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                            borderColor: tokens.color.border.hairline,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.rirCellText,
                            {
                              color:
                                activeRir !== null && activeRir !== undefined
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {rirText}
                        </Text>
                      </Pressable>

                      {/* LOG */}
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: setRow.isCompleted }}
                        accessibilityLabel={
                          setRow.isCompleted
                            ? `Unmark set ${badge}`
                            : `Log set ${badge}`
                        }
                        onPress={() => {
                          const canQuickLog =
                            setRow.isCompleted ||
                            ((ex.bodyweight ||
                              (setRow.weightKg !== null && setRow.weightKg > 0)) &&
                              setRow.reps > 0);
                          if (!canQuickLog) {
                            haptics.destructiveConfirm();
                            return;
                          }
                          haptics.confirm();
                          void toggleSetCompleted(exIdx, sIdx);
                        }}
                        style={[
                          styles.colDone,
                          {
                            backgroundColor: setRow.isCompleted
                              ? tokens.color.accent.ember
                              : tokens.color.bg.surface2,
                            borderColor: tokens.color.border.hairline,
                            borderRadius: 9,
                          },
                        ]}
                      >
                        <CheckIcon
                          size={15}
                          color={
                            setRow.isCompleted
                              ? tokens.color.accent.onEmber
                              : tokens.color.text.muted
                          }
                          strokeWidth={2.5}
                        />
                      </Pressable>
                    </View>
                  </View>
                </SwipeRow>
              );
            })}

            <View style={styles.exerciseFooter}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add set to ${ex.name}`}
                onPress={() => {
                  haptics.lightTick();
                  void addSetToExercise(exIdx);
                }}
                style={styles.addSetRow}
              >
                <Text
                  style={[
                    styles.addSetText,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  + ADD SET
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Swap ${ex.name}`}
                onPress={() => {
                  setSwapPickerIndex(exIdx);
                }}
                style={styles.addSetRow}
              >
                <Text
                  style={[
                    styles.addSetText,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  SWAP LIFT
                </Text>
              </Pressable>
            </View>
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
    <View
      style={[
        styles.screen,
        {
          backgroundColor: tokens.color.bg.canvas,
          paddingTop: topInset,
        },
      ]}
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
            {/* Live telemetry and session progress */}
            <View
              style={[
                styles.stickyHeader,
                { backgroundColor: tokens.color.bg.canvas },
              ]}
            >
              <View style={styles.headerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={() => {
                    haptics.lightTick();
                    navigation.goBack();
                  }}
                  style={[
                    styles.backBtn48,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <ChevronLeftIcon size={22} color={tokens.color.text.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    activeSession.isPaused ? 'Resume workout timer' : 'Pause workout timer'
                  }
                  onPress={() => {
                    if (activeSession.isPaused) void resumeSession();
                    else void pauseSession();
                  }}
                  style={[
                    styles.livePill,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <LiveSessionClock compact fontSize={11} />
                </Pressable>
                <View style={styles.headerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Training target ${readinessMode}; readiness ${systemicReadiness.percentage} percent ${systemicReadiness.status}`}
                    hitSlop={HIT_SLOP_48}
                    onPress={() => setReadinessSheetVisible(true)}
                    style={[
                      styles.pauseBtn,
                      {
                        backgroundColor: tokens.color.bg.surface1,
                        borderColor: tokens.color.border.hairline,
                        borderRadius: 16,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.readinessLabel,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {readinessMode.toUpperCase()}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Finish workout"
                    hitSlop={HIT_SLOP_48}
                    onPress={() => {
                      haptics.lightTick();
                      setFinishSheetVisible(true);
                    }}
                    style={[
                      styles.finishBtn,
                      {
                          backgroundColor: tokens.color.control.primaryBg,
                          borderColor: tokens.color.control.primaryBg,
                        borderRadius: 18,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.finishBtnText,
                        {
                          color: tokens.color.control.primaryInk,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      FINISH
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.sessionSummary}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sessionTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {activeSession.name}
                </Text>
                <View style={styles.metricsWrap}>
                  <Text
                    style={[
                      styles.headerMetricsMono,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {`${headerMetrics.completedWorking} / ${headerMetrics.totalWorking} sets · ${headerMetrics.tonnageCompact}`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reorder or swap exercises"
                    onPress={() => setSwapPickerIndex(0)}
                    style={styles.reorderLink}
                  >
                    <Text style={[styles.reorderText, { color: tokens.color.accent.ember }]}>
                      Reorder
                    </Text>
                  </Pressable>
                </View>
              </View>
              <View
                style={[
                  styles.headerProgressTrack,
                  { backgroundColor: tokens.color.bg.surface2 },
                ]}
              >
                <View
                  style={[
                    styles.headerProgressFill,
                    {
                      width: `${headerMetrics.progressPct}%`,
                      backgroundColor: tokens.color.accent.ember,
                    },
                  ]}
                />
              </View>
            </View>

            {/* Undo deleted set toast */}
            {lastDeletedSet && (
              <View
                style={[
                  styles.undoBanner,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderRadius: tokens.radius.md,
                    borderWidth: 1,
                    borderColor: tokens.color.border.hairline,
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
                    label="Dismiss"
                    tier="tertiary"
                    compact
                    onPress={clearUndoBanner}
                  />
                </View>
              </View>
            )}

            {/* FlashList v2 Virtualized Borderless Exercise Ledger */}
            <View style={styles.flexOne}>
              <FlashList
                ref={listRef}
                data={activeSession.exercises}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
                renderItem={renderExerciseSection}
                extraData={{ exerciseStickyNotes, collapsedMap }}
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: 96 + insets.bottom },
                ]}
                keyboardShouldPersistTaps="handled"
                ListFooterComponent={
                  <View style={styles.listFooter}>
                    <Button
                      label="+ Add exercise"
                      tier="secondary"
                      fullWidth
                      onPress={() => {
                        setAddExerciseSheetOpen(true);
                      }}
                    />
                  </View>
                }
              />
            </View>

            {/* Compact rest timer remains docked below the workout ledger. */}
            <View style={styles.bottomDock}>
              <LiveRestTimerPill />
            </View>

            {/* Set Options Sheet */}
            <SheetScaffold
              visible={Boolean(setOptionsTarget && targetSetForOptions)}
              title="Set options"
              subtitle={
                setOptionsTarget ? `Set ${setOptionsTarget.setIndex + 1}` : undefined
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
                              ? tokens.color.bg.surface2
                              : tokens.color.bg.well,
                            borderRadius: tokens.radius.md,
                            boxShadow: selected
                              ? tokens.shadow.surface
                              : tokens.shadow.well,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.optionBadge,
                            {
                              backgroundColor: tokens.color.bg.canvas,
                              borderRadius: tokens.radius.xs,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.setIndexText,
                              {
                                color: selected
                                  ? tokens.color.accent.ember
                                  : tokens.color.text.primary,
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
                        {`${cand.equipment} · ${cand.reps} reps`}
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
                  const resolved =
                    getExerciseById(ex.id, profile?.customExercises ?? []) ?? ex;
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
                          borderRadius: tokens.radius.md,
                        },
                      ]}
                    >
                      <View style={styles.optionTextCol}>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.optionTitle,
                            { color: tokens.color.text.primary },
                          ]}
                        >
                          {resolved.name}
                        </Text>
                        <Text
                          style={[
                            styles.optionHint,
                            { color: tokens.color.text.secondary },
                          ]}
                        >
                          {`${resolved.equipment} · ${resolved.reps} reps`}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </SheetScaffold>

            {/* In-Workout Quick Lift History & Sticky Technique Note Peek */}
            <QuickLiftHistorySheet
              visible={Boolean(historyPeekExercise)}
              exercise={historyPeekExercise}
              onClose={() => setHistoryPeekExercise(null)}
            />

            <ReadinessDialSheet
              visible={readinessSheetVisible}
              mode={readinessMode}
              valuePct={systemicReadiness.percentage}
              status={systemicReadiness.status}
              onSelect={(mode) => {
                setReadinessMode(mode);
                setReadinessSheetVisible(false);
              }}
              onClose={() => setReadinessSheetVisible(false)}
            />

            {/* Continuous Finish -> Session Complete -> Share Sheet */}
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
    </View>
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
    width: '100%',
    paddingBottom: 8,
  },
  headerRow: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn48: {
    width: 34,
    height: 34,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
  },
  headerCenter: {
    flex: 1,
    gap: 2,
  },
  sessionTitle: {
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  metricsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sessionSummary: {
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 8,
    gap: 5,
  },
  reorderLink: {
    minHeight: 32,
    justifyContent: 'center',
    flexShrink: 0,
  },
  reorderText: {
    fontSize: 12,
    fontWeight: '600',
  },
  headerMetricsMono: {
    fontSize: 12.5,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  pauseBtn: {
    height: 32,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
    borderWidth: 1,
  },
  readinessLabel: {
    fontSize: 9,
    letterSpacing: 0.35,
    includeFontPadding: false,
  },
  livePill: {
    height: 32,
    paddingHorizontal: 10,
    flex: 1,
    minWidth: 48,
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
    borderWidth: 1,
    borderRadius: 16,
  },
  finishBtn: {
    height: 36,
    paddingHorizontal: 12,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  finishBtnText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  headerProgressTrack: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  headerProgressFill: {
    height: '100%',
  },
  undoBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  undoText: {
    flex: 1,
    fontSize: 13,
  },
  undoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  listContent: {
    paddingTop: 4,
  },
  forgedDeck: {
    position: 'relative',
    marginHorizontal: 12,
    marginBottom: 10,
    paddingTop: 12,
    paddingBottom: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  forgedDeckCollapsed: {
    paddingTop: 4,
    paddingBottom: 4,
  },
  supersetBracket: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 3,
    zIndex: 3,
  },
  exerciseHeader: {
    paddingHorizontal: 12,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  exerciseHeaderCollapsed: {
    minHeight: 52,
    paddingBottom: 0,
  },
  exerciseTitlePress: {
    flex: 1,
    gap: 2,
  },
  supersetTag: {
    fontSize: 9.5,
    letterSpacing: 1.1,
    includeFontPadding: false,
  },
  titleLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exerciseIndexBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseIndexText: {
    fontSize: 10,
    includeFontPadding: false,
  },
  prMicroBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  prMicroText: {
    fontSize: 10,
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  exerciseName: {
    flexShrink: 1,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  exerciseHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  targetToggleBtn: {
    minHeight: 36,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetMono: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  exerciseMetaRow: {
    paddingHorizontal: 12,
    paddingBottom: 5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exerciseMetaText: {
    flexShrink: 1,
    fontSize: 10,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  exerciseMetaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  intelStrip: {
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  intelText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  applyChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyChipText: {
    fontSize: 11.5,
    letterSpacing: 0.3,
    includeFontPadding: false,
  },
  stickyNoteText: {
    paddingHorizontal: 12,
    fontSize: 10,
    lineHeight: 14,
    includeFontPadding: false,
  },
  coachCard: {
    marginHorizontal: 12,
    marginBottom: 10,
    padding: 10,
    gap: 6,
    borderWidth: 1,
  },
  coachApplyButton: {
    height: 40,
    minHeight: 40,
  },
  coachText: {
    fontSize: 13,
    lineHeight: 18,
  },
  colHeaderRow: {
    paddingHorizontal: 12,
    paddingBottom: 6,
    minHeight: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
  },
  colHeadText: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.9,
    textAlign: 'center',
    includeFontPadding: false,
  },
  colSet: {
    width: 24,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeBadgeBox: {
    width: 18,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colPrev: {
    width: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  colPrevHeader: {
    width: 44,
    textAlign: 'left',
  },
  colValue: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightHeader: {
    flex: 1.35,
    minWidth: 92,
  },
  repsHeader: {
    flex: 1,
    minWidth: 66,
  },
  colRir: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colDoneHeader: {
    width: 30,
    textAlign: 'center',
  },
  colDone: {
    width: 30,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRowOuter: {
    position: 'relative',
    minHeight: 48,
    marginHorizontal: 12,
    marginBottom: 4,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: 'center',
  },
  setRowInner: {
    paddingHorizontal: 6,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  setIndexText: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevCell: {
    height: 36,
    minHeight: 36,
    paddingEnd: 0,
    gap: 0,
  },
  prevMono: {
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevDeltaMono: {
    fontSize: 10.5,
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  weightStepper: {
    flex: 1.35,
    minWidth: 92,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9,
    overflow: 'hidden',
  },
  repsStepper: {
    flex: 1,
    minWidth: 66,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 9,
    overflow: 'hidden',
  },
  stepperButton: {
    width: 20,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  repsStepperButton: {
    width: 18,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperSign: {
    fontSize: 14,
    includeFontPadding: false,
  },
  stepperNumber: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 0,
    textAlign: 'center',
    fontSize: 13.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  cellMono: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  laserRule: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2.5,
  },
  rirCellText: {
    fontSize: 10,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  rirPill: {
    height: 36,
    borderWidth: 1,
    borderRadius: 9,
  },
  addSetRow: {
    height: 48,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addSetText: {
    fontSize: 10,
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  exerciseFooter: {
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listFooter: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  bottomDock: {
    width: '100%',
  },
  optionList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  optionBadge: {
    width: 30,
    height: 30,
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
    includeFontPadding: false,
  },
  optionHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  sheetFooterStack: {
    gap: 8,
  },
});
