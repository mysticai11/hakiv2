import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import Svg, { Circle, Path } from 'react-native-svg';
import type { VaultRepository } from '../../src/data/vaultRepository';
import { webCryptoAdapter } from '../../src/data/webCryptoAdapter';
import { HAKI_MIN_PASSPHRASE_LENGTH } from '../../src/domain/backup/hakiCodec';
import { formatLoadWithUnit, unitToKg } from '../../src/domain/formatters';
import { STANDARD_METRIC_PLATES_KG } from '../../src/domain/plates';
import { createFullBody3DayProgram } from '../../src/domain/program';
import type {
  GymSetup,
  SoundLevel,
  ThemePreference,
  UserProfile,
  VaultBundle,
  WeightUnit,
} from '../../src/domain/types';
import {
  ArchivalPixelSeal,
  CardSurface,
  EditorialSheet,
  EditorialSurface,
  EditorialToggleRow,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
} from '../../src/kit';
import {
  ExpandableSection,
  MotionInput,
  Press,
  Rail,
  RollingNumber,
  haptic,
  press,
  setHaptics,
  useScrollDepth,
} from '../../src/motion';
import { playSoundPreview } from '../../src/native/audio';
import { haptics } from '../../src/native/haptics';
import { vaultBackupService, type AutoBackupConfigStatus } from '../../src/native/vaultBackupService';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';
import { NotesImportSheet } from '../import/NotesImportSheet';
import { CsvTransferSheet } from './CsvTransferSheet';

