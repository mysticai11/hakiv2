import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { programStudio } from '../../src/domain';
import { formatLoadNumber, plural, unitToKg } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { VolumeLandmarkPreset } from '../../src/domain/fatigue';
import type { GymSetup, ProfileGoal, ThemePreference, TrainingProgram } from '../../src/domain/types';
import {
  BrandMark,
  CardSurface,
  EarnedVfxBurst,
  EditorialSheet,
  EditorialSurface,
  SlidingTrackSelector,
  TactileButton,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  DirectionPanel,
  MotionInput,
  MotionStage,
  Press,
  haptic,
  press,
  spring,
} from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';
import { NotesImportSheet } from '../import/NotesImportSheet';
import { CsvTransferSheet } from '../settings/CsvTransferSheet';

type OnboardingStep = 1 | 2 | 3;
type WeekScheduleKey = keyof TrainingProgram['weekSchedule'];

const WEEKDAY_PREVIEW_KEYS: readonly { readonly key: WeekScheduleKey; readonly letter: string }[] = [
  { key: 'mon', letter: 'M' },
  { key: 'tue', letter: 'T' },
  { key: 'wed', letter: 'W' },
  { key: 'thu', letter: 'T' },
  { key: 'fri', letter: 'F' },
  { key: 'sat', letter: 'S' },
  { key: 'sun', letter: 'S' },
];

const STARTER_PLANS = [
  {
    id: 'prime_hypertrophy_5',
    title: '5-Day Prime Hypertrophy (Recommended)',
    subtitle: 'Chest, Back, Legs, Shoulders, Arms — balanced growth',
  },
  {
    id: 'full_body_3',
    title: 'Full Body (3 Days)',
    subtitle: 'Mix A and B workouts — steady starting pace',
  },
  {
    id: 'upper_lower_4',
    title: 'Upper & Lower (4 Days)',
    subtitle: 'Alternate upper and lower body across 4 sessions',
  },
  {
    id: 'ppl_6',
    title: 'Push, Pull & Legs (6 Days)',
    subtitle: 'Dedicated focus per session — high weekly frequency',
  },
] as const;

export interface OnboardingScreenProps {
  readonly onComplete: () => void;
  readonly onOpenImport?: () => void;
}

