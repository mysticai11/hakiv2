import React, { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import { formatLoadNumber, formatMuscleLabel, plural, unitToKg } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import {
  parseWorkoutTextOffline,
  type ImportMode,
  type ParsedSession,
} from '../../src/domain/textImport';
import type { ExerciseDefinition, SetType, WeightUnit } from '../../src/domain/types';
import {
  CardSurface,
  EditorialSheet,
  EditorialSurface,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
  type SheetScrollRef,
} from '../../src/kit';
import { MotionInput, Press, haptic, press, useScrollDepth } from '../../src/motion';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface SmartTextImportScreenProps {
  readonly initialTab?: 'baselines' | 'history' | 'quick';
  readonly onBack: () => void;
}

interface SavedImportSummary {
  readonly batchId: string;
  readonly workoutsAdded: number;
  readonly baselinesUpdated: number;
  readonly undone: boolean;
}

type ImportFlowPhase =
  | { readonly kind: 'input' }
  | { readonly kind: 'preview_edit' }
  | { readonly kind: 'committing' }
  | { readonly kind: 'committed'; readonly summary: SavedImportSummary };

const TAB_TO_MODE: Readonly<Record<'baselines' | 'history' | 'quick', ImportMode>> = {
  baselines: 'baseline',
  history: 'history',
  quick: 'retro_session',
};

const SET_TYPES: readonly { readonly id: SetType; readonly label: string }[] = [
  { id: 'working', label: 'Work' },
  { id: 'warmup', label: 'Warm' },
  { id: 'drop', label: 'Drop' },
  { id: 'failure', label: 'Fail' },
];

const EXAMPLE_SNIPPETS: readonly { readonly id: string; readonly label: string; readonly text: string }[] = [
  {
    id: 'notes',
    label: 'Gym Notes',
    text: `Push Day - 55m\nbench 80kg 3x8 rir 2\nincline db press 32.5 10, 9, 8\nlat raises 12kg x15, x14, x12\ntricep pushdown 35kg 3x12`,
  },
  {
    id: 'multiday',
    label: 'Multi-Day Log',
    text: `2026-04-02 Pull Day\npullups bw x10, +10kg x8, +10kg x7\nbarbell row 75kg 3x8\nface pull 25kg 3x15\n\n2026-04-04 Legs\nsquat 110kg 3x5\nrdl 95kg 3x8\nleg curl 45kg 3x12`,
  },
  {
    id: 'csv',
    label: 'Strong CSV',
    text: `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,RPE,Notes\n2026-04-01 18:10:00,Upper A,52m,Bench Press (Barbell),1,82.5,8,8,Felt crisp\n2026-04-01 18:10:00,Upper A,52m,Bench Press (Barbell),2,82.5,8,8.5,\n2026-04-01 18:10:00,Upper A,52m,Lat Pulldown (Cable),1,65,10,8,`,
  },
];

export function SmartTextImportScreen({
  initialTab = 'history',
  onBack,
}: SmartTextImportScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.45, baseSpotY: 0.3 });
  const bottomOverlayPadding = useBottomOverlayHeight();
  const pickerScrollRef: SheetScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const commitSmartImport = useActiveSessionStore((s) => s.commitSmartImport);
  const undoImportBatch = useActiveSessionStore((s) => s.undoImportBatch);

  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  const [mode, setMode] = useState<ImportMode>(TAB_TO_MODE[initialTab]);
  const [phase, setPhase] = useState<ImportFlowPhase>({ kind: 'input' });
  const [rawText, setRawText] = useState('');
  const [batchUnit, setBatchUnit] = useState<WeightUnit>(unit);
  const [parseError, setParseError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ParsedSession[]>([]);
  const [remapCtx, setRemapCtx] = useState<{
    readonly sessionIdx: number;
    readonly blockIdx: number;
  } | null>(null);
  const [pickerQuery, setPickerQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const totalParsedSets = useMemo(
    () =>
      sessions.reduce(
        (sum, s) => sum + s.exercises.reduce((acc, b) => acc + b.sets.length, 0),
        0
      ),
    [sessions]
  );

  const pickerResults = useMemo(() => {
    const all = [...EXERCISE_CATALOG, ...customExercises];
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return all.slice(0, 36);
    return all
      .filter(
        (ex) =>
          ex.name.toLowerCase().includes(q) ||
          ex.primaryMuscle.toLowerCase().includes(q) ||
          ex.equipment.toLowerCase().includes(q)
      )
      .slice(0, 36);
  }, [customExercises, pickerQuery]);

  const handlePickFile = async () => {
    haptic.tick();
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/plain', 'text/comma-separated-values', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]?.uri) return;
      const content = await FileSystem.readAsStringAsync(picked.assets[0].uri);
      setRawText(content);
      setParseError(null);
      setStatusMessage(`Loaded ${picked.assets[0].name ?? 'file'}. Review and parse below.`);
    } catch {
      setParseError('Could not read the selected file.');
    }
  };

  const runParse = (overrideUnit: WeightUnit) => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setParseError('Paste workout notes or choose a CSV file first.');
      haptic.error();
      return;
    }
    const parsed = parseWorkoutTextOffline({
      rawText: trimmed,
      defaultUnit: overrideUnit,
      anchorDateKey: getLocalDateKey(Date.now()),
      existingWorkouts: workouts,
      customExercises,
    });
    if (parsed.sessions.length === 0) {
      setParseError('No workout sets could be parsed. Try adding weights and reps like "Bench 80kg 3x8".');
      haptic.error();
      return;
    }
    haptic.light();
    setParseError(null);
    setSessions([...parsed.sessions]);
    setPhase({ kind: 'preview_edit' });
  };

  const handleParse = () => {
    runParse(batchUnit);
  };

  const handleSwitchBatchUnit = (nextUnit: WeightUnit) => {
    setBatchUnit(nextUnit);
    if (rawText.trim()) {
      runParse(nextUnit);
    }
  };

  const handleUpdateSessionField = (
    sIdx: number,
    patch: Partial<Pick<ParsedSession, 'title' | 'dateKey' | 'durationMinutes' | 'skipDuplicate'>>
  ) => {
    setSessions((prev) => prev.map((s, idx) => (idx === sIdx ? { ...s, ...patch } : s)));
  };

  const handleToggleDumbbellHalve = (sIdx: number, bIdx: number) => {
    haptic.tick();
    setSessions((prev) =>
      prev.map((s, si) =>
        si !== sIdx
          ? s
          : {
              ...s,
              exercises: s.exercises.map((b, bi) =>
                bi === bIdx ? { ...b, dumbbellPairHalved: !b.dumbbellPairHalved } : b
              ),
            }
      )
    );
  };

  const handleRemoveBlock = (sIdx: number, bIdx: number) => {
    haptic.light();
    setSessions((prev) =>
      prev.map((s, si) =>
        si !== sIdx ? s : { ...s, exercises: s.exercises.filter((_, bi) => bi !== bIdx) }
      )
    );
  };

  const handleEditSet = (
    sIdx: number,
    bIdx: number,
    setIdx: number,
    patch: { readonly weightKg?: number | null; readonly reps?: number; readonly setType?: SetType }
  ) => {
    setSessions((prev) =>
      prev.map((s, si) =>
        si !== sIdx
          ? s
          : {
              ...s,
              exercises: s.exercises.map((b, bi) =>
                bi !== bIdx
                  ? b
                  : {
                      ...b,
                      sets: b.sets.map((st, idx) => (idx === setIdx ? { ...st, ...patch } : st)),
                    }
              ),
            }
      )
    );
  };

  const handleRemoveSet = (sIdx: number, bIdx: number, setIdx: number) => {
    haptic.tick();
    setSessions((prev) =>
      prev.map((s, si) =>
        si !== sIdx
          ? s
          : {
              ...s,
              exercises: s.exercises.map((b, bi) =>
                bi !== bIdx ? b : { ...b, sets: b.sets.filter((_, idx) => idx !== setIdx) }
              ),
            }
      )
    );
  };

  const handleRemapExercise = (ex: ExerciseDefinition) => {
    if (!remapCtx) return;
    haptic.light();
    const { sessionIdx, blockIdx } = remapCtx;
    setSessions((prev) =>
      prev.map((s, si) =>
        si !== sessionIdx
          ? s
          : {
              ...s,
              exercises: s.exercises.map((b, bi) =>
                bi !== blockIdx
                  ? b
                  : {
                      ...b,
                      isCustomFallback: false,
                      match: {
                        ...b.match,
                        exerciseId: ex.id,
                        exerciseName: ex.name,
                        equipment: ex.equipment,
                        confidence: 'high',
                        score: 1,
                      },
                    }
              ),
            }
      )
    );
    setRemapCtx(null);
  };

  const handleCommit = async () => {
    if (phase.kind === 'committing') return;
    setPhase({ kind: 'committing' });
    haptic.success();
    try {
      const result = await commitSmartImport({
        mode,
        sessions,
        nowIso: new Date().toISOString(),
      });
      setPhase({
        kind: 'committed',
        summary: {
          batchId: result.batchId,
          workoutsAdded: result.workoutsAdded,
          baselinesUpdated: result.baselinesUpdated,
          undone: false,
        },
      });
    } catch {
      setParseError('Could not save imported records right now.');
      setPhase({ kind: 'preview_edit' });
    }
  };

  const handleUndoCommitted = async () => {
    if (phase.kind !== 'committed' || phase.summary.undone) return;
    haptic.light();
    const ok = await undoImportBatch(phase.summary.batchId);
    if (ok) {
      setPhase({
        kind: 'committed',
        summary: { ...phase.summary, undone: true },
      });
    }
  };

  const modeSubtitle =
    mode === 'baseline'
      ? 'Prefills your starting weights without touching history, streaks, or recovery.'
      : mode === 'retro_session'
        ? 'Quickly logs a session you finished today or earlier this week without your phone.'
        : 'Imports pasted workout notes or Strong, Hevy, and FitNotes CSV exports into your History vault.';

  return (
    <EditorialSurface>
      <ScrollView
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.md,
        }}
      >
        <ScreenHeader
          title="Smart Import"
          subtitle="Offline notes, CSV history, and starting weight baselines."
          backLabel="Back"
          backTestID="smart-import-back-btn"
          onBack={onBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
        />

        <SlidingTrackSelector
          testID="smart-import-mode-track"
          selectedValue={mode}
          onChange={(val) => {
            setMode(val as ImportMode);
            setPhase({ kind: 'input' });
            setParseError(null);
          }}
          options={[
            { value: 'baseline', label: 'Baselines', testID: 'import-tab-baseline' },
            { value: 'history', label: 'History', testID: 'import-tab-history' },
            { value: 'retro_session', label: 'Forgot Phone', testID: 'import-tab-retro' },
          ]}
        />

        <Text
          style={{
            color: palette.inkSecondary,
            fontFamily: fonts.sansRegular,
            fontSize: typeScale.meta.fontSize,
          }}
        >
          {modeSubtitle}
        </Text>

        {phase.kind === 'input' ? (
          <CardSurface
            elevationLevel="surface"
            radius={radii.lg}
            padding={spacing.md}
            style={{ gap: spacing.md }}
          >
            <View style={[styles.chipRow, { gap: spacing.xs }]}>
              <Press
                testID="smart-import-pick-file-btn"
                depth={press.button}
                haptics={false}
                inScrollList
                accessibilityRole="button"
                accessibilityLabel="Pick CSV or text file"
                onPress={() => void handlePickFile()}
                style={[
                  styles.chipBtn,
                  {
                    minHeight: targets.min,
                    backgroundColor: palette.surfaceElevated,
                    borderColor: palette.hairlineStrong,
                    borderTopColor: palette.bevelTop,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  Choose CSV or TXT
                </Text>
              </Press>

              {EXAMPLE_SNIPPETS.map((ex) => (
                <Press
                  key={ex.id}
                  depth={press.button}
                  haptics={false}
                  inScrollList
                  accessibilityRole="button"
                  accessibilityLabel={`Load ${ex.label} example`}
                  onPress={() => {
                    haptic.tick();
                    setRawText(ex.text);
                    setParseError(null);
                  }}
                  style={[
                    styles.chipBtn,
                    {
                      minHeight: targets.min,
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: palette.inkSecondary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {ex.label}
                  </Text>
                </Press>
              ))}
            </View>

            <View
              style={[
                styles.textAreaWrap,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                },
              ]}
            >
              <TextInput
                testID="smart-import-textarea"
                accessibilityLabel="Workout notes or CSV text"
                accessibilityHint="Paste workout notes or CSV rows to parse offline"
                multiline
                value={rawText}
                onChangeText={setRawText}
                placeholder={'Paste notes or CSV here...\nExample:\nBench Press 80kg 3x8\nIncline DB Press 30kg x10, x9, x8'}
                placeholderTextColor={palette.inkTertiary}
                textAlignVertical="top"
                style={{
                  minHeight: 190,
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoRegular,
                  fontSize: typeScale.meta.fontSize,
                  lineHeight: 20,
                }}
              />
            </View>

            {statusMessage ? (
              <Text style={{ color: palette.sage, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                {statusMessage}
              </Text>
            ) : null}

            {parseError ? (
              <Text style={{ color: palette.danger, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                {parseError}
              </Text>
            ) : null}

            <TactileButton
              testID="smart-import-parse-btn"
              label="Parse & Review"
              secondaryMeta="Nothing saved until you approve"
              variant="primary"
              onPress={handleParse}
            />
          </CardSurface>
        ) : phase.kind === 'preview_edit' || phase.kind === 'committing' ? (
          <View style={{ gap: spacing.md }}>
            <View style={styles.rowBetween}>
              <View>
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.rowTitle.fontSize,
                  }}
                >
                  {`Review ${plural(sessions.length, 'session')}`}
                </Text>
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoRegular,
                      fontSize: typeScale.monoMicro.fontSize,
                    },
                  ]}
                >
                  {plural(totalParsedSets, 'parsed set')}
                </Text>
              </View>
              <Press
                depth={press.button}
                haptics={false}
                inScrollList
                onPress={() => setPhase({ kind: 'input' })}
                style={{ minHeight: targets.min, justifyContent: 'center' }}
              >
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  Edit Text
                </Text>
              </Press>
            </View>

            {/* Batch unit toggle shown strictly when > 0 parsed sets exist */}
            {totalParsedSets > 0 ? (
              <CardSurface
                elevationLevel="well"
                radius={radii.md}
                padding={spacing.sm}
                style={{ gap: spacing.xs }}
              >
                <Text
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMicro.fontSize,
                  }}
                >
                  DEFAULT UNIT FOR UNLABELED WEIGHTS
                </Text>
                <SlidingTrackSelector
                  testID="smart-import-batch-unit"
                  selectedValue={batchUnit}
                  onChange={(val) => handleSwitchBatchUnit(val as WeightUnit)}
                  options={[
                    { value: 'kg', label: 'Kilograms (kg)' },
                    { value: 'lb', label: 'Pounds (lb)' },
                  ]}
                />
              </CardSurface>
            ) : null}

            {sessions.map((sess, sIdx) => (
              <CardSurface
                key={sess.id}
                elevationLevel="surface"
                radius={radii.lg}
                padding={spacing.md}
                style={{
                  borderColor: sess.isDuplicate ? palette.danger : palette.hairline,
                  gap: spacing.sm,
                  opacity: sess.skipDuplicate ? 0.55 : 1,
                }}
              >
                <View style={[styles.twoUp, { gap: spacing.xs }]}>
                  <MotionInput
                    value={sess.title}
                    onChangeText={(val) => handleUpdateSessionField(sIdx, { title: val })}
                    placeholder="Session name"
                    containerStyle={{ flex: 1 }}
                  />
                  <MotionInput
                    value={sess.dateKey}
                    onChangeText={(val) => handleUpdateSessionField(sIdx, { dateKey: val })}
                    placeholder="YYYY-MM-DD"
                    containerStyle={{ width: 120 }}
                    inputStyle={{ fontFamily: fonts.monoRegular }}
                  />
                </View>

                {sess.isDuplicate ? (
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: palette.danger,
                        fontFamily: fonts.sansMedium,
                        fontSize: typeScale.meta.fontSize,
                        flex: 1,
                      }}
                    >
                      Possible duplicate session detected on this date.
                    </Text>
                    <Press
                      depth={press.button}
                      haptics={false}
                      inScrollList
                      onPress={() =>
                        handleUpdateSessionField(sIdx, { skipDuplicate: !sess.skipDuplicate })
                      }
                      style={[
                        styles.smallPill,
                        {
                          borderColor: palette.hairlineStrong,
                          borderRadius: radii.pill,
                          paddingHorizontal: spacing.sm,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: palette.inkPrimary,
                          fontFamily: fonts.monoMedium,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {sess.skipDuplicate ? 'Include' : 'Skip'}
                      </Text>
                    </Press>
                  </View>
                ) : null}

                {sess.exercises.map((block, bIdx) => {
                  const matchedDef = block.match.exerciseId
                    ? getExerciseById(block.match.exerciseId, customExercises)
                    : null;
                  const isDumbbell = matchedDef?.equipment === 'dumbbell';

                  return (
                    <View
                      key={block.id}
                      style={[
                        styles.blockCard,
                        {
                          backgroundColor: palette.well,
                          borderColor: palette.wellBorder,
                          borderRadius: radii.md,
                          padding: spacing.sm,
                          gap: spacing.xs,
                        },
                      ]}
                    >
                      <View style={styles.rowBetween}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              color: palette.inkPrimary,
                              fontFamily: fonts.sansSemiBold,
                              fontSize: typeScale.meta.fontSize,
                            }}
                          >
                            {matchedDef?.name ?? block.customName ?? block.rawName}
                          </Text>
                          <Text
                            style={{
                              color:
                                block.match.confidence === 'high'
                                  ? palette.sage
                                  : palette.inkTertiary,
                              fontFamily: fonts.monoRegular,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            {block.isCustomFallback
                              ? `Custom exercise (${block.rawName})`
                              : `Matched ${Math.round(block.match.score * 100)}%`}
                          </Text>
                        </View>

                        <View style={[styles.miniActions, { gap: 6 }]}>
                          <Press
                            depth={press.button}
                            haptics={false}
                            inScrollList
                            onPress={() => {
                              haptic.tick();
                              setPickerQuery('');
                              setRemapCtx({ sessionIdx: sIdx, blockIdx: bIdx });
                            }}
                            style={[
                              styles.smallPill,
                              {
                                backgroundColor: palette.surface,
                                borderColor: palette.hairlineStrong,
                                borderRadius: radii.pill,
                                paddingHorizontal: spacing.sm,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: palette.inkPrimary,
                                fontFamily: fonts.monoMedium,
                                fontSize: typeScale.monoMicro.fontSize,
                              }}
                            >
                              Remap
                            </Text>
                          </Press>
                          <Press
                            depth={press.button}
                            haptics={false}
                            inScrollList
                            onPress={() => handleRemoveBlock(sIdx, bIdx)}
                            style={[
                              styles.smallPill,
                              {
                                backgroundColor: palette.dangerSoft,
                                borderColor: palette.dangerBorder,
                                borderRadius: radii.pill,
                                paddingHorizontal: 8,
                              },
                            ]}
                          >
                            <Text style={{ color: palette.danger, fontFamily: fonts.monoMedium }}>×</Text>
                          </Press>
                        </View>
                      </View>

                      {isDumbbell ? (
                        <Press
                          depth={press.button}
                          haptics={false}
                          inScrollList
                          onPress={() => handleToggleDumbbellHalve(sIdx, bIdx)}
                          style={[
                            styles.smallPill,
                            {
                              alignSelf: 'flex-start',
                              backgroundColor: block.dumbbellPairHalved ? palette.sageSoft : palette.surface,
                              borderColor: block.dumbbellPairHalved ? palette.sage : palette.hairline,
                              borderRadius: radii.pill,
                              paddingHorizontal: spacing.sm,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: block.dumbbellPairHalved ? palette.sage : palette.inkSecondary,
                              fontFamily: fonts.monoMedium,
                              fontSize: typeScale.monoMicro.fontSize,
                            }}
                          >
                            {block.dumbbellPairHalved
                              ? 'Halving pair weight to per-hand'
                              : 'Logged total pair weight? Tap to halve'}
                          </Text>
                        </Press>
                      ) : null}

                      {block.sets.map((st, setIdx) => {
                        const shownWeight =
                          st.weightKg !== null
                            ? formatLoadNumber(
                                block.dumbbellPairHalved ? st.weightKg / 2 : st.weightKg,
                                unit
                              )
                            : 'BW';
                        return (
                          <View key={st.id} style={[styles.setRow, { gap: 6 }]}>
                            <Text
                              style={[
                                styles.tabnum,
                                {
                                  color: palette.inkTertiary,
                                  fontFamily: fonts.monoMedium,
                                  fontSize: typeScale.monoMicro.fontSize,
                                  width: 24,
                                },
                              ]}
                            >
                              {`#${setIdx + 1}`}
                            </Text>
                            <TextInput
                              accessibilityLabel={`Set ${setIdx + 1} weight in ${unit}`}
                              accessibilityHint="Enter set load"
                              keyboardType="decimal-pad"
                              defaultValue={st.weightKg !== null ? shownWeight : ''}
                              placeholder="BW"
                              placeholderTextColor={palette.inkTertiary}
                              onEndEditing={(e) => {
                                const v = Number.parseFloat(e.nativeEvent.text.replace(',', '.'));
                                if (Number.isFinite(v) && v >= 0) {
                                  handleEditSet(sIdx, bIdx, setIdx, {
                                    weightKg: Math.round(unitToKg(v, unit) * 100) / 100,
                                  });
                                }
                              }}
                              style={[
                                styles.miniInput,
                                {
                                  color: palette.inkPrimary,
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairline,
                                  borderRadius: radii.sm,
                                  fontFamily: fonts.monoRegular,
                                },
                              ]}
                            />
                            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular }}>×</Text>
                            <TextInput
                              accessibilityLabel={`Set ${setIdx + 1} repetitions`}
                              accessibilityHint="Enter completed reps"
                              keyboardType="number-pad"
                              defaultValue={String(st.reps)}
                              onEndEditing={(e) => {
                                const r = Number.parseInt(e.nativeEvent.text, 10);
                                if (Number.isFinite(r) && r >= 1 && r <= 200) {
                                  handleEditSet(sIdx, bIdx, setIdx, { reps: r });
                                }
                              }}
                              style={[
                                styles.miniInput,
                                {
                                  width: 52,
                                  color: palette.inkPrimary,
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairline,
                                  borderRadius: radii.sm,
                                  fontFamily: fonts.monoRegular,
                                },
                              ]}
                            />
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              onPress={() => {
                                const idx = SET_TYPES.findIndex((t) => t.id === st.setType);
                                const nextType = SET_TYPES[(idx + 1) % SET_TYPES.length]!.id;
                                handleEditSet(sIdx, bIdx, setIdx, { setType: nextType });
                              }}
                              style={[
                                styles.smallPill,
                                {
                                  backgroundColor: palette.surface,
                                  borderColor: palette.hairline,
                                  borderRadius: radii.sm,
                                  paddingHorizontal: 6,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: palette.inkSecondary,
                                  fontFamily: fonts.monoMedium,
                                  fontSize: 10,
                                }}
                              >
                                {SET_TYPES.find((t) => t.id === st.setType)?.label ?? 'Work'}
                              </Text>
                            </Press>
                            <Press
                              depth={press.button}
                              haptics={false}
                              inScrollList
                              onPress={() => handleRemoveSet(sIdx, bIdx, setIdx)}
                              style={{ paddingHorizontal: 4, minHeight: 32, justifyContent: 'center' }}
                            >
                              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium }}>×</Text>
                            </Press>
                          </View>
                        );
                      })}
                    </View>
                  );
                })}
              </CardSurface>
            ))}

            <TactileButton
              testID="smart-import-commit-btn"
              label={mode === 'baseline' ? 'Save Starting Baselines' : 'Approve & Import'}
              variant="primary"
              loading={phase.kind === 'committing'}
              disabled={phase.kind === 'committing'}
              onPress={() => void handleCommit()}
            />
          </View>
        ) : (
          <CardSurface
            testID="smart-import-committed-card"
            elevationLevel="surface"
            radius={radii.lg}
            padding={spacing.lg}
            style={{
              borderColor: palette.sage,
              gap: spacing.md,
            }}
          >
            <Text
              style={{
                color: palette.sage,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              {phase.summary.undone ? 'IMPORT UNDONE' : 'IMPORT COMPLETE'}
            </Text>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
              }}
            >
              {phase.summary.undone
                ? 'Vault restored to pre-import state.'
                : mode === 'baseline'
                  ? `Saved ${plural(phase.summary.baselinesUpdated, 'starting baseline')}.`
                  : `Added ${plural(phase.summary.workoutsAdded, 'workout')} cleanly.`}
            </Text>
            {!phase.summary.undone ? (
              <TactileButton
                testID="smart-import-undo-btn"
                label="Undo This Import"
                variant="secondary"
                onPress={() => void handleUndoCommitted()}
              />
            ) : null}
            <TactileButton
              testID="smart-import-done-btn"
              label="Done"
              variant="primary"
              onPress={onBack}
            />
          </CardSurface>
        )}
      </ScrollView>

      {/* Remap Exercise Picker Sheet */}
      <EditorialSheet
        sheetId="smart-import-remap-sheet"
        visible={remapCtx !== null}
        onDismiss={() => setRemapCtx(null)}
        detents={[0.78]}
        scrollableRef={pickerScrollRef}
        title="Match Exercise"
      >
        <View style={{ gap: spacing.sm }}>
          <MotionInput
            placeholder="Search exercise library…"
            value={pickerQuery}
            onChangeText={setPickerQuery}
          />
          <ScrollView
            ref={pickerScrollRef}
            style={{ maxHeight: 360 }}
            contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.md }}
            showsVerticalScrollIndicator={false}
          >
            {pickerResults.map((ex) => (
              <Press
                key={ex.id}
                depth={press.card}
                haptics={false}
                inScrollList
                onPress={() => handleRemapExercise(ex)}
                style={[
                  styles.pickerRow,
                  {
                    minHeight: targets.primary,
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.meta.fontSize }}>
                  {ex.name}
                </Text>
                <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                  {`${formatMuscleLabel(ex.primaryMuscle)}   ${ex.equipment}`}
                </Text>
              </Press>
            ))}
          </ScrollView>
        </View>
      </EditorialSheet>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chipBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textAreaWrap: {
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  blockCard: {
    borderWidth: 1,
  },
  miniActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallPill: {
    borderWidth: 1,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniInput: {
    width: 68,
    minHeight: 36,
    borderWidth: 1,
    paddingHorizontal: 8,
    fontSize: 13,
  },
  pickerRow: {
    borderWidth: 1,
    justifyContent: 'center',
    gap: 2,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
