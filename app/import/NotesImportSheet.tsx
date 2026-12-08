import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { matching, notesParser } from '../../src/domain';
import { createCounterIdFactory } from '../../src/domain/core/types';
import { getExerciseById } from '../../src/domain/exercises/catalog';
import { formatDateShort, plural } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { EditorialSheet, SlidingTrackSelector, TactileButton, showGlobalToast } from '../../src/kit';
import { Press, press } from '../../src/motion';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface NotesImportSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly onImported?: (count: number) => void;
}

/**
 * Offline Notes-to-Workout Importer (`notesParser` + `matching`):
 * Parses pasted Apple/Keep/plain-text gym logs, flags unmatched lift names cleanly without
 * guessing, lets the user pick suggested catalog matches, and commits workouts into history.
 */
export function NotesImportSheet({
  visible,
  onDismiss,
  onImported,
}: NotesImportSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const commitImportedWorkouts = useActiveSessionStore((s) => s.commitImportedWorkouts);
  const dateOrder = useV3EnginesStore((s) => s.notesDateOrder);
  const setNotesDateOrder = useV3EnginesStore((s) => s.setNotesDateOrder);

  const [rawText, setRawText] = useState('');
  const [resolutions, setResolutions] = useState<Readonly<Record<string, string>>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const previewScrollRef = React.useRef<React.ComponentRef<typeof ScrollView>>(null);

  const handleRequestDismiss = () => {
    if (rawText.trim().length > 0 && !confirmDiscard) {
      haptics.warning();
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onDismiss();
  };

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return notesParser.parseNotes(rawText, {
      defaultUnit: unit,
      dateOrder,
      todayKey: getLocalDateKey(Date.now()),
      customExercises: profile?.customExercises ?? [],
      existingDateKeys: profile?.workouts.map((w) => w.dateKey) ?? [],
    });
  }, [rawText, unit, dateOrder, profile?.customExercises, profile?.workouts]);

  const unmatchedExercises = useMemo(() => {
    if (!parsed) return [];
    const custom = profile?.customExercises ?? [];
    const seen = new Set<string>();
    const list: { rawName: string; candidates: { id: string; name: string }[] }[] = [];
    for (const s of parsed.sessions) {
      for (const ex of s.exercises) {
        if (ex.exerciseId || seen.has(ex.rawName)) continue;
        seen.add(ex.rawName);
        const matchRes = matching.matchExercise(ex.rawName, {
          customExercises: custom,
          maxCandidates: 4,
        });
        list.push({
          rawName: ex.rawName,
          candidates: matchRes.candidates.map((c) => ({ id: c.exerciseId, name: c.name })),
        });
      }
    }
    return list;
  }, [parsed, profile?.customExercises]);

  const handleImport = async () => {
    if (!parsed || importing) return;
    setImporting(true);
    try {
      const converted = notesParser.parsedNotesToWorkouts(parsed, {
        profileId: profile?.id ?? 'default',
        idFactory: createCounterIdFactory(Date.now() % 100000),
        resolutions,
        customExercises: profile?.customExercises ?? [],
        bodyweightKg: profile?.weights[0]?.weightKg ?? null,
      });
      if (converted.workouts.length === 0) {
        setStatusMessage('No valid dated sessions ready to import yet.');
        return;
      }
      await commitImportedWorkouts({ workouts: converted.workouts });
      haptics.confirm();
      const summary = `Imported ${converted.workouts.length} workout${converted.workouts.length === 1 ? '' : 's'}.`;
      setStatusMessage(summary);
      setRawText('');
      setResolutions({});
      showGlobalToast({ message: summary, tone: 'success' });
      onImported?.(converted.workouts.length);
      onDismiss();
    } finally {
      setImporting(false);
    }
  };

  return (
    <EditorialSheet
      sheetId="notes-import-sheet"
      visible={visible}
      onDismiss={handleRequestDismiss}
      detents={[0.9]}
      scrollableRef={previewScrollRef}
      scrollableOptions={{ scrollingExpandsSheet: false }}
      testID="notes-import-sheet"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.sheetTitle.fontSize,
              lineHeight: typeScale.sheetTitle.lineHeight,
            }}
          >
            Import from Notes
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            Paste multi-day training logs (e.g. "2026-12-05 Bench 80x8, 82.5x6").
          </Text>
        </View>

        <SlidingTrackSelector
          testID="notes-date-order-track"
          selectedValue={dateOrder}
          onChange={(val) => void setNotesDateOrder(val as 'dmy' | 'mdy')}
          options={[
            { value: 'dmy', label: 'DD / MM Date Order', testID: 'notes-order-dmy' },
            { value: 'mdy', label: 'MM / DD Date Order', testID: 'notes-order-mdy' },
          ]}
        />

        <TextInput
          testID="notes-raw-input"
          accessibilityLabel="Workout notes text"
          accessibilityHint="Paste training notes with dates, exercises, weights, and reps"
          multiline
          placeholder={'Dec 5\nBench Press 80x8, 80x8\nBarbell Row 70x10 x3'}
          placeholderTextColor={palette.inkTertiary}
          value={rawText}
          onChangeText={(txt) => {
            setRawText(txt);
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
              fontSize: typeScale.meta.fontSize,
              padding: spacing.md,
            },
          ]}
        />

        <ScrollView
          ref={previewScrollRef}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          style={{ maxHeight: 230 }}
        >
          {parsed ? (
            <View style={{ gap: spacing.sm }}>
              <View
                testID="notes-parse-summary"
                style={[
                  styles.summaryCard,
                  elevation.surface,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: 4,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMeta.fontSize,
                  }}
                >
                  {`${parsed.sessions.length} workout${parsed.sessions.length === 1 ? '' : 's'} detected`}
                </Text>
                {parsed.issues.slice(0, 3).map((issue, wIdx) => (
                  <Text
                    key={`nw-${wIdx}`}
                    testID={`notes-parse-warning-${wIdx}`}
                    style={{
                      color: palette.danger,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    {issue.message}
                  </Text>
                ))}
                {parsed.sessions.slice(0, 4).map((s, idx) => (
                  <Text
                    key={`ns-${idx}`}
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    {`${s.dateKey ? formatDateShort(s.dateKey) : 'Needs date'} — ${s.title ?? 'Workout'} (${plural(s.exercises.length, 'exercise')})`}
                  </Text>
                ))}
              </View>

              {unmatchedExercises.map((item) => {
                const chosen = resolutions[item.rawName] ?? null;
                const chosenDef = chosen ? getExerciseById(chosen, profile?.customExercises ?? []) : null;
                return (
                  <View
                    key={item.rawName}
                    style={[
                      styles.summaryCard,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.hairline,
                        borderRadius: radii.md,
                        padding: spacing.sm,
                        gap: spacing.xs,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: chosenDef ? palette.sage : palette.accent,
                        fontFamily: fonts.sansMedium,
                        fontSize: typeScale.meta.fontSize,
                      }}
                    >
                      {chosenDef
                        ? `${item.rawName} -> ${chosenDef.name}`
                        : `Unmatched exercise: "${item.rawName}" — choose closest match:`}
                    </Text>
                    <View style={[styles.candRow, { gap: spacing.xs }]}>
                      {item.candidates.map((cand) => (
                        <Press
                          key={cand.id}
                          depth={press.button}
                          haptics={false}
                          accessibilityRole="button"
                          accessibilityLabel={`Match ${item.rawName} to ${cand.name}`}
                          onPress={() => {
                            haptics.lightTick();
                            setResolutions((prev) => ({ ...prev, [item.rawName]: cand.id }));
                          }}
                          style={[
                            styles.candChip,
                            {
                              minHeight: targets.min,
                              backgroundColor: chosen === cand.id ? palette.ctaFill : palette.well,
                              borderColor: chosen === cand.id ? palette.accentBorder : palette.wellBorder,
                              borderRadius: radii.pill,
                              paddingHorizontal: spacing.sm,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: chosen === cand.id ? palette.ctaInk : palette.inkPrimary,
                              fontFamily: fonts.sansMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            {cand.name}
                          </Text>
                        </Press>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </ScrollView>

        {statusMessage ? (
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            {statusMessage}
          </Text>
        ) : null}

        {confirmDiscard ? (
          <View
            testID="notes-discard-banner"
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
              Discard pasted notes?
            </Text>
            <TactileButton label="Keep" variant="secondary" onPress={() => setConfirmDiscard(false)} />
            <TactileButton
              label="Discard"
              variant="danger"
              onPress={() => {
                setConfirmDiscard(false);
                setRawText('');
                onDismiss();
              }}
            />
          </View>
        ) : null}

        <View style={[styles.twoUp, { gap: spacing.sm }]}>
          <TactileButton
            testID="notes-close-btn"
            label="Cancel"
            variant="secondary"
            style={styles.flexCol}
            onPress={handleRequestDismiss}
          />
          <TactileButton
            testID="notes-import-submit-btn"
            label={importing ? 'Importing…' : 'Import Workouts'}
            variant="primary"
            style={styles.flexCol}
            disabled={!parsed || parsed.sessions.length === 0 || importing}
            onPress={() => void handleImport()}
          />
        </View>
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  textArea: {
    borderWidth: 1,
    minHeight: 112,
    textAlignVertical: 'top',
  },
  summaryCard: {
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
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
  },
});
