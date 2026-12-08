import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { csvTransfer } from '../../src/domain';
import { createCounterIdFactory } from '../../src/domain/core/types';
import { formatDateShort } from '../../src/domain/formatters';
import { EditorialSheet, TactileButton, showGlobalToast } from '../../src/kit';
import { Press, press } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface CsvTransferSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly onImported?: (count: number) => void;
}

/**
 * CSV Import & Export Sheet (`csvTransfer`):
 * Always labeled `"Beta — review mappings before importing"` (`AGENTS.md` §6).
 * Supports Strong, Hevy, FitNotes & HAKI CSV formats with persistent exercise mapping confirmation.
 */
export function CsvTransferSheet({ visible, onDismiss, onImported }: CsvTransferSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const commitImportedWorkouts = useActiveSessionStore((s) => s.commitImportedWorkouts);
  const savedMappings = useV3EnginesStore((s) => s.csvSavedMappings);
  const saveCsvMappings = useV3EnginesStore((s) => s.saveCsvMappings);

  const [csvText, setCsvText] = useState('');
  const [resolutions, setResolutions] = useState<Readonly<Record<string, string>>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const previewScrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const handleRequestDismiss = () => {
    if (csvText.trim().length > 0 && !confirmDiscard) {
      haptics.warning();
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onDismiss();
  };

  const previewResult = useMemo(() => {
    if (!csvText.trim()) return null;
    return csvTransfer.previewCsvImport(csvText, {
      weightUnit: unit,
      existingWorkouts: profile?.workouts ?? [],
      customExercises: profile?.customExercises ?? [],
      savedMappings: { ...savedMappings, ...resolutions },
    });
  }, [csvText, unit, profile?.workouts, profile?.customExercises, savedMappings, resolutions]);

  const handlePickFile = async () => {
    haptics.lightTick();
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets[0]?.uri) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      setCsvText(content);
      setStatusMessage(null);
    } catch {
      setStatusMessage('Unable to read selected CSV file.');
    }
  };

  const handleCommitImport = async () => {
    if (!previewResult?.parsed || busy) return;
    setBusy(true);
    try {
      const combinedResolutions = { ...savedMappings, ...resolutions };
      if (Object.keys(resolutions).length > 0) {
        await saveCsvMappings(resolutions);
      }
      const built = csvTransfer.buildCsvImport(previewResult.parsed, {
        profileId: profile?.id ?? 'default',
        idFactory: createCounterIdFactory(Date.now() % 100000),
        weightUnit: unit,
        existingWorkouts: profile?.workouts ?? [],
        customExercises: profile?.customExercises ?? [],
        savedMappings: combinedResolutions,
        resolutions: combinedResolutions,
        createCustomForUnmatched: true,
        bodyweightKg: profile?.weights[0]?.weightKg ?? null,
      });
      if (built.workouts.length === 0) {
        setStatusMessage('No new non-duplicate workouts found in CSV.');
        return;
      }
      await commitImportedWorkouts({
        workouts: built.workouts,
        newCustomExercises: built.newCustomExercises,
      });
      haptics.confirm();
      const summary = `Imported ${built.workouts.length} CSV workout${built.workouts.length === 1 ? '' : 's'} cleanly.`;
      setStatusMessage(summary);
      setCsvText('');
      showGlobalToast({ message: summary, tone: 'success' });
      onImported?.(built.workouts.length);
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = async () => {
    if (!profile || busy) return;
    setBusy(true);
    haptics.keyTap();
    try {
      const csv = csvTransfer.exportWorkoutsToCsv(profile.workouts, { weightUnit: unit });
      if (!FileSystem.cacheDirectory) {
        setStatusMessage(`Exported ${profile.workouts.length} sessions in memory.`);
        return;
      }
      const fileUri = `${FileSystem.cacheDirectory}haki_workouts_${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csv);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(fileUri, { mimeType: 'text/csv' });
      }
      setStatusMessage('CSV export ready.');
    } catch {
      setStatusMessage('CSV export unavailable on this device.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <EditorialSheet
      sheetId="csv-transfer-sheet"
      visible={visible}
      onDismiss={handleRequestDismiss}
      detents={[0.9]}
      scrollableRef={previewScrollRef}
      scrollableOptions={{ scrollingExpandsSheet: false }}
      testID="csv-transfer-sheet"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: typeScale.sheetTitle.fontSize }}>
            CSV Import &amp; Export
          </Text>
          <Text
            testID="csv-beta-disclaimer"
            style={{ color: palette.accent, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize, marginTop: 2 }}
          >
            Beta — review mappings before importing
          </Text>
        </View>

        <View style={[styles.twoUp, { gap: spacing.sm }]}>
          <TactileButton
            testID="csv-pick-file-btn"
            label="Choose CSV File"
            variant="secondary"
            style={styles.flexCol}
            onPress={() => void handlePickFile()}
          />
          <TactileButton
            testID="csv-export-btn"
            label="Export History CSV"
            variant="secondary"
            style={styles.flexCol}
            onPress={() => void handleExportCsv()}
          />
        </View>

        <TextInput
          testID="csv-raw-input"
          accessibilityLabel="CSV workout text"
          accessibilityHint="Paste Strong, Hevy, FitNotes, or HAKI CSV data"
          multiline
          placeholder="Or paste Strong / Hevy / FitNotes / HAKI CSV content here…"
          placeholderTextColor={palette.inkTertiary}
          value={csvText}
          onChangeText={(txt) => {
            setCsvText(txt);
            setStatusMessage(null);
          }}
          style={[
            styles.textArea,
            {
              backgroundColor: palette.well,
              borderColor: palette.wellBorder,
              borderRadius: radii.md,
              color: palette.inkPrimary,
              fontFamily: fonts.monoRegular,
              fontSize: typeScale.monoMicro.fontSize,
              padding: spacing.sm,
            },
          ]}
        />

        <ScrollView
          ref={previewScrollRef}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={{ maxHeight: 200 }}
          showsVerticalScrollIndicator={false}
        >
          {previewResult?.error ? (
            <Text style={{ color: palette.danger, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              {previewResult.error}
            </Text>
          ) : null}

          {previewResult?.preview ? (
            <View style={{ gap: spacing.sm }}>
              <View
                testID="csv-preview-summary"
                style={[
                  styles.card,
                  elevation.surface,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    padding: spacing.sm,
                    gap: 4,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }}>
                  {`Format: ${previewResult.preview.format.toUpperCase()}   ${previewResult.preview.counts.newWorkouts} new   ${previewResult.preview.counts.duplicateWorkouts} duplicate`}
                </Text>
                {previewResult.preview.issues.slice(0, 3).map((issue, wIdx) => (
                  <Text
                    key={`cw-${wIdx}`}
                    testID={`csv-parse-warning-${wIdx}`}
                    style={{ color: palette.danger, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}
                  >
                    {issue.message}
                  </Text>
                ))}
                {previewResult.preview.dateRange ? (
                  <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                    {`${formatDateShort(previewResult.preview.dateRange.from)} – ${formatDateShort(previewResult.preview.dateRange.to)}`}
                  </Text>
                ) : null}
              </View>

              {previewResult.preview.mappings
                .filter((m) => m.exerciseId === null)
                .map((m) => (
                  <View
                    key={m.sourceName}
                    style={[
                      styles.card,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.hairline,
                        borderRadius: radii.md,
                        padding: spacing.sm,
                        gap: 6,
                      },
                    ]}
                  >
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      {`Review mapping: "${m.sourceName}" (${m.setCount} sets)`}
                    </Text>
                    <View style={[styles.candRow, { gap: spacing.xs }]}>
                      {m.match.candidates.slice(0, 3).map((c) => {
                        const selected = resolutions[m.sourceName] === c.exerciseId;
                        return (
                          <Press
                            key={c.exerciseId}
                            depth={press.button}
                            haptics={false}
                            accessibilityRole="button"
                            accessibilityLabel={`Map ${m.sourceName} to ${c.name}`}
                            onPress={() => {
                              haptics.lightTick();
                              setResolutions((prev) => ({ ...prev, [m.sourceName]: c.exerciseId }));
                            }}
                            style={[
                              styles.candChip,
                              {
                                minHeight: targets.min,
                                backgroundColor: selected ? palette.ctaFill : palette.well,
                                borderColor: selected ? palette.accentBorder : palette.wellBorder,
                                borderRadius: radii.pill,
                                paddingHorizontal: spacing.sm,
                              },
                            ]}
                          >
                            <Text style={{ color: selected ? palette.ctaInk : palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.monoMicro.fontSize }}>
                              {c.name}
                            </Text>
                          </Press>
                        );
                      })}
                    </View>
                  </View>
                ))}
            </View>
          ) : null}
        </ScrollView>

        {statusMessage ? (
          <Text testID="csv-status-msg" style={{ color: palette.sage, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
            {statusMessage}
          </Text>
        ) : null}

        {confirmDiscard ? (
          <View
            testID="csv-discard-banner"
            style={[
              styles.twoUp,
              {
                backgroundColor: palette.dangerSoft,
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
                gap: spacing.sm,
              },
            ]}
          >
            <Text style={{ flex: 1, color: palette.danger, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
              Discard pasted CSV?
            </Text>
            <TactileButton label="Keep" variant="secondary" onPress={() => setConfirmDiscard(false)} />
            <TactileButton
              label="Discard"
              variant="danger"
              onPress={() => {
                setConfirmDiscard(false);
                setCsvText('');
                onDismiss();
              }}
            />
          </View>
        ) : null}

        <View style={[styles.twoUp, { gap: spacing.sm }]}>
          <TactileButton testID="csv-close-btn" label="Close" variant="secondary" style={styles.flexCol} onPress={handleRequestDismiss} />
          <TactileButton
            testID="csv-commit-btn"
            label={busy ? 'Importing…' : 'Confirm Import'}
            variant="primary"
            style={styles.flexCol}
            disabled={!previewResult?.parsed || busy}
            onPress={() => void handleCommitImport()}
          />
        </View>
      </View>
    </EditorialSheet>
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
  textArea: {
    borderWidth: 1,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  card: {
    borderWidth: 1,
  },
  candRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  candChip: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
