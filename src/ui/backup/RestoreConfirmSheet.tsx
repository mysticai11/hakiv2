import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { inspectBackupHeader } from '../../domain';
import type { RestorePlan } from '../../domain/backup/importer';
import type { BackupDryRunSummary, RestoreMode } from '../../domain/types';
import { haptics } from '../../native/haptics';
import { vaultBackupService } from '../../native/vaultBackupService';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface RestoreConfirmSheetProps {
  readonly visible: boolean;
  readonly rawBackupText: string | null;
  readonly fileName?: string | null;
  readonly onClose: () => void;
  readonly onRestored: (summary: BackupDryRunSummary) => void;
}

/**
 * Transactional Restore Confirmation Sheet (Stage 5 M5.4):
 * - Defaults strictly to `Merge` mode (never destructive replace by default).
 * - Decrypts `.haki` containers off-main-thread via Kotlin `haki-vault-backup` on Android
 *   (or previews plaintext `.json` directly).
 * - Displays an explicit dry-run summary (workouts added/updated/skipped, sets, weigh-ins)
 *   before committing inside a single atomic SQLite WAL transaction.
 */
export function RestoreConfirmSheet({
  visible,
  rawBackupText,
  fileName,
  onClose,
  onRestored,
}: RestoreConfirmSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const getRepository = useActiveSessionStore((s) => s.getRepository);
  const hydrate = useActiveSessionStore((s) => s.hydrate);

  const [mode, setMode] = useState<RestoreMode>('merge');
  const [passphrase, setPassphrase] = useState('');
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [summary, setSummary] = useState<BackupDryRunSummary | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible || !rawBackupText) {
      setPlan(null);
      setSummary(null);
      setErrorMsg(null);
      setPassphrase('');
      setMode('merge');
      setBusy(false);
      return;
    }

    const header = inspectBackupHeader(rawBackupText);
    if (!header.valid) {
      setIsEncrypted(false);
      setErrorMsg(header.error ?? 'Unsupported backup file format.');
      return;
    }
    setIsEncrypted(header.isEncrypted);
    if (!header.isEncrypted) {
      void runDryRun(rawBackupText, 'merge', '');
    } else {
      setPlan(null);
      setSummary(null);
      setErrorMsg(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, rawBackupText]);

  const runDryRun = async (
    sourceText: string,
    targetMode: RestoreMode,
    pass: string
  ): Promise<void> => {
    const repo = getRepository();
    if (!repo) {
      setErrorMsg('Vault database is not ready.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      let inputForRepo: string = sourceText;
      const header = inspectBackupHeader(sourceText);
      if (header.isEncrypted) {
        if (!pass.trim()) {
          setErrorMsg('Enter your backup passphrase to preview this .haki vault.');
          setBusy(false);
          return;
        }
        const nativePlain = await vaultBackupService.decryptNative(sourceText, pass);
        if (!nativePlain) {
          throw new Error(
            'Native Android decryption is required to unlock .haki files on this device.'
          );
        }
        inputForRepo = nativePlain;
      }

      const res = await repo.previewRestore({
        rawInput: inputForRepo,
        mode: targetMode,
      });
      setPlan(res.plan);
      setSummary(res.summary);
    } catch (err) {
      setPlan(null);
      setSummary(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read backup file.');
    } finally {
      setBusy(false);
    }
  };

  const handleModeChange = (nextMode: RestoreMode): void => {
    setMode(nextMode);
    if (rawBackupText && (!isEncrypted || passphrase.trim().length > 0)) {
      void runDryRun(rawBackupText, nextMode, passphrase);
    }
  };

  const handleCommit = async (): Promise<void> => {
    const repo = getRepository();
    if (!repo || !plan) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const committed = await repo.commitRestore(plan);
      await hydrate();
      haptics.workoutSaved();
      onRestored(committed);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed and was rolled back.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SheetScaffold
      visible={visible}
      title="Restore vault backup"
      subtitle={fileName ?? 'Review changes before applying'}
      onClose={onClose}
      footer={
        summary ? (
          <View style={styles.footerStack}>
            <Button
              label={
                busy
                  ? 'Applying…'
                  : mode === 'replace'
                    ? 'Replace entire vault'
                    : 'Merge into vault'
              }
              tier={mode === 'replace' ? 'destructive' : 'primary'}
              fullWidth
              disabled={busy}
              onPress={() => void handleCommit()}
            />
            <Button label="Cancel" tier="secondary" fullWidth disabled={busy} onPress={onClose} />
          </View>
        ) : (
          <Button label="Close" tier="secondary" fullWidth onPress={onClose} />
        )
      }
    >
      <View style={styles.bodyStack}>
        <View style={styles.fieldGroup}>
          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
            Restore mode
          </Text>
          <SegmentedControl<RestoreMode>
            value={mode}
            onChange={handleModeChange}
            options={[
              { value: 'merge', label: 'Merge (safe)' },
              { value: 'replace', label: 'Replace all' },
            ]}
          />
          <Text style={[styles.hintText, { color: tokens.color.text.muted }]}>
            {mode === 'merge'
              ? 'Adds missing sessions and weigh-ins while keeping your existing history intact.'
              : 'Replaces all local sessions, weigh-ins, and settings with the backup file.'}
          </Text>
        </View>

        {isEncrypted && (
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
              Vault passphrase (.haki)
            </Text>
            <TextInput
              accessibilityLabel="Backup passphrase"
              secureTextEntry
              placeholder="Enter passphrase to unlock…"
              placeholderTextColor={tokens.color.text.muted}
              value={passphrase}
              onChangeText={setPassphrase}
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
            <Button
              label={busy ? 'Decrypting…' : 'Preview backup'}
              tier="secondary"
              fullWidth
              disabled={busy || passphrase.trim().length < 4}
              onPress={() => rawBackupText && void runDryRun(rawBackupText, mode, passphrase)}
            />
          </View>
        )}

        {errorMsg && (
          <View
            style={[
              styles.callout,
              {
                backgroundColor: tokens.color.control.destructiveBg,
                borderColor: tokens.color.control.destructiveBorder,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text style={[styles.calloutText, { color: tokens.color.control.destructiveInk }]}>
              {errorMsg}
            </Text>
          </View>
        )}

        {summary && (
          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text
              style={[
                styles.summaryTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                },
              ]}
            >
              Dry-run preview
            </Text>

            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: tokens.color.text.secondary }]}>
                Workouts added
              </Text>
              <Text
                style={[
                  styles.statVal,
                  { color: tokens.color.text.primary, fontFamily: tokens.typography.family.monoBold },
                ]}
              >
                +{summary.workoutsAdded}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: tokens.color.text.secondary }]}>
                Workouts updated / skipped
              </Text>
              <Text
                style={[
                  styles.statVal,
                  { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
                ]}
              >
                {summary.workoutsUpdated} / {summary.workoutsSkipped}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: tokens.color.text.secondary }]}>
                Sets added
              </Text>
              <Text
                style={[
                  styles.statVal,
                  { color: tokens.color.text.primary, fontFamily: tokens.typography.family.mono },
                ]}
              >
                +{summary.setsAdded}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={[styles.statLabel, { color: tokens.color.text.secondary }]}>
                Weigh-ins & measurements added
              </Text>
              <Text
                style={[
                  styles.statVal,
                  { color: tokens.color.text.primary, fontFamily: tokens.typography.family.mono },
                ]}
              >
                +{summary.weighInsAdded + summary.measurementsAdded}
              </Text>
            </View>
          </View>
        )}
      </View>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  bodyStack: {
    gap: 14,
  },
  footerStack: {
    gap: 8,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    lineHeight: 17,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  callout: {
    borderWidth: 1,
    padding: 12,
  },
  calloutText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  summaryCard: {
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statLabel: {
    fontSize: 13,
  },
  statVal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
