import React, { useEffect, useRef, useState } from 'react';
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
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { programStudio } from '../../src/domain';
import { formatLoadNumber } from '../../src/domain/formatters';
import { BrandMark, EarnedVfxBurst, EditorialSurface, TactileButton } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

type OnboardingStep = 1 | 2 | 3;

const STARTER_PLANS = [
  {
    id: 'full_body_3',
    title: 'Full Body (3 Days)',
    subtitle: 'Mix A & B workouts  /  Great starting pace',
  },
  {
    id: 'upper_lower_4',
    title: 'Upper & Lower (4 Days)',
    subtitle: 'Split upper and lower body  /  4 days a week',
  },
  {
    id: 'ppl_6',
    title: 'Push, Pull & Legs (6 Days)',
    subtitle: 'Dedicated focus per workout  /  High frequency',
  },
] as const;

export interface OnboardingScreenProps {
  readonly onComplete: () => void;
  readonly onOpenImport?: () => void;
}

/**
 * Vast 3-Step Instrument Calibration (`AGENTS.md` §6, Phase 3A):
 * 1. Look & Weight Unit (Daylight Paper / Dark Carbon + kg / lb)
 * 2. Weekly Plan or Notes/CSV Import
 * 3. Deterministic Telemetry Calibration Reveal -> Main App
 */
