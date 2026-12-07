import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import type { WeightUnit, WorkoutExercise } from '../../src/domain/types';
import { findNextAutoAdvanceTarget } from '../../src/domain/workout/loggerTransitions';
import type { AnatomyRegionSpec, AnatomySide } from '../../src/graphics/anatomy/anatomyVectors';
import { isSkiaGpuAvailable } from '../../src/graphics/skiaGuard';
import {
  BrandMark,
  EditorialSurface,
  EffortlessLoggerStage,
  MuscleDiveSheet,
  SculptedAnatomyStage,
  TactileButton,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useTheme } from '../../src/theme';

type GalleryTab = 'train' | 'log' | 'lab';

const INITIAL_LOGGER_EXERCISES: readonly LoggerExerciseDraft[] = [
  {
    id: 'ex_1',
    exerciseId: 'incline_db_press',
    name: 'Incline Barbell Bench Press',
    muscleGroup: 'Chest',
    lastWeightKg: 60,
    lastReps: 7,
    targetWeightKg: 62.5,
    targetReps: 8,
    defaultRestSec: 120,
    sets: [
      { id: 's1', weightKg: 60, reps: 8, rir: 2, setType: 'working', isCompleted: true },
      { id: 's2', weightKg: 62.5, reps: 8, rir: 2, setType: 'working', isCompleted: false },
      { id: 's3', weightKg: 62.5, reps: 8, rir: 2, setType: 'working', isCompleted: false },
    ],
  },
  {
    id: 'ex_2',
    exerciseId: 'cable_fly',
    name: 'Machine Chest Fly',
    muscleGroup: 'Chest',
    lastWeightKg: 45,
    lastReps: 11,
    targetWeightKg: 47.5,
    targetReps: 12,
    defaultRestSec: 75,
    sets: [
      { id: 's4', weightKg: 47.5, reps: 12, rir: 2, setType: 'working', isCompleted: false },
      { id: 's5', weightKg: 47.5, reps: 12, rir: 1, setType: 'working', isCompleted: false },
    ],
  },
  {
    id: 'ex_3',
    exerciseId: 'back_squat',
    name: 'Barbell Back Squat',
    muscleGroup: 'Quads',
    lastWeightKg: 110,
    lastReps: 6,
    targetWeightKg: 115,
    targetReps: 6,
    defaultRestSec: 180,
    sets: [
      { id: 's6', weightKg: 115, reps: 6, rir: 2, setType: 'working', isCompleted: false },
      { id: 's7', weightKg: 115, reps: 6, rir: 1, setType: 'working', isCompleted: false },
    ],
  },
];

interface UndoSnapshot {
  readonly exercises: readonly LoggerExerciseDraft[];
  readonly activeExerciseIndex: number;
  readonly activeSetIndex: number;
}

export interface PrototypeGalleryProps {
  readonly unit?: WeightUnit;
}

/**
 * Phase 2 Gate G2 Interactive Prototype Gallery (`app/dev/PrototypeGallery.tsx`).
 * Exercises live Dark <-> Light circular wipe, sculpted 14-region anatomy + TrueSheet dive,
 * Effortless Auto-Jump Logger with reserved inline Rest Timer, SkSL shader, and Turbo Haptics.
 */
