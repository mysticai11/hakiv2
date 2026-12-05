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
import { formatDateShort } from '../../src/domain/formatters';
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
import { Button } from '../../src/ui/primitives/Button';
import { HardwareToggle } from '../../src/ui/primitives/HardwareToggle';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

const APP_VERSION_LABEL = '3.0.0-native';
const APP_BUILD_TAG = 'Hermes V1 · SQLite WAL · Expo 58';

/**
 * Eagerly Bundled Settings Screen (Stage 6 M6.3):
 * - Zero skeleton flash on open.
 * - Backup & Restore:
 *   - Displays `Last backup: Never · Back up now` (or timestamp + 5-workout/14-day reminder).
 *   - SAF Auto-Backup requires BOTH a persisted SAF folder URI AND a Keystore passphrase
 *     (stored strictly in Android Keystore via `expo-secure-store`, NEVER in SQLite).
 *   - Clear new-device decryption passphrase warning.
 *   - Single-line `Export JSON` / `Export .haki` buttons + `Merge`-default Restore picker.
 * - Tactile `HardwareToggle` orange-LED switches for Auto-start rest, Haptics, Sound, Training insights.
 * - Dark (`Obsidian & Bone`) & Light (`Editorial Stone`) theme switcher.
 * - Clean `Version` row collapsing build tag & active skin.
 */
export function SettingsScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const getRepository = useActiveSessionStore((s) => s.getRepository);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const setThemeMode = useActiveSessionStore((s) => s.setThemeMode);

  const theme = usePreferencesStore((s) => s.theme);
  const unit = usePreferencesStore((s) => s.unit);
  const autoStartRest = usePreferencesStore((s) => s.autoStartRest);
  const hapticsEnabled = usePreferencesStore((s) => s.hapticsEnabled);
  const soundEnabled = usePreferencesStore((s) => s.soundEnabled);
  const defaultRestSeconds = usePreferencesStore((s) => s.defaultRestSeconds);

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
          hitSlop={10}
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Text style={[styles.backText, { color: tokens.color.text.primary }]}>‹ Back</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          style={[
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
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
      >
        {statusBanner && (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: tokens.color.accent.emberSoft,
                borderColor: tokens.color.border.accent,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text style={[styles.bannerText, { color: tokens.color.text.primary }]}>
              {statusBanner}
            </Text>
          </View>
        )}

        {/* SECTION 1: BACKUP & VAULT */}
        <Text style={[styles.groupTitle, { color: tokens.color.text.muted }]}>
          VAULT BACKUP & RESTORE
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: backupReminderDue
                ? tokens.color.border.accent
                : tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
              borderCurve: 'continuous',
            },
          ]}
        >
          <View style={styles.backupHeader}>
            <View style={styles.flexOne}>
              <Text
                style={[
                  styles.rowTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {lastBackupText}
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.secondary }]}>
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

          {/* SAF Folder + Keystore Passphrase Setup */}
          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Auto-backup folder (SAF)
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.rowSub, { color: tokens.color.text.muted }]}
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
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Vault passphrase (Keystore)
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.muted }]}>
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

          {/* Single-line Manual Export Row */}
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

        {/* SECTION 2: TRAINING */}
        <Text style={[styles.groupTitle, { color: tokens.color.text.muted }]}>TRAINING</Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
              borderCurve: 'continuous',
            },
          ]}
        >
          <View style={styles.settingCol}>
            <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>Weight unit</Text>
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
            <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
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

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Auto-start rest timer
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.muted }]}>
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
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Training insights
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.muted }]}>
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

        {/* SECTION 3: HARDWARE FEEDBACK & THEME */}
        <Text style={[styles.groupTitle, { color: tokens.color.text.muted }]}>
          APPEARANCE & FEEDBACK
        </Text>
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
              borderCurve: 'continuous',
            },
          ]}
        >
          <View style={styles.settingCol}>
            <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>Theme</Text>
            <SegmentedControl<ThemeMode>
              compact
              value={theme}
              onChange={(m) => void setThemeMode(m)}
              options={[
                { value: 'dark', label: 'Obsidian (Dark)' },
                { value: 'light', label: 'Stone (Light)' },
              ]}
            />
          </View>

          <View style={[styles.divider, { backgroundColor: tokens.color.border.hairline }]} />

          <View style={styles.settingRow}>
            <View style={styles.flexOne}>
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Tactile haptics
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.muted }]}>
                Dial detents on keypad, set logs, and rest expiry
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
              <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>
                Rest chime sound
              </Text>
              <Text style={[styles.rowSub, { color: tokens.color.text.muted }]}>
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

        {/* SECTION 4: VERSION (Collapsible technical metadata) */}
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
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <View style={styles.settingRow}>
            <Text style={[styles.rowTitle, { color: tokens.color.text.primary }]}>Version</Text>
            <Text
              style={[
                styles.versionMono,
                {
                  color: tokens.color.text.secondary,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {APP_VERSION_LABEL}
            </Text>
          </View>
          {versionExpanded && (
            <Text
              style={[
                styles.rowSub,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {`${APP_BUILD_TAG} · Skin: ${theme === 'dark' ? 'Obsidian & Bone' : 'Editorial Stone'}`}
            </Text>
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
              styles.warningBox,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.accent,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text style={[styles.warningTitle, { color: tokens.color.accent.paused }]}>
              Save this passphrase safely
            </Text>
            <Text style={[styles.rowSub, { color: tokens.color.text.secondary }]}>
              Your `.haki` files are encrypted with AES-256-GCM. You will need this exact passphrase to decrypt your backups on a new device.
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
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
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
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
              },
            ]}
          />

          {passphraseError && (
            <Text style={[styles.errorText, { color: tokens.color.control.destructiveInk }]}>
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
          <Text style={[styles.rowSub, { color: tokens.color.text.secondary }]}>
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
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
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
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    minHeight: 40,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  topSpacer: {
    width: 48,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 12,
  },
  banner: {
    borderWidth: 1,
    padding: 12,
  },
  bannerText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  groupTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 4,
    paddingStart: 4,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 14,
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
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  divider: {
    height: 1,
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
  warningBox: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