function ThemeModeIcon({
  kind,
  color,
}: {
  readonly kind: ThemePreference;
  readonly color: string;
}): React.JSX.Element {
  if (kind === 'light') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={1.85} />
        <Path
          d="M12 2.5V5M12 19V21.5M4.5 12H2M22 12H19.5M6.3 6.3L4.6 4.6M19.4 19.4L17.7 17.7M17.7 6.3L19.4 4.6M4.6 19.4L6.3 17.7"
          stroke={color}
          strokeWidth={1.85}
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  if (kind === 'dark') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Path
          d="M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11z"
          stroke={color}
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 14.5v-9zM8.5 20h7M12 16v4"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Vast 3-Step Instrument Calibration (`AGENTS.md` §6, Phase 3A):
 * 1. Look & Weight Unit (System / Daylight Paper / Dark Carbon + kg / lb + gym profile)
 * 2. Weekly Plan with accurate live M–S schedule preview dots or Notes/CSV Import
 * 3. Deterministic Telemetry Calibration Reveal -> Main App
 */
export function OnboardingScreen({
  onComplete,
  onOpenImport,
}: OnboardingScreenProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, motion, toggleThemeWithWipe } =
    useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();

  const themePreference = usePreferencesStore((s) => s.themePreference);
  const unit = usePreferencesStore((s) => s.unit);
  const gymSetup = usePreferencesStore((s) => s.gymSetup);
  const profileGoal = usePreferencesStore((s) => s.profileGoal);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const setUnitLocal = usePreferencesStore((s) => s.setUnit);
  const setOnboardingLocal = usePreferencesStore((s) => s.setOnboardingCompleted);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setThemePreference = useActiveSessionStore((s) => s.setThemePreference);
  const setGymSetup = useActiveSessionStore((s) => s.setGymSetup);
  const setProfileGoal = useActiveSessionStore((s) => s.setProfileGoal);
  const setVolumeLandmarkPreset = useActiveSessionStore((s) => s.setVolumeLandmarkPreset);
  const logWeightEntry = useActiveSessionStore((s) => s.logWeightEntry);
  const setOnboardingPersisted = useActiveSessionStore((s) => s.setOnboardingCompleted);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('prime_hypertrophy_5');
  const [bodyweightDraft, setBodyweightDraft] = useState('');
  const [revealStage, setRevealStage] = useState<1 | 2 | 3>(1);
  const [vfxCount, setVfxCount] = useState(0);
  const [importPickerOpen, setImportPickerOpen] = useState(false);
  const [notesImportOpen, setNotesImportOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [importedSummary, setImportedSummary] = useState<string | null>(null);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const ringProgress = useSharedValue(0);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const finishingRef = useRef(false);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    return () => {
      mountedRef.current = false;
      for (const t of timers) clearTimeout(t);
    };
  }, []);

  // N1: Disable Android hardware back button while building plan on Step 3
  useEffect(() => {
    if (step !== 3 || calibrationError) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [step, calibrationError]);

  const previewProgram = useMemo(
    () => programStudio.createProgramFromTemplate(selectedPlanId),
    [selectedPlanId]
  );

  const previewSummary = useMemo(() => {
    if (!previewProgram) return { trainingDays: 0, totalSets: 0 };
    let trainingDays = 0;
    for (const { key } of WEEKDAY_PREVIEW_KEYS) {
      const slot = previewProgram.weekSchedule[key];
      if (slot && !slot.rest && slot.dayId) trainingDays += 1;
    }
    const totalSets = previewProgram.days.reduce(
      (sum, d) => sum + d.lifts.reduce((acc, l) => acc + l.sets, 0),
      0
    );
    return { trainingDays, totalSets };
  }, [previewProgram]);

  const ringCircumference = 2 * Math.PI * 52;

  const handleSelectSurface = (nextMode: ThemePreference, ox?: number, oy?: number) => {
    haptic.tick();
    if (nextMode !== 'system' && mode !== nextMode) {
      toggleThemeWithWipe(ox ?? (nextMode === 'light' ? 110 : 270), oy ?? 240);
    }
    void setThemePreference(nextMode);
  };

  const handleSelectUnit = (nextUnit: 'kg' | 'lb') => {
    haptics.lightTick();
    setUnitLocal(nextUnit);
    void updateProfile({ unit: nextUnit });
  };

  const handleFinishCalibration = async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    completedRef.current = false;
    setCalibrationError(null);
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
    haptics.confirm();
    setStepDirection(1);
    setStep(3);
    setRevealStage(1);

    const watchdogId = setTimeout(() => {
      if (mountedRef.current && !completedRef.current) {
        finishingRef.current = false;
        setCalibrationError('Building your plan took longer than expected.');
      }
    }, 15000);
    timersRef.current.push(watchdogId);

    try {
      const parsedBw = Number.parseFloat(bodyweightDraft.replace(',', '.'));
      if (Number.isFinite(parsedBw) && parsedBw >= 25 && parsedBw <= 450) {
        const bwKg = Math.round(unitToKg(parsedBw, unit) * 10) / 10;
        await logWeightEntry({
          weightKg: bwKg,
          dateKey: getLocalDateKey(Date.now()),
        });
      }
      const templateProgram = programStudio.createProgramFromTemplate(selectedPlanId);
      if (templateProgram) {
        await updateProgram(templateProgram);
      }
    } catch {
      if (mountedRef.current) {
        finishingRef.current = false;
        setCalibrationError('Could not save your selected training plan.');
      }
      return;
    }

    if (reducedMotion) {
      ringProgress.value = 1;
      try {
        await setOnboardingPersisted(true);
      } catch {
        // Local completion still proceeds safely
      }
      setOnboardingLocal(true);
      completedRef.current = true;
      clearTimeout(watchdogId);
      if (mountedRef.current) {
        onComplete();
      }
      return;
    }

    ringProgress.value = 0.08;
    ringProgress.value = withSpring(0.42, spring.progress);

    const t1 = setTimeout(() => {
      if (mountedRef.current) {
        setRevealStage(2);
        ringProgress.value = withSpring(0.76, spring.progress);
      }
    }, motion.durationMs.normal);
    const t2 = setTimeout(() => {
      if (!mountedRef.current) return;
      setRevealStage(3);
      ringProgress.value = withSpring(1, spring.progress);
      setVfxCount((prev) => prev + 1);
      haptics.prPulse();
    }, motion.durationMs.wipe * 2);
    const t3 = setTimeout(() => {
      void (async () => {
        try {
          await setOnboardingPersisted(true);
        } catch {
          // Local completion still proceeds cleanly
        }
        setOnboardingLocal(true);
        completedRef.current = true;
        clearTimeout(watchdogId);
        if (mountedRef.current) {
          onComplete();
        }
      })();
    }, motion.durationMs.wipe * 3 + motion.durationMs.fast + 80);

    timersRef.current.push(t1, t2, t3);
  };

  const ringFadeStyle = useAnimatedStyle(() => ({
    opacity: 0.4 + ringProgress.value * 0.6,
    transform: [{ rotate: `${-90 + ringProgress.value * 360}deg` }],
  }));

  const kgStepLabel = `${formatLoadNumber(1.25, 'kg')} and ${formatLoadNumber(2.5, 'kg')} steps`;
  const lbStepLabel = `${formatLoadNumber(1.134, 'lb')} and ${formatLoadNumber(2.268, 'lb')} steps`;

  const themeCards: readonly { readonly id: ThemePreference; readonly label: string; readonly testID: string }[] = [
    { id: 'system', label: 'System', testID: 'onboarding-theme-system' },
    { id: 'light', label: 'Daylight Paper', testID: 'onboarding-theme-light' },
    { id: 'dark', label: 'Dark Carbon', testID: 'onboarding-theme-dark' },
  ];

  return (
    <EditorialSurface spotX={0.5} spotY={0.34}>
      <View
        style={[
          styles.root,
          { paddingTop: Math.max(insets.top, spacing.md), paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xs }}>
          <AnimatedProgressBar
            testID="onboarding-progress-bar"
            progress={step / 3}
            tone={step === 3 ? 'sage' : 'accent'}
            height={4}
          />
        </View>

        {step === 1 ? (
          <DirectionPanel
            activeKey="onb-step-1"
            direction={stepDirection}
            style={styles.flex}
          >
            <View style={[styles.topBar, { paddingHorizontal: spacing.xl }]}>
              <BrandMark size={20} />
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                STEP 1 OF 3
              </Text>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.md, gap: spacing.xl }}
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
                  Set up your{'\n'}training log.
                </Text>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.body.fontSize,
                    lineHeight: typeScale.body.lineHeight,
                    marginTop: spacing.sm,
                  }}
                >
                  Private on your device, styled for dark gyms and bright daylight.
                </Text>
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  LOOK &amp; FEEL
                </Text>
                <View style={[styles.themeCardRow, { gap: spacing.xs }]}>
                  {themeCards.map((opt) => {
                    const selected =
                      opt.id === 'system'
                        ? themePreference === 'system'
                        : themePreference === opt.id || (themePreference !== 'system' && mode === opt.id);
                    return (
                      <Press
                        key={opt.id}
                        testID={opt.testID}
                        depth={press.button}
                        haptics={false}
                        inScrollList
                        accessibilityRole="radio"
                        accessibilityLabel={`${opt.label} mode`}
                        accessibilityState={{ selected }}
                        onPressWithOrigin={(ox, oy) => handleSelectSurface(opt.id, ox, oy)}
                        style={[
                          styles.themeCard,
                          {
                            backgroundColor: selected ? palette.surfaceElevated : palette.surface,
                            borderColor: selected ? palette.inkPrimary : palette.hairline,
                            borderTopColor: selected ? palette.inkPrimary : palette.bevelTop,
                            borderWidth: selected ? 1.5 : 1,
                            borderRadius: radii.md,
                          },
                        ]}
                      >
                        <ThemeModeIcon
                          kind={opt.id}
                          color={selected ? palette.inkPrimary : palette.inkSecondary}
                        />
                        <Text
                          style={{
                            color: selected ? palette.inkPrimary : palette.inkSecondary,
                            fontFamily: selected ? fonts.sansSemiBold : fonts.sansMedium,
                            fontSize: 12,
                            textAlign: 'center',
                            lineHeight: 15,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Press>
                    );
                  })}
                </View>
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  HOW YOU MEASURE WEIGHT
                </Text>
                <SlidingTrackSelector
                  testID="onboarding-unit-track"
                  variant="accent"
                  selectedValue={unit}
                  onChange={(val) => handleSelectUnit(val === 'lb' ? 'lb' : 'kg')}
                  options={[
                    {
                      value: 'kg',
                      label: 'Kilograms (kg)',
                      accessibilityLabel: 'Kilograms unit',
                      testID: 'onboarding-unit-kg',
                    },
                    {
                      value: 'lb',
                      label: 'Pounds (lb)',
                      accessibilityLabel: 'Pounds unit',
                      testID: 'onboarding-unit-lb',
                    },
                  ]}
                />
                <View style={[styles.twoUp, { gap: spacing.sm, paddingHorizontal: spacing.xs }]}>
                  <Text
                    style={{
                      flex: 1,
                      color: unit === 'kg' ? palette.inkPrimary : palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMeta.fontSize,
                    }}
                  >
                    {kgStepLabel}
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      textAlign: 'right',
                      color: unit === 'lb' ? palette.inkPrimary : palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMeta.fontSize,
                    }}
                  >
                    {lbStepLabel}
                  </Text>
                </View>
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  GYM SETUP
                </Text>
                <SlidingTrackSelector
                  testID="onboarding-gym-setup-track"
                  selectedValue={gymSetup}
                  onChange={(val) => {
                    haptic.tick();
                    void setGymSetup(val as GymSetup);
                  }}
                  options={[
                    { value: 'full_gym', label: 'Full Gym' },
                    { value: 'barbell_db', label: 'Barbell & DB' },
                    { value: 'home_db', label: 'Home DB' },
                  ]}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  TRAINING FOCUS &amp; EXPERIENCE
                </Text>
                <SlidingTrackSelector
                  testID="onboarding-goal-track"
                  selectedValue={profileGoal}
                  onChange={(val) => {
                    haptic.tick();
                    void setProfileGoal(val as ProfileGoal);
                  }}
                  options={[
                    { value: 'Strength', label: 'Strength' },
                    { value: 'Hypertrophy', label: 'Muscle' },
                    { value: 'Recomp', label: 'Recomp' },
                    { value: 'General', label: 'General' },
                  ]}
                />
                <SlidingTrackSelector
                  testID="onboarding-exp-track"
                  selectedValue={volumeLandmarkPreset}
                  onChange={(val) => {
                    haptic.tick();
                    void setVolumeLandmarkPreset(val as VolumeLandmarkPreset);
                  }}
                  options={[
                    { value: 'beginner', label: 'Beginner' },
                    { value: 'intermediate', label: 'Intermediate' },
                    { value: 'advanced', label: 'Advanced' },
                  ]}
                />
              </View>

              <View style={{ gap: spacing.xs }}>
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  STARTING BODY WEIGHT (OPTIONAL)
                </Text>
                <MotionInput
                  testID="onboarding-bw-input"
                  keyboardType="decimal-pad"
                  value={bodyweightDraft}
                  onChangeText={setBodyweightDraft}
                  placeholder={`Body weight in ${unit}`}
                  inputStyle={{ fontFamily: fonts.monoRegular }}
                />
              </View>
            </ScrollView>

            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
              <TactileButton
                testID="onboarding-continue-btn"
                label="Continue"
                secondaryMeta="Next: Plan"
                variant="primary"
                onPress={() => {
                  setStepDirection(1);
                  setStep(2);
                }}
              />
            </View>
          </DirectionPanel>
        ) : null}

        {step === 2 ? (
          <DirectionPanel
            activeKey="onb-step-2"
            direction={stepDirection}
            style={styles.flex}
          >
            <View style={[styles.topBar, { paddingHorizontal: spacing.xl }]}>
              <Press
                accessibilityRole="button"
                accessibilityLabel="Back to look and weight step"
                hitSlop={8}
                onPress={() => {
                  setStepDirection(-1);
                  setStep(1);
                }}
                style={{ minHeight: targets.min, justifyContent: 'center' }}
              >
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansMedium,
                    fontSize: typeScale.body.fontSize,
                  }}
                >
                  ‹ Back
                </Text>
              </Press>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                STEP 2 OF 3
              </Text>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.lg,
                paddingBottom: spacing.xl,
                gap: spacing.md,
              }}
            >
              <View style={{ marginBottom: spacing.xxs }}>
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.heroTitle.fontSize,
                    lineHeight: typeScale.heroTitle.lineHeight,
                  }}
                >
                  Choose a weekly plan.
                </Text>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.body.fontSize,
                    marginTop: spacing.xs,
                  }}
                >
                  Pick a proven starting routine or bring old logs.
                </Text>
              </View>

              {/* Accurate Live M–S Week Preview Strip */}
              {previewProgram ? (
                <CardSurface
                  testID="onboarding-week-preview"
                  elevationLevel="well"
                  radius={radii.md}
                  padding={spacing.md}
                  style={{ gap: spacing.xs }}
                >
                  <View style={styles.previewHead}>
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.meta.fontSize,
                      }}
                    >
                      Live Week Preview
                    </Text>
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: palette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                        },
                      ]}
                    >
                      {`${plural(previewSummary.trainingDays, 'lift day')}   ${previewSummary.totalSets} sets per week`}
                    </Text>
                  </View>
                  <View style={styles.previewDaysRow}>
                    {WEEKDAY_PREVIEW_KEYS.map(({ key, letter }) => {
                      const slot = previewProgram.weekSchedule[key];
                      const activeDay = Boolean(slot && !slot.rest && slot.dayId);
                      return (
                        <View
                          key={key}
                          style={[
                            styles.previewDayCell,
                            {
                              backgroundColor: activeDay ? palette.surfaceElevated : 'transparent',
                              borderColor: activeDay ? palette.hairlineStrong : palette.hairline,
                              borderRadius: radii.sm,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: activeDay ? palette.inkPrimary : palette.inkTertiary,
                              fontFamily: fonts.monoBold,
                              fontSize: 10.5,
                            }}
                          >
                            {letter}
                          </Text>
                          <View
                            style={[
                              styles.previewDayDot,
                              {
                                backgroundColor: activeDay ? palette.sage : palette.hairlineStrong,
                              },
                            ]}
                          />
                        </View>
                      );
                    })}
                  </View>
                </CardSurface>
              ) : null}

              {STARTER_PLANS.map((plan) => {
                const selected = selectedPlanId === plan.id;
                return (
                  <CardSurface
                    key={plan.id}
                    testID={`onboarding-plan-${plan.id}`}
                    interactive
                    inScrollList
                    elevationLevel="surface"
                    radius={radii.lg}
                    padding={spacing.md}
                    accessibilityRole="radio"
                    accessibilityLabel={plan.title}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptic.light();
                      setSelectedPlanId(plan.id);
                    }}
                    style={[
                      styles.planRow,
                      {
                        minHeight: targets.primary * 1.45,
                        borderColor: selected ? palette.inkPrimary : palette.hairline,
                        borderTopColor: selected ? palette.inkPrimary : palette.bevelTop,
                        borderWidth: selected ? 1.5 : 1,
                        gap: spacing.md,
                      },
                    ]}
                  >
                    <View style={styles.planCopy}>
                      <Text
                        style={{
                          color: palette.inkPrimary,
                          fontFamily: fonts.sansSemiBold,
                          fontSize: typeScale.rowTitle.fontSize,
                        }}
                      >
                        {plan.title}
                      </Text>
                      <Text
                        style={{
                          color: palette.inkSecondary,
                          fontFamily: fonts.sansRegular,
                          fontSize: typeScale.meta.fontSize,
                          marginTop: 2,
                        }}
                      >
                        {plan.subtitle}
                      </Text>
                    </View>
                    <View
                      testID={`onboarding-plan-radio-${plan.id}`}
                      style={[
                        styles.radioRing,
                        {
                          borderColor: selected ? palette.inkPrimary : palette.hairlineStrong,
                        },
                      ]}
                    >
                      {selected ? (
                        <View style={[styles.radioDot, { backgroundColor: palette.inkPrimary }]} />
                      ) : null}
                    </View>
                  </CardSurface>
                );
              })}

              <CardSurface
                testID="onboarding-import-btn"
                interactive
                inScrollList
                elevationLevel="well"
                radius={radii.lg}
                padding={spacing.md}
                accessibilityLabel="Bring workouts from Notes or CSV"
                onPress={() => {
                  if (onOpenImport) {
                    onOpenImport();
                    return;
                  }
                  setImportPickerOpen(true);
                }}
                style={[
                  styles.planRow,
                  {
                    minHeight: targets.primary * 1.25,
                    marginTop: spacing.xs,
                  },
                ]}
              >
                <View style={styles.planCopy}>
                  <Text
                    style={{
                      color: palette.inkPrimary,
                      fontFamily: fonts.sansSemiBold,
                      fontSize: typeScale.body.fontSize,
                    }}
                  >
                    Bring workouts from Notes or CSV
                  </Text>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                      marginTop: 2,
                    }}
                  >
                    Strong, Hevy, FitNotes, or pasted text logs
                  </Text>
                </View>
                <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoMedium }}>›</Text>
              </CardSurface>

              {importedSummary ? (
                <View
                  testID="onboarding-import-summary"
                  style={[
                    styles.planRow,
                    {
                      backgroundColor: palette.sageSoft,
                      borderColor: palette.sage,
                      borderWidth: 1,
                      borderRadius: radii.lg,
                      padding: spacing.md,
                    },
                  ]}
                >
                  <Text style={{ flex: 1, color: palette.sage, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                    {importedSummary}
                  </Text>
                </View>
              ) : null}
            </ScrollView>

            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
              <TactileButton
                testID="onboarding-finish-btn"
                label="Build my plan"
                variant="primary"
                onPress={() => void handleFinishCalibration()}
              />
            </View>
          </DirectionPanel>
        ) : null}

        {step === 3 ? (
          <MotionStage
            personality="depth"
            style={[styles.revealCenter, { paddingHorizontal: spacing.xl }]}
          >
            <View style={styles.revealEmblemWrap}>
              <Animated.View style={ringFadeStyle}>
                <Svg width={128} height={128} viewBox="0 0 128 128">
                  <Circle
                    cx="64"
                    cy="64"
                    r="52"
                    stroke={palette.hairlineStrong}
                    strokeWidth="2"
                    fill="none"
                  />
                  <Circle
                    cx="64"
                    cy="64"
                    r="52"
                    stroke={palette.accent}
                    strokeWidth="3.2"
                    strokeDasharray={[ringCircumference * 0.72, ringCircumference]}
                    strokeDashoffset={revealStage >= 3 ? 0 : ringCircumference * 0.28}
                    strokeLinecap="round"
                    fill="none"
                  />
                </Svg>
              </Animated.View>
              <View style={styles.revealMarkOverlay}>
                <BrandMark size={30} />
              </View>
              <View style={styles.revealVfxCorner}>
                <EarnedVfxBurst testID="onboarding-earned-vfx" triggerCount={vfxCount} size={48} />
              </View>
            </View>

            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
                marginTop: spacing.xl,
                textAlign: 'center',
              }}
            >
              Building your plan
            </Text>

            {calibrationError ? (
              <View style={{ marginTop: spacing.lg, width: '100%', gap: spacing.sm }} testID="onboarding-calibration-error">
                <Text
                  style={{
                    color: palette.danger,
                    fontFamily: fonts.sansMedium,
                    fontSize: typeScale.body.fontSize,
                    textAlign: 'center',
                  }}
                >
                  {calibrationError}
                </Text>
                <TactileButton
                  testID="onboarding-retry-btn"
                  label="Try Again"
                  variant="primary"
                  onPress={() => void handleFinishCalibration()}
                />
                <TactileButton
                  testID="onboarding-choose-another-btn"
                  label="Choose Another Plan"
                  variant="secondary"
                  onPress={() => {
                    finishingRef.current = false;
                    setCalibrationError(null);
                    setStep(2);
                  }}
                />
              </View>
            ) : (
              <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
                <View style={[styles.statusLine, { gap: spacing.sm }]}>
                  <View style={[styles.statusDot, { backgroundColor: palette.sage }]} />
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                    Private offline log saved
                  </Text>
                </View>
                <View style={[styles.statusLine, { gap: spacing.sm }]}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: revealStage >= 2 ? palette.sage : palette.hairlineStrong },
                    ]}
                  />
                  <Text
                    style={{
                      color: revealStage >= 2 ? palette.inkPrimary : palette.inkTertiary,
                      fontFamily: fonts.sansMedium,
                      fontSize: typeScale.body.fontSize,
                    }}
                  >
                    Full body muscle map ready
                  </Text>
                </View>
                <View style={[styles.statusLine, { gap: spacing.sm }]}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: revealStage >= 3 ? palette.sage : palette.accent },
                    ]}
                  />
                  <Text
                    style={{
                      color: revealStage >= 3 ? palette.inkPrimary : palette.inkSecondary,
                      fontFamily: fonts.sansMedium,
                      fontSize: typeScale.body.fontSize,
                    }}
                  >
                    Weekly schedule active
                  </Text>
                </View>
              </View>
            )}
          </MotionStage>
        ) : null}
      </View>

      <EditorialSheet
        sheetId="onboarding-import-sheet"
        visible={importPickerOpen}
        onDismiss={() => setImportPickerOpen(false)}
        detents={['auto', 0.5]}
        testID="onboarding-import-sheet"
        title="Import Past Logs"
        subtitle="Bring your training history straight into your offline SQLite log without leaving setup."
      >
        <View style={{ gap: spacing.sm }}>
          <TactileButton
            testID="onboarding-import-notes-btn"
            label="Paste Workout Notes"
            secondaryMeta="Text logs & templates"
            variant="primary"
            onPress={() => {
              setImportPickerOpen(false);
              setNotesImportOpen(true);
            }}
          />
          <TactileButton
            testID="onboarding-import-csv-btn"
            label="Import CSV File (Beta)"
            secondaryMeta="Strong, Hevy, FitNotes"
            variant="secondary"
            onPress={() => {
              setImportPickerOpen(false);
              setCsvImportOpen(true);
            }}
          />
        </View>
      </EditorialSheet>

      <NotesImportSheet
        visible={notesImportOpen}
        onDismiss={() => setNotesImportOpen(false)}
        onImported={(count) => {
          setImportedSummary(
            `Imported ${count} workout${count === 1 ? '' : 's'} into your offline history.`
          );
        }}
      />
      <CsvTransferSheet
        visible={csvImportOpen}
        onDismiss={() => setCsvImportOpen(false)}
        onImported={(count) => {
          setImportedSummary(
            `Imported ${count} CSV workout${count === 1 ? '' : 's'} into your offline history.`
          );
        }}
      />
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  twoUp: {
    flexDirection: 'row',
  },
  themeCardRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  themeCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 74,
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  previewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  previewDaysRow: {
    flexDirection: 'row',
    gap: 6,
  },
  previewDayCell: {
    flex: 1,
    borderWidth: 1,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewDayDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
    marginTop: 4,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planCopy: {
    flex: 1,
    minWidth: 0,
  },
  radioRing: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  revealCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealEmblemWrap: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  revealMarkOverlay: {
    position: 'absolute',
  },
  revealVfxCorner: {
    position: 'absolute',
    top: 0,
    end: 0,
  },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
