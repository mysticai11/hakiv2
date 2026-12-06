import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line } from 'react-native-svg';
import { unitToKg } from '../../src/domain/formatters';
import {
  createProgramFromPreset,
  getLocalDateKey,
  renameProgramDay,
  SPLIT_PRESETS,
  WEEKDAY_LABELS,
  type SplitPresetId,
} from '../../src/domain/program';
import type { VolumeLandmarkPreset } from '../../src/domain/fatigue';
import type {
  ProgramScheduleSlot,
  TrainingProgram,
  WeightUnit,
} from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import {
  ArrowRightIcon,
  CameraIcon,
  ChevronLeftIcon,
} from '../../src/ui/icons/HakiIcons';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';

const TOTAL_STEPS = 5;

const EXPERIENCE_PRESETS: readonly {
  readonly id: VolumeLandmarkPreset;
  readonly title: string;
  readonly subtitle: string;
  readonly mev: number;
  readonly mav: number;
  readonly mrv: number;
}[] = [
  {
    id: 'beginner',
    title: 'Beginner',
    subtitle: 'Building foundational movement skill & linear load progression.',
    mev: 6,
    mav: 10,
    mrv: 14,
  },
  {
    id: 'intermediate',
    title: 'Intermediate',
    subtitle: 'Balanced weekly volume landmarks for hypertrophy & strength.',
    mev: 10,
    mav: 15,
    mrv: 20,
  },
  {
    id: 'advanced',
    title: 'Advanced',
    subtitle: 'Higher weekly set ceiling with tighter fatigue & deload tracking.',
    mev: 12,
    mav: 18,
    mrv: 24,
  },
];

function getMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HK';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function KineticIronDial(): React.JSX.Element {
  const tokens = useTheme();
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, {
        duration: tokens.motion.durationMs.collapse * 40,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, [rotation, tokens.motion.durationMs.collapse]);

  const dialStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  return (
    <View style={styles.dialStage}>
      <Animated.View style={[styles.dialRotor, dialStyle]}>
        <Svg width={176} height={176} viewBox="0 0 176 176">
          <Circle
            cx={88}
            cy={88}
            r={82}
            fill="none"
            stroke={tokens.color.border.control}
            strokeWidth={1.25}
            strokeDasharray="6 6"
          />
          <Circle
            cx={88}
            cy={88}
            r={66}
            fill="none"
            stroke={tokens.color.border.hairline}
            strokeWidth={1}
          />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 88 + Math.cos(rad) * 70;
            const y1 = 88 + Math.sin(rad) * 70;
            const x2 = 88 + Math.cos(rad) * 79;
            const y2 = 88 + Math.sin(rad) * 79;
            return (
              <Line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={deg === 270 ? tokens.color.accent.ember : tokens.color.text.muted}
                strokeWidth={deg === 270 ? 2.5 : 1.5}
                strokeLinecap="round"
              />
            );
          })}
          <Circle cx={88} cy={6} r={3.5} fill={tokens.color.accent.ember} />
        </Svg>
      </Animated.View>

      <View
        style={[
          styles.dialCore,
          {
            backgroundColor: tokens.color.bg.surface1,
            borderColor: tokens.color.border.control,
          },
        ]}
      >
        <Text
          style={[
            styles.dialCoreWord,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.monoBold,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          HAKI
        </Text>
      </View>
    </View>
  );
}

/**
 * 5-Step Choreographed Flagship Setup Wizard:
 * 1. Kinetic Brand Welcome
 * 2. Athlete Profile & Units (Avatar + Name + kg/lb + optional Starting Bodyweight)
 * 3. Experience & Volume Calibration (Beginner / Intermediate / Advanced)
 * 4. Choose Your Training Split (All 6 presets with live M–S cadence preview)
 * 5. Customize Schedule & Launch
 */
