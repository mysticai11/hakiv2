import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { freshGenerator } from '../../src/domain';
import type { EquipmentProfileId } from '../../src/domain/core/types';
import { formatLoadWithUnit, formatMuscleLabel } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { EditorialSheet, SlidingTrackSelector, TactileButton } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface TrainFreshSheetProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
  readonly onStarted: () => void;
}

/**
 * Generates an on-demand fresh workout matching recovery state, weekly volume gaps,
 * equipment profile, and duration (`freshGenerator`).
 */
export function TrainFreshSheet({
  visible,
  onDismiss,
  onStarted,
}: TrainFreshSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const unit = usePreferencesStore((s) => s.unit);
  const preset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const availablePlatesKg = usePreferencesStore((s) => s.availablePlatesKg);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);

  const [equipmentProfile, setEquipmentProfile] = useState<EquipmentProfileId>('full_gym');
  const [durationStr, setDurationStr] = useState<'30' | '45' | '60'>('45');
  const [launching, setLaunching] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  useEffect(() => {
    if (!visible) setConfirmReplace(false);
  }, [visible]);

  const generated = useMemo(() => {
    const workouts = profile?.workouts ?? [];
    const bwKg = profile?.weights[0]?.weightKg ?? null;
    return freshGenerator.generateFreshSession({
      workouts,
      nowMs: Date.now(),
      profile: equipmentProfile,
      durationMinutes: Number.parseInt(durationStr, 10),
      preset,
      customExercises: profile?.customExercises ?? [],
      availablePlatesKg,
      bodyweightKg: bwKg,
      excludedMuscles,
    });
  }, [profile?.workouts, profile?.weights, profile?.customExercises, equipmentProfile, durationStr, preset, availablePlatesKg, excludedMuscles]);

  const handleLaunch = async () => {
    if (launching || generated.exercises.length === 0) return;
    if (activeSession && !confirmReplace) {
      haptics.lightTick();
      setConfirmReplace(true);
      return;
    }
    setLaunching(true);
    try {
      const programDay = freshGenerator.freshSessionToProgramDay(generated);
      await startProgramDaySession(programDay, getLocalDateKey(Date.now()), Date.now(), true);
      haptics.confirm();
      setConfirmReplace(false);
      onDismiss();
      onStarted();
    } finally {
      setLaunching(false);
    }
  };

  return (
    <EditorialSheet
      sheetId="train-fresh-sheet"
      visible={visible}
      onDismiss={onDismiss}
      detents={['auto', 0.82]}
      testID="train-fresh-sheet"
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
            Quick Fresh Workout
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            Built around recovered muscle groups and your current equipment.
          </Text>
        </View>

        <View style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            EQUIPMENT AVAILABLE
          </Text>
          <SlidingTrackSelector
            testID="fresh-equipment-track"
            selectedValue={equipmentProfile}
            onChange={(val) => setEquipmentProfile(val as EquipmentProfileId)}
            options={[
              { value: 'full_gym', label: 'Full Gym' },
              { value: 'dumbbells_only', label: 'Dumbbells' },
              { value: 'hotel_bodyweight', label: 'Bodyweight' },
            ]}
          />
        </View>

        <View style={{ gap: spacing.xs }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            TARGET SESSION LENGTH
          </Text>
          <SlidingTrackSelector
            testID="fresh-duration-track"
            selectedValue={durationStr}
            onChange={(val) => setDurationStr(val as '30' | '45' | '60')}
            options={[
              { value: '30', label: '30 min' },
              { value: '45', label: '45 min' },
              { value: '60', label: '60 min' },
            ]}
          />
        </View>

        <View
          style={[
            styles.previewBox,
            elevation.surface,
            {
              backgroundColor: palette.well,
              borderColor: palette.wellBorder,
              borderRadius: radii.md,
              padding: spacing.md,
              gap: spacing.xs,
            },
          ]}
        >
          <Text
            style={[
              styles.tabnum,
              {
                color: palette.accent,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              },
            ]}
          >
            {`${generated.exercises.length} exercises   ~${generated.estimatedMinutes} min   ${generated.freshMuscles
              .slice(0, 3)
              .map((m) => formatMuscleLabel(m.muscle))
              .join(', ')}`}
          </Text>

          {generated.exercises.map((ex, idx) => (
            <View
              key={ex.exerciseId}
              style={[
                styles.liftRow,
                {
                  borderTopColor: palette.hairline,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  paddingTop: idx > 0 ? spacing.xs : 0,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansMedium,
                    fontSize: typeScale.body.fontSize,
                  }}
                >
                  {ex.name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: palette.inkTertiary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                  }}
                >
                  {ex.reason}
                </Text>
              </View>
              <Text
                style={[
                  styles.tabnum,
                  {
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoMedium,
                    fontSize: typeScale.monoMeta.fontSize,
                  },
                ]}
              >
                {ex.startingKg
                  ? `${ex.sets}×${ex.repMin}–${ex.repMax} @ ${formatLoadWithUnit(ex.startingKg, unit)}`
                  : `${ex.sets}×${ex.repMin}–${ex.repMax}`}
              </Text>
            </View>
          ))}
        </View>

        {confirmReplace && activeSession ? (
          <Text
            testID="fresh-replace-warning"
            style={{
              color: palette.danger,
              fontFamily: fonts.sansMedium,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            {`Active "${activeSession.name}" is in progress. Tap again to replace it.`}
          </Text>
        ) : null}

        <TactileButton
          testID="fresh-start-btn"
          label={
            launching
              ? 'Starting…'
              : confirmReplace && activeSession
                ? 'Confirm Replace & Start Fresh'
                : 'Start Fresh Workout'
          }
          secondaryMeta={`~${generated.estimatedMinutes} min`}
          variant="primary"
          disabled={launching || generated.exercises.length === 0}
          onPress={() => void handleLaunch()}
        />
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  previewBox: {
    borderWidth: 1,
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
