import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from 'react-native-reanimated';
import {
  initialWindowMetrics,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  computeWorkoutVolumeKg,
  getSetTonnageKg,
} from '../../src/domain/analytics';
import {
  EXERCISE_CATALOG,
  getExerciseById,
} from '../../src/domain/exercises/catalog';
import {
  EMPTY_METRIC,
  formatLoadNumber,
  formatMuscleLabel,
  formatPrevSet,
  formatSetCount,
  formatTonnage,
  unitToKg,
} from '../../src/domain/formatters';
import { isBarbellExercise } from '../../src/domain/plates';
import { evaluateExerciseProgression } from '../../src/domain/progression';
import type { SetType, WorkoutExercise, WorkoutSet } from '../../src/domain/types';
import { getPreviousExerciseSets } from '../../src/domain/workout';
import {
  findNextAutoAdvanceTarget,
  getInitialCollapsedExerciseIds,
  isExerciseCompleted,
} from '../../src/domain/workout/loggerTransitions';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useKeypadStore } from '../../src/state/keypadStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveRestTimerPill } from '../../src/ui/clocks/LiveRestTimerPill';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import {
  CheckIcon,
  ChevronLeftIcon,
  HistoryIcon,
  MoreIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
} from '../../src/ui/icons/HakiIcons';
import { CustomKeypad } from '../../src/ui/keypad/CustomKeypad';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';
import { FinishWorkoutChainSheet } from '../../src/ui/workout/FinishWorkoutChainSheet';
import { QuickLiftHistorySheet } from '../../src/ui/workout/QuickLiftHistorySheet';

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
 *   bottom Ember laser rule, deterministic auto-advance + final-set collapse, and `282 dp` CustomKeypad.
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

  const logSet = useActiveSessionStore((s) => s.logSet);
  const applyExercisePrescription = useActiveSessionStore((s) => s.applyExercisePrescription);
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

  const draft = useKeypadStore((s) => s.draft);
  const openKeypad = useKeypadStore((s) => s.open);
  const closeKeypad = useKeypadStore((s) => s.close);
  const pressDigit = useKeypadStore((s) => s.pressDigit);
  const pressBackspace = useKeypadStore((s) => s.backspace);
  const pressStep = useKeypadStore((s) => s.step);
  const copyPrevToKeypad = useKeypadStore((s) => s.copyPrev);
  const switchField = useKeypadStore((s) => s.switchField);
  const selectRir = useKeypadStore((s) => s.setRir);
  const validateAndPrepareLog = useKeypadStore((s) => s.validateAndPrepareLog);

  const [finishSheetVisible, setFinishSheetVisible] = useState(false);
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
    activeSession ? getInitialCollapsedExerciseIds(activeSession.exercises) : {}
  );
  const initializedSessionIdRef = useRef<string | null>(activeSession?.id ?? null);

  useEffect(() => {
    if (!activeSession) return;
    if (initializedSessionIdRef.current !== activeSession.id) {
      initializedSessionIdRef.current = activeSession.id;
      setCollapsedMap(getInitialCollapsedExerciseIds(activeSession.exercises));
    }
  }, [activeSession]);

  useEffect(() => {
    return () => {
      closeKeypad();
    };
  }, [closeKeypad]);

  // Smoothly scroll focused exercise into upper third when focus changes
  useEffect(() => {
    if (!draft || !activeSession) return;
    if (draft.exerciseIndex >= 0 && draft.exerciseIndex < activeSession.exercises.length) {
      try {
        listRef.current?.scrollToIndex({
          index: draft.exerciseIndex,
          animated: !reducedMotion,
          viewPosition: 0.12,
        });
      } catch {
        // Ignore if FlashList hasn't measured yet
      }
    }
  }, [draft?.exerciseIndex, draft?.setIndex, activeSession, reducedMotion, draft]);

  // Header telemetry + progress ratio
  const headerMetrics = useMemo(() => {
    if (!activeSession) {
      return { completedWorking: 0, totalWorking: 0, tonnageCompact: '0', progressPct: 0 };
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
      progressPct:
        totalWorking > 0 ? Math.min(100, Math.round((completedWorking / totalWorking) * 100)) : 0,
    };
  }, [activeSession, unit]);

  const stepValue = unit === 'lb' ? weightIncrementLb : weightIncrementKg;

  // Resolve metadata for currently focused set (for Live Plate Strip, Copy Prev, and LOG key badge)
  const focusedContext = useMemo(() => {
    if (!draft || !activeSession) {
      return {
        setRow: null as WorkoutSet | null,
        isBarbell: false,
        prevWeightKg: null as number | null,
        prevReps: null as number | null,
        setBadgeLabel: undefined as string | undefined,
      };
    }
    const ex = activeSession.exercises[draft.exerciseIndex];
    const setRow = ex?.sets[draft.setIndex] ?? null;
    if (!ex || !setRow) {
      return {
        setRow: null,
        isBarbell: false,
        prevWeightKg: null,
        prevReps: null,
        setBadgeLabel: undefined,
      };
    }

    const catalogDef = getExerciseById(ex.exerciseId, profile?.customExercises ?? []);
    const barbell = isBarbellExercise(catalogDef?.equipment, ex.name);

    let workingIdx = 0;
    for (let i = 0; i <= draft.setIndex; i += 1) {
      if (ex.sets[i]?.setType !== 'warmup') workingIdx += 1;
    }
    const badge = getSetBadgeLabel(setRow, workingIdx);

    const prevSets = getPreviousExerciseSets(
      profile?.workouts ?? [],
      ex.exerciseId,
      profile?.customExercises ?? []
    );
    const prevSet =
      setRow.setType === 'warmup'
        ? null
        : prevSets[Math.max(0, workingIdx - 1)] ?? null;

    // Also compare against immediately preceding set in same exercise for barbell plate diff
    const priorSameExSet = draft.setIndex > 0 ? ex.sets[draft.setIndex - 1] ?? null : null;
    const diffWeightKg =
      priorSameExSet?.weightKg ?? prevSet?.weightKg ?? null;

    return {
      setRow,
      isBarbell: barbell,
      prevWeightKg: prevSet?.weightKg ?? diffWeightKg,
      prevReps: prevSet?.reps ?? null,
      setBadgeLabel: badge,
    };
  }, [draft, activeSession, profile?.customExercises, profile?.workouts]);

  const handleKeypadLogSet = async (): Promise<void> => {
    const activeDraft = useKeypadStore.getState().draft;
    if (!activeDraft) return;
    const committed = validateAndPrepareLog(unit);
    if (!committed || !committed.ok) {
      haptics.destructiveConfirm();
      return;
    }
    haptics.confirm();
    await logSet({
      exerciseIndex: activeDraft.exerciseIndex,
      setIndex: activeDraft.setIndex,
      weightKg: committed.weightKg,
      reps: committed.reps,
      rir: activeDraft.rir,
    });

    const updatedSession = useActiveSessionStore.getState().activeSession;
    if (!updatedSession) {
      closeKeypad();
      return;
    }

    const transition = findNextAutoAdvanceTarget(
      updatedSession.exercises,
      activeDraft.exerciseIndex,
      activeDraft.setIndex
    );

    if (transition.collapsedExerciseId) {
      setCollapsedMap((prev) => ({
        ...prev,
        [transition.collapsedExerciseId!]: true,
      }));
    }

    if (transition.action === 'focus_set') {
      const targetEx = updatedSession.exercises[transition.exerciseIndex];
      const targetSet = targetEx?.sets[transition.setIndex];
      if (targetEx && targetSet) {
        // Ensure target exercise is expanded before focusing its set
        setCollapsedMap((prev) =>
          prev[targetEx.id] ? { ...prev, [targetEx.id]: false } : prev
        );
        openKeypad({
          exerciseIndex: transition.exerciseIndex,
          setIndex: transition.setIndex,
          field: targetEx.bodyweight ? 'reps' : 'weight',
          weightKg: targetSet.weightKg,
          reps: targetSet.reps,
          rir: targetSet.rir ?? null,
          isBodyweight: Boolean(targetEx.bodyweight),
          unit,
        });
        return;
      }
    }

    closeKeypad();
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
    });
    const progressionDue =
      prescription.status === 'progress_load' || prescription.status === 'progress_reps';
    const hasApplyableTarget =
      prescription.status !== 'baseline' &&
      ex.sets.some((s) => !s.isCompleted && s.setType !== 'warmup');

    const workingSets = ex.sets.filter((s) => s.setType !== 'warmup');
    const completedWorkingCount = workingSets.filter((s) => s.isCompleted).length;
    const allDone = isExerciseCompleted(ex);
    const hasActiveKeypadFocus = draft?.exerciseIndex === exIdx;
    const isCollapsed = Boolean(collapsedMap[ex.id]) && !hasActiveKeypadFocus;
    const hasPR = workingSets.some((s) => s.isCompleted && s.isPR);

    const exVolumeKg = workingSets.reduce((sum, s) => sum + getSetTonnageKg(s), 0);
    const exTonnageCompact = exVolumeKg > 0 ? formatTonnage(exVolumeKg, unit).compact : null;
    const stickyNote = exerciseStickyNotes[ex.exerciseId] ?? '';

    const targetLabel = allDone
      ? 'Done'
      : ex.targetReps ?? `${workingSets.length}×`;

    const catalogEntry = getExerciseById(ex.exerciseId, profile?.customExercises ?? []);
    const equipmentTag = (catalogEntry?.equipment ?? (ex.bodyweight ? 'Bodyweight' : 'Strength')).toUpperCase();
    const resolvedMuscle = ex.primaryMuscle ?? catalogEntry?.primaryMuscle;
    const muscleTag = resolvedMuscle ? formatMuscleLabel(resolvedMuscle).toUpperCase() : 'FULL BODY';
    const exerciseMetaLine = ex.targetReps
      ? `${equipmentTag} · ${muscleTag} · TARGET ${ex.targetReps}`
      : `${equipmentTag} · ${muscleTag}`;

    let workingCounter = 0;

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
            boxShadow: tokens.shadow.surface,
          },
          isCollapsed && allDone && styles.forgedDeckCollapsed,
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

        {/* Sculpted Deck Header */}
        <View style={[styles.exerciseHeader, isCollapsed && allDone && styles.exerciseHeaderCollapsed]}>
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
                setCollapsedMap((prev) => ({ ...prev, [ex.id]: false }));
              } else {
                closeKeypad();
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
              <Text
                numberOfLines={isCollapsed ? 1 : 2}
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
            <Text
              numberOfLines={1}
              style={[
                styles.collapsedSummary,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {isCollapsed
                ? `${completedWorkingCount}/${workingSets.length} ${formatSetCount(workingSets.length).replace(/^\d+\s/, '')}${exTonnageCompact ? ` · ${exTonnageCompact}` : ''}${ex.supersetGroupId ? ' · Superset' : ''}`
                : exerciseMetaLine}
            </Text>
          </Pressable>

          <View style={styles.exerciseHeaderRight}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Toggle collapse for ${ex.name}`}
              hitSlop={HIT_SLOP_48}
              onPress={() => {
                haptics.lightTick();
                setCollapsedMap((prev) => ({ ...prev, [ex.id]: !isCollapsed }));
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

            {!isCollapsed && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Lift history and notes for ${ex.name}`}
                hitSlop={HIT_SLOP_48}
                onPress={() => {
                  haptics.lightTick();
                  closeKeypad();
                  setHistoryPeekExercise(ex);
                }}
                style={styles.headerIconBtn}
              >
                <HistoryIcon
                  size={18}
                  color={stickyNote ? tokens.color.accent.ember : tokens.color.text.secondary}
                />
              </Pressable>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Exercise options for ${ex.name}`}
              onPress={() => {
                haptics.lightTick();
                closeKeypad();
                setExerciseOptionsIndex(exIdx);
              }}
              style={styles.moreBtn48}
            >
              <MoreIcon size={20} color={tokens.color.text.secondary} />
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
            {/* Live Intelligence Strip — Double Progression + RIR Autoregulation + 1-Tap Apply */}
            <View
              style={[
                styles.intelStrip,
                {
                  backgroundColor: tokens.color.bg.well,
                  borderRadius: tokens.radius.md,
                  boxShadow: tokens.shadow.well,
                },
              ]}
            >
              <Text
                numberOfLines={2}
                style={[
                  styles.intelText,
                  {
                    color:
                      prescription.status === 'baseline'
                        ? tokens.color.text.muted
                        : progressionDue || prescription.isPlateau
                          ? tokens.color.accent.ember
                          : tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {prescription.summaryText}
              </Text>
              {hasApplyableTarget && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Apply target to ${ex.name}`}
                  hitSlop={HIT_SLOP_48}
                  onPress={() => {
                    haptics.confirm();
                    void applyExercisePrescription(exIdx, {
                      weightKg: prescription.targetKg,
                      reps: prescription.targetReps,
                      rir: prescription.targetRir,
                    });
                  }}
                  style={[
                    styles.applyChip,
                    {
                      backgroundColor: tokens.color.accent.emberTint,
                      borderRadius: tokens.radius.xs,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.applyChipText,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    Apply
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Optional Global Sticky Technique Note Preview */}
            {stickyNote.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit technique note for ${ex.name}`}
                onPress={() => {
                  haptics.lightTick();
                  closeKeypad();
                  setHistoryPeekExercise(ex);
                }}
                style={styles.stickyNotePreview}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.stickyNoteText,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {`Note: ${stickyNote}`}
                </Text>
              </Pressable>
            )}

            {/* Fixed 6-Column Ledger Headers: SET 32 | PREV 78 | KG flex | REPS flex | RIR 38 | LOG 48 */}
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
                  styles.colValue,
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
                  styles.colValue,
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
              const isRowFocused =
                draft?.exerciseIndex === exIdx && draft?.setIndex === sIdx;
              const isWeightFocused = isRowFocused && draft?.field === 'weight';
              const isRepsFocused = isRowFocused && draft?.field === 'reps';
              const hasValidationError =
                isRowFocused && Boolean(draft?.validationBanner);

              const prevSet =
                setRow.setType === 'warmup'
                  ? null
                  : prevSets[Math.max(0, workingCounter - 1)] ?? null;
              const prevBase = formatPrevSet(prevSet, Boolean(ex.bodyweight), unit);
              const hasPrevData = prevBase !== EMPTY_METRIC && Boolean(prevSet);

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

              const activeRir = isRowFocused ? draft?.rir : setRow.rir;
              const rirText =
                activeRir !== null && activeRir !== undefined
                  ? activeRir >= 3
                    ? '3+'
                    : String(activeRir)
                  : EMPTY_METRIC;

              const valueInkColor =
                setRow.isCompleted || isRowFocused
                  ? tokens.color.text.primary
                  : tokens.color.text.dimmed;

              const parsedDraftWeight = isRowFocused ? parseFloat(draft?.weightText ?? '') : NaN;
              const activeWeightKg =
                isRowFocused && Number.isFinite(parsedDraftWeight) && parsedDraftWeight > 0
                  ? unitToKg(parsedDraftWeight, unit)
                  : setRow.weightKg;
              const weightDeltaKg =
                !ex.bodyweight &&
                prevSet?.weightKg != null &&
                activeWeightKg != null &&
                activeWeightKg - prevSet.weightKg >= 0.05
                  ? activeWeightKg - prevSet.weightKg
                  : null;

              const rowBgColor = isRowFocused
                ? tokens.color.accent.emberTint
                : setRow.isCompleted
                  ? tokens.color.bg.completedWash
                  : tokens.color.bg.surface1;

              const isSpecialSetType = setRow.setType !== 'working';
              const isIntensityType = setRow.setType === 'drop' || setRow.setType === 'failure';

              const activeCellErrorStyle: TextStyle | undefined =
                hasValidationError
                  ? {
                      textDecorationLine: 'underline',
                      textDecorationStyle: 'dashed',
                    }
                  : undefined;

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
                    if (isRowFocused) closeKeypad();
                    void deleteSet(exIdx, sIdx);
                  }}
                >
                  <View style={[styles.setRowOuter, { backgroundColor: rowBgColor }]}>
                    {/* Inset 14 dp hairline divider between peer rows */}
                    {sIdx > 0 && !isRowFocused && (
                      <View
                        style={[
                          styles.insetRowHairline,
                          { backgroundColor: tokens.color.border.hairline },
                        ]}
                      />
                    )}

                    {/* THE DATUM RAIL (3 dp vertical Ember index bar on focused row start edge) */}
                    {isRowFocused && (
                      <View
                        style={[
                          styles.datumRail,
                          {
                            width: tokens.touch.datumRailWidth,
                            backgroundColor: tokens.color.accent.ember,
                          },
                        ]}
                      />
                    )}

                    <View style={styles.setRowInner}>
                      {/* SET (32 dp) with inline W / D / F micro-badges */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Set ${badge} type options`}
                        hitSlop={HIT_SLOP_48}
                        onPress={() => {
                          haptics.lightTick();
                          closeKeypad();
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
                                  : isRowFocused
                                    ? tokens.color.text.primary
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

                      {/* PREV (78 dp) — Tappable to copy directly into KG / REPS */}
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
                          openKeypad({
                            exerciseIndex: exIdx,
                            setIndex: sIdx,
                            field: ex.bodyweight ? 'reps' : 'weight',
                            weightKg: prevSet.weightKg,
                            reps: prevSet.reps,
                            rir: prevSet.rir ?? null,
                            isBodyweight: Boolean(ex.bodyweight),
                            unit,
                          });
                        }}
                        style={[styles.colPrev, styles.prevCell]}
                      >
                        <Text
                          numberOfLines={1}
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

                      {/* KG (flex) — Borderless idle; recessed bg.well + 2dp Ember bottom laser rule ONLY when focused */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${unit} for set ${badge}`}
                        onPress={() => {
                          haptics.keyTap();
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
                          styles.colValue,
                          styles.valueCell,
                          isWeightFocused && {
                            backgroundColor: tokens.color.bg.well,
                            borderRadius: tokens.radius.sm,
                            boxShadow: tokens.shadow.well,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.cellMono,
                            {
                              color: valueInkColor,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                              fontSize: tokens.typography.size.cell,
                            },
                            isWeightFocused && activeCellErrorStyle,
                          ]}
                        >
                          {weightValueText}
                        </Text>
                        {isWeightFocused && (
                          <View
                            style={[
                              styles.laserRule,
                              {
                                backgroundColor: hasValidationError
                                  ? tokens.color.semantic.danger
                                  : tokens.color.accent.ember,
                              },
                            ]}
                          />
                        )}
                      </Pressable>

                      {/* REPS (flex) — Borderless idle; recessed bg.well + 2.5dp Ember bottom laser rule ONLY when focused */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit reps for set ${badge}`}
                        onPress={() => {
                          haptics.keyTap();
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
                          styles.colValue,
                          styles.valueCell,
                          isRepsFocused && {
                            backgroundColor: tokens.color.bg.well,
                            borderRadius: tokens.radius.sm,
                            boxShadow: tokens.shadow.well,
                          },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.cellMono,
                            {
                              color: valueInkColor,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                              fontSize: tokens.typography.size.cell,
                            },
                            isRepsFocused && activeCellErrorStyle,
                          ]}
                        >
                          {repsValueText}
                        </Text>
                        {isRepsFocused && (
                          <View
                            style={[
                              styles.laserRule,
                              {
                                backgroundColor: hasValidationError
                                  ? tokens.color.semantic.danger
                                  : tokens.color.accent.ember,
                              },
                            ]}
                          />
                        )}
                      </Pressable>

                      {/* RIR (38 dp) */}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Edit RIR for set ${badge}`}
                        onPress={() => {
                          haptics.keyTap();
                          openKeypad({
                            exerciseIndex: exIdx,
                            setIndex: sIdx,
                            field: isRowFocused ? draft.field : 'reps',
                            weightKg: setRow.weightKg,
                            reps: setRow.reps,
                            rir: setRow.rir ?? null,
                            isBodyweight: Boolean(ex.bodyweight),
                            unit,
                          });
                        }}
                        style={styles.colRir}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.rirCellText,
                            {
                              color:
                                activeRir !== null && activeRir !== undefined
                                  ? tokens.color.text.secondary
                                  : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {rirText}
                        </Text>
                      </Pressable>

                      {/* DONE (48 dp tap zone): Unchecked 2px border.control ring (26dp) -> Filled Ember Check (24dp) */}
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
                            haptics.keyTap();
                            openKeypad({
                              exerciseIndex: exIdx,
                              setIndex: sIdx,
                              field: ex.bodyweight ? 'reps' : 'weight',
                              weightKg: setRow.weightKg,
                              reps: setRow.reps,
                              rir: setRow.rir ?? null,
                              isBodyweight: Boolean(ex.bodyweight),
                              unit,
                            });
                            return;
                          }
                          haptics.confirm();
                          void toggleSetCompleted(exIdx, sIdx);
                        }}
                        style={styles.colDone}
                      >
                        {setRow.isCompleted ? (
                          <View
                            style={[
                              styles.doneFilledCircle,
                              { backgroundColor: tokens.color.accent.emberFill },
                            ]}
                          >
                            <CheckIcon
                              size={15}
                              color={tokens.color.accent.onEmber}
                              strokeWidth={2.5}
                            />
                          </View>
                        ) : (
                          <View
                            style={[
                              styles.doneUncheckedRing,
                              { borderColor: tokens.color.border.control },
                            ]}
                          />
                        )}
                      </Pressable>
                    </View>
                  </View>
                </SwipeRow>
              );
            })}

            {/* Fixed-height validation slot (0 px bounce when invalid weight/reps entered) */}
            <View style={styles.validationSlot}>
              {hasActiveKeypadFocus && draft?.validationBanner && (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.validationText,
                    { color: tokens.color.semantic.danger },
                  ]}
                >
                  {draft.validationBanner}
                </Text>
              )}
            </View>

            {/* Full-Width Borderless + Add set Row (48 dp height) */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add set to ${ex.name}`}
              onPress={() => {
                haptics.lightTick();
                void addSetToExercise(exIdx);
              }}
              style={styles.addSetRow}
            >
              <PlusIcon size={15} color={tokens.color.text.muted} />
              <Text
                style={[
                  styles.addSetText,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                  },
                ]}
              >
                Add set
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
            {/* Uncluttered 60dp Active-Session Header + 2dp Ember Progress Hairline */}
            <View
              style={[
                styles.stickyHeader,
                { backgroundColor: tokens.color.bg.canvas },
              ]}
            >
              <View style={styles.headerRow}>
                {/* Start: Back Chevron (48×48 dp) */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  onPress={() => {
                    haptics.lightTick();
                    closeKeypad();
                    navigation.goBack();
                  }}
                  style={styles.backBtn48}
                >
                  <ChevronLeftIcon size={22} color={tokens.color.text.primary} />
                </Pressable>

                {/* Center: Two-line Session Title (17.5 sp Bold) + Mono Stats (12.5 sp) */}
                <View style={styles.headerCenter}>
                  <Text
                    numberOfLines={2}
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
                    <LiveSessionClock compact fontSize={12.5} />
                    <Text
                      style={[
                        styles.headerMetricsMono,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {`· ${headerMetrics.completedWorking}/${headerMetrics.totalWorking} · ${headerMetrics.tonnageCompact}`}
                    </Text>
                  </View>
                </View>

                {/* End: Icon-only Pause/Play (40×40, 48dp hitSlop) + Explicit text Finish (bg.surface2, NEVER Ember) */}
                <View style={styles.headerActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      activeSession.isPaused ? 'Resume session timer' : 'Pause session timer'
                    }
                    hitSlop={HIT_SLOP_48}
                    onPress={() => {
                      haptics.lightTick();
                      if (activeSession.isPaused) {
                        void resumeSession();
                      } else {
                        void pauseSession();
                      }
                    }}
                    style={[
                      styles.pauseBtn,
                      {
                        backgroundColor: activeSession.isPaused
                          ? tokens.color.accent.emberTint
                          : tokens.color.bg.surface2,
                        borderRadius: tokens.radius.md,
                        boxShadow: tokens.shadow.surface,
                      },
                    ]}
                  >
                    {activeSession.isPaused ? (
                      <PlayIcon size={18} color={tokens.color.accent.ember} />
                    ) : (
                      <PauseIcon size={18} color={tokens.color.text.primary} />
                    )}
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Finish workout"
                    hitSlop={HIT_SLOP_48}
                    onPress={() => {
                      haptics.lightTick();
                      closeKeypad();
                      setFinishSheetVisible(true);
                    }}
                    style={[
                      styles.finishBtn,
                      {
                        backgroundColor: tokens.color.bg.surface2,
                        borderRadius: tokens.radius.md,
                        boxShadow: tokens.shadow.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.finishBtnText,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      Finish
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Full-Width 2dp Session Progress Hairline */}
              <View
                style={[
                  styles.headerProgressTrack,
                  { backgroundColor: tokens.color.border.hairline },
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
                    boxShadow: tokens.shadow.surface,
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
                renderItem={renderExerciseSection}
                extraData={{ draft, exerciseStickyNotes, collapsedMap }}
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: draft ? 48 : 96 + insets.bottom },
                ]}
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

            {/* Docked Rest Pill (only when keypad is closed) OR 282dp Machined CustomKeypad */}
            <View style={styles.bottomDock}>
              {!draft && <LiveRestTimerPill />}
              <CustomKeypad
                draft={draft}
                unit={unit}
                stepValue={stepValue}
                isSetAlreadyLogged={Boolean(focusedContext.setRow?.isCompleted)}
                isBarbell={focusedContext.isBarbell}
                prevWeightKg={focusedContext.prevWeightKg}
                prevReps={focusedContext.prevReps}
                setBadgeLabel={focusedContext.setBadgeLabel}
                onDigit={pressDigit}
                onBackspace={pressBackspace}
                onStep={(dir, overrideStep) =>
                  pressStep(dir, overrideStep ?? stepValue)
                }
                onCopyPrev={() =>
                  copyPrevToKeypad(
                    focusedContext.prevWeightKg,
                    focusedContext.prevReps,
                    unit
                  )
                }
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
  },
  headerRow: {
    minHeight: 60,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backBtn48: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    gap: 2,
  },
  sessionTitle: {
    fontSize: 17.5,
    lineHeight: 22,
    letterSpacing: -0.25,
    includeFontPadding: false,
  },
  metricsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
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
    paddingEnd: 8,
  },
  pauseBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtn: {
    height: 40,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishBtnText: {
    fontSize: 14,
    includeFontPadding: false,
  },
  headerProgressTrack: {
    height: 2.5,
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
    paddingTop: 12,
  },
  forgedDeck: {
    position: 'relative',
    marginHorizontal: 12,
    marginBottom: 14,
    paddingTop: 12,
    paddingBottom: 6,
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
    paddingStart: 14,
    paddingEnd: 4,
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
  collapsedSummary: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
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
  moreBtn48: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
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
  stickyNotePreview: {
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  stickyNoteText: {
    fontSize: 12.5,
    lineHeight: 17,
    includeFontPadding: false,
  },
  colHeaderRow: {
    paddingHorizontal: 14,
    paddingBottom: 6,
    minHeight: 22,
    flexDirection: 'row',
    alignItems: 'center',
  },
  colHeadText: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.9,
    textAlign: 'center',
    includeFontPadding: false,
  },
  colSet: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setTypeBadgeBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colPrev: {
    width: 74,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  colPrevHeader: {
    width: 74,
    textAlign: 'left',
  },
  colValue: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colRir: {
    width: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colDoneHeader: {
    width: 46,
    textAlign: 'center',
  },
  colDone: {
    width: 46,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRowOuter: {
    position: 'relative',
    minHeight: 54,
    justifyContent: 'center',
  },
  insetRowHairline: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 0.75,
  },
  datumRail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    zIndex: 2,
  },
  setRowInner: {
    paddingHorizontal: 14,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
  },
  setIndexText: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevCell: {
    minHeight: 40,
    paddingEnd: 4,
    gap: 1,
  },
  prevMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  prevDeltaMono: {
    fontSize: 10.5,
    lineHeight: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  valueCell: {
    height: 40,
    marginHorizontal: 3,
    position: 'relative',
    overflow: 'hidden',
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
  doneUncheckedRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
  },
  doneFilledCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  validationSlot: {
    height: 18,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  validationText: {
    fontSize: 12,
    fontWeight: '500',
    includeFontPadding: false,
  },
  addSetRow: {
    height: 48,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addSetText: {
    fontSize: 14,
    fontWeight: '500',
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
