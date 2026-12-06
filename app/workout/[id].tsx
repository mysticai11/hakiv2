import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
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
  formatRest,
  formatTonnage,
  kgToUnit,
  unitToKg,
} from '../../src/domain/formatters';
import { getSystemicReadiness } from '../../src/domain/fatigue';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import { computeRestTimerSnapshot } from '../../src/domain/timers';
import type { SetType, WorkoutExercise, WorkoutSet } from '../../src/domain/types';
import {
  areAllSessionWorkingSetsCompleted,
  computePostSetAutoJump,
  findNextUnloggedSetIndex,
  getPreviousExerciseSets,
  isBaselineExerciseForSession,
  isExerciseFullyCompleted,
} from '../../src/domain/workout';
import {
  isExerciseCompleted,
} from '../../src/domain/workout/loggerTransitions';
import { haptics } from '../../src/native/haptics';
import {
  registerOpenSheet,
  unregisterOpenSheet,
} from '../../src/navigation/sheetRegistry';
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
  CoachInfoIcon,
  HistoryIcon,
  MoreIcon,
} from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';
import { CompactLoggerKeypad } from '../../src/ui/workout/CompactLoggerKeypad';
import { ExercisePickerSheet } from '../../src/ui/workout/ExercisePickerSheet';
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

interface KeypadTarget {
  readonly exerciseIndex: number;
  readonly setIndex: number;
  readonly exerciseId: string;
  readonly setId: string;
  readonly field: 'weight' | 'reps';
  readonly draft: string;
  readonly replaceOnFirstDigit: boolean;
}

function StepperButton({
  symbol,
  label,
  accessibilityLabel,
  textColor,
  buttonStyle,
  onStep,
}: {
  readonly symbol: '−' | '+';
  readonly label?: string;
  readonly accessibilityLabel: string;
  readonly textColor: string;
  readonly buttonStyle: object;
  readonly onStep: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const onStepRef = useRef(onStep);
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const didRepeatRef = useRef(false);

  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);

  const clearRepeat = (): void => {
    if (delayRef.current) {
      clearTimeout(delayRef.current);
      delayRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => clearRepeat, []);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      onPressIn={() => {
        didRepeatRef.current = false;
        if (!reducedMotion) {
          scale.value = withSpring(0.84, tokens.motion.spring.snappy);
        }
        clearRepeat();
        delayRef.current = setTimeout(() => {
          didRepeatRef.current = true;
          onStepRef.current();
          intervalRef.current = setInterval(() => {
            onStepRef.current();
          }, 110);
        }, 360);
      }}
      onPressOut={() => {
        clearRepeat();
        if (!reducedMotion) {
          scale.value = withSpring(1, tokens.motion.spring.snappy);
        }
      }}
      onPress={() => {
        if (!didRepeatRef.current) {
          onStepRef.current();
        }
        didRepeatRef.current = false;
      }}
      style={buttonStyle}
    >
      <Animated.View style={animStyle}>
        <Text style={[styles.stepperSign, { color: textColor }]}>{label ?? symbol}</Text>
      </Animated.View>
    </Pressable>
  );
}

