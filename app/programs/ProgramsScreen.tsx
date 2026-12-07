import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Animated, { Easing, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { programStudio } from '../../src/domain';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import { getLocalDateKey } from '../../src/domain/program';
import { TactileButton } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { NotesImportSheet } from '../import/NotesImportSheet';

export interface ProgramsScreenProps {
  readonly onOpenSplitSimulator: () => void;
  readonly onOpenMesocyclePlanner: () => void;
  readonly onOpenExerciseLibrary: () => void;
}

/**
 * Quiet Programs Hub (`Programs` Tab — Phase 3A/3B):
 * Keeps focus on current weekly plan & pushes into spacious dedicated studios (`Split Balance`,
 * `Training Blocks`, `Exercises & Progress`) plus instant `Import from Notes`.
 */
export function ProgramsScreen({
  onOpenSplitSimulator,
  onOpenMesocyclePlanner,
  onOpenExerciseLibrary,
}: ProgramsScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, motion, elevation } = useTheme();
  const reducedMotion = Boolean(useReducedMotion());
  const insets = useSafeAreaInsets();
  const profile = useActiveSessionStore((s) => s.profile);
  const mesocycles = useV3EnginesStore((s) => s.mesocycles);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);

  const [todayKey, setTodayKey] = useState(() => getLocalDateKey(Date.now()));
  const [notesSheetVisible, setNotesSheetVisible] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setTodayKey(getLocalDateKey(Date.now()));
    }, [])
  );
  const activeBlockProgress = useMemo(() => {
    const active = mesocycles[mesocycles.length - 1];
    return active ? programStudio.getMesocycleProgress(active, todayKey) : null;
  }, [mesocycles, todayKey]);

  const programName = profile?.program?.name ?? '5-Day Prime Hypertrophy';
  const scheduledWeekdays = profile?.program?.weekSchedule
    ? Object.values(profile.program.weekSchedule).filter(Boolean).length
    : 0;
  const daysPerWeek =
    scheduledWeekdays > 0 ? scheduledWeekdays : profile?.program?.days.length ?? 5;
  const totalExercisesCount = EXERCISE_CATALOG.length + (profile?.customExercises.length ?? 0);

  const enterAnim = (idx: number) =>
    reducedMotion
      ? undefined
      : FadeInDown.delay(idx * 45)
          .duration(motion.durationMs.normal)
          .easing(Easing.out(Easing.cubic));

  return (
    <>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.md),
          paddingHorizontal: spacing.xl,
          paddingBottom: spacing.xxl * 2,
          gap: spacing.lg,
        }}
      >
        <Animated.View entering={enterAnim(0)}>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            Programs
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              marginTop: spacing.xxs,
            }}
          >
            Your weekly routine, muscle balance, and training blocks.
          </Text>
        </Animated.View>

        {/* Active Plan Card */}
        <Animated.View
          entering={enterAnim(1)}
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.lg,
              gap: spacing.md,
            },
          ]}
        >
          <View>
            <Text
              style={{
                color: palette.accent,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              {rollingCycle ? 'ROLLING SCHEDULE ACTIVE' : 'ACTIVE WEEKLY ROUTINE'}
            </Text>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
                marginTop: spacing.xxs,
              }}
            >
              {programName}
            </Text>
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
                marginTop: spacing.xxs,
              }}
            >
              {activeBlockProgress?.week
                ? `${activeBlockProgress.week.label}  /  ${activeBlockProgress.week.targetRir} target reps left in tank`
                : `${daysPerWeek} planned workouts per cycle`}
            </Text>
          </View>

          <TactileButton
            testID="programs-open-split-btn"
            label="Open Split Balance"
            secondaryMeta="12-muscle check"
            variant="primary"
            onPress={onOpenSplitSimulator}
          />
        </Animated.View>

        {/* Calm Pushed Destinations */}
        <View style={{ gap: spacing.sm }}>
          {[
            {
              testID: 'programs-mesocycle-row',
              title: 'Training Blocks',
              subtitle: 'Plan 4–10 week cycles with scheduled recovery weeks',
              onPress: onOpenMesocyclePlanner,
            },
            {
              testID: 'programs-library-row',
              title: 'Exercises & Progress',
              subtitle: `Explore ${totalExercisesCount} lifts, estimated 1-rep maxes, and standards`,
              onPress: onOpenExerciseLibrary,
            },
            {
              testID: 'programs-notes-import-row',
              title: 'Import Workouts from Notes',
              subtitle: 'Paste plain-text training logs into your history vault',
              onPress: () => setNotesSheetVisible(true),
            },
          ].map((item) => (
            <Pressable
              key={item.testID}
              testID={item.testID}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              onPress={() => {
                haptics.keyTap();
                item.onPress();
              }}
              style={[
                styles.navRow,
                elevation.surface,
                {
                  minHeight: targets.primary * 1.3,
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderTopColor: palette.specularRim,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}
            >
              <View style={styles.navCopy}>
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansSemiBold,
                    fontSize: typeScale.rowTitle.fontSize,
                  }}
                >
                  {item.title}
                </Text>
                <Text
                  style={{
                    color: palette.inkSecondary,
                    fontFamily: fonts.sansRegular,
                    fontSize: typeScale.meta.fontSize,
                    marginTop: 2,
                  }}
                >
                  {item.subtitle}
                </Text>
              </View>
              <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
                <Path
                  d="M6 3.5L10.5 8L6 12.5"
                  stroke={palette.inkTertiary}
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <NotesImportSheet
        visible={notesSheetVisible}
        onDismiss={() => setNotesSheetVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  navCopy: {
    flex: 1,
    minWidth: 0,
  },
});