export function OnboardingWizardScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Onboarding'>>();
  const isReplay = Boolean(route.params?.isReplay);

  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setVolumeLandmarkPreset = useActiveSessionStore((s) => s.setVolumeLandmarkPreset);
  const setProfileDisplayName = useActiveSessionStore((s) => s.setProfileDisplayName);
  const setProfileAvatarUri = useActiveSessionStore((s) => s.setProfileAvatarUri);
  const setOnboardingCompleted = useActiveSessionStore((s) => s.setOnboardingCompleted);
  const logWeightEntry = useActiveSessionStore((s) => s.logWeightEntry);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);

  const currentUnit = usePreferencesStore((s) => s.unit);
  const currentPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const currentName = usePreferencesStore((s) => s.profileDisplayName);
  const currentAvatar = usePreferencesStore((s) => s.profileAvatarUri);

  const [step, setStep] = useState<number>(1);
  const [nameInput, setNameInput] = useState<string>(
    currentName || profile?.name || 'Athlete'
  );
  const [avatarUri, setAvatarUri] = useState<string | null>(currentAvatar);
  const [unitChoice, setUnitChoice] = useState<WeightUnit>(currentUnit);
  const [startingWeightText, setStartingWeightText] = useState<string>('');
  const [experienceChoice, setExperienceChoice] =
    useState<VolumeLandmarkPreset>(currentPreset);
  const [selectedPresetId, setSelectedPresetId] = useState<SplitPresetId>('upper_lower_4d');
  const [draftProgram, setDraftProgram] = useState<TrainingProgram>(() =>
    createProgramFromPreset('upper_lower_4d', null)
  );
  const [saving, setSaving] = useState<boolean>(false);

  const todayKey = useMemo(() => getLocalDateKey(), []);

  const handleSelectSplitPreset = (presetId: SplitPresetId): void => {
    haptics.clockTick();
    setSelectedPresetId(presetId);
    setDraftProgram(
      createProgramFromPreset(presetId, null, profile?.customExercises ?? [])
    );
  };

  const handlePickAvatar = async (): Promise<void> => {
    haptics.lightTick();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setAvatarUri(res.assets[0].uri);
        haptics.confirm();
      }
    } catch {
      // Ignore if picker unavailable on web preview
    }
  };

  const handleCycleScheduleDay = (weekdayKey: string): void => {
    haptics.clockTick();
    setDraftProgram((prev) => {
      const slot = prev.weekSchedule[weekdayKey];
      const dayIds = prev.days.map((d) => d.id);
      let nextSlot: ProgramScheduleSlot;
      if (!slot || slot.rest) {
        nextSlot = { dayId: dayIds[0] };
      } else {
        const idx = dayIds.indexOf(slot.dayId ?? '');
        if (idx === -1 || idx === dayIds.length - 1) {
          nextSlot = { rest: true };
        } else {
          nextSlot = { dayId: dayIds[idx + 1] };
        }
      }
      return {
        ...prev,
        weekSchedule: {
          ...prev.weekSchedule,
          [weekdayKey]: nextSlot,
        },
      };
    });
  };

  const handleRenameDraftDay = (dayId: string, title: string): void => {
    setDraftProgram((prev) => renameProgramDay(prev, dayId, title));
  };

  const finishAndPersist = async (skipCustomizations: boolean): Promise<void> => {
    if (saving) return;
    setSaving(true);
    try {
      if (!skipCustomizations) {
        const cleanName = nameInput.trim() || 'Athlete';
        await setProfileDisplayName(cleanName);
        await setProfileAvatarUri(avatarUri);
        await updateProfile({ unit: unitChoice });
        await setVolumeLandmarkPreset(experienceChoice);

        const parsedWeight = Number(startingWeightText.trim());
        if (Number.isFinite(parsedWeight) && parsedWeight > 20 && parsedWeight < 600) {
          await logWeightEntry({
            weightKg: unitToKg(parsedWeight, unitChoice),
            dateKey: todayKey,
            note: 'Starting weight',
          });
        }

        await updateProgram(draftProgram);
      }

      await setOnboardingCompleted(true);
      haptics.workoutSaved();
      navigation.reset({
        index: 0,
        routes: [{ name: 'MainTabs', params: { screen: 'Today' } }],
      });
    } finally {
      setSaving(false);
    }
  };

  const goNext = (): void => {
    haptics.clockTick();
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    } else {
      void finishAndPersist(false);
    }
  };

  const goBack = (): void => {
    haptics.lightTick();
    if (step > 1) {
      setStep((s) => s - 1);
    } else if (isReplay) {
      navigation.goBack();
    }
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Progress Rail + Back / Skip Controls */}
        <View style={styles.topHeader}>
          <View style={styles.topActionRow}>
            {step > 1 || isReplay ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                onPress={goBack}
                style={styles.headerSideBtn}
              >
                <ChevronLeftIcon size={20} color={tokens.color.text.primary} />
                <Text
                  style={[
                    styles.headerSideText,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Back
                </Text>
              </Pressable>
            ) : (
              <View style={styles.headerSideSpacer} />
            )}

            <Text
              style={[
                styles.stepCounter,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
              ]}
            >
              {`0${step} / 0${TOTAL_STEPS}`}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip setup"
              onPress={() => void finishAndPersist(true)}
              style={[styles.headerSideBtn, styles.headerRightAlign]}
            >
              <Text
                style={[
                  styles.headerSideText,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                Skip
              </Text>
            </Pressable>
          </View>

          <View style={styles.progressRail}>
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => {
              const active = idx + 1 <= step;
              return (
                <View
                  key={idx}
                  style={[
                    styles.progressSegment,
                    {
                      backgroundColor: active
                        ? tokens.color.accent.ember
                        : tokens.color.bg.surface2,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>

        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            step === 1 && styles.stepOneContent,
          ]}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* STEP 1: KINETIC BRAND WELCOME */}
          {step === 1 && (
            <Animated.View
              key="step-1"
              entering={FadeInDown.duration(tokens.motion.durationMs.standard)}
              style={styles.welcomeWrap}
            >
              <KineticIronDial />

              <View style={styles.welcomeTextBlock}>
                <Text
                  style={[
                    styles.kicker,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  STRENGTH ENGINE · OFFLINE VAULT
                </Text>
                <Text
                  style={[
                    styles.heroHeadline,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Precision strength training.
                </Text>
                <Text
                  style={[
                    styles.heroSubcopy,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  100% offline. No accounts. No ads. Calibrate your units, volume landmarks, and weekly split in 30 seconds.
                </Text>
              </View>
            </Animated.View>
          )}

          {/* STEP 2: ATHLETE PROFILE & UNITS */}
          {step === 2 && (
            <Animated.View
              key="step-2"
              entering={FadeInDown.duration(tokens.motion.durationMs.standard)}
              style={styles.stepStack}
            >
              <View style={styles.stepTitleBlock}>
                <Text
                  style={[
                    styles.kicker,
                    { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.monoBold },
                  ]}
                >
                  ATHLETE PROFILE
                </Text>
                <Text
                  style={[
                    styles.stepTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Make it yours.
                </Text>
              </View>

              <View style={styles.avatarCenterRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose profile photo"
                  onPress={() => void handlePickAvatar()}
                  style={[
                    styles.avatarPickerCircle,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.control,
                    },
                  ]}
                >
                  {avatarUri ? (
                    <Image
                      source={{ uri: avatarUri }}
                      resizeMode="cover"
                      style={styles.avatarPickerImg}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.avatarMonogram,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {getMonogram(nameInput)}
                    </Text>
                  )}
                  <View
                    style={[
                      styles.avatarBadge,
                      {
                        backgroundColor: tokens.color.accent.ember,
                        borderColor: tokens.color.bg.canvas,
                      },
                    ]}
                  >
                    <CameraIcon size={14} color={tokens.color.accent.onEmber} strokeWidth={2} />
                  </View>
                </Pressable>
                <Text
                  style={[
                    styles.avatarHint,
                    { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                  ]}
                >
                  TAP AVATAR TO ADD PHOTO (OPTIONAL)
                </Text>
              </View>

              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
                  },
                ]}
              >
                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                    ]}
                  >
                    DISPLAY NAME
                  </Text>
                  <TextInput
                    accessibilityLabel="Display name"
                    value={nameInput}
                    onChangeText={setNameInput}
                    placeholder="Athlete"
                    placeholderTextColor={tokens.color.text.muted}
                    maxLength={32}
                    style={[
                      styles.inputField,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderColor: tokens.color.border.hairline,
                        color: tokens.color.text.primary,
                        borderRadius: tokens.radius.md,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                    ]}
                  >
                    WEIGHT UNIT
                  </Text>
                  <SegmentedControl<WeightUnit>
                    value={unitChoice}
                    onChange={setUnitChoice}
                    options={[
                      { value: 'kg', label: 'Kilograms (kg)' },
                      { value: 'lb', label: 'Pounds (lb)' },
                    ]}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                    ]}
                  >
                    {`STARTING BODYWEIGHT (${unitChoice.toUpperCase()} · OPTIONAL)`}
                  </Text>
                  <TextInput
                    accessibilityLabel={`Starting bodyweight in ${unitChoice}`}
                    value={startingWeightText}
                    onChangeText={setStartingWeightText}
                    keyboardType="decimal-pad"
                    placeholder={unitChoice === 'kg' ? 'e.g. 76.5' : 'e.g. 168.5'}
                    placeholderTextColor={tokens.color.text.muted}
                    maxLength={6}
                    style={[
                      styles.inputField,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderColor: tokens.color.border.hairline,
                        color: tokens.color.text.primary,
                        borderRadius: tokens.radius.md,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  />
                </View>
              </View>
            </Animated.View>
          )}

          {/* STEP 3: EXPERIENCE & VOLUME CALIBRATION */}
          {step === 3 && (
            <Animated.View
              key="step-3"
              entering={FadeInDown.duration(tokens.motion.durationMs.standard)}
              style={styles.stepStack}
            >
              <View style={styles.stepTitleBlock}>
                <Text
                  style={[
                    styles.kicker,
                    { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.monoBold },
                  ]}
                >
                  VOLUME LANDMARKS
                </Text>
                <Text
                  style={[
                    styles.stepTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Training experience.
                </Text>
                <Text
                  style={[
                    styles.stepSubtitle,
                    { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
                  ]}
                >
                  Sets your weekly MEV, MAV, and MRV muscle recovery landmarks. Editable anytime in Profile.
                </Text>
              </View>

              <View style={styles.cardsStack}>
                {EXPERIENCE_PRESETS.map((preset) => {
                  const selected = experienceChoice === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptics.clockTick();
                        setExperienceChoice(preset.id);
                      }}
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.color.bg.surface1,
                          borderColor: selected
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.card,
                        },
                      ]}
                    >
                      <View style={styles.selectCardTop}>
                        <Text
                          style={[
                            styles.selectCardTitle,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.heading,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {preset.title}
                        </Text>
                        <Text
                          style={[
                            styles.landmarkPill,
                            {
                              color: selected ? tokens.color.accent.ember : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {`${preset.mev}–${preset.mrv} SETS/WK`}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.selectCardSub,
                          { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
                        ]}
                      >
                        {preset.subtitle}
                      </Text>

                      {/* MEV / MAV / MRV Visual Meter */}
                      <View style={styles.meterRow}>
                        <View style={styles.meterCol}>
                          <Text
                            style={[
                              styles.meterLbl,
                              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                            ]}
                          >
                            {`MEV ${preset.mev}`}
                          </Text>
                          <View
                            style={[
                              styles.meterTrack,
                              { backgroundColor: tokens.color.bg.surface2 },
                            ]}
                          >
                            <View
                              style={[
                                styles.meterFill,
                                {
                                  width: `${Math.round((preset.mev / 26) * 100)}%`,
                                  backgroundColor: tokens.color.text.secondary,
                                },
                              ]}
                            />
                          </View>
                        </View>
                        <View style={styles.meterCol}>
                          <Text
                            style={[
                              styles.meterLbl,
                              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                            ]}
                          >
                            {`MAV ${preset.mav}`}
                          </Text>
                          <View
                            style={[
                              styles.meterTrack,
                              { backgroundColor: tokens.color.bg.surface2 },
                            ]}
                          >
                            <View
                              style={[
                                styles.meterFill,
                                {
                                  width: `${Math.round((preset.mav / 26) * 100)}%`,
                                  backgroundColor: selected
                                    ? tokens.color.accent.ember
                                    : tokens.color.text.primary,
                                },
                              ]}
                            />
                          </View>
                        </View>
                        <View style={styles.meterCol}>
                          <Text
                            style={[
                              styles.meterLbl,
                              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                            ]}
                          >
                            {`MRV ${preset.mrv}`}
                          </Text>
                          <View
                            style={[
                              styles.meterTrack,
                              { backgroundColor: tokens.color.bg.surface2 },
                            ]}
                          >
                            <View
                              style={[
                                styles.meterFill,
                                {
                                  width: `${Math.round((preset.mrv / 26) * 100)}%`,
                                  backgroundColor: tokens.color.accent.ember,
                                },
                              ]}
                            />
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          )}

          {/* STEP 4: CHOOSE YOUR TRAINING SPLIT */}
          {step === 4 && (
            <Animated.View
              key="step-4"
              entering={FadeInDown.duration(tokens.motion.durationMs.standard)}
              style={styles.stepStack}
            >
              <View style={styles.stepTitleBlock}>
                <Text
                  style={[
                    styles.kicker,
                    { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.monoBold },
                  ]}
                >
                  WEEKLY SPLIT
                </Text>
                <Text
                  style={[
                    styles.stepTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Pick your blueprint.
                </Text>
                <Text
                  style={[
                    styles.stepSubtitle,
                    { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
                  ]}
                >
                  Every day and exercise is 100% customizable in the Split Studio.
                </Text>
              </View>

              <View style={styles.cardsStack}>
                {SPLIT_PRESETS.map((preset) => {
                  const selected = selectedPresetId === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => handleSelectSplitPreset(preset.id)}
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.color.bg.surface1,
                          borderColor: selected
                            ? tokens.color.accent.ember
                            : tokens.color.border.hairline,
                          borderRadius: tokens.radius.card,
                        },
                      ]}
                    >
                      <View style={styles.selectCardTop}>
                        <View style={styles.flexOne}>
                          <Text
                            style={[
                              styles.selectCardTitle,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.heading,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {preset.name}
                          </Text>
                          <Text
                            style={[
                              styles.splitMetaTag,
                              {
                                color: tokens.color.text.muted,
                                fontFamily: tokens.typography.family.mono,
                              },
                            ]}
                          >
                            {`${preset.frequencyLabel.toUpperCase()} · ${preset.equipmentTags.join(' / ').toUpperCase()}`}
                          </Text>
                        </View>
                        {/* M–S Cadence Dots */}
                        <View style={styles.cadenceRow}>
                          {preset.cadenceMask.map((isTrain, idx) => (
                            <View key={idx} style={styles.cadenceCol}>
                              <View
                                style={[
                                  styles.cadenceDot,
                                  {
                                    backgroundColor: isTrain
                                      ? selected
                                        ? tokens.color.accent.ember
                                        : tokens.color.text.primary
                                      : tokens.color.bg.surface2,
                                  },
                                ]}
                              />
                            </View>
                          ))}
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.selectCardSub,
                          { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
                        ]}
                      >
                        {preset.tagline}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Animated.View>
          )}

          {/* STEP 5: CUSTOMIZE SCHEDULE & LAUNCH */}
          {step === 5 && (
            <Animated.View
              key="step-5"
              entering={FadeInDown.duration(tokens.motion.durationMs.standard)}
              style={styles.stepStack}
            >
              <View style={styles.stepTitleBlock}>
                <Text
                  style={[
                    styles.kicker,
                    { color: tokens.color.accent.ember, fontFamily: tokens.typography.family.monoBold },
                  ]}
                >
                  FINAL CALIBRATION
                </Text>
                <Text
                  style={[
                    styles.stepTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Lock your week.
                </Text>
                <Text
                  style={[
                    styles.stepSubtitle,
                    { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
                  ]}
                >
                  Tap any weekday to cycle training days or Rest, or tweak day titles below.
                </Text>
              </View>

              {/* M–S Schedule Pills */}
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                  ]}
                >
                  WEEKLY CADENCE (TAP TO CYCLE)
                </Text>
                <View style={styles.schedulePillGrid}>
                  {WEEKDAY_LABELS.map((wd) => {
                    const key = String(wd.day);
                    const slot = draftProgram.weekSchedule[key];
                    const dayObj = slot?.dayId
                      ? draftProgram.days.find((d) => d.id === slot.dayId) ?? null
                      : null;
                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityLabel={`${wd.label}: ${dayObj ? dayObj.title : 'Rest'}`}
                        onPress={() => handleCycleScheduleDay(key)}
                        style={[
                          styles.schedulePill,
                          {
                            backgroundColor: dayObj
                              ? tokens.color.accent.emberTint
                              : tokens.color.bg.well,
                            borderColor: dayObj
                              ? tokens.color.accent.ember
                              : tokens.color.border.hairline,
                            borderRadius: tokens.radius.sm,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.scheduleDayLetter,
                            {
                              color: dayObj ? tokens.color.accent.ember : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {wd.short}
                        </Text>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={[
                            styles.scheduleDayTag,
                            {
                              color: dayObj ? tokens.color.text.primary : tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {dayObj
                            ? (() => {
                                const trimmed = dayObj.title.trim();
                                const lower = trimmed.toLowerCase();
                                const suffixMatch = /\b([A-Za-z0-9]{1,2})$/.exec(trimmed);
                                const suffix = suffixMatch ? suffixMatch[1]!.toUpperCase() : '';
                                if (lower.startsWith('upper')) return suffix ? `UP ${suffix}` : 'UPPER';
                                if (lower.startsWith('lower')) return suffix ? `LO ${suffix}` : 'LOWER';
                                if (lower.startsWith('full body')) return suffix ? `FB ${suffix}` : 'FULL';
                                if (lower.startsWith('push')) return 'PUSH';
                                if (lower.startsWith('pull')) return 'PULL';
                                if (lower.startsWith('legs')) return 'LEGS';
                                if (lower.startsWith('arms')) return 'ARMS';
                                if (lower.startsWith('chest')) return 'CHEST';
                                if (lower.startsWith('back')) return 'BACK';
                                if (lower.startsWith('strength')) return suffix ? `DAY ${suffix}` : 'STR';
                                const dayIdx = draftProgram.days.findIndex((d) => d.id === dayObj.id);
                                return trimmed.length <= 5 ? trimmed.toUpperCase() : `DAY ${dayIdx + 1}`;
                              })()
                            : 'REST'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Assigned Training Days Rename Preview */}
              <View
                style={[
                  styles.formCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.fieldLabel,
                    { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                  ]}
                >
                  {`TRAINING DAYS (${draftProgram.days.length})`}
                </Text>
                {draftProgram.days.map((day, idx) => (
                  <View
                    key={day.id}
                    style={[
                      styles.dayRenameRow,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: tokens.color.border.hairline,
                      },
                    ]}
                  >
                    <TextInput
                      accessibilityLabel={`Rename ${day.title}`}
                      value={day.title}
                      onChangeText={(txt) => handleRenameDraftDay(day.id, txt)}
                      maxLength={28}
                      style={[
                        styles.dayRenameInput,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.dayLiftCount,
                        { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                      ]}
                    >
                      {`${day.lifts.length} lifts`}
                    </Text>
                  </View>
                ))}
              </View>
            </Animated.View>
          )}
        </ScrollView>

        {/* Bottom Docked Monumental Primary CTA */}
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: tokens.color.bg.canvas,
              borderTopColor: tokens.color.border.hairline,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              step === 1
                ? 'Begin Setup'
                : step === TOTAL_STEPS
                  ? 'Enter HAKI'
                  : 'Continue to next step'
            }
            disabled={saving}
            onPress={goNext}
            style={({ pressed }) => [
              styles.primaryCta,
              {
                backgroundColor: pressed
                  ? tokens.color.bg.surface2
                  : tokens.color.control.primaryBg,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text
              style={[
                styles.primaryCtaText,
                {
                  color: tokens.color.control.primaryInk,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {saving
                ? 'Preparing Vault…'
                : step === 1
                  ? 'Begin Setup'
                  : step === TOTAL_STEPS
                    ? 'Enter HAKI'
                    : 'Continue'}
            </Text>
            {!saving && <ArrowRightIcon size={18} color={tokens.color.control.primaryInk} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  topHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 10,
  },
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSideBtn: {
    minWidth: 72,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headerRightAlign: {
    justifyContent: 'flex-end',
  },
  headerSideSpacer: {
    minWidth: 72,
    minHeight: 48,
  },
  headerSideText: {
    fontSize: 15,
  },
  stepCounter: {
    fontSize: 12,
    letterSpacing: 1.0,
    fontVariant: ['tabular-nums'],
  },
  progressRail: {
    flexDirection: 'row',
    gap: 6,
  },
  progressSegment: {
    flex: 1,
    height: 3,
    borderRadius: 1.5,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  stepOneContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  welcomeWrap: {
    alignItems: 'center',
    gap: 32,
    paddingVertical: 12,
  },
  dialStage: {
    width: 176,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  dialRotor: {
    position: 'absolute',
    width: 176,
    height: 176,
  },
  dialCore: {
    width: 102,
    height: 102,
    borderRadius: 51,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialCoreWord: {
    fontSize: 22,
    letterSpacing: 3.2,
  },
  welcomeTextBlock: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 6,
  },
  kicker: {
    fontSize: 11,
    letterSpacing: 1.2,
  },
  heroHeadline: {
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  heroSubcopy: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  stepStack: {
    gap: 18,
  },
  stepTitleBlock: {
    gap: 6,
  },
  stepTitle: {
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.6,
  },
  stepSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  avatarCenterRow: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  avatarPickerCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarPickerImg: {
    width: 86,
    height: 86,
    borderRadius: 43,
  },
  avatarMonogram: {
    fontSize: 28,
    letterSpacing: 0.5,
  },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarHint: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  formCard: {
    padding: 18,
    gap: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  inputField: {
    minHeight: 50,
    paddingHorizontal: 14,
    fontSize: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardsStack: {
    gap: 12,
  },
  selectCard: {
    padding: 16,
    gap: 10,
    borderWidth: 1,
  },
  selectCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectCardTitle: {
    fontSize: 17,
    letterSpacing: -0.2,
  },
  selectCardSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  landmarkPill: {
    fontSize: 11,
    letterSpacing: 0.6,
  },
  meterRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 2,
  },
  meterCol: {
    flex: 1,
    gap: 5,
  },
  meterLbl: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  meterTrack: {
    height: 5,
    borderRadius: 2.5,
    overflow: 'hidden',
  },
  meterFill: {
    height: 5,
    borderRadius: 2.5,
  },
  splitMetaTag: {
    fontSize: 10,
    letterSpacing: 0.6,
    marginTop: 2,
  },
  cadenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 4,
  },
  cadenceCol: {
    alignItems: 'center',
  },
  cadenceDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  schedulePillGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  schedulePill: {
    flex: 1,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    gap: 4,
    borderWidth: 1,
  },
  scheduleDayLetter: {
    fontSize: 12,
  },
  scheduleDayTag: {
    fontSize: 8.5,
    letterSpacing: 0.2,
  },
  dayRenameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    gap: 10,
  },
  dayRenameInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  dayLiftCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  bottomBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryCta: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  primaryCtaText: {
    fontSize: 16,
    letterSpacing: 0.2,
  },
});
