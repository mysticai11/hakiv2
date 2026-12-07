import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dossier } from '../../src/domain';
import { formatDateShort, formatLoadWithUnit } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import {
  EditorialSurface,
  LineCurveChart,
  SlidingTrackSelector,
  TactileButton,
} from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface LiftDossierScreenProps {
  readonly exerciseId: string;
  readonly onBack: () => void;
}

/**
 * Deep Exercise Progress & Dossier (`dossier.buildLiftDossier`):
 * - Estimated 1-Rep Max curve (`1M | 3M | 6M | 1Y | All`), plateau alerts, and Rep-Max matrix.
 * - Strength Standards always labeled `"Approximate guide"` (`AGENTS.md` §6).
 * - Persistent sticky lift note saved across future workouts.
 */
export function LiftDossierScreen({ exerciseId, onBack }: LiftDossierScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const stickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const saveExerciseStickyNote = useActiveSessionStore((s) => s.saveExerciseStickyNote);
  const athleteSex = useV3EnginesStore((s) => s.athleteSex);
  const setAthleteSex = useV3EnginesStore((s) => s.setAthleteSex);

  const [range, setRange] = useState<dossier.DossierRange>('All');
  const [noteDraft, setNoteDraft] = useState(() => stickyNotes[exerciseId] ?? '');
  const [noteSaved, setNoteSaved] = useState(false);

  const dossierModel = useMemo(
    () =>
      dossier.buildLiftDossier({
        workouts: profile?.workouts ?? [],
        exerciseId,
        nowDateKey: getLocalDateKey(Date.now()),
        range,
        unit,
        weights: profile?.weights ?? [],
        sex: athleteSex,
        customExercises: profile?.customExercises ?? [],
      }),
    [profile?.workouts, profile?.weights, profile?.customExercises, exerciseId, range, unit, athleteSex]
  );

  const curvePoints = useMemo(
    () =>
      dossierModel.curve.map((pt) => ({
        label: formatDateShort(pt.dateKey),
        value: pt.e1rmKg,
        displayValue: formatLoadWithUnit(pt.e1rmKg, unit),
      })),
    [dossierModel.curve, unit]
  );

  return (
    <EditorialSurface>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingHorizontal: spacing.xl,
          paddingBottom: Math.max(insets.bottom, spacing.xxl * 2),
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Pressable
            testID="dossier-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Back to Exercises"
            onPress={() => {
              haptics.lightTick();
              onBack();
            }}
            style={[styles.backBtn, { minHeight: targets.min }]}
          >
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
              ‹ Back
            </Text>
          </Pressable>
        </View>

        <View>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            {dossierModel.name}
          </Text>
          <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize, marginTop: 2 }]}>
            {dossierModel.currentE1rmKg !== null
              ? `Est. 1-Rep Max: ${formatLoadWithUnit(dossierModel.currentE1rmKg, unit)}  /  ${dossierModel.sessionCount} sessions`
              : `${dossierModel.sessionCount} recorded sessions`}
          </Text>
        </View>

        <SlidingTrackSelector
          testID="dossier-range-track"
          selectedValue={range}
          onChange={(val) => setRange(val as dossier.DossierRange)}
          options={dossier.DOSSIER_RANGES.map((r) => ({ value: r, label: r, testID: `dossier-range-${r}` }))}
        />

        <LineCurveChart
          headline="Estimated 1-Rep Max curve"
          points={curvePoints}
          referenceValue={dossierModel.peakE1rmKg}
          referenceLabel="All-time peak"
          unitLabel={unit}
          accessibilitySummary={
            dossierModel.rangeChange
              ? `Changed ${dossierModel.rangeChange.deltaPct >= 0 ? '+' : ''}${Math.round(dossierModel.rangeChange.deltaPct)}% over ${range}`
              : 'Estimated strength trend'
          }
        />

        {/* Plateau & Momentum Note */}
        <View
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: 4,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            MOMENTUM CHECK
          </Text>
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
            {dossierModel.plateau.message}
          </Text>
        </View>

        {/* Estimated Rep-Max Matrix */}
        {dossierModel.repMaxMatrix.length > 0 ? (
          <View
            testID="dossier-repmax-card"
            style={[
              styles.card,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderRadius: radii.lg,
                padding: spacing.md,
                gap: spacing.xs,
              },
            ]}
          >
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              ESTIMATED REP-MAX TABLE
            </Text>
            {dossierModel.repMaxMatrix.map((cell) => (
              <View key={cell.reps} style={styles.matrixRow}>
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }}>
                  {`${cell.reps}RM`}
                </Text>
                <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize }]}>
                  {`Est. ${formatLoadWithUnit(cell.estimateKg, unit)}`}
                </Text>
                <Text style={[styles.tabnum, { color: cell.actualBest ? palette.sage : palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                  {cell.actualBest ? `Best: ${formatLoadWithUnit(cell.actualBest.weightKg, unit)} × ${cell.actualBest.reps}` : 'Unlogged'}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {/* Approximate Strength Standards */}
        <View
          testID="dossier-standards-card"
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            STRENGTH BENCHMARK (APPROXIMATE GUIDE)
          </Text>
          <SlidingTrackSelector
            testID="dossier-sex-track"
            selectedValue={athleteSex}
            onChange={(val) => void setAthleteSex(val as dossier.StandardsSex)}
            options={[
              { value: 'unspecified', label: 'Balanced' },
              { value: 'male', label: 'Male' },
              { value: 'female', label: 'Female' },
            ]}
          />
          {dossierModel.standards ? (
            <View style={{ gap: 4 }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: typeScale.rowTitle.fontSize }}>
                {`${dossierModel.standards.level.toUpperCase()} (${dossierModel.standards.bodyweightRatio}× body weight)`}
              </Text>
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                {dossierModel.standards.nextTargetKg && dossierModel.standards.nextLevel
                  ? `Approximate guide toward ${dossierModel.standards.nextLevel}: ${formatLoadWithUnit(dossierModel.standards.nextTargetKg, unit)}`
                  : 'Approximate guide benchmark reached'}
              </Text>
            </View>
          ) : (
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
              Approximate guide available once bodyweight weigh-ins and compound sets are logged.
            </Text>
          )}
        </View>

        {/* Persistent Lift Cue Note */}
        <View
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            LIFT SETUP CUE (PERSISTS ACROSS SESSIONS)
          </Text>
          <TextInput
            testID="dossier-note-input"
            accessibilityLabel="Persistent cue note for this exercise"
            accessibilityHint="Shown automatically during workouts"
            placeholder="Pin height, bench angle, grip width…"
            placeholderTextColor={palette.inkTertiary}
            value={noteDraft}
            onChangeText={(t) => {
              setNoteDraft(t);
              setNoteSaved(false);
            }}
            style={[
              styles.noteInput,
              {
                backgroundColor: palette.well,
                borderColor: palette.wellBorder,
                borderRadius: radii.md,
                color: palette.inkPrimary,
                fontFamily: fonts.sansRegular,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
          <TactileButton
            testID="dossier-save-note-btn"
            label={noteSaved ? 'Cue Saved' : 'Save Setup Cue'}
            variant="secondary"
            onPress={() => {
              void saveExerciseStickyNote(exerciseId, noteDraft);
              haptics.confirm();
              setNoteSaved(true);
            }}
          />
        </View>
      </ScrollView>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
  },
  matrixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  noteInput: {
    borderWidth: 1,
    minHeight: 48,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
