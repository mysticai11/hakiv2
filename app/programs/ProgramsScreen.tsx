import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import { programStudio } from '../../src/domain';
import { EXERCISE_CATALOG, getExerciseById } from '../../src/domain/exercises/catalog';
import { plural } from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import {
  computePhilosophySplitCoverage,
  estimateProgramDayDurationMinutes,
} from '../../src/domain/splitBalancer';
import type { ProgramDay, TrainingProgram } from '../../src/domain/types';
import {
  CardSurface,
  EditorialSheet,
  ScreenHeader,
  TactileButton,
  useBottomOverlayHeight,
  useToast,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  Press,
  haptic,
  press,
  useScrollDepth,
} from '../../src/motion';
import { subscribeTabScrollToTop } from '../../src/navigation/tabScrollEvents';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';
import { PreWorkoutPreviewSheet } from '../workout/PreWorkoutPreviewSheet';
import { SplitBalanceDiffSheet } from './SplitBalanceDiffSheet';

export interface ProgramsScreenProps {
  readonly onOpenSplitSimulator: () => void;
  readonly onOpenMesocyclePlanner: () => void;
  readonly onOpenExerciseLibrary: () => void;
  readonly onOpenSmartImport?: () => void;
  readonly onStartWorkout?: () => void;
}

/**
 * `TrainingProgram.weekSchedule` is keyed by JS weekday number as a string
 * ('1'..'6' for Mon..Sat, '0' for Sun) — see `WEEKDAY_LABELS` in `src/domain/program`.
 */
type WeekScheduleKey = string;

const WEEKDAY_ORDER: readonly { readonly key: WeekScheduleKey; readonly short: string }[] = [
  { key: '1', short: 'M' },
  { key: '2', short: 'T' },
  { key: '3', short: 'W' },
  { key: '4', short: 'T' },
  { key: '5', short: 'F' },
  { key: '6', short: 'S' },
  { key: '0', short: 'S' },
];

function compactDayChipLabel(title: string): string {
  const firstWord = title.trim().split(/\s+/)[0] ?? title.trim();
  return firstWord.length > 6 ? firstWord.slice(0, 6) : firstWord;
}

/**
 * Programs Hub (`Programs` Tab):
 * - 4-level machined `CardSurface` hierarchy with zero right-edge bleed at 320dp.
 * - Full-width eyebrow + `Newsreader` split title above contained `[Import]` + `[Change Split]` controls.
 * - Readable M–S weekday schedule strip with accurate training/recovery day counts.
 * - Philosophy-synced Split Balance score card with 1-tap `Auto-Balance` diff sheet & Undo.
 * - Routine workout cards whose Start CTA always opens `PreWorkoutPreviewSheet` first.
 */