export function PrototypeGallery({ unit = 'kg' }: PrototypeGalleryProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, toggleThemeWithWipe } =
    useTheme();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<GalleryTab>('train');
  const [anatomySide, setAnatomySide] = useState<AnatomySide>('front');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('chest');
  const [inspectRegion, setInspectRegion] = useState<AnatomyRegionSpec | null>(null);

  const [exercises, setExercises] = useState<readonly LoggerExerciseDraft[]>(INITIAL_LOGGER_EXERCISES);
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [activeSetIndex, setActiveSetIndex] = useState(1);
  const [restRemainingSec, setRestRemainingSec] = useState(102);
  const [restTotalSec, setRestTotalSec] = useState(120);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);

  useEffect(() => {
    if (restRemainingSec <= 0) return undefined;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [restRemainingSec]);

  const diveExercises = useMemo(() => {
    if (!inspectRegion) return [];
    return EXERCISE_CATALOG.filter((ex) => ex.primaryMuscle === inspectRegion.canonicalMuscle)
      .slice(0, 3)
      .map((ex) => ({
        id: ex.id,
        name: ex.name,
        setsLabel: `${ex.sets} sets   ${ex.reps} reps`,
      }));
  }, [inspectRegion]);

  const handleToggleTheme = (event?: GestureResponderEvent) => {
    haptics.lightTick();
    toggleThemeWithWipe(event?.nativeEvent?.pageX ?? 200, event?.nativeEvent?.pageY ?? 64);
  };

  const updateSetField = (
    exIdx: number,
    sIdx: number,
    updater: (s: LoggerExerciseDraft['sets'][number]) => LoggerExerciseDraft['sets'][number]
  ) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i !== exIdx
          ? ex
          : {
              ...ex,
              sets: ex.sets.map((s, j) => (j !== sIdx ? s : updater(s))),
            }
      )
    );
  };

  const handleLogActiveSet = () => {
    const currentEx = exercises[activeExerciseIndex];
    const currentSet = currentEx?.sets[activeSetIndex];
    if (!currentEx || !currentSet) return;

    setUndoSnapshot({
      exercises,
      activeExerciseIndex,
      activeSetIndex,
    });

    const nextExercises = exercises.map((ex, i) =>
      i !== activeExerciseIndex
        ? ex
        : {
            ...ex,
            sets: ex.sets.map((s, j) => (j !== activeSetIndex ? s : { ...s, isCompleted: true })),
          }
    );
    setExercises(nextExercises);

    const adapted: WorkoutExercise[] = nextExercises.map((ex) => ({
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      primaryMuscle: 'chest',
      equipment: 'barbell',
      sets: ex.sets.map((s, idx) => ({
        id: s.id,
        setNumber: idx + 1,
        weightKg: s.weightKg,
        reps: s.reps,
        rir: s.rir,
        setType: s.setType,
        isCompleted: s.isCompleted,
      })),
    }));

    const transition = findNextAutoAdvanceTarget(adapted, activeExerciseIndex, activeSetIndex);
    if (transition.action === 'focus_set') {
      setActiveExerciseIndex(transition.exerciseIndex);
      setActiveSetIndex(transition.setIndex);
    }
    setRestTotalSec(currentEx.defaultRestSec);
    setRestRemainingSec(currentEx.defaultRestSec);
  };

  const handleAddSet = (exIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        const seed = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: `added_${exIdx}_${ex.sets.length + 1}`,
              weightKg: seed?.weightKg ?? ex.targetWeightKg,
              reps: seed?.reps ?? ex.targetReps,
              rir: seed?.rir ?? 2,
              setType: 'working',
              isCompleted: false,
            },
          ],
        };
      })
    );
  };

  const skiaAvailable = isSkiaGpuAvailable();

  return (
    <EditorialSurface spotX={0.5} spotY={activeTab === 'train' ? 0.42 : 0.25}>
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Quiet Top Brand + Theme Toggle Bar */}
        <View
          style={[
            styles.headerBar,
            {
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.xs,
              paddingBottom: spacing.xs,
            },
          ]}
        >
          <View style={styles.brandRow}>
            <BrandMark size={18} />
            <Text
              style={[
                styles.brandName,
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

          <Pressable
            testID="theme-wipe-toggle"
            accessibilityRole="button"
            accessibilityLabel={mode === 'dark' ? 'Switch to Museum Paper light theme' : 'Switch to Warm Obsidian dark theme'}
            hitSlop={6}
            onPress={handleToggleTheme}
            style={[
              styles.themeToggle,
              {
                minHeight: targets.min - 8,
                borderRadius: radii.pill,
                backgroundColor: palette.surfaceSubtle,
                borderColor: palette.hairline,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              {mode === 'dark' ? 'OBSIDIAN' : 'PAPER'}
            </Text>
          </Pressable>
        </View>

        {/* Active Gallery Workspace */}
        <View style={styles.workspace}>
          {activeTab === 'train' ? (
            <View style={styles.trainRoot}>
              <View
                style={[
                  styles.trainTitleRow,
                  { paddingHorizontal: spacing.xl, paddingTop: spacing.xs },
                ]}
              >
                <View>
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.heroTitle.fontSize,
                      lineHeight: typeScale.heroTitle.lineHeight,
                      letterSpacing: typeScale.heroTitle.letterSpacing,
                    }}
                  >
                    Full Body A
                  </Text>
                  <Text
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                      marginTop: spacing.xxs,
                    }}
                  >
                    Chest primary focus today
                  </Text>
                </View>
                <View style={styles.readinessCol}>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.displayMedium,
                        fontSize: typeScale.statHero.fontSize,
                        lineHeight: typeScale.statHero.lineHeight,
                      },
                    ]}
                  >
                    84
                  </Text>
                  <Text
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    Readiness
                  </Text>
                </View>
              </View>

              <SculptedAnatomyStage
                side={anatomySide}
                onChangeSide={(next) => {
                  setAnatomySide(next);
                  setSelectedRegionId(next === 'front' ? 'chest' : 'lats');
                }}
                selectedRegionId={selectedRegionId}
                focusSetsSummary="8/10 sets"
                focusRestSummary="~34h rest"
                onInspectMuscle={(region) => {
                  setSelectedRegionId(region.id);
                  setInspectRegion(region);
                }}
              />

              <View
                style={{
                  paddingHorizontal: spacing.xl,
                  paddingBottom: spacing.md,
                }}
              >
                <TactileButton
                  testID="train-begin-session-btn"
                  label="Begin Session"
                  secondaryMeta="42m  6 lifts"
                  variant="primary"
                  onPress={() => setActiveTab('log')}
                />
              </View>
            </View>
          ) : null}

          {activeTab === 'log' ? (
            <EffortlessLoggerStage
              sessionTitle="Full Body A"
              unit={unit}
              exercises={exercises}
              activeExerciseIndex={activeExerciseIndex}
              activeSetIndex={activeSetIndex}
              restRemainingSec={restRemainingSec}
              restTotalSec={restTotalSec}
              canUndoLastLog={undoSnapshot !== null}
              onSelectSet={(exIdx, sIdx) => {
                setActiveExerciseIndex(exIdx);
                setActiveSetIndex(sIdx);
              }}
              onAddSet={handleAddSet}
              onChangeWeightKg={(exIdx, sIdx, nextKg) =>
                updateSetField(exIdx, sIdx, (s) => ({ ...s, weightKg: nextKg }))
              }
              onChangeReps={(exIdx, sIdx, nextReps) =>
                updateSetField(exIdx, sIdx, (s) => ({ ...s, reps: nextReps }))
              }
              onChangeRir={(exIdx, sIdx, nextRir) =>
                updateSetField(exIdx, sIdx, (s) => ({ ...s, rir: nextRir }))
              }
              onLogActiveSet={handleLogActiveSet}
              onUndoLastLog={() => {
                if (!undoSnapshot) return;
                setExercises(undoSnapshot.exercises);
                setActiveExerciseIndex(undoSnapshot.activeExerciseIndex);
                setActiveSetIndex(undoSnapshot.activeSetIndex);
                setUndoSnapshot(null);
              }}
              onAddRestSeconds={(delta) => {
                setRestRemainingSec((prev) => prev + delta);
                setRestTotalSec((prev) => Math.max(prev, restRemainingSec + delta));
              }}
              onSkipRest={() => setRestRemainingSec(0)}
            />
          ) : null}

          {activeTab === 'lab' ? (
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingVertical: spacing.md,
                gap: spacing.md,
              }}
            >
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.displayMedium,
                  fontSize: typeScale.sheetTitle.fontSize,
                }}
              >
                Sensory &amp; Contrast Lab
              </Text>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.body.fontSize,
                }}
              >
                {`Skia GPU Shader: ${skiaAvailable ? 'Active (Graphite + Vulkan)' : 'Clean Safe Fallback'} | Mode: ${mode}`}
              </Text>

              <View
                style={[
                  styles.labCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderRadius: radii.lg,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.rowTitle.fontSize,
                  }}
                >
                  Turbo Haptics Verification
                </Text>
                <View style={[styles.hapticGrid, { gap: spacing.xs }]}>
                  <TactileButton label="Key Tap" variant="secondary" onPress={() => haptics.keyTap()} />
                  <TactileButton label="Clock Tick" variant="secondary" onPress={() => haptics.clockTick()} />
                  <TactileButton label="Log Set" variant="secondary" onPress={() => haptics.logSet()} />
                  <TactileButton label="PR Pulse" variant="secondary" onPress={() => haptics.prPulse()} />
                </View>
              </View>
            </ScrollView>
          ) : null}
        </View>

        {/* Clean 3-Tab Bottom Floor */}
        <View
          style={[
            styles.tabFloor,
            {
              backgroundColor: palette.tabBarBg,
              borderTopColor: palette.hairline,
              paddingBottom: Math.max(insets.bottom, spacing.xs),
            },
          ]}
        >
          {(['train', 'log', 'lab'] as const).map((tab) => {
            const on = activeTab === tab;
            const label = tab === 'train' ? 'Train' : tab === 'log' ? 'Log' : 'Lab';
            const iconColor = on ? palette.inkPrimary : palette.inkTertiary;
            return (
              <Pressable
                key={tab}
                testID={`gallery-tab-${tab}`}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptics.lightTick();
                  setActiveTab(tab);
                }}
                style={[styles.tabBtn, { minHeight: targets.primary }]}
              >
                {on ? (
                  <View style={[styles.tabIndicator, { backgroundColor: palette.accent }]} />
                ) : null}
                {tab === 'train' ? (
                  <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                    <Path
                      d="M9 2.2L15 5.6V12.4L9 15.8L3 12.4V5.6L9 2.2Z"
                      stroke={iconColor}
                      strokeWidth="1.55"
                    />
                    <Circle cx="9" cy="9" r="2" fill={iconColor} />
                  </Svg>
                ) : tab === 'log' ? (
                  <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                    <Rect
                      x="3.2"
                      y="3.8"
                      width="11.6"
                      height="10.4"
                      rx="2.2"
                      stroke={iconColor}
                      strokeWidth="1.5"
                    />
                    <Path
                      d="M6.5 9H11.5M9 6.5V11.5"
                      stroke={iconColor}
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </Svg>
                ) : (
                  <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
                    <Path
                      d="M3.2 12.8L7.2 8.8L10.3 11.4L14.8 5.6"
                      stroke={iconColor}
                      strokeWidth="1.55"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
                <Text
                  style={{
                    color: on ? palette.inkPrimary : palette.inkSecondary,
                    fontFamily: on ? fonts.sansSemiBold : fonts.sansMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                    marginTop: 4,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <MuscleDiveSheet
          visible={inspectRegion !== null}
          muscleTitle={inspectRegion?.label ?? 'Pectoralis Major'}
          bestE1rmKg={88.5}
          lastWeightKg={60}
          lastReps={7}
          unit={unit}
          exercises={diveExercises}
          onDismiss={() => setInspectRegion(null)}
          onStartMuscle={() => {
            setInspectRegion(null);
            setActiveTab('log');
          }}
          onOpenHistory={() => {
            setInspectRegion(null);
            setActiveTab('lab');
          }}
          onSelectExercise={() => {
            setInspectRegion(null);
            setActiveTab('log');
          }}
        />
      </View>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandName: {
    letterSpacing: 1.4,
  },
  themeToggle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  workspace: {
    flex: 1,
  },
  trainRoot: {
    flex: 1,
  },
  trainTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  readinessCol: {
    alignItems: 'flex-end',
  },
  labCard: {
    borderWidth: 1,
  },
  hapticGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tabFloor: {
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabIndicator: {
    position: 'absolute',
    top: 0,
    width: 28,
    height: 2,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
