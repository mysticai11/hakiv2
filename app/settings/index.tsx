import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { hasCompletedWorkingSets } from '../../src/domain/analytics';
import { formatDateShort, formatLoadNumber } from '../../src/domain/formatters';
import type { VolumeLandmarkPreset } from '../../src/domain/fatigue';
import type { ThemeMode, WeightUnit } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import {
  isBackupReminderDue,
  vaultBackupService,
  type AutoBackupConfigStatus,
} from '../../src/native/vaultBackupService';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { RestoreConfirmSheet } from '../../src/ui/backup/RestoreConfirmSheet';
import { ChevronLeftIcon } from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { HardwareToggle } from '../../src/ui/primitives/HardwareToggle';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

const APP_VERSION_LABEL = '3.0.0-native';
const APP_BUILD_TAG = 'Hermes V1 · SQLite WAL · Expo 58';
const ALL_METRIC_PLATE_OPTIONS: readonly number[] = [25, 20, 15, 10, 5, 2.5, 1.25];

/**
 * Eagerly Bundled Settings Screen (2026 Borderless Hardware-Instrument Edition):
 * - Borderless hairline-grouped `bg.surface1` panels (`boxShadow: tokens.shadow.surface`).
 * - Includes Bar Weight (`20 / 15 / 10`) & Plate Inventory toggles (`25..1.25`) wired to
 *   SQLite `app_settings` + `preferencesStore` for the Live Plate Strip & Share Posters.
 * - SAF Auto-Backup requires both SAF folder URI + Android Keystore passphrase.
 */
