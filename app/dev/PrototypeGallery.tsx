import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import type { WeightUnit, WorkoutExercise } from '../../src/domain/types';
import { findNextAutoAdvanceTarget } from '../../src/domain/workout/loggerTransitions';
import type { AnatomyRegionSpec, AnatomySide } from '../../src/graphics/anatomy/anatomyVectors';
import { isSkiaGpuAvailable } from '../../src/graphics/skiaGuard';
import {
  ArchivalPixelSeal,
  BrandMark,
  EarnedVfxBurst,
  EditorialSurface,
  EditorialToggleRow,
  EffortlessLoggerStage,
  MuscleDiveSheet,
  SculptedAnatomyStage,
  SlidingTrackSelector,
  TactileButton,
  type LoggerExerciseDraft,
  type VfxTier,
} from '../../src/kit';
import { getHapticsEngineMode, haptics } from '../../src/native/haptics';
import { useTheme } from '../../src/theme';

type GalleryTab = 'train' | 'log' | 'lab';
const TAB_ORDER: readonly GalleryTab[] = ['train', 'log', 'lab'];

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
 * Phase 2/Brick 0 Interactive Prototype Gallery (`app/dev/PrototypeGallery.tsx`).
 * Showcases 3-Plane Machined Carbon & Embossed Cotton Paper parity, fluid 120Hz Reanimated
 * tab/screen choreography, 3-Tier Skia Atlas Sakuga, 16x16 Pixel-Foil Seals,
 * Gliding Track Selectors, and Effortless Auto-Jump Logger validation.
 */
