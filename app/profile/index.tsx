import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  computeWorkoutVolumeKg,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
} from '../../src/domain/analytics';
import { formatTonnage } from '../../src/domain/formatters';
import type { VolumeLandmarkPreset } from '../../src/domain/fatigue';
import type { ProfileGoal, WeightUnit } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import {
  CameraIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  EditIcon,
  SettingsIcon,
} from '../../src/ui/icons/HakiIcons';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';

const PROFILE_GOALS: readonly ProfileGoal[] = [
  'Strength',
  'Hypertrophy',
  'Recomp',
  'General',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HK';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function ProfileScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setVolumeLandmarkPreset = useActiveSessionStore((s) => s.setVolumeLandmarkPreset);
  const setProfileDisplayName = useActiveSessionStore((s) => s.setProfileDisplayName);
  const setProfileAvatarUri = useActiveSessionStore((s) => s.setProfileAvatarUri);
  const setProfileGoal = useActiveSessionStore((s) => s.setProfileGoal);

  const unit = usePreferencesStore((s) => s.unit);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profileDisplayName = usePreferencesStore((s) => s.profileDisplayName);
  const profileAvatarUri = usePreferencesStore((s) => s.profileAvatarUri);
  const profileGoal = usePreferencesStore((s) => s.profileGoal);

  const effectiveName = profileDisplayName || profile?.name || 'Athlete';
  const [nameDraft, setNameDraft] = useState(effectiveName);
  const [editingName, setEditingName] = useState(false);

  const lifetimeStats = useMemo(() => {
    const workouts = (profile?.workouts ?? []).filter(hasCompletedWorkingSets);
    let workingSets = 0;
    let totalVolumeKg = 0;
    for (const w of workouts) {
      workingSets += getWorkingSetsCount(w);
      totalVolumeKg += computeWorkoutVolumeKg(w);
    }
    return {
      sessions: workouts.length,
      workingSets,
      tonnageLabel: formatTonnage(totalVolumeKg, unit, { compactTonnes: true }).compact,
    };
  }, [profile?.workouts, unit]);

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
        await setProfileAvatarUri(res.assets[0].uri);
        haptics.confirm();
      }
    } catch {
      // Ignore if picker is unavailable on web preview
    }
  };

  const handleCommitName = async (): Promise<void> => {
    const cleaned = nameDraft.trim() || 'Athlete';
    setNameDraft(cleaned);
    setEditingName(false);
    await setProfileDisplayName(cleaned);
    haptics.confirm();
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.goBack();
          }}
          style={styles.backBtn}
        >
          <ChevronLeftIcon size={20} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.backText,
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

        <Text
          accessibilityRole="header"
          style={[
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Profile
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open app settings"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.navigate('Settings');
          }}
          style={styles.iconBtn}
        >
          <SettingsIcon size={20} color={tokens.color.text.primary} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        {/* Hero Identity Card */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.hero,
            },
          ]}
        >
          <View style={styles.identityRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              onPress={() => void handlePickAvatar()}
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: tokens.color.bg.surface2,
                  borderColor: tokens.color.border.control,
                },
              ]}
            >
              {profileAvatarUri ? (
                <Image
                  source={{ uri: profileAvatarUri }}
                  resizeMode="cover"
                  style={styles.avatarImage}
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
                  {getInitials(effectiveName)}
                </Text>
              )}
              <View
                style={[
                  styles.avatarCamBadge,
                  {
                    backgroundColor: tokens.color.accent.ember,
                    borderColor: tokens.color.bg.surface1,
                  },
                ]}
              >
                <CameraIcon size={13} color={tokens.color.accent.onEmber} strokeWidth={2} />
              </View>
            </Pressable>

            <View style={styles.identityMeta}>
              {editingName ? (
                <TextInput
                  accessibilityLabel="Display name"
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  onSubmitEditing={() => void handleCommitName()}
                  onBlur={() => void handleCommitName()}
                  autoFocus
                  maxLength={32}
                  returnKeyType="done"
                  style={[
                    styles.nameInput,
                    {
                      color: tokens.color.text.primary,
                      backgroundColor: tokens.color.bg.well,
                      borderColor: tokens.color.accent.ember,
                      borderRadius: tokens.radius.sm,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Edit display name"
                  onPress={() => {
                    haptics.lightTick();
                    setNameDraft(effectiveName);
                    setEditingName(true);
                  }}
                >
                  <View style={styles.displayNameRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.displayName,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {effectiveName}
                    </Text>
                    <EditIcon size={15} color={tokens.color.text.muted} />
                  </View>
                  <Text
                    style={[
                      styles.editHint,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {`${profileGoal.toUpperCase()} FOCUS`}
                  </Text>
                </Pressable>
              )}

              <View style={styles.photoActionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                  onPress={() => void handlePickAvatar()}
                  style={({ pressed }) => [
                    styles.smallPillBtn,
                    {
                      backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.smallPillText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {profileAvatarUri ? 'Change Photo' : 'Add Photo'}
                  </Text>
                </Pressable>

                {profileAvatarUri && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove profile photo"
                    onPress={() => {
                      haptics.lightTick();
                      void setProfileAvatarUri(null);
                    }}
                    style={({ pressed }) => [
                      styles.smallPillBtn,
                      {
                        backgroundColor: pressed ? tokens.color.bg.well : 'transparent',
                        borderColor: tokens.color.border.hairline,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallPillText,
                        {
                          color: tokens.color.semantic.danger,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: tokens.typography.weight.semibold,
                        },
                      ]}
                    >
                      Remove
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>

          {/* 3-Stat Lifetime Summary Strip */}
          <View
            style={[
              styles.statsStrip,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.statCell}>
              <Text
                style={[
                  styles.statLbl,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                SESSIONS
              </Text>
              <Text
                style={[
                  styles.statVal,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {lifetimeStats.sessions}
              </Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: tokens.color.border.hairline }]} />

            <View style={styles.statCell}>
              <Text
                style={[
                  styles.statLbl,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                SETS
              </Text>
              <Text
                style={[
                  styles.statVal,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {lifetimeStats.workingSets}
              </Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: tokens.color.border.hairline }]} />

            <View style={styles.statCell}>
              <Text
                style={[
                  styles.statLbl,
                  { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                ]}
              >
                TONNAGE
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[
                  styles.statVal,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {lifetimeStats.tonnageLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Training Calibration Card */}
        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <Text
            style={[
              styles.sectionKicker,
              { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
            ]}
          >
            TRAINING GOAL
          </Text>
          <View style={styles.goalGrid}>
            {PROFILE_GOALS.map((goal) => {
              const selected = profileGoal === goal;
              return (
                <Pressable
                  key={goal}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  hitSlop={{ top: 5, bottom: 5 }}
                  onPress={() => {
                    haptics.lightTick();
                    void setProfileGoal(goal);
                  }}
                  style={[
                    styles.goalOption,
                    {
                      backgroundColor: selected
                        ? tokens.color.bg.surface2
                        : tokens.color.bg.well,
                      borderColor: selected
                        ? tokens.color.accent.ember
                        : tokens.color.border.hairline,
                      borderWidth: 1,
                      borderRadius: tokens.radius.pill,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.goalOptionText,
                      {
                        color: selected
                          ? tokens.color.text.primary
                          : tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: selected
                          ? tokens.typography.weight.bold
                          : tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {goal}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.controlBlock}>
            <Text
              style={[
                styles.sectionKicker,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
              ]}
            >
              WEIGHT UNIT
            </Text>
            <SegmentedControl<WeightUnit>
              compact
              value={unit}
              onChange={(next) => void updateProfile({ unit: next })}
              options={[
                { value: 'kg', label: 'Kilograms (kg)' },
                { value: 'lb', label: 'Pounds (lb)' },
              ]}
            />
          </View>

          <View style={styles.controlBlock}>
            <Text
              style={[
                styles.sectionKicker,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
              ]}
            >
              EXPERIENCE & VOLUME LANDMARKS
            </Text>
            <SegmentedControl<VolumeLandmarkPreset>
              compact
              value={volumeLandmarkPreset}
              onChange={(next) => void setVolumeLandmarkPreset(next)}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </View>
        </View>

        {/* Navigation Links Card */}
        <View
          style={[
            styles.linksCard,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          {[
            {
              label: 'Weekly Split Studio',
              subtitle: profile?.program?.name ?? 'Customize schedule & lifts',
              onPress: () => navigation.navigate('SplitManager'),
            },
            {
              label: 'Body & Measurements',
              subtitle: 'Weight trend, goal & tape log',
              onPress: () => navigation.navigate('Body'),
            },
            {
              label: 'App Settings',
              subtitle: 'Theme, plates, timers & vault backup',
              onPress: () => navigation.navigate('Settings'),
            },
            {
              label: 'Replay Setup Wizard',
              subtitle: 'Re-calibrate profile, landmarks & split',
              onPress: () => navigation.navigate('Onboarding', { isReplay: true }),
            },
          ].map((item, idx) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => {
                haptics.lightTick();
                item.onPress();
              }}
              style={({ pressed }) => [
                styles.linkRow,
                {
                  backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                },
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: tokens.color.border.hairline,
                },
              ]}
            >
              <View style={styles.flexOne}>
                <Text
                  style={[
                    styles.linkTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  {item.label}
                </Text>
                <Text
                  style={[
                    styles.linkSub,
                    {
                      color: tokens.color.text.secondary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  {item.subtitle}
                </Text>
              </View>
              <ChevronRightIcon size={16} color={tokens.color.text.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontSize: 15,
  },
  screenTitle: {
    fontSize: 17,
  },
  iconBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 56,
    gap: 18,
  },
  heroCard: {
    padding: 20,
    gap: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarImage: {
    width: 86,
    height: 86,
    borderRadius: 43,
  },
  avatarMonogram: {
    fontSize: 28,
    letterSpacing: 0.5,
  },
  avatarCamBadge: {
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
  identityMeta: {
    flex: 1,
    gap: 10,
  },
  displayNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  displayName: {
    fontSize: 24,
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  editHint: {
    fontSize: 10,
    letterSpacing: 0.7,
    marginTop: 2,
  },
  nameInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    fontSize: 18,
    borderWidth: 1,
  },
  photoActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallPillBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  smallPillText: {
    fontSize: 12,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  statLbl: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  statVal: {
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    padding: 18,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionKicker: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  goalGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  goalOption: {
    width: '47.5%',
    flexGrow: 1,
    minHeight: 38,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalOptionText: {
    fontSize: 13,
  },
  controlBlock: {
    gap: 8,
    marginTop: 4,
  },
  linksCard: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    minHeight: 58,
    gap: 12,
  },
  linkTitle: {
    fontSize: 15,
  },
  linkSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
});