export function SettingsScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const getRepository = useActiveSessionStore((s) => s.getRepository);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setThemeMode = useActiveSessionStore((s) => s.setThemeMode);
  const setBarWeightKg = useActiveSessionStore((s) => s.setBarWeightKg);
  const setAvailablePlatesKg = useActiveSessionStore((s) => s.setAvailablePlatesKg);
  const setVolumeLandmarkPreset = useActiveSessionStore((s) => s.setVolumeLandmarkPreset);
  const setAutoAdvanceExercise = useActiveSessionStore((s) => s.setAutoAdvanceExercise);

  const theme = usePreferencesStore((s) => s.theme);
  const unit = usePreferencesStore((s) => s.unit);
  const autoStartRest = usePreferencesStore((s) => s.autoStartRest);
  const autoAdvanceExercise = usePreferencesStore((s) => s.autoAdvanceExercise);
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);
  const soundEnabled = usePreferencesStore((s) => s.soundEnabled);
  const defaultRestSeconds = usePreferencesStore((s) => s.defaultRestSeconds);
  const barWeightKg = usePreferencesStore((s) => s.barWeightKg);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);

  const [autoBackupStatus, setAutoBackupStatus] = useState<AutoBackupConfigStatus>({
    folderUri: null,
    hasPassphrase: false,
    isEnabled: false,
    isNativeSupported: false,
  });
  const [passphraseModalVisible, setPassphraseModalVisible] = useState(false);
  const [passphraseDraft, setPassphraseDraft] = useState('');
  const [passphraseConfirm, setPassphraseConfirm] = useState('');
  const [passphraseError, setPassphraseError] = useState<string | null>(null);

  const [exportModalVisible, setExportModalVisible] = useState(false);
  const [exportPassphrase, setExportPassphrase] = useState('');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [restoreRawText, setRestoreRawText] = useState<string | null>(null);
  const [restoreFileName, setRestoreFileName] = useState<string | null>(null);
  const [restoreSheetVisible, setRestoreSheetVisible] = useState(false);

  const [trainingInsightsOn, setTrainingInsightsOn] = useState(true);
  const [versionExpanded, setVersionExpanded] = useState(false);
  const [debugToolsEnabled, setDebugToolsEnabled] = useState(false);

  useEffect(() => {
    void vaultBackupService.getConfigStatus().then(setAutoBackupStatus);
  }, []);

  const completedWorkoutsCount = useMemo(
    () => (profile?.workouts ?? []).filter(hasCompletedWorkingSets).length,
    [profile?.workouts]
  );

  const backupReminderDue = useMemo(
    () =>
      isBackupReminderDue({
        lastBackupAt: profile?.lastBackupAt ?? null,
        completedWorkoutsCount,
      }),
    [profile?.lastBackupAt, completedWorkoutsCount]
  );

  const lastBackupText = profile?.lastBackupAt
    ? `Last backup: ${formatDateShort(profile.lastBackupAt.slice(0, 10))}`
    : 'Last backup: Never';

  const refreshAutoBackupStatus = async (): Promise<void> => {
    const next = await vaultBackupService.getConfigStatus();
    setAutoBackupStatus(next);
  };

  const handleTogglePlate = (plateKg: number): void => {
    haptics.clockTick();
    const exists = availablePlatesKg.includes(plateKg);
    if (exists && availablePlatesKg.length <= 1) return;
    const next = exists
      ? availablePlatesKg.filter((p) => p !== plateKg)
      : [...availablePlatesKg, plateKg].sort((a, b) => b - a);
    void setAvailablePlatesKg(next);
  };

  const handlePickSafFolder = async (): Promise<void> => {
    haptics.lightTick();
    try {
      const uri = await vaultBackupService.pickFolder();
      await refreshAutoBackupStatus();
      if (uri) {
        setStatusBanner(
          autoBackupStatus.hasPassphrase
            ? 'SAF backup folder linked — Auto-Backup active (last 7 files).'
            : 'SAF folder selected. Set a Keystore vault passphrase next to enable Auto-Backup.'
        );
      }
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Unable to select backup folder.');
    }
  };

  const handleSaveKeystorePassphrase = async (): Promise<void> => {
    if (passphraseDraft.trim().length < 6) {
      setPassphraseError('Use at least 6 characters for vault encryption.');
      return;
    }
    if (passphraseDraft !== passphraseConfirm) {
      setPassphraseError('Passphrases do not match.');
      return;
    }
    try {
      await vaultBackupService.setPassphrase(passphraseDraft);
      await refreshAutoBackupStatus();
      setPassphraseDraft('');
      setPassphraseConfirm('');
      setPassphraseError(null);
      setPassphraseModalVisible(false);
      haptics.workoutSaved();
      setStatusBanner('Vault passphrase saved in Android Keystore.');
    } catch (err) {
      setPassphraseError(err instanceof Error ? err.message : 'Failed to store passphrase.');
    }
  };

  const handleRunBackupNow = async (): Promise<void> => {
    const repo = getRepository();
    if (!repo) return;
    haptics.lightTick();
    try {
      const nowIso = new Date().toISOString();
      const bundle = await repo.exportVaultBundle(nowIso);
      const res = await vaultBackupService.runAutoBackupIfConfigured(JSON.stringify(bundle));
      if (res) {
        await updateProfile({ lastBackupAt: nowIso });
        haptics.workoutSaved();
        setStatusBanner(`Saved ${res.fileName} (${res.retainedCount}/7 retained).`);
      } else {
        setStatusBanner('Configure both a SAF folder and Keystore passphrase first.');
      }
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Auto-backup failed.');
    }
  };

  const handleExportJson = async (): Promise<void> => {
    const repo = getRepository();
    if (!repo) return;
    haptics.lightTick();
    try {
      const nowIso = new Date().toISOString();
      const bundle = await repo.exportVaultBundle(nowIso);
      const jsonText = JSON.stringify(bundle, null, 2);
      if (Platform.OS !== 'web') {
        const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
        const uri = `${dir}haki-manual-${nowIso.slice(0, 10)}.json`;
        await FileSystem.writeAsStringAsync(uri, jsonText);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/json' });
        }
      }
      await updateProfile({ lastBackupAt: nowIso });
      haptics.workoutSaved();
      setStatusBanner('Exported JSON vault backup.');
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Export JSON failed.');
    }
  };

  const handleExportEncryptedHaki = async (): Promise<void> => {
    const repo = getRepository();
    if (!repo) return;
    if (exportPassphrase.trim().length < 6) {
      setStatusBanner('Passphrase must be at least 6 characters.');
      return;
    }
    try {
      const nowIso = new Date().toISOString();
      const bundle = await repo.exportVaultBundle(nowIso);
      const encrypted = await vaultBackupService.encryptNative(
        JSON.stringify(bundle),
        exportPassphrase,
        nowIso
      );
      if (encrypted && Platform.OS !== 'web') {
        const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory ?? '';
        const uri = `${dir}haki-manual-${nowIso.slice(0, 10)}.haki`;
        await FileSystem.writeAsStringAsync(uri, encrypted);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri, { mimeType: 'application/octet-stream' });
        }
      }
      await updateProfile({ lastBackupAt: nowIso });
      setExportPassphrase('');
      setExportModalVisible(false);
      haptics.workoutSaved();
      setStatusBanner('Exported encrypted .haki backup.');
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Export .haki failed.');
    }
  };

  const handlePickRestoreFile = async (): Promise<void> => {
    haptics.lightTick();
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'application/octet-stream', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const text =
        Platform.OS === 'web'
          ? await fetch(asset.uri).then((r) => r.text())
          : await FileSystem.readAsStringAsync(asset.uri);
      setRestoreRawText(text);
      setRestoreFileName(asset.name ?? 'backup.haki');
      setRestoreSheetVisible(true);
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Unable to open backup file.');
    }
  };

  const barWeightKey: '20' | '15' | '10' =
    barWeightKg === 15 ? '15' : barWeightKg === 10 ? '10' : '20';

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Borderless Top Bar */}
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
          Settings
        </Text>
        <View style={styles.topSpacer} />
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
        {statusBanner && (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: tokens.color.accent.emberTint,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <View
              style={[
                styles.bannerRail,
                { backgroundColor: tokens.color.accent.ember },
              ]}
            />
            <Text
              style={[
                styles.bannerText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.medium,
                },
              ]}
            >
              {statusBanner}
            </Text>
          </View>
        )}

        {/* SECTION 1: BARBELL & PLATE INVENTORY */}
        <Text
          style={[
            styles.groupTitle,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.mono,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          BARBELL & PLATES
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.settingCol}>
            <Text
              style={[
                styles.rowTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Bar weight
            </Text>
            <SegmentedControl<'20' | '15' | '10'>
              compact
              value={barWeightKey}
              onChange={(val) => void setBarWeightKg(Number(val))}
              options={[
                { value: '20', label: '20' },
                { value: '15', label: '15' },
                { value: '10', label: '10' },
              ]}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingCol}>
            <View style={styles.plateLabelRow}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Available plates (per side)
              </Text>
              <Text
                style={[
                  styles.plateUnitMeta,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                METRIC
              </Text>
            </View>
            <View style={styles.plateGrid}>
              {ALL_METRIC_PLATE_OPTIONS.map((plateKg) => {
                const active = availablePlatesKg.includes(plateKg);
                return (
                  <Pressable
                    key={plateKg}
                    accessibilityRole="button"
                    accessibilityLabel={`Toggle ${formatLoadNumber(plateKg, 'kg')} plate`}
                    accessibilityState={{ selected: active }}
                    onPress={() => handleTogglePlate(plateKg)}
                    style={[
                      styles.plateKey,
                      {
                        backgroundColor: active
                          ? tokens.color.bg.surface2
                          : tokens.color.bg.well,
                        borderColor: active
                          ? tokens.color.accent.ember
                          : 'transparent',
                        borderWidth: 1.5,
                        borderRadius: tokens.radius.sm,
                        boxShadow: active ? tokens.shadow.surface : tokens.shadow.well,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.plateKeyText,
                        {
                          color: active
                            ? tokens.color.text.primary
                            : tokens.color.text.muted,
                          fontFamily: active
                            ? tokens.typography.family.monoBold
                            : tokens.typography.family.mono,
                          fontWeight: active
                            ? tokens.typography.weight.bold
                            : tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {formatLoadNumber(plateKg, 'kg')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* SECTION 2: TRAINING */}
        <Text
          style={[
            styles.groupTitle,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.mono,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          TRAINING
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.settingCol}>
            <Text
              style={[
                styles.rowTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Weight unit
            </Text>
            <SegmentedControl<WeightUnit>
              compact
              value={unit}
              onChange={(nextUnit) => void updateProfile({ unit: nextUnit })}
              options={[
                { value: 'kg', label: 'Kilograms (kg)' },
                { value: 'lb', label: 'Pounds (lb)' },
              ]}
            />
          </View>

          <View style={styles.settingCol}>
            <Text
              style={[
                styles.rowTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Default rest timer
            </Text>
            <SegmentedControl<'60' | '90' | '120' | '180'>
              compact
              value={
                defaultRestSeconds === 60 ||
                defaultRestSeconds === 120 ||
                defaultRestSeconds === 180
                  ? (String(defaultRestSeconds) as '60' | '120' | '180')
                  : '90'
              }
              onChange={(sec) => void updateProfile({ defaultRestSeconds: Number(sec) })}
              options={[
                { value: '60', label: '1:00' },
                { value: '90', label: '1:30' },
                { value: '120', label: '2:00' },
                { value: '180', label: '3:00' },
              ]}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingCol}>
            <View>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Weekly volume landmarks
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Scales per-muscle MEV, MAV, and MRV thresholds for recovery & deload alerts
              </Text>
            </View>
            <SegmentedControl<VolumeLandmarkPreset>
              compact
              value={volumeLandmarkPreset}
              onChange={(preset) => void setVolumeLandmarkPreset(preset)}
              options={[
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ]}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Auto-start rest timer
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Begins countdown after each completed working set
              </Text>
            </View>
            <HardwareToggle
              value={autoStartRest}
              accessibilityLabel="Auto-start rest timer"
              onValueChange={(v) => void updateProfile({ autoStartRest: v })}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Auto-advance exercise
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Collapses finished lifts and expands the next exercise automatically
              </Text>
            </View>
            <HardwareToggle
              value={autoAdvanceExercise}
              accessibilityLabel="Auto-advance exercise"
              onValueChange={(v) => void setAutoAdvanceExercise(v)}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Training insights
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Show deterministic double-progression targets on lifts
              </Text>
            </View>
            <HardwareToggle
              value={trainingInsightsOn}
              accessibilityLabel="Training insights"
              onValueChange={setTrainingInsightsOn}
            />
          </View>
        </View>

        {/* SECTION 3: APPEARANCE & FEEDBACK */}
        <Text
          style={[
            styles.groupTitle,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.mono,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          APPEARANCE & FEEDBACK
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.settingCol}>
            <Text
              style={[
                styles.rowTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Theme
            </Text>
            <SegmentedControl<ThemeMode>
              compact
              value={theme}
              onChange={(m) => void setThemeMode(m)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Tactile haptics
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Dial detents on keypad, vernier scale, and rest expiry
              </Text>
            </View>
            <HardwareToggle
              value={hapticsEnabled}
              accessibilityLabel="Tactile haptics"
              onValueChange={(v) => void updateProfile({ hapticsEnabled: v })}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Rest chime sound
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                Low-latency chime when rest timer finishes
              </Text>
            </View>
            <HardwareToggle
              value={soundEnabled}
              accessibilityLabel="Rest chime sound"
              onValueChange={(v) => void updateProfile({ soundEnabled: v })}
            />
          </View>
        </View>

        {/* SECTION 4: BACKUP & VAULT */}
        <Text
          style={[
            styles.groupTitle,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.mono,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          VAULT BACKUP & RESTORE
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          {backupReminderDue && (
            <View
              style={[
                styles.reminderRail,
                { backgroundColor: tokens.color.accent.ember },
              ]}
            />
          )}
          <View style={styles.backupHeader}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {lastBackupText}
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {autoBackupStatus.isEnabled
                  ? 'SAF Auto-Backup active · keeps last 7 haki-auto-*.haki files'
                  : 'Set both a SAF folder and Keystore passphrase to auto-save after workouts.'}
              </Text>
            </View>
            <Button
              label="Back up now"
              tier="secondary"
              compact
              onPress={() => void handleRunBackupNow()}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Auto-backup folder (SAF)
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {autoBackupStatus.folderUri ? 'Folder connected (persisted)' : 'Not selected'}
              </Text>
            </View>
            <Button
              label={autoBackupStatus.folderUri ? 'Change' : 'Select folder'}
              tier="secondary"
              compact
              onPress={() => void handlePickSafFolder()}
            />
          </View>

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.semibold,
                  },
                ]}
              >
                Vault passphrase (Keystore)
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {autoBackupStatus.hasPassphrase
                  ? 'Stored in Android Keystore (never in SQLite)'
                  : 'Required before auto-backup activates'}
              </Text>
            </View>
            <Button
              label={autoBackupStatus.hasPassphrase ? 'Update' : 'Set passphrase'}
              tier="secondary"
              compact
              onPress={() => {
                setPassphraseError(null);
                setPassphraseModalVisible(true);
              }}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.exportRow}>
            <View style={styles.flexOne}>
              <Button
                label="Export JSON"
                tier="secondary"
                fullWidth
                compact
                onPress={() => void handleExportJson()}
              />
            </View>
            <View style={styles.flexOne}>
              <Button
                label="Export .haki"
                tier="secondary"
                fullWidth
                compact
                onPress={() => setExportModalVisible(true)}
              />
            </View>
          </View>

          <Button
            label="Restore from backup (Merge default)"
            tier="secondary"
            fullWidth
            onPress={() => void handlePickRestoreFile()}
          />
        </View>

        {/* SECTION 5: VERSION (Collapsible technical metadata) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Toggle build version details"
          onPress={() => {
            haptics.lightTick();
            setVersionExpanded((prev) => !prev);
          }}
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.settingRow}>
            <Text
              style={[
                styles.rowTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Version
            </Text>
            <Text
              style={[
                styles.versionMono,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {APP_VERSION_LABEL}
            </Text>
          </View>
          {versionExpanded && (
            <View style={styles.settingCol}>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {`${APP_BUILD_TAG} · Theme: ${theme === 'dark' ? 'Dark' : 'Light'}`}
              </Text>
              {__DEV__ && (
                <>
                  <View
                    style={[
                      styles.divider,
                      { backgroundColor: tokens.color.border.hairline },
                    ]}
                  />
                  <View style={styles.settingRow}>
                    <View style={styles.flexOne}>
                      <Text
                        style={[
                          styles.rowTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        Developer tools
                      </Text>
                      <Text
                        style={[
                          styles.rowSub,
                          {
                            color: tokens.color.text.muted,
                            fontFamily: tokens.typography.family.body,
                            fontWeight: tokens.typography.weight.regular,
                          },
                        ]}
                      >
                        Reveal internal UI component gallery
                      </Text>
                    </View>
                    <HardwareToggle
                      value={debugToolsEnabled}
                      accessibilityLabel="Developer tools"
                      onValueChange={setDebugToolsEnabled}
                    />
                  </View>
                  {debugToolsEnabled && (
                    <Button
                      label="Open component gallery"
                      tier="secondary"
                      compact
                      fullWidth
                      onPress={() => navigation.navigate('ComponentGallery')}
                    />
                  )}
                </>
              )}
            </View>
          )}
        </Pressable>
      </ScrollView>

      {/* Keystore Passphrase Setup Sheet */}
      <SheetScaffold
        visible={passphraseModalVisible}
        title="Auto-backup passphrase"
        subtitle="Stored exclusively in Android Keystore"
        onClose={() => setPassphraseModalVisible(false)}
        footer={
          <Button
            label="Save passphrase"
            tier="primary"
            fullWidth
            onPress={() => void handleSaveKeystorePassphrase()}
          />
        }
      >
        <View style={styles.modalStack}>
          <View
            style={[
              styles.banner,
              {
                backgroundColor: tokens.color.accent.emberTint,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <View
              style={[
                styles.bannerRail,
                { backgroundColor: tokens.color.accent.ember },
              ]}
            />
            <Text
              style={[
                styles.bannerText,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              Your `.haki` files are encrypted with AES-256-GCM. Save this passphrase safely — it is required to decrypt backups on a new device.
            </Text>
          </View>

          <TextInput
            accessibilityLabel="Vault passphrase"
            secureTextEntry
            placeholder="Enter passphrase (min 6 characters)"
            placeholderTextColor={tokens.color.text.muted}
            value={passphraseDraft}
            onChangeText={setPassphraseDraft}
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

          <TextInput
            accessibilityLabel="Confirm vault passphrase"
            secureTextEntry
            placeholder="Confirm passphrase"
            placeholderTextColor={tokens.color.text.muted}
            value={passphraseConfirm}
            onChangeText={setPassphraseConfirm}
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

          {passphraseError && (
            <Text
              style={[
                styles.errorText,
                {
                  color: tokens.color.semantic.danger,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.medium,
                },
              ]}
            >
              {passphraseError}
            </Text>
          )}
        </View>
      </SheetScaffold>

      {/* Manual Encrypted Export Sheet */}
      <SheetScaffold
        visible={exportModalVisible}
        title="Export encrypted .haki"
        subtitle="AES-256-GCM + PBKDF2-SHA256 (100k)"
        onClose={() => setExportModalVisible(false)}
        footer={
          <Button
            label="Encrypt & share .haki"
            tier="primary"
            fullWidth
            onPress={() => void handleExportEncryptedHaki()}
          />
        }
      >
        <View style={styles.modalStack}>
          <Text
            style={[
              styles.rowSub,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          >
            Choose a passphrase to lock this backup file. Remember it to restore on another phone.
          </Text>
          <TextInput
            accessibilityLabel="Export passphrase"
            secureTextEntry
            placeholder="Passphrase (min 6 characters)"
            placeholderTextColor={tokens.color.text.muted}
            value={exportPassphrase}
            onChangeText={setExportPassphrase}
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
      </SheetScaffold>

      <RestoreConfirmSheet
        visible={restoreSheetVisible}
        rawBackupText={restoreRawText}
        fileName={restoreFileName}
        onClose={() => setRestoreSheetVisible(false)}
        onRestored={(sum) => {
          setStatusBanner(
            `Restored backup: +${sum.workoutsAdded} workouts, +${sum.setsAdded} sets.`
          );
        }}
      />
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
  topSpacer: {
    width: 72,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 12,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  bannerRail: {
    width: 2.5,
  },
  bannerText: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    fontSize: 13,
    lineHeight: 18,
  },
  groupTitle: {
    fontSize: 11,
    letterSpacing: 0.9,
    marginTop: 6,
    paddingStart: 2,
  },
  card: {
    position: 'relative',
    overflow: 'hidden',
    padding: 16,
    gap: 14,
  },
  reminderRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2.5,
  },
  backupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  settingCol: {
    gap: 8,
  },
  plateLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plateUnitMeta: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  plateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  plateKey: {
    minWidth: 56,
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateKeyText: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  rowTitle: {
    fontSize: 15,
  },
  rowSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  versionMono: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  modalStack: {
    gap: 12,
  },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  errorText: {
    fontSize: 13,
  },
});
