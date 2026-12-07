import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { scheduler } from '../../src/domain';
import { formatDateShort } from '../../src/domain/formatters';
import { EditorialSheet, TactileButton } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface CatchUpSheetProps {
  readonly visible: boolean;
  readonly missed: scheduler.MissedWorkout | null;
  readonly todayKey: string;
  readonly onDismiss: () => void;
  readonly onRunTodayStarted?: () => void;
}

/**
 * Missed-session Catch-Up resolver (`scheduler.computeCatchUpOptions`) inside `EditorialSheet`.
 */
export function CatchUpSheet({
  visible,
  missed,
  todayKey,
  onDismiss,
  onRunTodayStarted,
}: CatchUpSheetProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const profile = useActiveSessionStore((s) => s.profile);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);
  const scheduleOverrides = useV3EnginesStore((s) => s.scheduleOverrides);
  const applyCatchUpOption = useV3EnginesStore((s) => s.applyCatchUpOption);

  const options = useMemo(() => {
    if (!missed || !profile?.program) return [];
    const source: scheduler.ScheduleSource = rollingCycle
      ? { kind: 'rolling', cycle: rollingCycle, days: profile.program.days }
      : { kind: 'weekly', program: profile.program };
    return scheduler.computeCatchUpOptions({
      missed,
      source,
      overrides: scheduleOverrides,
      todayKey,
      customExercises: profile.customExercises,
    });
  }, [missed, profile?.program, profile?.customExercises, rollingCycle, scheduleOverrides, todayKey]);

  const handleChoose = async (opt: scheduler.CatchUpOption) => {
    await applyCatchUpOption(opt);
    haptics.confirm();
    onDismiss();
    if ((opt.action === 'run_today' || opt.action === 'shift_forward') && missed && profile?.program) {
      const targetDay = profile.program.days.find((d) => d.id === missed.dayId);
      if (targetDay) {
        await startProgramDaySession(targetDay, todayKey, Date.now(), false);
        onRunTodayStarted?.();
      }
    }
  };

  return (
    <EditorialSheet
      sheetId="catch-up-sheet"
      visible={visible && missed !== null}
      onDismiss={onDismiss}
      detents={['auto', 0.65]}
      testID="catch-up-sheet"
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
            Adjust missed workout
          </Text>
          {missed ? (
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
                marginTop: 2,
              }}
            >
              {`${missed.dayTitle} planned for ${formatDateShort(missed.dateKey)}`}
            </Text>
          ) : null}
        </View>

        <View style={{ gap: spacing.sm }}>
          {options.map((opt) => (
            <View
              key={opt.action}
              style={[
                styles.optionCard,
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
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.rowTitle.fontSize,
                }}
              >
                {opt.label}
              </Text>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.meta.fontSize,
                }}
              >
                {opt.description}
              </Text>
              <TactileButton
                testID={`catchup-${opt.action}-btn`}
                label={opt.label}
                variant={opt.action === 'run_today' ? 'primary' : 'secondary'}
                onPress={() => void handleChoose(opt)}
              />
            </View>
          ))}
        </View>
      </View>
    </EditorialSheet>
  );
}

const styles = StyleSheet.create({
  optionCard: {
    borderWidth: 1,
  },
});
