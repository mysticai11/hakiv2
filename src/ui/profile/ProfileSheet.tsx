import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { computeWeeklySplitStreak, hasCompletedWorkingSets } from '../../domain/analytics';
import { formatSessionCount } from '../../domain/formatters';
import { getLocalDateKey } from '../../domain/program';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface ProfileSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
}

type ProfilePhase = 'hub' | 'edit' | 'avatar';

/**
 * Slim Identity Profile Hub (Stage 6 M6.3):
 * - Focused purely on lifter identity (`name`, `tagline`, optional local avatar).
 * - `Remove photo` tucked cleanly inside the Avatar tap step (never clutters main hub).
 * - Zero redundant link/loop back to Settings.
 */
export function ProfileSheet({ visible, onClose }: ProfileSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);

  const [phase, setPhase] = useState<ProfilePhase>('hub');
  const [nameDraft, setNameDraft] = useState(profile?.name ?? 'Lifter');
  const [taglineDraft, setTaglineDraft] = useState(profile?.tagline ?? '');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);

  useEffect(() => {
    if (visible && profile) {
      setPhase('hub');
      setNameDraft(profile.name);
      setTaglineDraft(profile.tagline ?? '');
    }
  }, [visible, profile]);

  const completedWorkouts = (profile?.workouts ?? []).filter(hasCompletedWorkingSets);
  const targetDays = profile?.program?.days.length ?? 3;
  const streak = computeWeeklySplitStreak(completedWorkouts, targetDays, getLocalDateKey());

  const handleSaveIdentity = async (): Promise<void> => {
    const cleanName = nameDraft.trim() || 'Lifter';
    haptics.workoutSaved();
    await updateProfile({
      name: cleanName,
      tagline: taglineDraft.trim() || undefined,
    });
    setPhase('hub');
  };

  const handlePickAvatar = async (): Promise<void> => {
    haptics.lightTick();
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setAvatarUri(res.assets[0].uri);
        setPhase('hub');
      }
    } catch {
      setPhase('hub');
    }
  };

  const initials = (profile?.name ?? 'H').trim().slice(0, 1).toUpperCase();

  return (
    <SheetScaffold
      visible={visible}
      title={phase === 'edit' ? 'Edit profile' : phase === 'avatar' ? 'Profile photo' : 'Profile'}
      subtitle={phase === 'hub' ? 'Local vault identity' : undefined}
      persistentBackdrop
      onClose={() => {
        if (phase !== 'hub') {
          setPhase('hub');
        } else {
          onClose();
        }
      }}
      footer={
        phase === 'edit' ? (
          <View style={styles.footerStack}>
            <Button
              label="Save profile"
              tier="primary"
              fullWidth
              onPress={() => void handleSaveIdentity()}
            />
            <Button label="Cancel" tier="secondary" fullWidth onPress={() => setPhase('hub')} />
          </View>
        ) : phase === 'avatar' ? (
          <View style={styles.footerStack}>
            <Button
              label="Choose photo"
              tier="primary"
              fullWidth
              onPress={() => void handlePickAvatar()}
            />
            {avatarUri && (
              <Button
                label="Remove photo"
                tier="destructive"
                fullWidth
                onPress={() => {
                  haptics.lightTick();
                  setAvatarUri(null);
                  setPhase('hub');
                }}
              />
            )}
            <Button label="Back" tier="secondary" fullWidth onPress={() => setPhase('hub')} />
          </View>
        ) : (
          <Button
            label="Edit profile"
            tier="secondary"
            fullWidth
            onPress={() => {
              haptics.lightTick();
              setPhase('edit');
            }}
          />
        )
      }
    >
      {phase === 'hub' && (
        <View style={styles.hubStack}>
          <View style={styles.identityRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Update profile photo"
              onPress={() => {
                haptics.lightTick();
                setPhase('avatar');
              }}
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: tokens.color.bg.surface2,
                  boxShadow: tokens.shadow.surface,
                },
              ]}
            >
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              ) : (
                <Text
                  style={[
                    styles.avatarInitial,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {initials}
                </Text>
              )}
            </Pressable>

            <View style={styles.identityText}>
              <Text
                style={[
                  styles.profileName,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {profile?.name ?? 'Lifter'}
              </Text>
              <Text
                style={[
                  styles.profileTagline,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {profile?.tagline?.trim() || 'Tap avatar to set photo · Offline vault'}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.well,
              },
            ]}
          >
            <View style={styles.statCol}>
              <Text
                style={[
                  styles.statLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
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
                {formatSessionCount(completedWorkouts.length)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />
            <View style={styles.statCol}>
              <Text
                style={[
                  styles.statLabel,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                WEEKLY STREAK
              </Text>
              <Text
                style={[
                  styles.statVal,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`${streak.currentStreakWeeks} wk (${streak.currentWeekCompletedDays}/${streak.targetDaysPerWeek})`}
              </Text>
            </View>
          </View>
        </View>
      )}

      {phase === 'edit' && (
        <View style={styles.formStack}>
          <Text
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Display name
          </Text>
          <TextInput
            accessibilityLabel="Display name"
            value={nameDraft}
            onChangeText={setNameDraft}
            placeholder="Lifter"
            placeholderTextColor={tokens.color.text.muted}
            style={[
              styles.input,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.sm,
                boxShadow: tokens.shadow.well,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          />

          <Text
            style={[
              styles.fieldLabel,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Focus note (optional)
          </Text>
          <TextInput
            accessibilityLabel="Training focus note"
            value={taglineDraft}
            onChangeText={setTaglineDraft}
            placeholder="Strength block · 3-day full body"
            placeholderTextColor={tokens.color.text.muted}
            style={[
              styles.input,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderRadius: tokens.radius.sm,
                boxShadow: tokens.shadow.well,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          />
        </View>
      )}

      {phase === 'avatar' && (
        <Text
          style={[
            styles.profileTagline,
            {
              color: tokens.color.text.secondary,
              fontFamily: tokens.typography.family.body,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          Your photo stays strictly on this device and is never uploaded.
        </Text>
      )}
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  hubStack: {
    gap: 14,
  },
  footerStack: {
    gap: 8,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 60,
    height: 60,
  },
  avatarInitial: {
    fontSize: 24,
  },
  identityText: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    fontSize: 20,
  },
  profileTagline: {
    fontSize: 13,
    lineHeight: 18,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
  },
  statLabel: {
    fontSize: 10,
    letterSpacing: 0.7,
  },
  statVal: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  formStack: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 13,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 15,
  },
});