export function ProgramsScreen({
  onOpenSplitSimulator,
  onOpenMesocyclePlanner,
  onOpenExerciseLibrary,
  onOpenSmartImport,
  onStartWorkout,
}: ProgramsScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();
  const toast = useToast();
  const bottomOverlayPadding = useBottomOverlayHeight({ hasTabBar: true });
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollDepth = useScrollDepth({ baseSpotX: 0.28, baseSpotY: 0.28 });

  useEffect(() => {
    return subscribeTabScrollToTop('Programs', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);

  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const mesocycles = useV3EnginesStore((s) => s.mesocycles);
  const rollingCycle = useV3EnginesStore((s) => s.rollingCycle);

  const [todayKey, setTodayKey] = useState(() => getLocalDateKey(Date.now()));
  const [balanceSheetOpen, setBalanceSheetOpen] = useState(false);
  const [previewDay, setPreviewDay] = useState<ProgramDay | null>(null);
  const [pendingStartDay, setPendingStartDay] = useState<ProgramDay | null>(null);

  useFocusEffect(
    useCallback(() => {
      setTodayKey(getLocalDateKey(Date.now()));
    }, [])
  );

  const program = profile?.program ?? null;
  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  const activeBlockProgress = useMemo(() => {
    const active = mesocycles[mesocycles.length - 1];
    return active ? programStudio.getMesocycleProgress(active, todayKey) : null;
  }, [mesocycles, todayKey]);

  const splitCoverage = useMemo(() => {
    if (!program) return null;
    return computePhilosophySplitCoverage({
      program,
      workouts,
      volumeLandmarkPreset,
      customExercises,
    });
  }, [program, workouts, volumeLandmarkPreset, customExercises]);
  const splitCoveragePct = splitCoverage
    ? Math.round((splitCoverage.score / Math.max(1, splitCoverage.totalGroups)) * 100)
    : 0;

  const programName = program?.name ?? '5-Day Prime Hypertrophy';
  const trainingDaysCount = useMemo(() => {
    if (!program?.weekSchedule) return program?.days.length ?? 5;
    const active = WEEKDAY_ORDER.filter((d) => {
      const slot = program.weekSchedule[d.key];
      return Boolean(slot && !slot.rest && slot.dayId);
    }).length;
    return active > 0 ? active : program.days.length;
  }, [program]);
  const recoveryDaysCount = Math.max(0, 7 - trainingDaysCount);
  const totalExercisesCount = EXERCISE_CATALOG.length + customExercises.length;

  const handleRequestStartDay = (day: ProgramDay) => {
    haptic.light();
    if (activeSession) {
      setPendingStartDay(day);
      return;
    }
    setPreviewDay(day);
  };

  const handleApproveBalancedProgram = async (
    updatedProgram: TrainingProgram,
    styleLabel: string
  ) => {
    const previousProgram = program;
    await updateProgram(updatedProgram);
    toast.showToast({
      message: `Split balanced for ${styleLabel}.`,
      tone: 'success',
      actionLabel: previousProgram ? 'Undo' : undefined,
      onAction: previousProgram
        ? () => {
            void updateProgram(previousProgram);
          }
        : undefined,
    });
  };

  return (
    <>
      <ScrollView
        ref={scrollRef}
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.lg,
        }}
      >
        <ScreenHeader
          title="Programs"
          subtitle="Weekly schedule, muscle balance, and training blocks."
          scrollDividerStyle={scrollDepth.headerDividerStyle}
        />

        {/* Active Plan Card (L1 Machined Surface, Zero Right-Edge Bleed) */}
        <CardSurface
          elevationLevel="surface"
          radius={radii.lg}
          padding={spacing.lg}
          style={{ gap: spacing.md }}
        >
          <View style={{ gap: spacing.xxs }}>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
                letterSpacing: 0.7,
              }}
            >
              {rollingCycle ? 'ROLLING SCHEDULE ACTIVE' : 'ACTIVE WEEKLY ROUTINE'}
            </Text>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.sheetTitle.fontSize,
                lineHeight: typeScale.sheetTitle.lineHeight,
              }}
            >
              {programName}
            </Text>
            <Text
              style={{
                color: palette.inkSecondary,
                fontFamily: fonts.sansRegular,
                fontSize: typeScale.meta.fontSize,
              }}
            >
              {activeBlockProgress?.week
                ? `${activeBlockProgress.week.label}   ${activeBlockProgress.week.targetRir} target reps left in tank`
                : `${plural(trainingDaysCount, 'training day')}   ${plural(recoveryDaysCount, 'recovery day')}`}
            </Text>
          </View>

          {/* Contained Action Row (Import + Change Split) */}
          <View style={[styles.twoUp, { gap: spacing.sm }]}>
            {onOpenSmartImport ? (
              <TactileButton
                testID="programs-smart-import-btn"
                label="Import"
                variant="secondary"
                style={styles.flexCol}
                onPress={onOpenSmartImport}
              />
            ) : null}
            <TactileButton
              testID="programs-open-split-btn"
              label="Change Split"
              variant="secondary"
              style={styles.flexCol}
              onPress={onOpenSplitSimulator}
            />
          </View>

          {/* Readable M–S Weekday Schedule Chips inside L0 Recessed Tray */}
          {program ? (
            <View
              style={[
                styles.weekTray,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.md,
                  padding: spacing.xs,
                  gap: 4,
                },
              ]}
            >
              {WEEKDAY_ORDER.map(({ key, short }) => {
                const slot = program.weekSchedule[key];
                const matchedDay =
                  slot && !slot.rest && slot.dayId
                    ? program.days.find((d) => d.id === slot.dayId) ?? null
                    : null;
                return (
                  <View
                    key={key}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: matchedDay ? palette.surfaceElevated : 'transparent',
                        borderColor: matchedDay ? palette.hairlineStrong : 'transparent',
                        borderRadius: radii.sm,
                        paddingVertical: 7,
                        paddingHorizontal: 2,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: matchedDay ? palette.inkPrimary : palette.inkTertiary,
                        fontFamily: fonts.monoBold,
                        fontSize: 10.5,
                      }}
                    >
                      {short}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        color: matchedDay ? palette.inkSecondary : palette.inkTertiary,
                        fontFamily: matchedDay ? fonts.sansMedium : fonts.sansRegular,
                        fontSize: 9.5,
                        marginTop: 2,
                      }}
                    >
                      {matchedDay ? compactDayChipLabel(matchedDay.title) : 'Rest'}
                    </Text>
                    <View
                      style={[
                        styles.dayDot,
                        {
                          backgroundColor: matchedDay ? palette.sage : palette.hairline,
                        },
                      ]}
                    />
                  </View>
                );
              })}
            </View>
          ) : null}

          {/* Philosophy-Synced Split Balance Gauge */}
          {splitCoverage && program ? (
            <View
              style={[
                styles.balanceBox,
                {
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.md,
                  padding: spacing.md,
                  gap: spacing.xs,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={{
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`SPLIT BALANCE   ${splitCoverage.philosophy.shortLabel.toUpperCase()}`}
                  </Text>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                        marginTop: 2,
                      },
                    ]}
                  >
                    {`${splitCoveragePct}% Muscle Coverage`}
                  </Text>
                </View>
                <Press
                  testID="programs-auto-balance-btn"
                  depth={press.button}
                  haptics={false}
                  inScrollList
                  accessibilityRole="button"
                  accessibilityLabel="Auto-balance weekly split"
                  onPress={() => {
                    haptic.light();
                    setBalanceSheetOpen(true);
                  }}
                  style={[
                    styles.balanceBtn,
                    {
                      minHeight: targets.min,
                      backgroundColor: palette.ctaFill,
                      borderColor: palette.accentBorder,
                      borderRadius: radii.pill,
                      paddingHorizontal: spacing.md,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: palette.ctaInk,
                      fontFamily: fonts.sansSemiBold,
                      fontSize: typeScale.meta.fontSize,
                    }}
                  >
                    Auto-Balance
                  </Text>
                </Press>
              </View>
              <AnimatedProgressBar
                progress={Math.max(0, Math.min(1, splitCoveragePct / 100))}
                tone="sage"
                height={5}
              />
            </View>
          ) : null}

          {activeBlockProgress ? (
            <View style={{ gap: 4 }}>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                TRAINING BLOCK PROGRESS
              </Text>
              <AnimatedProgressBar
                progress={Math.max(0, Math.min(1, activeBlockProgress.percent / 100))}
                tone="sage"
                height={5}
              />
            </View>
          ) : null}
        </CardSurface>

        {/* Routine Days — Start always opens Pre-Workout Preview */}
        {program && program.days.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
                letterSpacing: 0.7,
              }}
            >
              ROUTINE WORKOUTS
            </Text>
            {program.days.map((day) => {
              const estMin = estimateProgramDayDurationMinutes(day.lifts);
              const totalSets = day.lifts.reduce((sum, l) => sum + l.sets, 0);
              const topNames = day.lifts
                .slice(0, 3)
                .map((l) => getExerciseById(l.exerciseId, customExercises)?.name ?? l.exerciseId)
                .join(', ');
              return (
                <CardSurface
                  key={day.id}
                  testID={`program-day-card-${day.id}`}
                  elevationLevel="surface"
                  radius={radii.lg}
                  padding={spacing.md}
                  style={[styles.dayRowCard, { gap: spacing.sm }]}
                >
                  <View style={styles.navCopy}>
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                      }}
                    >
                      {day.title}
                    </Text>
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: palette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                          marginTop: 2,
                        },
                      ]}
                    >
                      {`${plural(day.lifts.length, 'exercise')}   ${plural(totalSets, 'set')}   ~${estMin}\u00A0min`}
                    </Text>
                    {topNames ? (
                      <Text
                        numberOfLines={1}
                        style={{
                          color: palette.inkSecondary,
                          fontFamily: fonts.sansRegular,
                          fontSize: typeScale.meta.fontSize,
                          marginTop: 3,
                        }}
                      >
                        {topNames}
                      </Text>
                    ) : null}
                  </View>
                  <Press
                    testID={`program-start-day-${day.id}`}
                    depth={press.button}
                    haptics={false}
                    inScrollList
                    accessibilityRole="button"
                    accessibilityLabel={`Preview and start ${day.title}`}
                    onPress={() => handleRequestStartDay(day)}
                    style={[
                      styles.dayStartBtn,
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
                      Start
                    </Text>
                  </Press>
                </CardSurface>
              );
            })}
          </View>
        ) : null}

        {/* Calm Pushed Destinations */}
        <View style={{ gap: spacing.sm }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
              letterSpacing: 0.7,
            }}
          >
            PLANNING &amp; LIBRARY
          </Text>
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
              subtitle: `Explore ${totalExercisesCount} exercises, estimated 1-rep maxes, and standards`,
              onPress: onOpenExerciseLibrary,
            },
            ...(onOpenSmartImport
              ? [
                  {
                    testID: 'programs-notes-import-row',
                    title: 'Smart Text & CSV Import',
                    subtitle: 'Paste notes, upload Strong or Hevy CSV, or log forgotten workouts',
                    onPress: onOpenSmartImport,
                  },
                ]
              : []),
          ].map((item) => (
            <CardSurface
              key={item.testID}
              testID={item.testID}
              interactive
              inScrollList
              elevationLevel="surface"
              radius={radii.lg}
              padding={spacing.md}
              accessibilityLabel={item.title}
              onPress={() => {
                haptics.keyTap();
                item.onPress();
              }}
              style={[
                styles.navRow,
                {
                  minHeight: targets.primary * 1.25,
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
            </CardSurface>
          ))}
        </View>
      </ScrollView>

      {/* Replace Active Workout Confirmation */}
      <EditorialSheet
        sheetId="programs-replace-active-sheet"
        visible={pendingStartDay !== null}
        onDismiss={() => setPendingStartDay(null)}
        detents={['auto', 0.45]}
        title="Replace active workout?"
        subtitle={
          activeSession && pendingStartDay
            ? `You currently have "${activeSession.name}" in progress. Previewing "${pendingStartDay.title}" lets you start fresh.`
            : undefined
        }
      >
        <View style={{ gap: spacing.sm }}>
          <TactileButton
            label={pendingStartDay ? `Preview ${pendingStartDay.title}` : 'Preview Workout'}
            variant="primary"
            onPress={() => {
              const target = pendingStartDay;
              setPendingStartDay(null);
              if (target) setPreviewDay(target);
            }}
          />
          <TactileButton
            label="Resume Current Session"
            variant="secondary"
            onPress={() => {
              setPendingStartDay(null);
              onStartWorkout?.();
            }}
          />
        </View>
      </EditorialSheet>

      {/* Always-First Pre-Workout Preview */}
      <PreWorkoutPreviewSheet
        visible={previewDay !== null}
        onDismiss={() => setPreviewDay(null)}
        day={previewDay}
        dateKey={todayKey}
        onBeganWorkout={() => {
          setPreviewDay(null);
          onStartWorkout?.();
        }}
      />

      {/* Philosophy-Aware Split Auto-Balance Diff Sheet */}
      {program ? (
        <SplitBalanceDiffSheet
          visible={balanceSheetOpen}
          onDismiss={() => setBalanceSheetOpen(false)}
          program={program}
          onApprove={handleApproveBalancedProgram}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  twoUp: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flexCol: {
    flex: 1,
    minWidth: 0,
  },
  weekTray: {
    flexDirection: 'row',
    borderWidth: 1,
  },
  dayChip: {
    flex: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 99,
    marginTop: 4,
  },
  balanceBox: {
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  balanceBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayStartBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navCopy: {
    flex: 1,
    minWidth: 0,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