export interface SettingsVaultScreenProps {
  readonly onBack: () => void;
  readonly onOpenDevGallery: () => void;
  readonly onOpenSmartImport?: () => void;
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
 * Full Preferences & Encrypted Backup Vault (`AGENTS.md` §6):
 * - Aligned Profile + Avatar picker card (`CardSurface`).
 * - Top-aligned 3-card `System | Daylight Paper | Dark Carbon` theme selector with liquid circular wipe.
 * - Quiet 3-step `Off | Subtle | Crisp` mechanical sound selector with immediate preview detent.
 * - `.haki` v4 vault export/restore with `BackupDryRunSummary`, Android SAF auto-backup, and separated
 *   crimson 2-step Reset All Data.
 */
export function SettingsVaultScreen({
  onBack,
  onOpenDevGallery,
  onOpenSmartImport,
}: SettingsVaultScreenProps): React.JSX.Element {
  const { mode, palette, fonts, typeScale, radii, spacing, targets, toggleThemeWithWipe } =
    useTheme();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.5, baseSpotY: 0.3 });
  const bottomOverlayPadding = useBottomOverlayHeight();

  const themePreference = usePreferencesStore((s) => s.themePreference);
  const unit = usePreferencesStore((s) => s.unit);
  const defaultRestSeconds = usePreferencesStore((s) => s.defaultRestSeconds);
  const weightIncrementKg = usePreferencesStore((s) => s.weightIncrementKg);
  const weightIncrementLb = usePreferencesStore((s) => s.weightIncrementLb);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const autoStartRest = usePreferencesStore((s) => s.autoStartRest);
  const autoAdvanceExercise = usePreferencesStore((s) => s.autoAdvanceExercise);
  const trainingInsightsEnabled = usePreferencesStore((s) => s.trainingInsightsEnabled);
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);
  const soundLevel = usePreferencesStore((s) => s.soundLevel);
  const gymSetup = usePreferencesStore((s) => s.gymSetup);
  const displayName = usePreferencesStore((s) => s.profileDisplayName);
  const profileAvatarUri = usePreferencesStore((s) => s.profileAvatarUri);

  const profile = useActiveSessionStore((s) => s.profile);
  const getRepository = useActiveSessionStore((s) => s.getRepository);
  const hydrate = useActiveSessionStore((s) => s.hydrate);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setProfileDisplayName = useActiveSessionStore((s) => s.setProfileDisplayName);
  const setProfileAvatarUri = useActiveSessionStore((s) => s.setProfileAvatarUri);
  const setBarWeightKg = useActiveSessionStore((s) => s.setBarWeightKg);
  const setAvailablePlatesKg = useActiveSessionStore((s) => s.setAvailablePlatesKg);
  const setAutoAdvanceExercise = useActiveSessionStore((s) => s.setAutoAdvanceExercise);
  const setTrainingInsightsEnabled = useActiveSessionStore((s) => s.setTrainingInsightsEnabled);
  const setThemePreference = useActiveSessionStore((s) => s.setThemePreference);
  const setSoundLevel = useActiveSessionStore((s) => s.setSoundLevel);
  const setGymSetup = useActiveSessionStore((s) => s.setGymSetup);

  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameSavedCount, setNameSavedCount] = useState(0);
  const [passphrase, setPassphrase] = useState('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [vaultStatus, setVaultStatus] = useState<string | null>(null);
  const [confirmClearSaf, setConfirmClearSaf] = useState(false);
  const [resetDrawerOpen, setResetDrawerOpen] = useState(false);
  const [resetTypedConfirm, setResetTypedConfirm] = useState('');
  const [notesOpen, setNotesOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<
    Awaited<ReturnType<VaultRepository['previewRestore']>> | null
  >(null);
  const [autoBackupStatus, setAutoBackupStatus] = useState<AutoBackupConfigStatus>({
    folderUri: null,
    hasPassphrase: false,
    isEnabled: false,
    isNativeSupported: false,
  });

  useEffect(() => {
    let active = true;
    void vaultBackupService.getConfigStatus().then((status) => {
      if (active) setAutoBackupStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleUnit = async (nextUnit: WeightUnit) => {
    if (nextUnit === unit) return;
    haptics.lightTick();
    await updateProfile({ unit: nextUnit });
  };

  const handleAdjustRest = async (delta: number) => {
    const next = Math.max(30, Math.min(300, defaultRestSeconds + delta));
    haptics.clockTick();
    await updateProfile({ defaultRestSeconds: next });
  };

  const handleAdjustIncrement = async (dir: -1 | 1) => {
    haptics.clockTick();
    if (unit === 'lb') {
      const nextLb = Math.max(2.5, Math.min(20, weightIncrementLb + dir * 2.5));
      await updateProfile({ weightIncrementLb: nextLb });
    } else {
      const nextKg = Math.max(0.5, Math.min(10, weightIncrementKg + dir * 0.5));
      await updateProfile({ weightIncrementKg: nextKg });
    }
  };

  const handlePickAvatar = async () => {
    haptic.tick();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setVaultStatus('Photo library permission was not granted.');
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!picked.canceled && picked.assets[0]?.uri) {
        await setProfileAvatarUri(picked.assets[0].uri);
        haptics.confirm();
      }
    } catch {
      setVaultStatus('Could not open photo library on this device.');
    }
  };

  const handleThemePreferenceSelect = (nextPref: ThemePreference, ox?: number, oy?: number) => {
    if (nextPref === themePreference) return;
    haptic.tick();
    const shouldWipe = (nextPref === 'light' && mode !== 'light') || (nextPref === 'dark' && mode !== 'dark');
    if (shouldWipe) {
      toggleThemeWithWipe(ox ?? 180, oy ?? 320);
    }
    void setThemePreference(nextPref);
  };

  const handleSoundLevelSelect = (nextLevel: SoundLevel) => {
    haptic.tick();
    void setSoundLevel(nextLevel).then(() => {
      playSoundPreview(nextLevel);
    });
  };

  const handleExportJson = async () => {
    haptics.keyTap();
    const repo = getRepository();
    if (!repo) {
      setVaultStatus(`Snapshot ready in memory (${profile?.workouts.length ?? 0} sessions).`);
      return;
    }
    try {
      const bundle = await repo.exportVaultBundle();
      const json = JSON.stringify(bundle, null, 2);
      if (FileSystem.cacheDirectory) {
        const uri = `${FileSystem.cacheDirectory}haki_backup_${Date.now()}.json`;
        await FileSystem.writeAsStringAsync(uri, json);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/json' });
        }
      }
      setVaultStatus('JSON vault backup exported.');
    } catch {
      setVaultStatus('Unable to export JSON backup right now.');
    }
  };

  const handleExportEncrypted = async () => {
    if (passphrase.trim().length < HAKI_MIN_PASSPHRASE_LENGTH) {
      setVaultStatus(`Passphrase must be at least ${HAKI_MIN_PASSPHRASE_LENGTH} characters.`);
      return;
    }
    haptics.keyTap();
    const repo = getRepository();
    if (!repo) {
      setVaultStatus('Encrypted .haki export requires local SQLite repository.');
      return;
    }
    try {
      const container = await repo.exportEncryptedHaki(passphrase, webCryptoAdapter);
      if (FileSystem.cacheDirectory) {
        const uri = `${FileSystem.cacheDirectory}haki_vault_${Date.now()}.haki`;
        await FileSystem.writeAsStringAsync(uri, JSON.stringify(container));
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/octet-stream' });
        }
      }
      setVaultStatus('Encrypted .haki vault exported.');
    } catch {
      setVaultStatus('Encrypted export failed — verify WebCrypto support on device.');
    }
  };

  const handleRestoreFile = async () => {
    haptics.keyTap();
    const repo = getRepository();
    if (!repo) {
      setVaultStatus('Backup restore requires persistent vault connection.');
      return;
    }
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'application/octet-stream', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]?.uri) return;
      const raw = await FileSystem.readAsStringAsync(picked.assets[0].uri);
      const { plan, summary } = await repo.previewRestore({
        rawInput: raw,
        passphrase,
        cryptoPort: webCryptoAdapter,
        mode: restoreMode,
      });
      setPendingRestore({ plan, summary });
      setVaultStatus('Review restore summary before applying changes.');
    } catch (err) {
      setVaultStatus(err instanceof Error ? err.message : 'Restore failed — verify passphrase or file.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const repo = getRepository();
    if (!repo) return;
    const { plan, summary } = pendingRestore;
    try {
      await repo.commitRestore(plan);
      await hydrate();
      haptics.confirm();
      setPendingRestore(null);
      setVaultStatus(
        `Restored ${summary.workoutsAdded} new workouts (${summary.mode.toUpperCase()} mode).`
      );
    } catch (err) {
      setPendingRestore(null);
      setVaultStatus(err instanceof Error ? err.message : 'Restore commit failed.');
    }
  };

  const handleCancelRestore = () => {
    haptics.lightTick();
    setPendingRestore(null);
    setVaultStatus('Restore cancelled. Local vault unchanged.');
  };

  const handleTogglePlate = async (plateKg: number) => {
    haptics.lightTick();
    const exists = availablePlatesKg.includes(plateKg);
    if (exists && availablePlatesKg.length <= 1) {
      setVaultStatus('Keep at least one plate weight active for barbell calculations.');
      return;
    }
    const next = exists
      ? availablePlatesKg.filter((p) => p !== plateKg)
      : [...availablePlatesKg, plateKg].sort((a, b) => b - a);
    await setAvailablePlatesKg(next);
  };

  const refreshAutoBackupStatus = async () => {
    const next = await vaultBackupService.getConfigStatus();
    setAutoBackupStatus(next);
  };

  const handlePickAutoBackupFolder = async () => {
    haptics.keyTap();
    if (!vaultBackupService.isNativeSupported()) {
      setVaultStatus('Folder auto-backup uses Android Storage Access Framework on native builds.');
      return;
    }
    const uri = await vaultBackupService.pickFolder();
    await refreshAutoBackupStatus();
    setVaultStatus(uri ? 'Auto-backup folder linked.' : 'Folder selection cancelled.');
  };

  const handleSaveAutoBackupKey = async () => {
    haptics.keyTap();
    try {
      await vaultBackupService.setPassphrase(passphrase);
      await refreshAutoBackupStatus();
      haptics.confirm();
      setVaultStatus('Passphrase stored in hardware keystore for auto-backups.');
    } catch (err) {
      setVaultStatus(err instanceof Error ? err.message : 'Could not store passphrase.');
    }
  };

  const handleRunAutoBackupNow = async () => {
    haptics.keyTap();
    const repo = getRepository();
    if (!repo) {
      setVaultStatus('Auto-backup requires an open SQLite vault.');
      return;
    }
    const bundle = await repo.exportVaultBundle(new Date().toISOString());
    const result = await vaultBackupService.runAutoBackupIfConfigured(JSON.stringify(bundle));
    setVaultStatus(result.message);
  };

  const handleClearAutoBackupFolder = async () => {
    if (!confirmClearSaf) {
      haptics.warning();
      setConfirmClearSaf(true);
      return;
    }
    haptics.lightTick();
    setConfirmClearSaf(false);
    await vaultBackupService.clearFolderUri();
    await vaultBackupService.clearPassphrase();
    await refreshAutoBackupStatus();
    setVaultStatus('Cleared auto-backup folder and stored key.');
  };

  const handleResetAllData = async () => {
    if (!resetDrawerOpen) {
      haptics.warning();
      setResetTypedConfirm('');
      setResetDrawerOpen(true);
      return;
    }
    if (resetTypedConfirm.trim().toUpperCase() !== 'RESET') {
      haptics.warning();
      setVaultStatus('Type RESET in capital letters to confirm full erase.');
      return;
    }
    haptics.destructiveConfirm();
    setResetDrawerOpen(false);
    setResetTypedConfirm('');
    const repo = getRepository();
    const freshProgram = createFullBody3DayProgram(null);
    const cleanProfile: UserProfile = {
      id: profile?.id ?? 'default',
      name: displayName,
      unit,
      tagline: 'Consistent Strength',
      defaultRestSeconds: 90,
      autoStartRest: true,
      hapticsEnabled: true,
      soundEnabled: false,
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      activeProgramId: freshProgram.id,
      hasCompletedSetup: true,
      hasDismissedEffortTip: true,
      lastBackupAt: null,
      createdAt: profile?.createdAt ?? new Date().toISOString(),
      schemaVersion: 3,
      program: freshProgram,
      split: null,
      weightGoal: null,
      muscleTargets: freshProgram.targets,
      workouts: [],
      weights: [],
      measurements: [],
      customExercises: [],
    };
    if (repo) {
      const cleanBundle: VaultBundle = {
        app: 'haki',
        version: '3.0.0',
        schemaVersion: 3,
        exportedAt: new Date().toISOString(),
        theme: mode,
        activeProfileId: cleanProfile.id,
        profiles: [cleanProfile],
        settings: { onboarding_completed: true, theme: mode },
      };
      const { plan } = await repo.previewRestore({
        rawInput: cleanBundle as unknown as Record<string, unknown>,
        mode: 'replace',
      });
      await repo.commitRestore(plan);
      await hydrate();
    } else {
      useActiveSessionStore.setState({ profile: cleanProfile });
    }
    setVaultStatus('All local training history has been reset cleanly.');
  };

  const themeOptions: readonly { readonly id: ThemePreference; readonly label: string; readonly testID: string }[] = [
    { id: 'system', label: 'System', testID: 'settings-theme-system' },
    { id: 'light', label: 'Daylight Paper', testID: 'settings-theme-light' },
    { id: 'dark', label: 'Dark Carbon', testID: 'settings-theme-dark' },
  ];

  return (
    <EditorialSurface>
      <ScrollView
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="Settings & Vault"
          subtitle="Offline profile, equipment weights, encrypted backup, and import tools."
          backLabel="Back"
          backTestID="settings-back-btn"
          onBack={onBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
        />

        {/* Athlete Profile */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{ gap: spacing.sm }}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            ATHLETE PROFILE
          </Text>
          <View style={[styles.avatarRow, { gap: spacing.sm }]}>
            <Press
              testID="settings-avatar-btn"
              depth={press.button}
              haptics={false}
              inScrollList
              accessibilityRole="button"
              accessibilityLabel="Change profile photo"
              onPress={() => void handlePickAvatar()}
              style={[
                styles.avatarCircle,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.hairlineStrong,
                },
              ]}
            >
              {profileAvatarUri ? (
                <Image source={{ uri: profileAvatarUri }} style={styles.avatarImg} resizeMode="cover" />
              ) : (
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.displayMedium,
                    fontSize: typeScale.rowTitle.fontSize,
                  }}
                >
                  {(displayName.trim().charAt(0) || 'A').toUpperCase()}
                </Text>
              )}
            </Press>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                Profile Photo
              </Text>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Press
                  depth={press.button}
                  haptics={false}
                  inScrollList
                  onPress={() => void handlePickAvatar()}
                  style={{ paddingVertical: 4 }}
                >
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    {profileAvatarUri ? 'Change Photo' : 'Add Photo'}
                  </Text>
                </Press>
                {profileAvatarUri ? (
                  <Press
                    depth={press.button}
                    haptics={false}
                    inScrollList
                    onPress={() => void setProfileAvatarUri(null)}
                    style={{ paddingVertical: 4 }}
                  >
                    <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                      Remove
                    </Text>
                  </Press>
                ) : null}
              </View>
            </View>
          </View>
          <View style={[styles.twoUp, { gap: spacing.xs }]}>
            <MotionInput
              testID="settings-name-input"
              accessibilityLabel="Athlete display name"
              accessibilityHint="Auto-saves on blur; shown in backups and summaries"
              value={nameDraft}
              onChangeText={setNameDraft}
              savedFlashCount={nameSavedCount}
              onBlur={() => {
                const trimmed = nameDraft.trim();
                if (trimmed && trimmed !== displayName) {
                  void setProfileDisplayName(trimmed);
                  setNameSavedCount((c) => c + 1);
                }
              }}
              placeholder="Athlete"
              containerStyle={{ flex: 1 }}
              inputStyle={{ fontFamily: fonts.sansMedium }}
            />
            <TactileButton
              testID="settings-save-name-btn"
              label="Save"
              variant="secondary"
              onPress={() => {
                void setProfileDisplayName(nameDraft);
                haptics.confirm();
                setNameSavedCount((c) => c + 1);
              }}
            />
          </View>
        </CardSurface>

        {/* Appearance, Units & Gym Setup */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{ gap: spacing.md }}
        >
          {/* Top-Aligned 3-Card Appearance Selector (System / Daylight Paper / Dark Carbon) */}
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              SURFACE APPEARANCE
            </Text>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
              {themePreference === 'system'
                ? `Following device (${mode === 'dark' ? 'Dark Carbon' : 'Daylight Paper'})`
                : 'Choose System, Daylight Paper, or Dark Carbon'}
            </Text>
            <View testID="settings-theme-rail" style={[styles.themeCardRow, { gap: spacing.xs, marginTop: 2 }]}>
              {themeOptions.map((opt) => {
                const selected = themePreference === opt.id;
                return (
                  <Press
                    key={opt.id}
                    testID={opt.testID}
                    depth={press.button}
                    haptics={false}
                    inScrollList
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={opt.label}
                    onPressWithOrigin={(ox, oy) => handleThemePreferenceSelect(opt.id, ox, oy)}
                    style={[
                      styles.themeCard,
                      {
                        backgroundColor: selected ? palette.surfaceElevated : palette.well,
                        borderColor: selected ? palette.inkPrimary : palette.wellBorder,
                        borderTopColor: selected ? palette.inkPrimary : palette.wellBorder,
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
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              MEASUREMENT UNIT
            </Text>
            <Rail
              testID="settings-unit-track"
              items={['Kilograms', 'Pounds']}
              itemTestIDs={['settings-unit-kg', 'settings-unit-lb']}
              index={unit === 'kg' ? 0 : 1}
              onChange={(idx) => void handleToggleUnit(idx === 0 ? 'kg' : 'lb')}
              trackColor={palette.well}
              trackBorderColor={palette.wellBorder}
              thumbColor={palette.ctaFill}
              thumbBorderColor={palette.accentBorder}
              thumbTopRimColor={palette.bevelTop}
              textColor={palette.inkSecondary}
              thumbTextColor={palette.ctaInk}
              labelStyle={{ fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              GYM EQUIPMENT SETUP
            </Text>
            <SlidingTrackSelector
              testID="settings-gym-setup-track"
              selectedValue={gymSetup}
              onChange={(val) => {
                haptic.tick();
                void setGymSetup(val as GymSetup);
              }}
              options={[
                { value: 'full_gym', label: 'Full Gym', testID: 'settings-gym-full' },
                { value: 'barbell_db', label: 'Barbell & DB', testID: 'settings-gym-barbell' },
                { value: 'home_db', label: 'Home DB', testID: 'settings-gym-home' },
              ]}
            />
          </View>
        </CardSurface>

        {/* Gym Defaults & Steppers */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{ gap: spacing.md }}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            GYM TIMERS &amp; EQUIPMENT
          </Text>

          <View style={styles.stepperRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                Default Rest Timer
              </Text>
              <RollingNumber
                value={`${defaultRestSeconds} seconds`}
                numeric={defaultRestSeconds}
                lineHeight={typeScale.meta.lineHeight}
                textStyle={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.meta.fontSize }]}
              />
            </View>
            <TactileButton testID="settings-rest-minus" label="−30s" variant="stepper" onPress={() => void handleAdjustRest(-30)} />
            <TactileButton testID="settings-rest-plus" label="+30s" variant="stepper" onPress={() => void handleAdjustRest(30)} />
          </View>

          <View style={styles.stepperRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                Weight Increment Step
              </Text>
              <RollingNumber
                value={
                  unit === 'lb'
                    ? formatLoadWithUnit(unitToKg(weightIncrementLb, 'lb'), 'lb')
                    : formatLoadWithUnit(weightIncrementKg, 'kg')
                }
                numeric={unit === 'lb' ? weightIncrementLb : weightIncrementKg}
                lineHeight={typeScale.meta.lineHeight}
                textStyle={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.meta.fontSize }]}
              />
            </View>
            <TactileButton testID="settings-inc-minus" label="−" variant="stepper" onPress={() => void handleAdjustIncrement(-1)} />
            <TactileButton testID="settings-inc-plus" label="+" variant="stepper" onPress={() => void handleAdjustIncrement(1)} />
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              Standard Olympic Barbell
            </Text>
            <SlidingTrackSelector
              testID="settings-bar-track"
              selectedValue={String(Math.round(barWeightKg))}
              onChange={(val) => void setBarWeightKg(Number.parseInt(val, 10))}
              options={[
                { value: '20', label: formatLoadWithUnit(20, unit) },
                { value: '15', label: formatLoadWithUnit(15, unit) },
              ]}
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              Available Gym Plates (per side)
            </Text>
            <View testID="settings-plates-grid" style={[styles.platesGrid, { gap: spacing.xs }]}>
              {STANDARD_METRIC_PLATES_KG.map((plateKg) => {
                const active = availablePlatesKg.includes(plateKg);
                return (
                  <Press
                    key={plateKg}
                    testID={`settings-plate-${plateKg}`}
                    haptics={false}
                    inScrollList
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: active }}
                    accessibilityLabel={`${formatLoadWithUnit(plateKg, unit)} plate`}
                    onPress={() => void handleTogglePlate(plateKg)}
                    style={[
                      styles.plateChip,
                      {
                        minHeight: targets.min,
                        backgroundColor: active ? palette.ctaFill : palette.well,
                        borderColor: active ? palette.accentBorder : palette.wellBorder,
                        borderRadius: radii.pill,
                        paddingHorizontal: spacing.md,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: active ? palette.ctaInk : palette.inkSecondary,
                          fontFamily: fonts.monoMedium,
                          fontSize: typeScale.monoMicro.fontSize,
                        },
                      ]}
                    >
                      {formatLoadWithUnit(plateKg, unit)}
                    </Text>
                  </Press>
                );
              })}
            </View>
          </View>
        </CardSurface>

        {/* Toggles & Mechanical Sound */}
        <View style={{ gap: spacing.sm }}>
          <EditorialToggleRow
            testID="settings-haptics-toggle"
            title="Tactile Haptics"
            subtitle="Subtle physical detents on set logs, PRs, and selectors."
            accessibilityLabel="Tactile Haptics"
            value={hapticsEnabled}
            onValueChange={(v) => {
              setHaptics(v);
              void updateProfile({ hapticsEnabled: v });
            }}
          />
          <CardSurface
            elevationLevel="surface"
            radius={radii.lg}
            padding={spacing.md}
            style={{ gap: spacing.xs }}
          >
            <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
              Mechanical Sound Cues
            </Text>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
              Crisp switch clicks, plate clanks, and rest completion chime that mix cleanly with music.
            </Text>
            <Rail
              testID="settings-sound-level-track"
              items={['Off', 'Subtle', 'Crisp']}
              itemTestIDs={['settings-sound-off', 'settings-sound-subtle', 'settings-sound-crisp']}
              index={soundLevel === 'off' ? 0 : soundLevel === 'subtle' ? 1 : 2}
              onChange={(idx) =>
                handleSoundLevelSelect(idx === 0 ? 'off' : idx === 1 ? 'subtle' : 'crisp')
              }
              trackColor={palette.well}
              trackBorderColor={palette.wellBorder}
              thumbColor={palette.ctaFill}
              thumbBorderColor={palette.accentBorder}
              thumbTopRimColor={palette.bevelTop}
              textColor={palette.inkSecondary}
              thumbTextColor={palette.ctaInk}
              labelStyle={{ fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}
            />
          </CardSurface>
          <EditorialToggleRow
            testID="settings-autorest-toggle"
            title="Auto-Start Rest Timer"
            subtitle="Start countdown automatically right after logging a working set."
            accessibilityLabel="Auto-Start Rest Timer"
            value={autoStartRest}
            onValueChange={(v) => void updateProfile({ autoStartRest: v })}
          />
          <EditorialToggleRow
            testID="settings-autoadvance-toggle"
            title="Auto-Jump Next Exercise"
            subtitle="Move focus forward when all sets of an exercise are completed."
            accessibilityLabel="Auto-Jump Next Exercise"
            value={autoAdvanceExercise}
            onValueChange={(v) => void setAutoAdvanceExercise(v)}
          />
          <EditorialToggleRow
            testID="settings-insights-toggle"
            title="Training Insights"
            subtitle="Show plain-language weight/rep prescriptions and weekly gaps."
            accessibilityLabel="Training Insights"
            value={trainingInsightsEnabled}
            onValueChange={(v) => void setTrainingInsightsEnabled(v)}
          />
        </View>

        {/* Encrypted Vault & Importers */}
        <CardSurface
          testID="settings-vault-card"
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{ gap: spacing.sm }}
        >
          <View style={styles.vaultHead}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                ENCRYPTED VAULT v4   SHA-256 CHECKSUM
              </Text>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize, marginTop: 2 }}>
                Local Backup &amp; Imports
              </Text>
            </View>
            <ArchivalPixelSeal seal="vault" size={32} label="SHA-256" />
          </View>

          <MotionInput
            testID="vault-passphrase-input"
            accessibilityLabel="Encryption passphrase"
            accessibilityHint="Minimum 8 characters for encrypted .haki backup"
            secureTextEntry
            value={passphrase}
            onChangeText={setPassphrase}
            placeholder="Vault passphrase (min 8 chars for .haki)…"
            inputStyle={{ fontFamily: fonts.monoRegular }}
          />
          <Text
            testID="vault-passphrase-hint"
            style={{
              color:
                passphrase.length > 0 && passphrase.length < HAKI_MIN_PASSPHRASE_LENGTH
                  ? palette.danger
                  : palette.inkTertiary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            {passphrase.length > 0 && passphrase.length < HAKI_MIN_PASSPHRASE_LENGTH
              ? `Enter ${HAKI_MIN_PASSPHRASE_LENGTH - passphrase.length} more character${
                  HAKI_MIN_PASSPHRASE_LENGTH - passphrase.length === 1 ? '' : 's'
                } — minimum ${HAKI_MIN_PASSPHRASE_LENGTH} required.`
              : `Minimum ${HAKI_MIN_PASSPHRASE_LENGTH} characters required for encrypted .haki backups.`}
          </Text>

          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <TactileButton testID="vault-export-json-btn" label="Export JSON" variant="secondary" style={styles.flexCol} onPress={() => void handleExportJson()} />
            <TactileButton testID="vault-export-haki-btn" label="Export .haki" variant="primary" style={styles.flexCol} onPress={() => void handleExportEncrypted()} />
          </View>

          <Rail
            testID="vault-restore-mode-track"
            items={['Merge Restore', 'Replace Vault']}
            itemTestIDs={['restore-mode-merge', 'restore-mode-replace']}
            index={restoreMode === 'merge' ? 0 : 1}
            onChange={(idx) => setRestoreMode(idx === 0 ? 'merge' : 'replace')}
            trackColor={palette.well}
            trackBorderColor={palette.wellBorder}
            thumbColor={palette.ctaFill}
            thumbBorderColor={palette.accentBorder}
            thumbTopRimColor={palette.bevelTop}
            textColor={palette.inkSecondary}
            thumbTextColor={palette.ctaInk}
            labelStyle={{ fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}
          />

          <TactileButton testID="vault-restore-file-btn" label="Restore from JSON / .haki File" variant="secondary" onPress={() => void handleRestoreFile()} />

          {/* Android SAF Encrypted Auto-Backup Controls */}
          <View
            testID="settings-saf-autobackup"
            style={[
              styles.safBox,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                padding: spacing.sm,
                gap: spacing.xs,
              },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              FOLDER AUTO-BACKUP (ANDROID SAF)
            </Text>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
              {autoBackupStatus.isNativeSupported
                ? autoBackupStatus.isEnabled
                  ? 'Active   Encrypted rolling backups keep last 7 archives.'
                  : autoBackupStatus.folderUri
                    ? 'Folder linked   Save a >= 8 char key above to enable.'
                    : 'Not configured   Pick a local or Drive folder to auto-save .haki archives.'
                : 'Folder selection & keystore auto-backup run on native Android builds.'}
            </Text>
            <View style={[styles.twoUp, { gap: spacing.xs }]}>
              <TactileButton
                testID="vault-saf-pick-btn"
                label={autoBackupStatus.folderUri ? 'Change Folder' : 'Select Folder'}
                variant="secondary"
                style={styles.flexCol}
                onPress={() => void handlePickAutoBackupFolder()}
              />
              <TactileButton
                testID="vault-saf-save-key-btn"
                label="Lock Key"
                variant="secondary"
                style={styles.flexCol}
                onPress={() => void handleSaveAutoBackupKey()}
              />
            </View>
            <View style={[styles.twoUp, { gap: spacing.xs }]}>
              <TactileButton
                testID="vault-saf-run-btn"
                label="Run Auto-Backup"
                variant="secondary"
                style={styles.flexCol}
                onPress={() => void handleRunAutoBackupNow()}
              />
              <TactileButton
                testID="vault-saf-clear-btn"
                label={confirmClearSaf ? 'Confirm Clear' : 'Clear Folder'}
                variant={confirmClearSaf ? 'danger' : 'secondary'}
                style={styles.flexCol}
                onPress={() => void handleClearAutoBackupFolder()}
              />
            </View>
          </View>

          {onOpenSmartImport ? (
            <TactileButton
              testID="settings-open-smart-import-btn"
              label="Smart Text & CSV Import"
              secondaryMeta="Notes, Strong, Hevy, Baselines"
              variant="secondary"
              onPress={onOpenSmartImport}
            />
          ) : null}

          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            <TactileButton testID="settings-open-notes-btn" label="Import Notes" variant="secondary" style={styles.flexCol} onPress={() => setNotesOpen(true)} />
            <TactileButton testID="settings-open-csv-btn" label="CSV (Beta)" variant="secondary" style={styles.flexCol} onPress={() => setCsvOpen(true)} />
          </View>

          {vaultStatus ? (
            <Text testID="vault-status-text" style={{ color: palette.sage, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              {vaultStatus}
            </Text>
          ) : null}
        </CardSurface>

        {/* Danger Zone (Visually Separated Crimson Border) */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.md}
          style={{
            marginTop: spacing.lg,
            borderColor: palette.dangerBorder,
            gap: spacing.sm,
          }}
        >
          <Text style={{ color: palette.danger, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            DANGER ZONE
          </Text>
          <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
            Consider exporting a JSON or encrypted .haki backup above before erasing your device history.
          </Text>
          <ExpandableSection expanded={resetDrawerOpen}>
            <View style={{ gap: spacing.xs }} testID="settings-reset-confirm-box">
              <MotionInput
                testID="settings-reset-confirm-input"
                accessibilityLabel="Type RESET to confirm erasing all training data"
                accessibilityHint="Enter RESET in capital letters to unlock the erase button"
                autoCapitalize="characters"
                placeholder="Type RESET to confirm"
                value={resetTypedConfirm}
                onChangeText={setResetTypedConfirm}
                inputStyle={{ fontFamily: fonts.monoBold }}
              />
              <View style={[styles.twoUp, { gap: spacing.xs }]}>
                <TactileButton
                  testID="settings-reset-cancel-btn"
                  label="Cancel"
                  variant="secondary"
                  style={styles.flexCol}
                  onPress={() => {
                    setResetDrawerOpen(false);
                    setResetTypedConfirm('');
                  }}
                />
                <TactileButton
                  testID="settings-reset-data-btn"
                  label="Erase All Data"
                  variant="danger"
                  style={styles.flexCol}
                  disabled={resetTypedConfirm.trim().toUpperCase() !== 'RESET'}
                  onPress={() => void handleResetAllData()}
                />
              </View>
            </View>
          </ExpandableSection>
          {!resetDrawerOpen ? (
            <TactileButton
              testID="settings-reset-data-btn"
              label="Reset All Training Data"
              variant="danger"
              onPress={() => void handleResetAllData()}
            />
          ) : null}
        </CardSurface>

        {__DEV__ ? (
          <TactileButton
            testID="settings-dev-gallery-btn"
            label="Open Design & Graphics Gallery"
            variant="secondary"
            onPress={onOpenDevGallery}
          />
        ) : null}
      </ScrollView>

      <NotesImportSheet visible={notesOpen} onDismiss={() => setNotesOpen(false)} />
      <CsvTransferSheet visible={csvOpen} onDismiss={() => setCsvOpen(false)} />

      <EditorialSheet
        sheetId="restore-dryrun-sheet"
        visible={pendingRestore !== null}
        onDismiss={handleCancelRestore}
        detents={['auto', 0.7]}
        testID="restore-dryrun-sheet"
        title={
          pendingRestore?.summary.mode === 'replace'
            ? 'Replace Existing Vault?'
            : 'Merge into Vault?'
        }
        subtitle={
          pendingRestore
            ? `Source: ${pendingRestore.summary.sourceApp}   Schema v${pendingRestore.summary.schemaVersion}`
            : undefined
        }
        footer={
          pendingRestore ? (
            <View style={[styles.twoUp, { gap: spacing.sm }]}>
              <TactileButton
                testID="restore-dryrun-cancel-btn"
                label="Cancel"
                variant="secondary"
                style={styles.flexCol}
                onPress={handleCancelRestore}
              />
              <TactileButton
                testID="restore-dryrun-confirm-btn"
                label="Confirm Restore"
                variant="primary"
                style={styles.flexCol}
                onPress={() => void handleConfirmRestore()}
              />
            </View>
          ) : undefined
        }
      >
        {pendingRestore ? (
          <View style={{ gap: spacing.md }}>
            {pendingRestore.summary.willOverwriteExisting ? (
              <Text
                testID="restore-dryrun-warning"
                style={{ color: palette.danger, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}
              >
                {`Warning: Replace mode overwrites all ${pendingRestore.summary.existingWorkoutsCount} existing sessions on this device.`}
              </Text>
            ) : null}

            <View
              style={[
                styles.safBox,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.xs,
                },
              ]}
            >
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }]}>
                {`+${pendingRestore.summary.workoutsAdded} workouts added   ${pendingRestore.summary.workoutsUpdated} updated   ${pendingRestore.summary.workoutsSkipped} unchanged`}
              </Text>
              <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                {`+${pendingRestore.summary.setsAdded} sets   +${pendingRestore.summary.weighInsAdded} weigh-ins   +${pendingRestore.summary.measurementsAdded} tape entries`}
              </Text>
            </View>
          </View>
        ) : (
          <View />
        )}
      </EditorialSheet>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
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
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vaultHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
  platesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  plateChip: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safBox: {
    borderWidth: 1,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
});