function InkCheckButton({
  checked,
  accessibilityLabel,
  buttonStyle,
  onPress,
}: {
  readonly checked: boolean;
  readonly accessibilityLabel: string;
  readonly buttonStyle: object;
  readonly onPress: () => void;
}): React.JSX.Element {
  const tokens = useTheme();
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const prevCheckedRef = useRef(checked);

  useEffect(() => {
    if (!reducedMotion && checked && !prevCheckedRef.current) {
      scale.value = withSequence(
        withSpring(1.14, tokens.motion.spring.bouncy),
        withSpring(1, tokens.motion.spring.snappy)
      );
    }
    prevCheckedRef.current = checked;
  }, [checked, reducedMotion, scale, tokens.motion.spring.bouncy, tokens.motion.spring.snappy]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={accessibilityLabel}
        onPressIn={() => {
          if (!reducedMotion) {
            scale.value = withSpring(0.92, tokens.motion.spring.snappy);
          }
        }}
        onPressOut={() => {
          if (!reducedMotion) {
            scale.value = withSpring(1, tokens.motion.spring.snappy);
          }
        }}
        onPress={onPress}
        style={[
          buttonStyle,
          {
            backgroundColor: checked ? tokens.color.accent.ember : tokens.color.bg.surface2,
            borderColor: checked ? tokens.color.accent.ember : tokens.color.border.control,
          },
        ]}
      >
        <CheckIcon
          size={18}
          color={checked ? tokens.color.accent.onEmber : tokens.color.text.secondary}
          strokeWidth={2.5}
        />
      </Pressable>
    </Animated.View>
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
  const restTimer = useActiveSessionStore((s) => s.restTimer);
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
  const moveExercise = useActiveSessionStore((s) => s.moveExercise);
  const addExerciseToSession = useActiveSessionStore((s) => s.addExerciseToSession);
  const pauseSession = useActiveSessionStore((s) => s.pauseSession);
  const resumeSession = useActiveSessionStore((s) => s.resumeSession);

  const unit = usePreferencesStore((s) => s.unit);
  const weightIncrementKg = usePreferencesStore((s) => s.weightIncrementKg);
  const weightIncrementLb = usePreferencesStore((s) => s.weightIncrementLb);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const autoAdvanceExercise = usePreferencesStore((s) => s.autoAdvanceExercise);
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
  const [coachVisibilityMap, setCoachVisibilityMap] = useState<Record<string, boolean>>({});
  const [keypadTarget, setKeypadTarget] = useState<KeypadTarget | null>(null);
  const keypadTargetRef = useRef<KeypadTarget | null>(null);
  const [bulkLoggingExerciseId, setBulkLoggingExerciseId] = useState<string | null>(null);
  const [bulkLogFeedback, setBulkLogFeedback] = useState<{
    readonly exerciseId: string;
    readonly message: string;
    readonly isError: boolean;
  } | null>(null);
  const [setOptionsTarget, setSetOptionsTarget] = useState<{
    exerciseIndex: number;
    setIndex: number;
  } | null>(null);
  const [exerciseOptionsIndex, setExerciseOptionsIndex] = useState<number | null>(null);
  const [historyPeekExercise, setHistoryPeekExercise] = useState<WorkoutExercise | null>(null);
  const [swapPickerIndex, setSwapPickerIndex] = useState<number | null>(null);
  const [addExerciseSheetOpen, setAddExerciseSheetOpen] = useState(false);
  const [reorderSheetOpen, setReorderSheetOpen] = useState(false);

  const recentExerciseIds = useMemo(() => {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const w of profile?.workouts ?? []) {
      for (const ex of w.exercises) {
        if (!seen.has(ex.exerciseId)) {
          seen.add(ex.exerciseId);
          ids.push(ex.exerciseId);
          if (ids.length >= 12) return ids;
        }
      }
    }
    return ids;
  }, [profile?.workouts]);

  // Completed (`Done`) exercises initialize collapsed on reopen
  const [collapsedMap, setCollapsedMap] = useState<Record<string, boolean>>(() =>
    activeSession ? getInitialLoggerCollapsedMap(activeSession.exercises) : {}
  );
  const [focusedSetKey, setFocusedSetKey] = useState<string | null>(null);
  const [completingBanner, setCompletingBanner] = useState<{
    readonly exerciseId: string;
    readonly index: number;
    readonly nextExerciseIndex: number;
    readonly nextExerciseName: string;
  } | null>(null);
  const autoAdvanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bulkFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initializedSessionIdRef = useRef<string | null>(activeSession?.id ?? null);

  const finishPulseScale = useSharedValue(1);
  const headerProgressAnim = useSharedValue(0);

  const allWorkoutSetsComplete = useMemo(
    () => (activeSession ? areAllSessionWorkingSetsCompleted(activeSession.exercises) : false),
    [activeSession]
  );

  useEffect(() => {
    if (allWorkoutSetsComplete && !reducedMotion) {
      finishPulseScale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: tokens.motion.durationMs.standard }),
          withTiming(1, { duration: tokens.motion.durationMs.standard })
        ),
        -1,
        true
      );
    } else {
      finishPulseScale.value = 1;
    }
  }, [allWorkoutSetsComplete, reducedMotion, finishPulseScale, tokens.motion.durationMs.standard]);

  const finishPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: finishPulseScale.value }],
  }));

  const updateKeypadTarget = (next: KeypadTarget | null): void => {
    keypadTargetRef.current = next;
    setKeypadTarget(next);
  };

  const [keypadRestNowMs, setKeypadRestNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!keypadTarget || !restTimer.endsAtMs) return;
    setKeypadRestNowMs(Date.now());
    const id = setInterval(() => setKeypadRestNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [keypadTarget, restTimer.endsAtMs]);

  const keypadRestSnapshot = restTimer.endsAtMs
    ? computeRestTimerSnapshot(restTimer, keypadRestNowMs)
    : null;
  const keypadRestBadge =
    keypadRestSnapshot && keypadRestSnapshot.remainingSeconds > 0
      ? formatRest(keypadRestSnapshot.remainingSeconds)
      : null;

  useEffect(() => {
    if (!keypadTarget) {
      unregisterOpenSheet('logger-compact-keypad');
      return undefined;
    }
    registerOpenSheet('logger-compact-keypad', () => {
      updateKeypadTarget(null);
    });
    return () => {
      unregisterOpenSheet('logger-compact-keypad');
    };
  }, [keypadTarget]);

  useEffect(() => {
    return () => {
      if (autoAdvanceTimerRef.current) {
        clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      if (bulkFeedbackTimerRef.current) {
        clearTimeout(bulkFeedbackTimerRef.current);
        bulkFeedbackTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!activeSession) return;
    if (initializedSessionIdRef.current !== activeSession.id) {
      initializedSessionIdRef.current = activeSession.id;
      updateKeypadTarget(null);
      setCollapsedMap(getInitialLoggerCollapsedMap(activeSession.exercises));
      setCoachVisibilityMap({});
      setCompletingBanner(null);
      setBulkLogFeedback(null);
      const firstIncomplete = activeSession.exercises.find((ex) => !isExerciseCompleted(ex));
      if (firstIncomplete) {
        const nextIdx = findNextUnloggedSetIndex(firstIncomplete, -1);
        const nextSet = nextIdx !== null ? firstIncomplete.sets[nextIdx] : null;
        setFocusedSetKey(nextSet ? `${firstIncomplete.id}:${nextSet.id}` : null);
      } else {
        setFocusedSetKey(null);
      }
    }
  }, [activeSession]);

  // Header telemetry + progress ratio
  const headerMetrics = useMemo(() => {
    if (!activeSession) {
      return {
        completedWorking: 0,
        totalWorking: 0,
        tonnageCompact: formatTonnage(0, unit, { compactTonnes: true }).compact,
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
      tonnageCompact: formatTonnage(volKg, unit, { compactTonnes: true }).compact,
      progressPct:
        totalWorking > 0 ? Math.min(100, Math.round((completedWorking / totalWorking) * 100)) : 0,
    };
  }, [activeSession, unit]);

  useEffect(() => {
    const targetPct = headerMetrics.progressPct;
    if (reducedMotion) {
      headerProgressAnim.value = targetPct;
    } else {
      headerProgressAnim.value = withSpring(targetPct, tokens.motion.spring.smooth);
    }
  }, [headerMetrics.progressPct, reducedMotion, headerProgressAnim, tokens.motion.spring.smooth]);

  const headerProgressStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, headerProgressAnim.value))}%`,
  }));

  const cancelAutoAdvance = (): void => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setCompletingBanner(null);
  };

  const scrollExerciseIntoView = (index: number, viewOffset = 0): void => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      try {
        listRef.current?.scrollToIndex({
          index,
          animated: !reducedMotion,
          viewPosition: 0.04,
          viewOffset,
        });
      } catch {
        // Ignore unmeasured index scroll errors until FlashList measures.
      }
    }, 90);
  };

  const scrollSetIntoView = (exIdx: number, sIdx: number): void => {
    // Negative viewOffset scrolls further down into the card so later sets stay visible above the compact keypad.
    const rowOffset = -Math.max(0, sIdx - 1) * 64;
    scrollExerciseIntoView(exIdx, rowOffset);
  };

  const readFieldDraft = (
    exIdx: number,
    sIdx: number,
    field: 'weight' | 'reps'
  ): string => {
    const row = useActiveSessionStore.getState().activeSession?.exercises[exIdx]?.sets[sIdx];
    if (!row) return '';
    if (field === 'reps') {
      return row.reps > 0 ? String(row.reps) : '';
    }
    return row.weightKg !== null && row.weightKg > 0 ? formatLoadNumber(row.weightKg, unit) : '';
  };

  const stepSetValue = async (
    exerciseIndex: number,
    setIndex: number,
    field: 'weight' | 'reps',
    direction: -1 | 1
  ): Promise<void> => {
    cancelAutoAdvance();
    const setRow = activeSession?.exercises[exerciseIndex]?.sets[setIndex];
    if (!setRow) return;
    haptics.clockTick();
    if (field === 'reps') {
      const nextReps = Math.max(0, setRow.reps + direction);
      await updateSetValues(exerciseIndex, setIndex, { reps: nextReps });
      const cur = keypadTargetRef.current;
      if (cur && cur.exerciseIndex === exerciseIndex && cur.setIndex === setIndex && cur.field === 'reps') {
        updateKeypadTarget({
          ...cur,
          draft: nextReps > 0 ? String(nextReps) : '',
          replaceOnFirstDigit: true,
        });
      }
      return;
    }
    const step = unit === 'lb' ? weightIncrementLb : weightIncrementKg;
    const currentDisplay = setRow.weightKg === null ? 0 : kgToUnit(setRow.weightKg, unit);
    const nextDisplay = Math.max(0, Math.round((currentDisplay + step * direction) * 100) / 100);
    const nextWeightKg = nextDisplay === 0 ? null : unitToKg(nextDisplay, unit);
    await updateSetValues(exerciseIndex, setIndex, { weightKg: nextWeightKg });
    const cur = keypadTargetRef.current;
    if (cur && cur.exerciseIndex === exerciseIndex && cur.setIndex === setIndex && cur.field === 'weight') {
      updateKeypadTarget({
        ...cur,
        draft: nextWeightKg !== null ? formatLoadNumber(nextWeightKg, unit) : '',
        replaceOnFirstDigit: true,
      });
    }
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

  const executeAdvanceToExercise = (doneExId: string, nextExIdx: number): void => {
    cancelAutoAdvance();
    updateKeypadTarget(null);
    const latestSession = useActiveSessionStore.getState().activeSession;
    const nextEx = latestSession?.exercises[nextExIdx];
    if (!latestSession || !nextEx) return;
    setCollapsedMap((prev) => ({
      ...prev,
      [doneExId]: true,
      [nextEx.id]: false,
    }));
    const nextIdx = findNextUnloggedSetIndex(nextEx, -1);
    const nextSet = nextIdx !== null ? nextEx.sets[nextIdx] : null;
    setFocusedSetKey(nextSet ? `${nextEx.id}:${nextSet.id}` : null);
    scrollExerciseIntoView(nextExIdx, 0);
  };

  const moveToExercise = (index: number): void => {
    if (!activeSession || index < 0 || index >= activeSession.exercises.length) return;
    const target = activeSession.exercises[index];
    if (!target) return;
    cancelAutoAdvance();
    updateKeypadTarget(null);
    haptics.clockTick();
    setCollapsedMap(
      Object.fromEntries(activeSession.exercises.map((exercise, idx) => [exercise.id, idx !== index]))
    );
    const nextUnloggedIdx = findNextUnloggedSetIndex(target, -1);
    const nextUnlogged = nextUnloggedIdx !== null ? target.sets[nextUnloggedIdx] : null;
    setFocusedSetKey(nextUnlogged ? `${target.id}:${nextUnlogged.id}` : null);
    scrollExerciseIntoView(index, 0);
  };

  const openKeypadFor = (
    exIdx: number,
    sIdx: number,
    field: 'weight' | 'reps'
  ): void => {
    const ex = activeSession?.exercises[exIdx];
    const row = ex?.sets[sIdx];
    if (!ex || !row) return;
    Keyboard.dismiss();
    cancelAutoAdvance();
    const rowKey = `${ex.id}:${row.id}`;
    setFocusedSetKey(rowKey);
    const nextTarget: KeypadTarget = {
      exerciseIndex: exIdx,
      setIndex: sIdx,
      exerciseId: ex.id,
      setId: row.id,
      field,
      draft: readFieldDraft(exIdx, sIdx, field),
      replaceOnFirstDigit: true,
    };
    updateKeypadTarget(nextTarget);
    haptics.keyTap();
    scrollSetIntoView(exIdx, sIdx);
  };

  const handleKeypadDigit = (char: string): void => {
    const cur = keypadTargetRef.current;
    if (!cur) return;
    const isDecimalField = cur.field === 'weight';
    if (char === '.' && !isDecimalField) return;

    let nextDraft: string;
    if (cur.replaceOnFirstDigit) {
      nextDraft = char === '.' ? '0.' : char;
    } else {
      if (char === '.' && cur.draft.includes('.')) return;
      if (cur.draft.length >= 6) return;
      const dotIdx = cur.draft.indexOf('.');
      if (dotIdx >= 0 && cur.draft.length - dotIdx > 2) return;
      if (cur.draft === '0' && char !== '.') {
        nextDraft = char;
      } else {
        nextDraft = `${cur.draft}${char}`;
      }
    }

    const nextTarget: KeypadTarget = {
      ...cur,
      draft: nextDraft,
      replaceOnFirstDigit: false,
    };
    updateKeypadTarget(nextTarget);
    if (nextDraft !== '.') {
      void commitSetValue(cur.exerciseIndex, cur.setIndex, cur.field, nextDraft);
    }
  };

  const handleKeypadBackspace = (): void => {
    const cur = keypadTargetRef.current;
    if (!cur) return;
    const nextDraft = cur.draft.slice(0, -1);
    updateKeypadTarget({
      ...cur,
      draft: nextDraft,
      replaceOnFirstDigit: false,
    });
    void commitSetValue(cur.exerciseIndex, cur.setIndex, cur.field, nextDraft);
  };

  const handleKeypadClear = (): void => {
    const cur = keypadTargetRef.current;
    if (!cur) return;
    updateKeypadTarget({
      ...cur,
      draft: '',
      replaceOnFirstDigit: false,
    });
    void commitSetValue(cur.exerciseIndex, cur.setIndex, cur.field, '');
  };

  const handleKeypadNext = (): void => {
    const cur = keypadTargetRef.current;
    if (!cur) return;
    const session = useActiveSessionStore.getState().activeSession;
    const ex = session?.exercises[cur.exerciseIndex];
    const row = ex?.sets[cur.setIndex];
    if (!ex || !row) {
      updateKeypadTarget(null);
      return;
    }
    if (cur.field === 'weight') {
      openKeypadFor(cur.exerciseIndex, cur.setIndex, 'reps');
      return;
    }
    const nextIdx = findNextUnloggedSetIndex(ex, cur.setIndex);
    if (nextIdx !== null) {
      openKeypadFor(cur.exerciseIndex, nextIdx, ex.bodyweight ? 'reps' : 'weight');
      return;
    }
    updateKeypadTarget(null);
  };

  const handleToggleSetLogged = async (exIdx: number, sIdx: number): Promise<void> => {
    const sessionBefore = useActiveSessionStore.getState().activeSession;
    const exBefore = sessionBefore?.exercises[exIdx];
    const setBefore = exBefore?.sets[sIdx];
    if (!sessionBefore || !exBefore || !setBefore) return;

    const wasCompleted = setBefore.isCompleted;
    const wasExerciseDoneBefore = isExerciseFullyCompleted(exBefore);

    if (!wasCompleted) {
      if (!exBefore.bodyweight && (setBefore.weightKg === null || setBefore.weightKg <= 0)) {
        haptics.destructiveConfirm();
        setFocusedSetKey(`${exBefore.id}:${setBefore.id}`);
        showBulkFeedback(exBefore.id, `Enter load in ${unit} (> 0) before logging this set`, true);
        openKeypadFor(exIdx, sIdx, 'weight');
        return;
      }
      if (!Number.isFinite(setBefore.reps) || setBefore.reps <= 0) {
        haptics.destructiveConfirm();
        setFocusedSetKey(`${exBefore.id}:${setBefore.id}`);
        showBulkFeedback(exBefore.id, 'Enter reps (> 0) before logging this set', true);
        openKeypadFor(exIdx, sIdx, 'reps');
        return;
      }
      haptics.confirm();
    }

    await toggleSetCompleted(exIdx, sIdx);

    if (wasCompleted) {
      cancelAutoAdvance();
      setFocusedSetKey(`${exBefore.id}:${setBefore.id}`);
      return;
    }

    const sessionAfter = useActiveSessionStore.getState().activeSession;
    if (!sessionAfter) return;

    const decision = computePostSetAutoJump({
      exercises: sessionAfter.exercises,
      exerciseIndex: exIdx,
      completedSetIndex: sIdx,
      autoAdvanceEnabled: autoAdvanceExercise,
      wasAlreadyCompletedBeforeLog: wasExerciseDoneBefore,
    });

    if (decision.kind === 'next_set') {
      const exAfter = sessionAfter.exercises[decision.exerciseIndex];
      const nextSet = exAfter?.sets[decision.setIndex];
      if (exAfter && nextSet) {
        setFocusedSetKey(`${exAfter.id}:${nextSet.id}`);
        if (keypadTargetRef.current) {
          openKeypadFor(
            decision.exerciseIndex,
            decision.setIndex,
            exAfter.bodyweight ? 'reps' : 'weight'
          );
        }
      }
      return;
    }

    if (decision.kind === 'advance_exercise') {
      const doneEx = sessionAfter.exercises[decision.completedExerciseIndex];
      const nextEx = sessionAfter.exercises[decision.nextExerciseIndex];
      if (!doneEx || !nextEx) return;
      updateKeypadTarget(null);
      cancelAutoAdvance();
      setCompletingBanner({
        exerciseId: doneEx.id,
        index: decision.completedExerciseIndex,
        nextExerciseIndex: decision.nextExerciseIndex,
        nextExerciseName: nextEx.name,
      });
      autoAdvanceTimerRef.current = setTimeout(() => {
        executeAdvanceToExercise(doneEx.id, decision.nextExerciseIndex);
      }, 1800);
      return;
    }

    if (decision.kind === 'workout_complete') {
      updateKeypadTarget(null);
      setFocusedSetKey(null);
      haptics.workoutSaved();
    }
  };

  const showBulkFeedback = (exerciseId: string, message: string, isError: boolean): void => {
    setBulkLogFeedback({ exerciseId, message, isError });
    if (bulkFeedbackTimerRef.current) {
      clearTimeout(bulkFeedbackTimerRef.current);
    }
    bulkFeedbackTimerRef.current = setTimeout(() => {
      bulkFeedbackTimerRef.current = null;
      setBulkLogFeedback(null);
    }, tokens.motion.durationMs.autoAdvanceBanner * 5);
  };

  const handleLogAllExerciseSets = async (exIdx: number): Promise<void> => {
    const sessionBefore = useActiveSessionStore.getState().activeSession;
    const exBefore = sessionBefore?.exercises[exIdx];
    if (!sessionBefore || !exBefore || bulkLoggingExerciseId !== null) return;

    const wasExerciseDoneBefore = isExerciseFullyCompleted(exBefore);
    setBulkLoggingExerciseId(exBefore.id);
    try {
      const result = await logAllExerciseSets(exIdx);
      if (result.loggedCount === 0) {
        haptics.destructiveConfirm();
        showBulkFeedback(
          exBefore.id,
          exBefore.bodyweight
            ? 'Enter reps on at least one set first'
            : 'Enter load & reps on at least one set first',
          true
        );
        return;
      }

      haptics.confirm();
      if (result.skippedCount > 0) {
        showBulkFeedback(
          exBefore.id,
          `Logged ${result.loggedCount} · ${result.skippedCount} blank skipped`,
          false
        );
      } else {
        setBulkLogFeedback(null);
      }

      const sessionAfter = useActiveSessionStore.getState().activeSession;
      if (!sessionAfter) return;
      const exAfter = sessionAfter.exercises[exIdx];
      if (!exAfter) return;

      const decision = computePostSetAutoJump({
        exercises: sessionAfter.exercises,
        exerciseIndex: exIdx,
        completedSetIndex: Math.max(0, exAfter.sets.length - 1),
        autoAdvanceEnabled: autoAdvanceExercise,
        wasAlreadyCompletedBeforeLog: wasExerciseDoneBefore,
      });

      if (decision.kind === 'next_set') {
        const nextSet = exAfter.sets[decision.setIndex];
        if (nextSet) {
          setFocusedSetKey(`${exAfter.id}:${nextSet.id}`);
        }
        return;
      }

      if (decision.kind === 'advance_exercise') {
        const doneEx = sessionAfter.exercises[decision.completedExerciseIndex];
        const nextEx = sessionAfter.exercises[decision.nextExerciseIndex];
        if (!doneEx || !nextEx) return;
        updateKeypadTarget(null);
        cancelAutoAdvance();
        setCompletingBanner({
          exerciseId: doneEx.id,
          index: decision.completedExerciseIndex,
          nextExerciseIndex: decision.nextExerciseIndex,
          nextExerciseName: nextEx.name,
        });
        autoAdvanceTimerRef.current = setTimeout(() => {
          executeAdvanceToExercise(doneEx.id, decision.nextExerciseIndex);
        }, 1800);
        return;
      }

      if (decision.kind === 'workout_complete') {
        setFocusedSetKey(null);
        haptics.workoutSaved();
      }
    } catch {
      haptics.destructiveConfirm();
      showBulkFeedback(exBefore.id, 'Could not log sets. Please try again.', true);
    } finally {
      setBulkLoggingExerciseId(null);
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
    const unloggedSets = ex.sets.filter((s) => !s.isCompleted);
    const readyToLogCount = unloggedSets.filter((s) => {
      const validLoad = ex.bodyweight
        ? s.weightKg === null || (Number.isFinite(s.weightKg) && s.weightKg >= 0)
        : s.weightKg !== null && Number.isFinite(s.weightKg) && s.weightKg > 0;
      return validLoad && Number.isInteger(s.reps) && s.reps > 0;
    }).length;
    const isCoachVisible =
      coachVisibilityMap[ex.id] !== undefined
        ? coachVisibilityMap[ex.id]
        : completedWorkingCount === 0;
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
    const muscleTag = resolvedMuscle ? formatMuscleLabel(resolvedMuscle) : 'Full body';
    const isBaselineExercise = isBaselineExerciseForSession(
      profile?.workouts ?? [],
      ex.exerciseId,
      profile?.customExercises ?? []
    );
    const exProgressPct =
      workingSets.length > 0
        ? Math.min(100, Math.round((completedWorkingCount / workingSets.length) * 100))
        : 0;

    const nextUnloggedSetIdx = findNextUnloggedSetIndex(ex, -1);
    const hasFocusedInExercise = ex.sets.some(
      (row) =>
        focusedSetKey === `${ex.id}:${row.id}` ||
        (keypadTarget?.exerciseId === ex.id && keypadTarget?.setId === row.id)
    );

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
            backgroundColor: tokens.color.bg.canvas,
            borderTopWidth: exIdx > 0 ? StyleSheet.hairlineWidth : 0,
            borderTopColor: tokens.color.border.hairline,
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

        <GestureDetector gesture={exerciseSwipeGesture}>
          <View>
            {!isCollapsed && (
              <View style={styles.exerciseMetaRow}>
                <View style={styles.metaLabelGroup}>
                  <View style={[styles.muscleChip, { backgroundColor: tokens.color.bg.well, borderRadius: tokens.radius.pill }]}>
                    <Text
                      style={[
                        styles.muscleChipText,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                        },
                      ]}
                    >
                      {muscleTag}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.exerciseMetaText,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.body,
                      },
                    ]}
                  >
                    {`${exIdx + 1} of ${activeSession?.exercises.length ?? 1}`}
                  </Text>
                </View>
                <View style={styles.exerciseMetaActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      isCoachVisible
                        ? `Hide coach suggestion for ${ex.name}`
                        : `Show coach suggestion for ${ex.name}`
                    }
                    onPress={() => {
                      haptics.lightTick();
                      setCoachVisibilityMap((prev) => ({
                        ...prev,
                        [ex.id]: !isCoachVisible,
                      }));
                    }}
                    style={styles.headerIconBtn}
                  >
                    <CoachInfoIcon
                      size={17}
                      color={
                        isCoachVisible
                          ? tokens.color.accent.ember
                          : tokens.color.text.secondary
                      }
                    />
                  </Pressable>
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
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    Superset
                  </Text>
                )}
                <View style={styles.titleLineRow}>
                  {isCollapsed && (
                    <View
                      style={[
                        styles.exerciseIndexBadge,
                        { backgroundColor: tokens.color.bg.well },
                      ]}
                    >
                      <Text
                        style={[
                          styles.exerciseIndexText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {`${exIdx + 1}`}
                      </Text>
                    </View>
                  )}
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.exerciseName,
                      isCollapsed && styles.flexOne,
                      {
                        color: allDone && isCollapsed
                          ? tokens.color.text.secondary
                          : tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.bold,
                        fontSize: isCollapsed ? 17 : tokens.typography.size.exercise,
                        lineHeight: isCollapsed ? 22 : tokens.typography.lineHeight.exercise,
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
                  {isBaselineExercise && !hasPR && (
                    <View
                      accessibilityLabel={`Baseline set for ${ex.name}`}
                      style={[
                        styles.prMicroBadge,
                        { backgroundColor: tokens.color.bg.surface2 },
                      ]}
                    >
                      <Text
                        style={[
                          styles.prMicroText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        Baseline
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>

              <View style={styles.exerciseHeaderRight}>
                {isCollapsed && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Expand ${ex.name}; ${targetLabel}`}
                    onPress={() => {
                      haptics.lightTick();
                      setCollapsedMap(
                        Object.fromEntries(
                          (activeSession?.exercises ?? []).map((item, index) => [
                            item.id,
                            index !== exIdx,
                          ])
                        )
                      );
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
              <View
                style={[
                  styles.exerciseProgressTrack,
                  { backgroundColor: tokens.color.bg.well },
                ]}
              >
                <View
                  style={[
                    styles.exerciseProgressFill,
                    {
                      width: `${exProgressPct}%`,
                      backgroundColor:
                        completedWorkingCount > 0
                          ? tokens.color.accent.ember
                          : 'transparent',
                    },
                  ]}
                />
              </View>
            )}
          </View>
        </GestureDetector>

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
            {completingBanner?.exerciseId === ex.id && (
              <Animated.View
                entering={
                  reducedMotion ? undefined : FadeIn.duration(tokens.motion.durationMs.fast)
                }
                exiting={
                  reducedMotion ? undefined : FadeOut.duration(tokens.motion.durationMs.fast)
                }
                style={[
                  styles.completeBanner,
                  {
                    backgroundColor: tokens.color.accent.emberTint,
                    borderColor: tokens.color.accent.emberBorder,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.completeBannerText,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {`All sets logged · Next: ${completingBanner.nextExerciseName}`}
                </Text>
                <View style={styles.completeBannerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Stay on current exercise"
                    onPress={() => {
                      haptics.lightTick();
                      cancelAutoAdvance();
                    }}
                    style={[
                      styles.completeActionBtn,
                      {
                        backgroundColor: tokens.color.bg.surface1,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.completeActionText,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      Stay
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Jump to ${completingBanner.nextExerciseName} now`}
                    onPress={() => {
                      haptics.lightTick();
                      executeAdvanceToExercise(
                        completingBanner.exerciseId,
                        completingBanner.nextExerciseIndex
                      );
                    }}
                    style={[
                      styles.completeActionBtn,
                      {
                        backgroundColor: tokens.color.accent.ember,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.completeActionText,
                        {
                          color: tokens.color.accent.onEmber,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      Next now
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
            )}

            {isCoachVisible && (
              <View
                style={[
                  styles.coachStrip,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.accent.emberBorder,
                    borderRadius: tokens.radius.md,
                    boxShadow: tokens.shadow.surface,
                  },
                ]}
              >
                <View style={styles.coachStripTop}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.coachText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.medium,
                      },
                    ]}
                  >
                    {prescription.status === 'baseline'
                      ? `Baseline · Aim ${prescription.targetReps} reps @${targetRir}`
                      : prescription.status === 'progress_load'
                        ? `Target · ${prescription.targetKg === null ? 'BW' : `${formatLoadNumber(prescription.targetKg, unit)} ${unit}`} × ${prescription.targetReps} @${targetRir} (${prescription.deltaLabel})`
                        : prescription.status === 'progress_reps'
                          ? `Target · Build to ${prescription.targetReps} reps @${targetRir}`
                          : prescription.status === 'deload'
                            ? `Deload · −10% for ${prescription.targetReps} reps @3`
                            : `Target · Repeat ${prescription.targetReps} reps @${targetRir}`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Use suggested sets"
                    disabled={!hasApplyableTarget}
                    hitSlop={HIT_SLOP_48}
                    onPress={() => {
                      haptics.confirm();
                      void applyExercisePrescription(exIdx, {
                        weightKg: prescription.targetKg,
                        reps: prescription.targetReps,
                        rir: targetRir,
                      });
                      setCoachVisibilityMap((previous) => ({
                        ...previous,
                        [ex.id]: false,
                      }));
                    }}
                    style={({ pressed }) => [
                      styles.coachApplyChip,
                      {
                        backgroundColor: pressed
                          ? tokens.color.bg.well
                          : tokens.color.bg.surface2,
                        borderRadius: tokens.radius.pill,
                        opacity: hasApplyableTarget ? 1 : 0.45,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.coachApplyChipText,
                        {
                          color: hasApplyableTarget
                            ? tokens.color.accent.ember
                            : tokens.color.text.muted,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      Apply
                    </Text>
                  </Pressable>
                </View>
                {stickyNote.trim().length > 0 && (
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.stickyNoteText,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.body,
                      },
                    ]}
                  >
                    {`Cue · ${stickyNote}`}
                  </Text>
                )}
              </View>
            )}

            {/* Clean 5-column logbook ledger headings */}
            <View style={styles.colHeaderRow}>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colSetHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                Set
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.weightHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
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
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                Reps
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.colHeadText,
                  styles.colRirHeader,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.heading,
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
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                Log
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

              const rowBgColor = setRow.isCompleted
                ? tokens.color.bg.completedWash
                : tokens.color.bg.canvas;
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
              const rowKey = `${ex.id}:${setRow.id}`;
              const isFocusedSet = !setRow.isCompleted && focusedSetKey === rowKey;
              const isEditingWeight =
                keypadTarget?.exerciseId === ex.id &&
                keypadTarget?.setId === setRow.id &&
                keypadTarget?.field === 'weight';
              const isEditingReps =
                keypadTarget?.exerciseId === ex.id &&
                keypadTarget?.setId === setRow.id &&
                keypadTarget?.field === 'reps';
              const isRowActive = isFocusedSet || isEditingWeight || isEditingReps;
              const showPrevSubPill =
                hasPrevData &&
                !setRow.isCompleted &&
                (isRowActive || (!hasFocusedInExercise && sIdx === nextUnloggedSetIdx));
              const displayWeightText = isEditingWeight
                ? keypadTarget.draft
                : weightValueText;
              const displayRepsText = isEditingReps
                ? keypadTarget.draft
                : repsValueText;

              return (
                <Animated.View
                  key={setRow.id}
                  layout={
                    reducedMotion
                      ? undefined
                      : LinearTransition.springify()
                  }
                >
                  <SwipeRow
                    foregroundColor={rowBgColor}
                  onSwipeRightLog={() => {
                    void handleToggleSetLogged(exIdx, sIdx);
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
                        borderTopWidth: sIdx > 0 ? StyleSheet.hairlineWidth : 0,
                        borderTopColor: tokens.color.border.hairline,
                      },
                    ]}
                  >
                    {isRowActive && (
                      <View
                        style={[
                          styles.activeDatumRail,
                          {
                            width: tokens.touch.datumRailWidth,
                            backgroundColor: tokens.color.accent.ember,
                          },
                        ]}
                      />
                    )}
                    <View
                      style={[
                        styles.setRowInner,
                        showPrevSubPill && styles.setRowInnerWithSub,
                      ]}
                    >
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

                      {/* Unit-aware load stepper (− | tap for compact keypad | +) */}
                      <View
                        style={[
                          styles.weightStepper,
                          {
                            backgroundColor: isEditingWeight
                              ? tokens.color.bg.surface2
                              : tokens.color.bg.well,
                            borderColor: isEditingWeight
                              ? tokens.color.accent.ember
                              : 'transparent',
                          },
                        ]}
                      >
                        {!ex.bodyweight && (
                          <StepperButton
                            symbol="−"
                            accessibilityLabel={`Decrease load for set ${badge}`}
                            textColor={tokens.color.text.secondary}
                            buttonStyle={styles.stepperButton}
                            onStep={() => void stepSetValue(exIdx, sIdx, 'weight', -1)}
                          />
                        )}
                        {ex.bodyweight ? (
                          <Text style={[styles.stepperNumber, { color: tokens.color.text.secondary }]}>BW</Text>
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Load in ${unit} for set ${badge}`}
                            onPress={() => openKeypadFor(exIdx, sIdx, 'weight')}
                            style={styles.stepperValuePress}
                          >
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.82}
                              style={[
                                styles.stepperNumber,
                                {
                                  color: displayWeightText
                                    ? setRow.isCompleted
                                      ? tokens.color.text.primary
                                      : isEditingWeight
                                        ? tokens.color.accent.ember
                                        : tokens.color.text.secondary
                                    : tokens.color.text.muted,
                                  fontFamily: tokens.typography.family.monoBold,
                                  fontWeight: tokens.typography.weight.bold,
                                },
                              ]}
                            >
                              {displayWeightText || '—'}
                            </Text>
                          </Pressable>
                        )}
                        {!ex.bodyweight && (
                          <StepperButton
                            symbol="+"
                            accessibilityLabel={`Increase load for set ${badge}`}
                            textColor={tokens.color.text.secondary}
                            buttonStyle={styles.stepperButton}
                            onStep={() => void stepSetValue(exIdx, sIdx, 'weight', 1)}
                          />
                        )}
                      </View>

                      {/* Repetition stepper (− | tap for compact keypad | +) */}
                      <View
                        style={[
                          styles.repsStepper,
                          {
                            backgroundColor: isEditingReps
                              ? tokens.color.bg.surface2
                              : tokens.color.bg.well,
                            borderColor: isEditingReps
                              ? tokens.color.accent.ember
                              : 'transparent',
                          },
                        ]}
                      >
                        <StepperButton
                          symbol="−"
                          accessibilityLabel={`Decrease reps for set ${badge}`}
                          textColor={tokens.color.text.secondary}
                          buttonStyle={styles.repsStepperButton}
                          onStep={() => void stepSetValue(exIdx, sIdx, 'reps', -1)}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Reps for set ${badge}`}
                          onPress={() => openKeypadFor(exIdx, sIdx, 'reps')}
                          style={styles.stepperValuePress}
                        >
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                            style={[
                              styles.stepperNumber,
                              {
                                color: displayRepsText
                                  ? setRow.isCompleted
                                    ? tokens.color.text.primary
                                    : isEditingReps
                                      ? tokens.color.accent.ember
                                      : tokens.color.text.secondary
                                  : tokens.color.text.muted,
                                fontFamily: tokens.typography.family.monoBold,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {displayRepsText || '—'}
                          </Text>
                        </Pressable>
                        <StepperButton
                          symbol="+"
                          accessibilityLabel={`Increase reps for set ${badge}`}
                          textColor={tokens.color.text.secondary}
                          buttonStyle={styles.repsStepperButton}
                          onStep={() => void stepSetValue(exIdx, sIdx, 'reps', 1)}
                        />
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
                            backgroundColor: tokens.color.bg.well,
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
                                  ? tokens.color.text.primary
                                  : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {rirText}
                        </Text>
                      </Pressable>

                      {/* Ink-Check Log Circle (48×48 dp) */}
                      <InkCheckButton
                        checked={setRow.isCompleted}
                        accessibilityLabel={
                          setRow.isCompleted
                            ? `Unmark set ${badge}`
                            : `Log set ${badge}`
                        }
                        buttonStyle={styles.colDone}
                        onPress={() => {
                          void handleToggleSetLogged(exIdx, sIdx);
                        }}
                      />
                    </View>
                    {showPrevSubPill && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Copy previous set ${prevBase}`}
                        hitSlop={{ top: 6, bottom: 10, left: 8, right: 16 }}
                        onPress={() => {
                          if (!prevSet) return;
                          haptics.clockTick();
                          void updateSetValues(exIdx, sIdx, {
                            weightKg: prevSet.weightKg,
                            reps: prevSet.reps,
                            rir: prevSet.rir ?? null,
                          });
                        }}
                        style={styles.prevSubPillRow}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.prevSubPillText,
                            {
                              color: tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {`Last ${prevBase}${progressionDue && !setRow.isCompleted && weightDeltaKg === null ? ' ↑' : ''}`}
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
                    )}
                  </View>
                  </SwipeRow>
                </Animated.View>
              );
            })}

            {bulkLogFeedback?.exerciseId === ex.id && (
              <Text
                style={[
                  styles.bulkFeedbackText,
                  {
                    color: bulkLogFeedback.isError
                      ? tokens.color.semantic.danger
                      : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {bulkLogFeedback.message}
              </Text>
            )}

            <View style={styles.exerciseFooter}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add set to ${ex.name}`}
                onPress={() => {
                  haptics.lightTick();
                  cancelAutoAdvance();
                  void addSetToExercise(exIdx);
                }}
                style={styles.addSetRow}
              >
                <Text
                  style={[
                    styles.addSetText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  + Add set
                </Text>
              </Pressable>

              {unloggedSets.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    readyToLogCount > 0
                      ? `Log all ${readyToLogCount} filled sets for ${ex.name}`
                      : `Log all sets for ${ex.name}`
                  }
                  disabled={bulkLoggingExerciseId === ex.id}
                  onPress={() => void handleLogAllExerciseSets(exIdx)}
                  style={({ pressed }) => [
                    styles.logAllPill,
                    {
                      backgroundColor: pressed
                        ? tokens.color.bg.surface2
                        : tokens.color.bg.well,
                      borderRadius: tokens.radius.pill,
                      opacity: readyToLogCount > 0 ? 1 : 0.6,
                    },
                  ]}
                >
                  <CheckIcon
                    size={13}
                    color={
                      readyToLogCount > 0
                        ? tokens.color.accent.ember
                        : tokens.color.text.muted
                    }
                    strokeWidth={2.4}
                  />
                  <Text
                    style={[
                      styles.logAllPillText,
                      {
                        color:
                          readyToLogCount > 0
                            ? tokens.color.text.primary
                            : tokens.color.text.muted,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {readyToLogCount > 0 ? `Log all (${readyToLogCount})` : 'Log all'}
                  </Text>
                </Pressable>
              )}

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
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Swap lift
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
    const list = sameMuscle.length > 0 ? sameMuscle : all.slice(0, 20);
    return [...list].sort((a, b) => {
      const aMatch = a.equipment === currentEx.equipment ? 0 : 1;
      const bMatch = b.equipment === currentEx.equipment ? 0 : 1;
      return aMatch - bMatch;
    });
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
              : !activeSession && !finishSheetVisible
                ? 'empty'
                : 'content'
        }
        errorMessage={errorMessage ?? undefined}
        emptyTitle="No active workout"
        emptySubtitle="Start a scheduled session from Train or Today to begin logging sets."
        emptyActionLabel="Back to Today"
        onEmptyAction={() =>
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs', params: { screen: 'Today' } }],
          })
        }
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
                      boxShadow: tokens.shadow.surface,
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
                      boxShadow: tokens.shadow.surface,
                    },
                  ]}
                >
                  <LiveSessionClock compact fontSize={13} />
                </Pressable>
                <View style={styles.headerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Training target ${readinessMode}; readiness ${systemicReadiness.percentage} percent ${systemicReadiness.status}`}
                    onPress={() => setReadinessSheetVisible(true)}
                    style={[
                      styles.pauseBtn,
                      {
                        backgroundColor: tokens.color.bg.surface1,
                        boxShadow: tokens.shadow.surface,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.readinessLabel,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      {readinessMode === 'recover'
                        ? 'Recover'
                        : readinessMode === 'steady'
                          ? 'Steady'
                          : 'Push'}
                    </Text>
                  </Pressable>
                  <Animated.View style={finishPulseStyle}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Finish workout"
                      onPress={() => {
                        haptics.lightTick();
                        setFinishSheetVisible(true);
                      }}
                      style={[
                        styles.finishBtn,
                        allWorkoutSetsComplete
                          ? {
                              backgroundColor: tokens.color.control.primaryBg,
                              boxShadow: tokens.shadow.cta,
                              borderRadius: tokens.radius.pill,
                            }
                          : {
                              backgroundColor: tokens.color.bg.surface2,
                              boxShadow: tokens.shadow.surface,
                              borderRadius: tokens.radius.pill,
                            },
                      ]}
                    >
                      <Text
                        style={[
                          styles.finishBtnText,
                          {
                            color: allWorkoutSetsComplete
                              ? tokens.color.control.primaryInk
                              : tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.bold,
                          },
                        ]}
                      >
                        Finish
                      </Text>
                    </Pressable>
                  </Animated.View>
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
                    {`${headerMetrics.completedWorking} of ${headerMetrics.totalWorking} sets · ${headerMetrics.tonnageCompact}`}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Reorder exercises"
                    onPress={() => {
                      haptics.lightTick();
                      setReorderSheetOpen(true);
                    }}
                    style={styles.reorderLink}
                  >
                    <Text
                      style={[
                        styles.reorderText,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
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
                <Animated.View
                  style={[
                    styles.headerProgressFill,
                    headerProgressStyle,
                    {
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
                extraData={{ exerciseStickyNotes, collapsedMap, focusedSetKey, completingBanner, keypadTarget }}
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: (keypadTarget ? 180 : 112) + insets.bottom },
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

            {/* Compact keypad OR rest timer + workout completion prompt docked cleanly below FlashList */}
            <View style={styles.bottomDock}>
              {!keypadTarget && allWorkoutSetsComplete && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All sets complete, finish workout"
                  onPress={() => {
                    haptics.lightTick();
                    setFinishSheetVisible(true);
                  }}
                  style={[
                    styles.allDonePrompt,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.accent.emberBorder,
                      borderRadius: tokens.radius.card,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.allDonePromptText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    All sets complete — tap to finish
                  </Text>
                </Pressable>
              )}
              {!keypadTarget && <LiveRestTimerPill />}
              <CompactLoggerKeypad
                visible={Boolean(keypadTarget)}
                fieldLabel={
                  keypadTarget
                    ? `Set ${keypadTarget.setIndex + 1} · ${keypadTarget.field === 'weight' ? unit : 'reps'}`
                    : ''
                }
                restBadgeText={keypadRestBadge}
                allowDecimal={keypadTarget?.field === 'weight'}
                stepLabel={
                  keypadTarget?.field === 'weight'
                    ? String(unit === 'lb' ? weightIncrementLb : weightIncrementKg)
                    : '1'
                }
                onDigit={handleKeypadDigit}
                onBackspace={handleKeypadBackspace}
                onClear={handleKeypadClear}
                onStep={(dir) => {
                  const cur = keypadTargetRef.current;
                  if (!cur) return;
                  void stepSetValue(cur.exerciseIndex, cur.setIndex, cur.field, dir);
                }}
                onNext={handleKeypadNext}
                onDone={() => updateKeypadTarget(null)}
              />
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
                  <View
                    style={[
                      styles.rirExplainerBox,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderRadius: tokens.radius.md,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionTitle,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                        },
                      ]}
                    >
                      What is RIR?
                    </Text>
                    <Text
                      style={[
                        styles.optionHint,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.body,
                        },
                      ]}
                    >
                      Reps in reserve measures how many clean reps you could still complete before failure. Tap the RIR column on any set row to cycle @3 to @0.
                    </Text>
                  </View>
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

            {/* Reorder Exercises Sheet */}
            <SheetScaffold
              visible={reorderSheetOpen}
              title="Reorder exercises"
              subtitle="Move exercises up or down in this session"
              onClose={() => setReorderSheetOpen(false)}
              footer={<Button label="Done" tier="secondary" fullWidth onPress={() => setReorderSheetOpen(false)} />}
            >
              <View style={styles.optionList}>
                {activeSession.exercises.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.reorderRow,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderRadius: tokens.radius.md,
                        borderColor: tokens.color.border.hairline,
                      },
                    ]}
                  >
                    <View style={styles.optionTextCol}>
                      <Text
                        numberOfLines={2}
                        style={[styles.optionTitle, { color: tokens.color.text.primary }]}
                      >
                        {`${idx + 1}. ${item.name}`}
                      </Text>
                      <Text style={[styles.optionHint, { color: tokens.color.text.muted }]}>
                        {`${item.sets.length} sets${item.supersetGroupId ? ' · Superset' : ''}`}
                      </Text>
                    </View>
                    <View style={styles.reorderControls}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${item.name} up`}
                        disabled={idx === 0}
                        onPress={() => {
                          haptics.clockTick();
                          void moveExercise(idx, idx - 1);
                        }}
                        style={[
                          styles.reorderBtn,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                            borderColor: tokens.color.border.hairline,
                            opacity: idx === 0 ? 0.35 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.reorderBtnText, { color: tokens.color.text.primary }]}>
                          ↑
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${item.name} down`}
                        disabled={idx >= activeSession.exercises.length - 1}
                        onPress={() => {
                          haptics.clockTick();
                          void moveExercise(idx, idx + 1);
                        }}
                        style={[
                          styles.reorderBtn,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                            borderColor: tokens.color.border.hairline,
                            opacity: idx >= activeSession.exercises.length - 1 ? 0.35 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.reorderBtnText, { color: tokens.color.text.primary }]}>
                          ↓
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </SheetScaffold>

            {/* Full Searchable Exercise Picker Sheet (with custom & recent lifts) */}
            <ExercisePickerSheet
              visible={addExerciseSheetOpen}
              title="Add exercise"
              subtitle="Search catalog or custom movements"
              customExercises={profile?.customExercises ?? []}
              recentExerciseIds={recentExerciseIds}
              onSelect={(exerciseId) => {
                void addExerciseToSession(exerciseId);
                setAddExerciseSheetOpen(false);
              }}
              onClose={() => setAddExerciseSheetOpen(false)}
            />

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

          </View>
        )}
      </ScreenStateFrame>

      {/* Continuous Finish -> Session Complete -> Share Sheet (kept mounted outside activeSession guard) */}
      <FinishWorkoutChainSheet
        visible={finishSheetVisible}
        onCancel={() => setFinishSheetVisible(false)}
        onCompleteDismiss={() => {
          setFinishSheetVisible(false);
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs', params: { screen: 'Today' } }],
          });
        }}
        onDiscardComplete={() => {
          setFinishSheetVisible(false);
          navigation.reset({
            index: 0,
            routes: [{ name: 'MainTabs', params: { screen: 'Today' } }],
          });
        }}
      />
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
    width: 44,
    height: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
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
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  reorderText: {
    fontSize: 14,
  },
  headerMetricsMono: {
    fontSize: 13,
    lineHeight: 18,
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
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  readinessLabel: {
    fontSize: 13,
    includeFontPadding: false,
  },
  livePill: {
    minHeight: 44,
    paddingHorizontal: 12,
    flex: 1,
    minWidth: 64,
    flexShrink: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    borderRadius: 22,
  },
  finishBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtnText: {
    fontSize: 15,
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
    fontSize: 14,
  },
  undoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  listContent: {
    paddingTop: 8,
  },
  forgedDeck: {
    position: 'relative',
    paddingTop: 18,
    paddingBottom: 14,
  },
  forgedDeckCollapsed: {
    paddingTop: 6,
    paddingBottom: 6,
  },
  exerciseProgressTrack: {
    height: 3,
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 2,
    overflow: 'hidden',
  },
  exerciseProgressFill: {
    height: '100%',
    borderRadius: 2,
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
    fontSize: 12,
    includeFontPadding: false,
  },
  titleLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exerciseIndexBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exerciseIndexText: {
    fontSize: 12,
    includeFontPadding: false,
  },
  prMicroBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  prMicroText: {
    fontSize: 12,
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
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetMono: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  exerciseMetaRow: {
    paddingHorizontal: 14,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  muscleChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  muscleChipText: {
    fontSize: 12,
    includeFontPadding: false,
  },
  exerciseMetaText: {
    flexShrink: 1,
    fontSize: 13,
    includeFontPadding: false,
  },
  exerciseMetaActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    fontSize: 13,
    lineHeight: 18,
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
    fontSize: 13,
    includeFontPadding: false,
  },
  stickyNoteText: {
    fontSize: 12,
    lineHeight: 17,
    includeFontPadding: false,
  },
  coachStrip: {
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 4,
    borderWidth: 1,
  },
  coachStripTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  coachApplyChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  coachApplyChipText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  coachText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    includeFontPadding: false,
  },
  colHeaderRow: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colHeadText: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
    includeFontPadding: false,
  },
  colSetHeader: {
    width: 28,
    flexShrink: 0,
    textAlign: 'center',
  },
  colSet: {
    width: 28,
    minHeight: 44,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeBadgeBox: {
    minWidth: 24,
    minHeight: 28,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colValue: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightHeader: {
    flex: 1.4,
    minWidth: 0,
  },
  repsHeader: {
    flex: 1.05,
    minWidth: 0,
  },
  colRirHeader: {
    width: 40,
    flexShrink: 0,
    textAlign: 'center',
  },
  colRir: {
    width: 40,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colDoneHeader: {
    width: 48,
    flexShrink: 0,
    textAlign: 'center',
  },
  colDone: {
    width: 48,
    height: 48,
    borderWidth: 1.5,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRowOuter: {
    position: 'relative',
    minHeight: 62,
    justifyContent: 'center',
  },
  activeDatumRail: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  setRowInner: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  setRowInnerWithSub: {
    paddingBottom: 3,
    minHeight: 56,
  },
  setIndexText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevSubPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginStart: 44,
    paddingBottom: 7,
    alignSelf: 'flex-start',
  },
  prevSubPillText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevDeltaMono: {
    fontSize: 11.5,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  weightStepper: {
    flex: 1.4,
    minWidth: 0,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  repsStepper: {
    flex: 1.05,
    minWidth: 0,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  stepperButton: {
    width: 22,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  repsStepperButton: {
    width: 20,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperSign: {
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  stepperValuePress: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperNumber: {
    width: '100%',
    textAlign: 'center',
    fontSize: 17,
    lineHeight: 22,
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
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  rirPill: {
    height: 48,
    borderRadius: 12,
  },
  rirExplainerBox: {
    padding: 14,
    gap: 4,
    marginTop: 4,
  },
  reorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 10,
  },
  reorderControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reorderBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reorderBtnText: {
    fontSize: 17,
    includeFontPadding: false,
  },
  addSetRow: {
    height: 48,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  addSetText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  exerciseFooter: {
    paddingHorizontal: 6,
    paddingTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  logAllPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logAllPillText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  bulkFeedbackText: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 2,
    fontSize: 13,
    includeFontPadding: false,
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
    includeFontPadding: false,
  },
  optionHint: {
    fontSize: 12,
    lineHeight: 16,
  },
  sheetFooterStack: {
    gap: 8,
  },
  completeBanner: {
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    gap: 8,
  },
  completeBannerText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  completeBannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  completeActionBtn: {
    minHeight: 38,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeActionText: {
    fontSize: 13,
    includeFontPadding: false,
  },
  allDonePrompt: {
    marginHorizontal: 16,
    marginBottom: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allDonePromptText: {
    fontSize: 14,
    includeFontPadding: false,
  },
});
