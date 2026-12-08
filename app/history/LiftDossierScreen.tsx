import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { dossier } from '../../src/domain';
import { formatDateShort, formatLoadWithUnit, formatSessionCount } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import {
  EditorialSurface,
  LineCurveChart,
  ScreenHeader,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  MotionInput,
  StaggerSection,
  useScrollDepth,
} from '../../src/motion';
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
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.62, baseSpotY: 0.3 });
  const bottomOverlayPadding = useBottomOverlayHeight();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const stickyNotes = useActiveSessionStore((s) => s.exerciseStickyNotes);
  const saveExerciseStickyNote = useActiveSessionStore((s) => s.saveExerciseStickyNote);
  const athleteSex = useV3EnginesStore((s) => s.athleteSex);
  const setAthleteSex = useV3EnginesStore((s) => s.setAthleteSex);

  const [range, setRange] = useState<dossier.DossierRange>('All');
  const [noteDraft, setNoteDraft] = useState(() => stickyNotes[exerciseId] ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [noteSavedFlash, setNoteSavedFlash] = useState(0);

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

  const benchmarkProgress =
    dossierModel.standards && dossierModel.currentE1rmKg !== null
      ? dossierModel.standards.nextTargetKg && dossierModel.standards.nextTargetKg > 0
        ? Math.min(1, dossierModel.currentE1rmKg / dossierModel.standards.nextTargetKg)
        : 1
      : 0;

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
          title={dossierModel.name}
          subtitle={
            dossierModel.currentE1rmKg !== null
              ? `Est. 1-Rep Max ${formatLoadWithUnit(dossierModel.currentE1rmKg, unit)}   ${formatSessionCount(dossierModel.sessionCount)}`
              : formatSessionCount(dossierModel.sessionCount)
          }
          backLabel="Back"
          backTestID="dossier-back-btn"
          onBack={onBack}
          scrollDividerStyle={scrollDepth.headerDividerStyle}
        />

        <SlidingTrackSelector
          testID="dossier-range-track"
          selectedValue={range}
          onChange={(val) => setRange(val as dossier.DossierRange)}
          options={dossier.DOSSIER_RANGES.map((r) => ({ value: r, label: r, testID: `dossier-range-${r}` }))}
        />

        <StaggerSection index={0}>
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
        </StaggerSection>

        {/* Plateau & Momentum Note */}
        <StaggerSection
          index={1}
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.bevelTop,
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
        </StaggerSection>

        {/* Estimated Rep-Max Matrix */}
        {dossierModel.repMaxMatrix.length > 0 ? (
          <StaggerSection
            index={2}
            testID="dossier-repmax-card"
            style={[
              styles.card,
              elevation.surface,
              {
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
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
          </StaggerSection>
        ) : null}

        {/* Approximate Strength Standards */}
        <StaggerSection
          index={3}
          testID="dossier-standards-card"
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.bevelTop,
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
            <View style={{ gap: spacing.xs }}>
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.displayMedium, fontSize: typeScale.rowTitle.fontSize }}>
                {`${dossierModel.standards.level.toUpperCase()} (${dossierModel.standards.bodyweightRatio}× body weight)`}
              </Text>
              <AnimatedProgressBar
                progress={benchmarkProgress}
                tone={benchmarkProgress >= 1 ? 'sage' : 'accent'}
                height={7}
              />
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
        </StaggerSection>

        {/* Persistent Lift Cue Note */}
        <StaggerSection
          index={4}
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.bevelTop,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            EXERCISE SETUP CUE (PERSISTS ACROSS SESSIONS)
          </Text>
          <MotionInput
            testID="dossier-note-input"
            accessibilityLabel="Persistent cue note for this exercise"
            accessibilityHint="Shown automatically during workouts"
            placeholder="Pin height, bench angle, grip width…"
            value={noteDraft}
            savedFlashCount={noteSavedFlash}
            onChangeText={(t) => {
              setNoteDraft(t);
              setNoteSaved(false);
            }}
          />
          <TactileButton
            testID="dossier-save-note-btn"
            label={noteSaved ? 'Cue Saved' : 'Save Setup Cue'}
            completed={noteSaved}
            variant="secondary"
            onPress={() => {
              void saveExerciseStickyNote(exerciseId, noteDraft);
              haptics.confirm();
              setNoteSaved(true);
              setNoteSavedFlash((c) => c + 1);
            }}
          />
        </StaggerSection>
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