export function PrototypeGallery({ unit = 'kg' }: PrototypeGalleryProps): React.JSX.Element {
  const {
    mode,
    palette,
    fonts,
    typeScale,
    radii,
    spacing,
    targets,
    motion,
    elevation,
    toggleThemeWithWipe,
  } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<GalleryTab>('train');
  const [floorWidth, setFloorWidth] = useState(360);
  const [anatomySide, setAnatomySide] = useState<AnatomySide>('front');
  const [selectedRegionId, setSelectedRegionId] = useState<string>('chest');
  const [inspectRegion, setInspectRegion] = useState<AnatomyRegionSpec | null>(null);

  const [exercises, setExercises] = useState<readonly LoggerExerciseDraft[]>(INITIAL_LOGGER_EXERCISES);
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [activeSetIndex, setActiveSetIndex] = useState(1);
  const [restRemainingSec, setRestRemainingSec] = useState(102);
  const [restTotalSec, setRestTotalSec] = useState(120);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [autoRestEnabled, setAutoRestEnabled] = useState(true);
  const [chimeEnabled, setChimeEnabled] = useState(true);
  const [labVfxCount, setLabVfxCount] = useState(0);
  const [labVfxTier, setLabVfxTier] = useState<VfxTier>(2);
  const [labTrackMode, setLabTrackMode] = useState('steady');
  const [lastHapticLabel, setLastHapticLabel] = useState<string>('Tap any cue to feel response');

  const tabIndexValue = useSharedValue(0);

  useEffect(() => {
    const idx = TAB_ORDER.indexOf(activeTab);
    if (reducedMotion) {
      tabIndexValue.value = idx;
      return;
    }
    tabIndexValue.value = withSpring(idx, motion.springs.switch);
  }, [activeTab, reducedMotion, tabIndexValue, motion.springs.switch]);

  useEffect(() => {
    if (restRemainingSec <= 0) return undefined;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [restRemainingSec]);

  const tabWidth = Math.max(80, floorWidth / TAB_ORDER.length);
  const indicatorWidth = 34;

  const slidingTabIndicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth,
    transform: [
      {
        translateX: tabIndexValue.value * tabWidth + (tabWidth - indicatorWidth) * 0.5,
      },
    ],
  }));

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
    if (autoRestEnabled) {
      setRestTotalSec(currentEx.defaultRestSec);
      setRestRemainingSec(currentEx.defaultRestSec);
    } else {
      setRestRemainingSec(0);
    }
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

  const triggerLabFeedback = (label: string, fn: () => void, emitVfx = false) => {
    fn();
    setLastHapticLabel(`Fired: ${label}`);
    if (emitVfx) {
      setLabVfxCount((prev) => prev + 1);
    }
  };

  const skiaAvailable = isSkiaGpuAvailable();
  const hapticsMode = getHapticsEngineMode();
  const hapticsModeLabel =
    hapticsMode === 'turbo_jsi'
      ? 'TurboHaptics JSI Native'
      : hapticsMode === 'android_lra_fallback'
        ? 'Android LRA Pulse Fallback'
        : hapticsMode === 'expo_haptics'
          ? 'Expo Haptics'
          : 'Web Preview (Silent)';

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
            accessibilityLabel={
              mode === 'dark' ? 'Switch to Embossed Cotton Paper light theme' : 'Switch to Carbon Pitch dark theme'
            }
            hitSlop={6}
            onPress={handleToggleTheme}
            style={[
              styles.themeToggle,
              {
                minHeight: targets.min,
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
              {mode === 'dark' ? 'CARBON' : 'PAPER'}
            </Text>
          </Pressable>
        </View>

        {/* Active Gallery Workspace with Calm Critically-Damped Reveal */}
        <View style={styles.workspace}>
          {activeTab === 'train' ? (
            <Animated.View
              key="tab-train"
              entering={
                reducedMotion
                  ? undefined
                  : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
              }
              style={styles.trainRoot}
            >
              <View
                style={[
                  styles.trainTitleRow,
                  { paddingHorizontal: spacing.xl, paddingTop: spacing.xs },
                ]}
              >
                <View style={styles.trainTitleCopy}>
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
                  secondaryMeta="42m  /  6 lifts"
                  variant="primary"
                  onPress={() => setActiveTab('log')}
                />
              </View>
            </Animated.View>
          ) : null}

          {activeTab === 'log' ? (
            <Animated.View
              key="tab-log"
              entering={
                reducedMotion
                  ? undefined
                  : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
              }
              style={styles.trainRoot}
            >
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
            </Animated.View>
          ) : null}

          {activeTab === 'lab' ? (
            <Animated.View
              key="tab-lab"
              entering={
                reducedMotion
                  ? undefined
                  : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
              }
              style={styles.trainRoot}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                  paddingHorizontal: spacing.xl,
                  paddingVertical: spacing.lg,
                  gap: spacing.lg,
                }}
              >
                <View>
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.displayMedium,
                      fontSize: typeScale.sheetTitle.fontSize,
                    }}
                  >
                    Sensory &amp; Motion Lab
                  </Text>
                  <Text
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                      marginTop: spacing.xxs,
                    }}
                  >
                    {`Shader: ${skiaAvailable ? 'Skia v3 Active' : 'Safe Surface (Rebuild APK for Skia v3)'}`}
                  </Text>
                  <Text
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                      marginTop: 2,
                    }}
                  >
                    {`Haptics: ${hapticsModeLabel}`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.labCard,
                    elevation.surface,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.hairline,
                      borderTopColor: palette.specularRim,
                      borderRadius: radii.lg,
                      padding: spacing.lg,
                      gap: spacing.md,
                    },
                  ]}
                >
                  <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
                    <Defs>
                      <LinearGradient id="labCardTactileGrad" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.9" />
                        <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="1" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" rx={radii.lg} fill="url(#labCardTactileGrad)" />
                  </Svg>
                  <View style={styles.labCardHeadRow}>
                    <View style={styles.labCardHead}>
                      <Text
                        style={{
                          color: palette.inkPrimary,
                          fontFamily: fonts.sansSemiBold,
                          fontSize: typeScale.rowTitle.fontSize,
                        }}
                      >
                        Tactile Cues &amp; Earned VFX
                      </Text>
                      <Text
                        style={{
                          color: palette.accent,
                          fontFamily: fonts.monoMedium,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {lastHapticLabel}
                      </Text>
                    </View>
                    <View style={styles.labVfxSlot}>
                      <EarnedVfxBurst
                        testID="lab-earned-vfx"
                        tier={labVfxTier}
                        triggerCount={labVfxCount}
                        size={48}
                      />
                    </View>
                  </View>

                  <View style={[styles.hapticGrid, { rowGap: spacing.sm, columnGap: spacing.sm }]}>
                    <TactileButton
                      label="Tier 1 Glint"
                      variant="secondary"
                      style={styles.hapticTile}
                      onPress={() => {
                        setLabVfxTier(1);
                        triggerLabFeedback('Tier 1 Block Glint', () => haptics.logSet(), true);
                      }}
                    />
                    <TactileButton
                      label="Clock Tick"
                      variant="secondary"
                      style={styles.hapticTile}
                      onPress={() => triggerLabFeedback('Clock Tick (8ms)', () => haptics.clockTick())}
                    />
                    <TactileButton
                      testID="lab-pr-pulse-btn"
                      label="Tier 2 PR"
                      variant="secondary"
                      style={styles.hapticTile}
                      onPress={() => {
                        setLabVfxTier(2);
                        triggerLabFeedback('Tier 2 PR Parry', () => haptics.prPulse(), true);
                      }}
                    />
                    <TactileButton
                      label="Tier 3 Lock"
                      variant="secondary"
                      style={styles.hapticTile}
                      onPress={() => {
                        setLabVfxTier(3);
                        triggerLabFeedback('Tier 3 Lock Burst', () => haptics.workoutSaved(), true);
                      }}
                    />
                  </View>

                  <SlidingTrackSelector
                    testID="lab-gliding-selector"
                    selectedValue={labTrackMode}
                    onChange={(val) => {
                      setLabTrackMode(val);
                      setLastHapticLabel(`Glide: ${val}`);
                    }}
                    options={[
                      { value: 'recover', label: 'Recover' },
                      { value: 'steady', label: 'Steady' },
                      { value: 'push', label: 'Push' },
                    ]}
                  />

                  <View style={[styles.stampStrip, { gap: spacing.sm }]}>
                    <ArchivalPixelSeal seal="pr" label="PR" />
                    <ArchivalPixelSeal seal="plate" label="225 lb" />
                    <ArchivalPixelSeal seal="club" label="1,000 lb" />
                    <ArchivalPixelSeal seal="vault" label="Vault" />
                  </View>
                </View>

                <View
                  style={[
                    styles.labCard,
                    elevation.surface,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.hairline,
                      borderTopColor: palette.specularRim,
                      borderRadius: radii.lg,
                      padding: spacing.lg,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
                    <Defs>
                      <LinearGradient id="labCardSwitchGrad" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={palette.surfaceGradient[0]} stopOpacity="0.9" />
                        <Stop offset="1" stopColor={palette.surfaceGradient[1]} stopOpacity="1" />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" rx={radii.lg} fill="url(#labCardSwitchGrad)" />
                  </Svg>
                  <EditorialToggleRow
                    testID="auto-rest-toggle"
                    title="Auto-start rest timer"
                    subtitle="Begin cooldown countdown immediately on set completion"
                    value={autoRestEnabled}
                    onValueChange={setAutoRestEnabled}
                    accessibilityLabel="Auto-start rest timer"
                  />
                  <View style={[styles.rowDivider, { backgroundColor: palette.hairline }]} />
                  <EditorialToggleRow
                    testID="sound-cue-toggle"
                    title="Rest completion chime"
                    subtitle="Subtle acoustic bell when cooldown hits zero"
                    value={chimeEnabled}
                    onValueChange={setChimeEnabled}
                    accessibilityLabel="Rest completion chime"
                  />
                  <View style={[styles.rowDivider, { backgroundColor: palette.hairline }]} />
                  <EditorialToggleRow
                    testID="paper-canvas-toggle"
                    title="Embossed Cotton Paper canvas"
                    subtitle="Co-flagship daytime archival stationery theme"
                    value={mode === 'light'}
                    onValueChange={() => toggleThemeWithWipe(200, 320)}
                    accessibilityLabel="Toggle Embossed Cotton Paper canvas"
                  />
                </View>
              </ScrollView>
            </Animated.View>
          ) : null}
        </View>

        {/* Clean 3-Tab Bottom Floor with Sliding Active Indicator */}
        <View
          onLayout={(e) => {
            if (e.nativeEvent.layout.width > 0) {
              setFloorWidth(e.nativeEvent.layout.width);
            }
          }}
          style={[
            styles.tabFloor,
            {
              backgroundColor: palette.tabBarBg,
              borderTopColor: palette.hairline,
              paddingBottom: Math.max(insets.bottom, spacing.xs),
            },
          ]}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.tabIndicator,
              slidingTabIndicatorStyle,
              { backgroundColor: palette.accent },
            ]}
          />
          {TAB_ORDER.map((tab) => {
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
  trainTitleCopy: {
    flexShrink: 1,
  },
  readinessCol: {
    alignItems: 'flex-end',
  },
  labCard: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  labCardHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  labCardHead: {
    flex: 1,
    gap: 4,
  },
  labVfxSlot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowDivider: {
    height: 1,
  },
  hapticGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  hapticTile: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  stampStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  tabFloor: {
    flexDirection: 'row',
    borderTopWidth: 1,
    position: 'relative',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIndicator: {
    position: 'absolute',
    top: 0,
    start: 0,
    height: 2.5,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