export function OnboardingScreen({
  onComplete,
  onOpenImport,
}: OnboardingScreenProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, motion, elevation, toggleThemeWithWipe } =
    useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();

  const unit = usePreferencesStore((s) => s.unit);
  const setUnit = usePreferencesStore((s) => s.setUnit);
  const setTheme = usePreferencesStore((s) => s.setTheme);
  const setOnboardingCompleted = usePreferencesStore((s) => s.setOnboardingCompleted);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);

  const [step, setStep] = useState<OnboardingStep>(1);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('full_body_3');
  const [revealStage, setRevealStage] = useState<1 | 2 | 3>(1);
  const [vfxCount, setVfxCount] = useState(0);
  const ringProgress = useSharedValue(0);
  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const t of timers) clearTimeout(t);
    };
  }, []);

  const ringCircumference = 2 * Math.PI * 52;

  const handleSelectSurface = (nextMode: 'dark' | 'light', event?: GestureResponderEvent) => {
    if (mode === nextMode) return;
    haptics.lightTick();
    toggleThemeWithWipe(event?.nativeEvent?.pageX ?? 180, event?.nativeEvent?.pageY ?? 220);
    void setTheme(nextMode);
  };

  const handleFinishCalibration = async () => {
    haptics.confirm();
    setStep(3);
    setRevealStage(1);

    const templateProgram = programStudio.createProgramFromTemplate(selectedPlanId);
    if (templateProgram) {
      await updateProgram(templateProgram);
    }

    if (reducedMotion) {
      ringProgress.value = 1;
      await setOnboardingCompleted(true);
      onComplete();
      return;
    }

    ringProgress.value = 0.2;
    ringProgress.value = withTiming(1, {
      duration: motion.durationMs.wipe * 3,
      easing: Easing.out(Easing.cubic),
    });

    const t1 = setTimeout(() => setRevealStage(2), motion.durationMs.normal);
    const t2 = setTimeout(() => {
      setRevealStage(3);
      setVfxCount((prev) => prev + 1);
      haptics.prPulse();
    }, motion.durationMs.wipe * 2);
    const t3 = setTimeout(() => {
      setOnboardingCompleted(true);
      onComplete();
    }, motion.durationMs.wipe * 3 + motion.durationMs.fast);

    timersRef.current.push(t1, t2, t3);
  };

  const ringFadeStyle = useAnimatedStyle(() => ({
    opacity: 0.4 + ringProgress.value * 0.6,
  }));

  const kgStepLabel = `${formatLoadNumber(1.25, 'kg')} / ${formatLoadNumber(2.5, 'kg')} steps`;
  const lbStepLabel = `${formatLoadNumber(1.134, 'lb')} / ${formatLoadNumber(2.268, 'lb')} steps`;

  return (
    <EditorialSurface spotX={0.5} spotY={0.34}>
      <View
        style={[
          styles.root,
          { paddingTop: Math.max(insets.top, spacing.md), paddingBottom: Math.max(insets.bottom, spacing.md) },
        ]}
      >
        {step === 1 ? (
          <Animated.View
            key="onb-step-1"
            entering={
              reducedMotion ? undefined : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
            }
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
              contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.xl }}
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
                <View style={[styles.twoUp, { gap: spacing.sm }]}>
                  <Pressable
                    testID="onboarding-theme-light"
                    accessibilityRole="radio"
                    accessibilityLabel="Daylight Paper light mode"
                    accessibilityState={{ selected: mode === 'light' }}
                    onPress={(e) => handleSelectSurface('light', e)}
                    style={[
                      styles.choiceCard,
                      elevation.surface,
                      {
                        minHeight: targets.primary * 2,
                        backgroundColor: palette.surface,
                        borderColor: mode === 'light' ? palette.accent : palette.hairline,
                        borderWidth: mode === 'light' ? 1.5 : 1,
                        borderRadius: radii.lg,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.swatchCircle,
                        {
                          backgroundColor: palette.surfaceElevated,
                          borderColor: mode === 'light' ? palette.accent : palette.hairlineStrong,
                        },
                      ]}
                    />
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                        marginTop: spacing.sm,
                      }}
                    >
                      Daylight Paper
                    </Text>
                    <Text
                      style={{
                        color: palette.inkSecondary,
                        fontFamily: fonts.sansRegular,
                        fontSize: typeScale.meta.fontSize,
                        marginTop: 2,
                      }}
                    >
                      Bright studio look
                    </Text>
                  </Pressable>

                  <Pressable
                    testID="onboarding-theme-dark"
                    accessibilityRole="radio"
                    accessibilityLabel="Dark Carbon mode"
                    accessibilityState={{ selected: mode === 'dark' }}
                    onPress={(e) => handleSelectSurface('dark', e)}
                    style={[
                      styles.choiceCard,
                      elevation.surface,
                      {
                        minHeight: targets.primary * 2,
                        backgroundColor: palette.surface,
                        borderColor: mode === 'dark' ? palette.accent : palette.hairline,
                        borderWidth: mode === 'dark' ? 1.5 : 1,
                        borderRadius: radii.lg,
                        padding: spacing.md,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.swatchCircle,
                        {
                          backgroundColor: palette.inkPrimary,
                          borderColor: mode === 'dark' ? palette.accent : palette.hairlineStrong,
                        },
                      ]}
                    />
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                        marginTop: spacing.sm,
                      }}
                    >
                      Dark Carbon
                    </Text>
                    <Text
                      style={{
                        color: palette.inkSecondary,
                        fontFamily: fonts.sansRegular,
                        fontSize: typeScale.meta.fontSize,
                        marginTop: 2,
                      }}
                    >
                      Low-glare gym mode
                    </Text>
                  </Pressable>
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
                <View style={[styles.twoUp, { gap: spacing.sm }]}>
                  <Pressable
                    testID="onboarding-unit-kg"
                    accessibilityRole="radio"
                    accessibilityLabel="Kilograms unit"
                    accessibilityState={{ selected: unit === 'kg' }}
                    onPress={() => {
                      haptics.lightTick();
                      setUnit('kg');
                    }}
                    style={[
                      styles.choiceCard,
                      elevation.surface,
                      {
                        minHeight: targets.primary * 1.6,
                        backgroundColor: palette.surface,
                        borderColor: unit === 'kg' ? palette.accent : palette.hairline,
                        borderWidth: unit === 'kg' ? 1.5 : 1,
                        borderRadius: radii.lg,
                        padding: spacing.md,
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
                      Kilograms (kg)
                    </Text>
                    <Text
                      style={{
                        color: unit === 'kg' ? palette.accent : palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: typeScale.monoMeta.fontSize,
                        marginTop: spacing.xxs,
                      }}
                    >
                      {kgStepLabel}
                    </Text>
                  </Pressable>

                  <Pressable
                    testID="onboarding-unit-lb"
                    accessibilityRole="radio"
                    accessibilityLabel="Pounds unit"
                    accessibilityState={{ selected: unit === 'lb' }}
                    onPress={() => {
                      haptics.lightTick();
                      setUnit('lb');
                    }}
                    style={[
                      styles.choiceCard,
                      elevation.surface,
                      {
                        minHeight: targets.primary * 1.6,
                        backgroundColor: palette.surface,
                        borderColor: unit === 'lb' ? palette.accent : palette.hairline,
                        borderWidth: unit === 'lb' ? 1.5 : 1,
                        borderRadius: radii.lg,
                        padding: spacing.md,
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
                      Pounds (lb)
                    </Text>
                    <Text
                      style={{
                        color: unit === 'lb' ? palette.accent : palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: typeScale.monoMeta.fontSize,
                        marginTop: spacing.xxs,
                      }}
                    >
                      {lbStepLabel}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>

            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
              <TactileButton
                testID="onboarding-continue-btn"
                label="Continue"
                secondaryMeta="Next: Plan"
                variant="primary"
                onPress={() => setStep(2)}
              />
            </View>
          </Animated.View>
        ) : null}

        {step === 2 ? (
          <Animated.View
            key="onb-step-2"
            entering={
              reducedMotion ? undefined : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
            }
            style={styles.flex}
          >
            <View style={[styles.topBar, { paddingHorizontal: spacing.xl }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to look and weight step"
                hitSlop={8}
                onPress={() => {
                  haptics.lightTick();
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
              </Pressable>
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
              contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg, gap: spacing.md }}
            >
              <View style={{ marginBottom: spacing.xs }}>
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

              {STARTER_PLANS.map((plan) => {
                const selected = selectedPlanId === plan.id;
                return (
                  <Pressable
                    key={plan.id}
                    testID={`onboarding-plan-${plan.id}`}
                    accessibilityRole="radio"
                    accessibilityLabel={plan.title}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptics.keyTap();
                      setSelectedPlanId(plan.id);
                    }}
                    style={[
                      styles.planRow,
                      elevation.surface,
                      {
                        minHeight: targets.primary * 1.5,
                        backgroundColor: palette.surface,
                        borderColor: selected ? palette.accent : palette.hairline,
                        borderWidth: selected ? 1.5 : 1,
                        borderRadius: radii.lg,
                        padding: spacing.md,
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
                    {selected ? (
                      <View style={[styles.radioDot, { backgroundColor: palette.accent }]} />
                    ) : null}
                  </Pressable>
                );
              })}

              {onOpenImport ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Bring workouts from Notes or CSV"
                  onPress={() => {
                    haptics.keyTap();
                    onOpenImport();
                  }}
                  style={[
                    styles.planRow,
                    {
                      minHeight: targets.primary * 1.3,
                      backgroundColor: palette.surfaceSubtle,
                      borderColor: palette.hairlineStrong,
                      borderWidth: 1,
                      borderRadius: radii.lg,
                      padding: spacing.md,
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
                </Pressable>
              ) : null}
            </ScrollView>

            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
              <TactileButton
                testID="onboarding-finish-btn"
                label="Prepare My Plan"
                secondaryMeta="Finish"
                variant="primary"
                onPress={() => void handleFinishCalibration()}
              />
            </View>
          </Animated.View>
        ) : null}

        {step === 3 ? (
          <Animated.View
            key="onb-step-3"
            entering={
              reducedMotion ? undefined : FadeIn.duration(motion.durationMs.normal).easing(Easing.out(Easing.cubic))
            }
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
                    strokeDasharray={`${ringCircumference} ${ringCircumference}`}
                    strokeDashoffset={ringCircumference * (revealStage === 1 ? 0.65 : revealStage === 2 ? 0.25 : 0)}
                    strokeLinecap="round"
                    fill="none"
                    transform="rotate(-90 64 64)"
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
          </Animated.View>
        ) : null}
      </View>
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
  choiceCard: {
    flex: 1,
    borderWidth: 1,
    justifyContent: 'center',
  },
  swatchCircle: {
    width: 24,
    height: 24,
    borderRadius: 99,
    borderWidth: 2,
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
  radioDot: {
    width: 14,
    height: 14,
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
});
