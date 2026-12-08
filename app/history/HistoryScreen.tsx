import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import Svg, { Path } from 'react-native-svg';
import { loadModes } from '../../src/domain';
import {
  buildExerciseSummaryIndex,
  computePeriodAnalytics,
  computePeriodConsistencyAndDailyBars,
  getDaysInCalendarMonth,
  getIsoWeekStartKey,
  getWorkingSetsCount,
  hasCompletedWorkingSets,
  isWorkingSet,
} from '../../src/domain/analytics';
import { CANONICAL_MUSCLE_ORDER, getExerciseById } from '../../src/domain/exercises/catalog';
import { computeAnatomy14Recovery, deriveEffectiveWeeklyTargets } from '../../src/domain/fatigue';
import {
  formatDateShort,
  formatDuration,
  formatLoadWithUnit,
  formatMonthYear,
  formatMuscleLabel,
  formatSessionCount,
  formatSetCount,
  formatTonnage,
  kgToUnit,
  plural,
} from '../../src/domain/formatters';
import { buildWeeklyRecapModel, type WeeklyRecapModel } from '../../src/domain/posters';
import { deriveProgramTargets, getLocalDateKey } from '../../src/domain/program';
import { selectSessionVolumeTrend } from '../../src/domain/selectors/history';
import type { WorkoutRecord } from '../../src/domain/types';
import {
  BACK_ANATOMY_REGIONS,
  FRONT_ANATOMY_REGIONS,
  type AnatomySide,
} from '../../src/graphics/anatomy/anatomyVectors';
import {
  ChevronIcon,
  LineCurveChart,
  ScreenHeader,
  SculptedAnatomyStage,
  SettingsIcon,
  SlidingTrackSelector,
  TactileButton,
  useBottomOverlayHeight,
} from '../../src/kit';
import {
  AnimatedProgressBar,
  DirectionPanel,
  MotionInput,
  Press,
  SkeletonCard,
  haptic,
  press,
  useScrollDepth,
} from '../../src/motion';
import { subscribeTabScrollToTop } from '../../src/navigation/tabScrollEvents';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export type HistoryViewMode = 'timeline' | 'calendar' | 'stats' | 'prs';

export interface HistoryPosterLaunch {
  readonly scope: 'day' | 'week' | 'month';
  readonly workoutId?: string;
  readonly anchorDateKey?: string;
  readonly monthKey?: string;
}

export interface HistoryScreenProps {
  readonly onOpenWorkoutDetail: (workoutId: string) => void;
  readonly onOpenBodyTrend: () => void;
  readonly onOpenIronPassport: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenPosterStudio?: (params: HistoryPosterLaunch) => void;
  readonly onOpenLiftDossier?: (exerciseId: string) => void;
  readonly onOpenTrain?: () => void;
}

type TimelineBlock =
  | { readonly kind: 'week_capstone'; readonly key: string; readonly weekStartKey: string; readonly recap: WeeklyRecapModel }
  | { readonly kind: 'workout'; readonly key: string; readonly workout: WorkoutRecord; readonly tonnageKg: number };

function shiftMonthPrefix(monthPrefix: string, deltaMonths: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthPrefix);
  const year = m ? Number(m[1]) : 2026;
  const month = m ? Number(m[2]) - 1 : 0;
  const dt = new Date(Date.UTC(year, month + deltaMonths, 1, 12, 0, 0));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getMondayStartOffset(monthPrefix: string): number {
  const m = /^(\d{4})-(\d{2})$/.exec(monthPrefix);
  if (!m) return 0;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1, 12, 0, 0));
  const dow = dt.getUTCDay();
  return dow === 0 ? 6 : dow - 1;
}

/**
 * Rich History Logbook (`AGENTS.md` §6):
 * - Gliding `Timeline | Calendar | Stats | PRs` modes inside the shared clean-slate theme.
 * - `Timeline`: search filter + ISO Week Summary Capstone cards (`Share Week`) grouping
 *   full-visibility Day Session cards (exercises, top set, PRs, `Share Day`).
 * - `Calendar`: interactive month matrix with workout indicators and daily session filter.
 * - `Stats`: `7D | 30D | 90D` trend line + Front/Back Muscle Balance Heat Map vs targets.
 * - `PRs`: ranked Estimated 1-Rep Max leaderboard & personal-record log.
 */
export function HistoryScreen({
  onOpenWorkoutDetail,
  onOpenBodyTrend,
  onOpenIronPassport,
  onOpenSettings,
  onOpenPosterStudio,
  onOpenLiftDossier,
  onOpenTrain,
}: HistoryScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const scrollDepth = useScrollDepth({ baseSpotX: 0.72, baseSpotY: 0.3 });
  const unit = usePreferencesStore((s) => s.unit);
  const volumeLandmarkPreset = usePreferencesStore((s) => s.volumeLandmarkPreset);
  const profile = useActiveSessionStore((s) => s.profile);
  const storeStatus = useActiveSessionStore((s) => s.status);
  const excludedMuscles = useV3EnginesStore((s) => s.excludedMuscles);
  const bottomOverlayPadding = useBottomOverlayHeight({ hasTabBar: true });
  const flashListRef = useRef<React.ComponentRef<typeof FlashList<TimelineBlock>>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    return subscribeTabScrollToTop('History', () => {
      flashListRef.current?.scrollToOffset({ offset: 0, animated: true });
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
  }, []);

  const todayKey = getLocalDateKey(Date.now());
  const workouts = useMemo(
    () =>
      [...(profile?.workouts ?? [])].sort(
        (a, b) =>
          b.dateKey.localeCompare(a.dateKey) || (b.startTime ?? '').localeCompare(a.startTime ?? '')
      ),
    [profile?.workouts]
  );

  const latestAnchorKey = workouts[0]?.dateKey ?? todayKey;

  const [mode, setMode] = useState<HistoryViewMode>('timeline');
  const [modeDirection, setModeDirection] = useState<1 | -1>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => latestAnchorKey.slice(0, 7));
  const [calendarDirection, setCalendarDirection] = useState<1 | -1>(1);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [statsWindowStr, setStatsWindowStr] = useState<'7' | '30' | '90'>('30');
  const [statsAnatomySide, setStatsAnatomySide] = useState<AnatomySide>('front');
  const [selectedMuscleRegionId, setSelectedMuscleRegionId] = useState('pectorals');

  const handleModeChange = (nextMode: HistoryViewMode) => {
    const order: readonly HistoryViewMode[] = ['timeline', 'calendar', 'stats', 'prs'];
    const prevIdx = order.indexOf(mode);
    const nextIdx = order.indexOf(nextMode);
    React.startTransition(() => {
      setModeDirection(nextIdx >= prevIdx ? 1 : -1);
      setMode(nextMode);
    });
  };

  const loadCtx = useMemo(
    () => ({
      customExercises: profile?.customExercises ?? [],
      weights: profile?.weights ?? [],
    }),
    [profile?.customExercises, profile?.weights]
  );

  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return workouts;
    return workouts.filter((w) => {
      if (w.name.toLowerCase().includes(q) || w.dateKey.includes(q)) return true;
      return w.exercises.some((ex) => ex.name.toLowerCase().includes(q));
    });
  }, [workouts, searchQuery]);

  const timelineBlocks: readonly TimelineBlock[] = useMemo(() => {
    const blocks: TimelineBlock[] = [];
    let currentWeekKey: string | null = null;
    for (const w of filteredWorkouts) {
      const wk = getIsoWeekStartKey(w.dateKey);
      if (wk !== currentWeekKey) {
        currentWeekKey = wk;
        blocks.push({
          kind: 'week_capstone',
          key: `week-${wk}`,
          weekStartKey: wk,
          recap: buildWeeklyRecapModel({
            workouts,
            anchorDateKey: wk,
            unit,
            customExercises: profile?.customExercises ?? [],
          }),
        });
      }
      blocks.push({
        kind: 'workout',
        key: w.id,
        workout: w,
        tonnageKg: loadModes.getWorkoutTonnageWithModes(w, {
          ...loadCtx,
          dateKey: w.dateKey,
        }),
      });
    }
    return blocks;
  }, [filteredWorkouts, workouts, unit, profile?.customExercises, loadCtx]);

  const statsWindowDays = Number.parseInt(statsWindowStr, 10) as 7 | 30 | 90;
  const periodStats = useMemo(
    () =>
      computePeriodAnalytics(
        workouts,
        statsWindowDays,
        todayKey,
        profile?.customExercises ?? []
      ),
    [workouts, statsWindowDays, todayKey, profile?.customExercises]
  );

  const weeklyPlannedDays = useMemo(() => {
    if (!profile?.program?.weekSchedule) return 4;
    const count = Object.values(profile.program.weekSchedule).filter(
      (slot) => slot && !slot.rest && Boolean(slot.dayId)
    ).length;
    return Math.max(1, count);
  }, [profile?.program?.weekSchedule]);

  const consistencyReport = useMemo(
    () =>
      computePeriodConsistencyAndDailyBars(
        workouts,
        statsWindowDays,
        todayKey,
        weeklyPlannedDays
      ),
    [workouts, statsWindowDays, todayKey, weeklyPlannedDays]
  );

  const maxDailyBarSets = useMemo(
    () => Math.max(1, ...consistencyReport.dailyBars.map((b) => b.workingSets)),
    [consistencyReport.dailyBars]
  );

  const volumeTrendPoints = useMemo(() => {
    const pts = selectSessionVolumeTrend(workouts, statsWindowDays, todayKey);
    return pts.map((p) => ({
      label: formatDateShort(p.dateKey),
      value: Math.round(p.value),
      displayValue: formatTonnage(p.value, unit).compact,
    }));
  }, [workouts, statsWindowDays, todayKey, unit]);

  const effectiveWeeklyTargets = useMemo(() => {
    const planned =
      deriveProgramTargets(profile?.program ?? null, profile?.customExercises ?? []) ??
      profile?.muscleTargets ??
      {};
    return deriveEffectiveWeeklyTargets({
      plannedWeeklySets: planned,
      preset: volumeLandmarkPreset,
      excludedMuscles,
    });
  }, [profile?.program, profile?.customExercises, profile?.muscleTargets, volumeLandmarkPreset, excludedMuscles]);

  const activeRegionSpec = useMemo(() => {
    const list = statsAnatomySide === 'front' ? FRONT_ANATOMY_REGIONS : BACK_ANATOMY_REGIONS;
    return list.find((r) => r.id === selectedMuscleRegionId) ?? list[0]!;
  }, [statsAnatomySide, selectedMuscleRegionId]);

  const recoveryByRegion = useMemo(
    () =>
      computeAnatomy14Recovery({
        workouts,
        nowMs: Date.now(),
        customExercises: profile?.customExercises ?? [],
      }),
    [workouts, profile?.customExercises]
  );

  const bestLifts = useMemo(() => {
    const custom = profile?.customExercises ?? [];
    const index = buildExerciseSummaryIndex(workouts, custom);
    return Array.from(index.values())
      .filter((entry) => entry.bestE1rmKg !== null && entry.bestE1rmKg > 0)
      .sort((a, b) => (b.bestE1rmKg ?? 0) - (a.bestE1rmKg ?? 0))
      .map((entry) => {
        const cat = getExerciseById(entry.exerciseKey, custom);
        return {
          ...entry,
          name: cat?.name ?? entry.exerciseKey.replace(/_/g, ' '),
        };
      });
  }, [workouts, profile?.customExercises]);

  const prRows = useMemo(() => {
    const items: { id: string; dateKey: string; exerciseId: string; exerciseName: string; weightKg: number | null; reps: number }[] = [];
    for (const w of workouts) {
      for (const ex of w.exercises) {
        for (const s of ex.sets) {
          if (isWorkingSet(s) && s.isPR) {
            items.push({
              id: `${w.id}-${ex.id}-${s.id}`,
              dateKey: w.dateKey,
              exerciseId: ex.exerciseId,
              exerciseName: ex.name,
              weightKg: s.weightKg,
              reps: s.reps,
            });
          }
        }
      }
    }
    return items.slice(0, 20);
  }, [workouts]);

  const workoutsByDate = useMemo(() => {
    const map = new Map<string, WorkoutRecord[]>();
    for (const w of workouts) {
      if (!hasCompletedWorkingSets(w) && w.exercises.length === 0) continue;
      const list = map.get(w.dateKey) ?? [];
      list.push(w);
      map.set(w.dateKey, list);
    }
    return map;
  }, [workouts]);

  const commonHeader = (
    <View style={{ gap: spacing.md, marginBottom: spacing.md }}>
      <ScreenHeader
        title="History"
        subtitle="Sessions, weekly recaps, muscle balance, and records."
        scrollDividerStyle={scrollDepth.headerDividerStyle}
        rightActions={
          <View style={[styles.headerActions, { gap: spacing.xs }]}>
            {onOpenPosterStudio ? (
              <Press
                testID="history-share-month-btn"
                haptics={false}
                accessibilityRole="button"
                accessibilityLabel="Share monthly recap poster"
                onPress={() => {
                  haptic.light();
                  onOpenPosterStudio({ scope: 'month', monthKey: calendarMonth });
                }}
                style={[
                  styles.monthBtn,
                  {
                    minHeight: targets.min,
                    borderRadius: radii.pill,
                    backgroundColor: palette.surface,
                    borderColor: palette.hairlineStrong,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                  Recap
                </Text>
              </Press>
            ) : null}

            <Press
              testID="history-settings-btn"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Open preferences and vault settings"
              onPress={() => {
                haptic.tick();
                onOpenSettings();
              }}
              style={[
                styles.settingsBtn,
                {
                  minWidth: targets.min,
                  minHeight: targets.min,
                  borderRadius: radii.pill,
                  backgroundColor: palette.surface,
                  borderColor: palette.hairlineStrong,
                },
              ]}
            >
              <SettingsIcon size={18} color={palette.inkPrimary} />
            </Press>
          </View>
        }
      />

      {/* Vast Two-Up Pushed Destinations */}
      <View style={[styles.twoUp, { gap: spacing.sm }]}>
        <Press
          testID="history-body-trend-btn"
          depth={press.card}
          scaleOnTap="card"
          tilt={0}
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel="Open Weight Trend and measurements"
          onPress={() => {
            haptic.light();
            onOpenBodyTrend();
          }}
          style={[
            styles.pushTile,
            elevation.surface,
            {
              minHeight: targets.primary * 1.3,
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.pushTileHead}>
            <Text
              style={{
                flex: 1,
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.rowTitle.fontSize,
              }}
            >
              Weight Trend
            </Text>
            <ChevronIcon direction="right" size={14} color={palette.inkTertiary} />
          </View>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            Body weight and tape
          </Text>
        </Press>

        <Press
          testID="history-passport-btn"
          depth={press.card}
          scaleOnTap="card"
          tilt={0}
          haptics={false}
          accessibilityRole="button"
          accessibilityLabel="Open Strength Record and milestones"
          onPress={() => {
            haptic.light();
            onOpenIronPassport();
          }}
          style={[
            styles.pushTile,
            elevation.surface,
            {
              minHeight: targets.primary * 1.3,
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.pushTileHead}>
            <Text
              style={{
                flex: 1,
                color: palette.inkPrimary,
                fontFamily: fonts.sansSemiBold,
                fontSize: typeScale.rowTitle.fontSize,
              }}
            >
              Strength Record
            </Text>
            <ChevronIcon direction="right" size={14} color={palette.inkTertiary} />
          </View>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            All-time milestones
          </Text>
        </Press>
      </View>

      <SlidingTrackSelector
        testID="history-mode-track"
        selectedValue={mode}
        onChange={(val) => handleModeChange(val as HistoryViewMode)}
        options={[
          { value: 'timeline', label: 'Timeline', testID: 'history-tab-timeline' },
          { value: 'calendar', label: 'Calendar', testID: 'history-tab-calendar' },
          { value: 'stats', label: 'Stats', testID: 'history-tab-stats' },
          { value: 'prs', label: 'PRs', testID: 'history-tab-prs' },
        ]}
      />

      {mode === 'timeline' ? (
        <MotionInput
          testID="history-search-input"
          accessibilityLabel="Search recorded workouts"
          accessibilityHint="Filter sessions by workout title, exercise name, or date"
          placeholder="Search workouts or exercises…"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      ) : null}
    </View>
  );

  if (mode === 'timeline') {
    return (
      <FlashList
        ref={flashListRef}
        data={timelineBlocks}
        keyExtractor={(item) => item.key}
        ListHeaderComponent={commonHeader}
        onScroll={scrollDepth.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
        }}
        ListEmptyComponent={
          storeStatus === 'loading' ? (
            <View style={{ gap: spacing.sm }} testID="history-loading-skeleton">
              <SkeletonCard lines={2} />
              <SkeletonCard lines={3} />
            </View>
          ) : (
            <View
              style={[
                styles.emptyCard,
                elevation.surface,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  gap: spacing.sm,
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
                {searchQuery ? 'No matching workouts' : 'No workouts recorded yet'}
              </Text>
              <Text
                style={{
                  color: palette.inkSecondary,
                  fontFamily: fonts.sansRegular,
                  fontSize: typeScale.body.fontSize,
                }}
              >
                {searchQuery
                  ? 'Try another exercise name, workout title, or date.'
                  : 'Complete your first workout from Train or import logs in Settings to fill your timeline.'}
              </Text>
              {searchQuery ? (
                <TactileButton
                  testID="history-clear-search-btn"
                  label="Clear Search"
                  variant="secondary"
                  onPress={() => setSearchQuery('')}
                />
              ) : onOpenTrain ? (
                <TactileButton
                  testID="history-empty-start-btn"
                  label="Go to Train"
                  variant="primary"
                  onPress={onOpenTrain}
                />
              ) : null}
            </View>
          )
        }
        renderItem={({ item }) => {
          if (item.kind === 'week_capstone') {
            return (
              <View
                testID={`week-capstone-${item.weekStartKey}`}
                style={[
                  styles.weekCard,
                  elevation.surface,
                  {
                    backgroundColor: palette.well,
                    borderColor: palette.wellBorder,
                    borderRadius: radii.lg,
                    padding: spacing.md,
                    marginBottom: spacing.sm,
                    gap: spacing.xs,
                  },
                ]}
              >
                <View style={styles.weekHead}>
                  <View style={styles.titleCol}>
                    <Text
                      style={{
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoMedium,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      {`WEEK OF ${item.recap.rangeLabel.toUpperCase()}`}
                    </Text>
                    <View style={styles.weekMetaRow}>
                      <Text
                        style={[
                          styles.tabnum,
                          {
                            color: palette.inkPrimary,
                            fontFamily: fonts.monoMedium,
                            fontSize: typeScale.monoMeta.fontSize,
                          },
                        ]}
                      >
                        {`${formatSessionCount(item.recap.sessionCount)}   ${formatSetCount(item.recap.totalWorkingSets)}   ${Math.round(
                          item.recap.dayBars.reduce((acc, b) => acc + kgToUnit(b.volumeKg, unit), 0)
                        )}`}
                      </Text>
                      <Text
                        style={{
                          color: palette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMicro.fontSize,
                        }}
                      >
                        {` ${unit}`}
                      </Text>
                    </View>
                  </View>

                  {onOpenPosterStudio ? (
                    <Press
                      testID={`share-week-${item.weekStartKey}`}
                      haptics={false}
                      accessibilityRole="button"
                      accessibilityLabel={`Share summary poster for week ${item.recap.rangeLabel}`}
                      onPress={() => {
                        haptic.light();
                        onOpenPosterStudio({
                          scope: 'week',
                          anchorDateKey: item.weekStartKey,
                        });
                      }}
                      style={[
                        styles.miniShareBtn,
                        {
                          minHeight: targets.min,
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
                        Share Week
                      </Text>
                    </Press>
                  ) : null}
                </View>

                <View style={styles.miniBarsRow}>
                  {item.recap.dayBars.map((bar) => (
                    <View key={bar.dateKey} style={styles.miniBarCol}>
                      <View style={[styles.miniBarTrack, { backgroundColor: palette.surface }]}>
                        <View
                          style={{
                            width: '100%',
                            height: `${Math.round(bar.barRatio * 100)}%`,
                            backgroundColor: bar.isActive ? palette.accent : 'transparent',
                            borderRadius: 2,
                          }}
                        />
                      </View>
                      <Text
                        style={{
                          color: bar.isActive ? palette.inkSecondary : palette.inkTertiary,
                          fontFamily: fonts.monoRegular,
                          fontSize: 9,
                        }}
                      >
                        {bar.weekdayShort.slice(0, 1)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            );
          }

          const workout = item.workout;
          const totalSets = getWorkingSetsCount(workout);
          const prCount = workout.exercises.reduce(
            (sum, ex) => sum + ex.sets.filter((s) => isWorkingSet(s) && s.isPR).length,
            0
          );

          return (
            <View
              style={[
                styles.dayCard,
                elevation.surface,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderTopColor: palette.specularRim,
                  borderRadius: radii.lg,
                  padding: spacing.md,
                  marginBottom: spacing.sm,
                  gap: spacing.xs,
                },
              ]}
            >
              <Press
                testID={`workout-card-${workout.id}`}
                depth={press.card}
                scaleOnTap="card"
                tilt={0}
                haptics={false}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${workout.name} from ${formatDateShort(workout.dateKey)}`}
                onPress={() => {
                  haptic.light();
                  onOpenWorkoutDetail(workout.id);
                }}
                style={{ gap: spacing.xs }}
              >
                <View style={styles.dayHead}>
                  <View style={styles.titleCol}>
                    <Text
                      style={{
                        color: palette.inkPrimary,
                        fontFamily: fonts.sansSemiBold,
                        fontSize: typeScale.rowTitle.fontSize,
                      }}
                    >
                      {workout.name}
                    </Text>
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: palette.inkSecondary,
                          fontFamily: fonts.monoRegular,
                          fontSize: typeScale.monoMeta.fontSize,
                          marginTop: 2,
                        },
                      ]}
                    >
                      {`${formatDateShort(workout.dateKey)}   ${formatTonnage(item.tonnageKg, unit).compact}   ${formatDuration(workout.durationMinutes)}   ${plural(totalSets, 'set')}`}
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
                </View>

                {/* Full-Visibility Exercise Manifest */}
                <View style={{ gap: 4 }}>
                  {workout.exercises.slice(0, 5).map((ex) => {
                    const working = ex.sets.filter(isWorkingSet);
                    const best = working.reduce<typeof working[0] | null>(
                      (top, s) =>
                        !top || (s.weightKg ?? 0) > (top.weightKg ?? 0) ? s : top,
                      null
                    );
                    return (
                      <View key={ex.id} style={styles.dayLiftRow}>
                        <Text
                          numberOfLines={1}
                          style={{
                            color: palette.inkSecondary,
                            fontFamily: fonts.sansRegular,
                            fontSize: typeScale.meta.fontSize,
                            flex: 1,
                          }}
                        >
                          {ex.name}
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
                          {best
                            ? `${plural(working.length, 'set')}   Top ${best.weightKg !== null ? formatLoadWithUnit(best.weightKg, unit) : 'BW'} × ${best.reps}`
                            : plural(ex.sets.length, 'set')}
                        </Text>
                      </View>
                    );
                  })}
                  {workout.exercises.length > 5 ? (
                    <Text
                      style={{
                        color: palette.inkTertiary,
                        fontFamily: fonts.monoRegular,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      {`+${workout.exercises.length - 5} more exercises`}
                    </Text>
                  ) : null}
                </View>
              </Press>

              <View style={styles.dayFooter}>
                {prCount > 0 ? (
                  <Text
                    style={{
                      color: palette.sage,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    }}
                  >
                    {`${prCount} PR${prCount === 1 ? '' : 'S'}`}
                  </Text>
                ) : (
                  <View />
                )}
                {onOpenPosterStudio ? (
                  <Press
                    testID={`share-day-${workout.id}`}
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityLabel={`Share day poster for ${workout.name}`}
                    onPress={() => {
                      haptic.light();
                      onOpenPosterStudio({ scope: 'day', workoutId: workout.id });
                    }}
                    style={[styles.dayShareLink, { minHeight: targets.min }]}
                  >
                    <Text
                      style={{
                        color: palette.accent,
                        fontFamily: fonts.monoMedium,
                        fontSize: typeScale.monoMicro.fontSize,
                      }}
                    >
                      Share Day Poster ›
                    </Text>
                  </Press>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    );
  }

  const daysInCalMonth = getDaysInCalendarMonth(calendarMonth);
  const startOffset = getMondayStartOffset(calendarMonth);
  const calCells: (string | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from(
      { length: daysInCalMonth },
      (_, idx) => `${calendarMonth}-${String(idx + 1).padStart(2, '0')}`
    ),
  ];
  const dayWorkoutsForCal = selectedDateKey ? workoutsByDate.get(selectedDateKey) ?? [] : [];

  return (
    <ScrollView
      ref={scrollRef}
      onScroll={scrollDepth.onScroll}
      scrollEventThrottle={16}
      contentContainerStyle={{
        paddingHorizontal: spacing.xl,
        paddingBottom: bottomOverlayPadding,
        gap: spacing.md,
      }}
      showsVerticalScrollIndicator={false}
    >
      {commonHeader}

      {mode === 'calendar' ? (
        <DirectionPanel activeKey="calendar" direction={modeDirection} style={{ gap: spacing.md }}>
          <View style={styles.calBar}>
            <Press
              testID="cal-prev-month-btn"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              hitSlop={6}
              onPress={() => {
                haptic.tick();
                setCalendarDirection(-1);
                setCalendarMonth((m) => shiftMonthPrefix(m, -1));
                setSelectedDateKey(null);
              }}
              style={[styles.calNavBtn, { minHeight: targets.stepper, minWidth: targets.stepper }]}
            >
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                ‹ Prev
              </Text>
            </Press>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.rowTitle.fontSize,
              }}
            >
              {formatMonthYear(calendarMonth)}
            </Text>
            <Press
              testID="cal-next-month-btn"
              haptics={false}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              hitSlop={6}
              onPress={() => {
                haptic.tick();
                setCalendarDirection(1);
                setCalendarMonth((m) => shiftMonthPrefix(m, 1));
                setSelectedDateKey(null);
              }}
              style={[styles.calNavBtn, { minHeight: targets.stepper, minWidth: targets.stepper }]}
            >
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
                Next ›
              </Text>
            </Press>
          </View>

          <DirectionPanel activeKey={calendarMonth} direction={calendarDirection}>
            <View
              testID="calendar-grid"
              style={[
                styles.calCard,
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
            <View style={styles.calWeekHeaders}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((letter, idx) => (
                <Text
                  key={`dow-${idx}`}
                  style={[
                    styles.calHeaderCell,
                    {
                      color: palette.inkTertiary,
                      fontFamily: fonts.monoMedium,
                      fontSize: typeScale.monoMicro.fontSize,
                    },
                  ]}
                >
                  {letter}
                </Text>
              ))}
            </View>
            <View style={styles.calCellsWrap}>
              {calCells.map((dateKey, idx) => {
                if (!dateKey) {
                  return (
                    <View
                      key={`blank-${idx}`}
                      style={styles.calDayCell}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    />
                  );
                }
                const dayCount = workoutsByDate.get(dateKey)?.length ?? 0;
                const isSelected = selectedDateKey === dateKey;
                const dayNum = Number(dateKey.slice(8, 10));
                return (
                  <Press
                    key={dateKey}
                    testID={`cal-day-${dateKey}`}
                    haptics={false}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    accessibilityLabel={`${formatDateShort(dateKey)}, ${plural(dayCount, 'workout')}`}
                    onPress={() => {
                      haptic.tick();
                      setSelectedDateKey(dateKey);
                    }}
                    style={[
                      styles.calDayCell,
                      {
                        minHeight: targets.min,
                        borderWidth: 1,
                        borderRadius: radii.sm,
                        backgroundColor: isSelected
                          ? palette.ctaFill
                          : dayCount > 0
                            ? palette.accentSoft
                            : 'transparent',
                        borderColor: isSelected ? palette.accentBorder : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: isSelected
                            ? palette.ctaInk
                            : dayCount > 0
                              ? palette.inkPrimary
                              : palette.inkTertiary,
                          fontFamily: dayCount > 0 ? fonts.monoBold : fonts.monoRegular,
                          fontSize: typeScale.monoMeta.fontSize,
                        },
                      ]}
                    >
                      {dayNum}
                    </Text>
                    {dayCount > 0 ? (
                      <View
                        style={[
                          styles.calDot,
                          { backgroundColor: isSelected ? palette.ctaInk : palette.sage },
                        ]}
                      />
                    ) : null}
                  </Press>
                );
              })}
            </View>
            </View>
          </DirectionPanel>

          {selectedDateKey ? (
            <View style={{ gap: spacing.xs }}>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                {formatDateShort(selectedDateKey).toUpperCase()}
              </Text>
              {dayWorkoutsForCal.length === 0 ? (
                <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
                  Rest day — no sessions logged on this date.
                </Text>
              ) : (
                dayWorkoutsForCal.map((w) => (
                  <TactileButton
                    key={w.id}
                    testID={`cal-open-${w.id}`}
                    label={w.name}
                    secondaryMeta={plural(getWorkingSetsCount(w), 'set')}
                    variant="secondary"
                    onPress={() => onOpenWorkoutDetail(w.id)}
                  />
                ))
              )}
            </View>
          ) : null}

          {onOpenPosterStudio ? (
            <TactileButton
              testID="calendar-share-month-btn"
              label={`Share ${formatMonthYear(calendarMonth)} Poster`}
              variant="secondary"
              onPress={() => onOpenPosterStudio({ scope: 'month', monthKey: calendarMonth })}
            />
          ) : null}
        </DirectionPanel>
      ) : null}

      {mode === 'stats' ? (
        <DirectionPanel activeKey="stats" direction={modeDirection} style={{ gap: spacing.md }}>
          <SlidingTrackSelector
            testID="stats-window-track"
            selectedValue={statsWindowStr}
            onChange={(val) => {
              React.startTransition(() => {
                setStatsWindowStr(val as '7' | '30' | '90');
              });
            }}
            options={[
              { value: '7', label: '7D', testID: 'stats-window-7' },
              { value: '30', label: '30D', testID: 'stats-window-30' },
              { value: '90', label: '90D', testID: 'stats-window-90' },
            ]}
          />

          {workouts.length === 0 ? (
            <View
              testID="stats-empty-card"
              style={[
                styles.emptyCard,
                elevation.surface,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  gap: spacing.xs,
                },
              ]}
            >
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                No training data yet
              </Text>
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
                Log at least 3 workouts to unlock consistency scores, volume curves, and muscle set comparisons.
              </Text>
            </View>
          ) : (
            <>
              <View
                testID="stats-summary-card"
                style={[
                  styles.statsSummary,
                  elevation.surface,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderRadius: radii.lg,
                    padding: spacing.md,
                  },
                ]}
              >
                <View>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    WEIGHT LIFTED
                  </Text>
                  <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                    {formatTonnage(periodStats.volumeKg, unit).compact}
                  </Text>
                </View>
                <View>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    SESSIONS
                  </Text>
                  <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                    {periodStats.sessions}
                  </Text>
                </View>
                <View>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    CONSISTENCY
                  </Text>
                  <Text testID="stats-consistency-pct" style={[styles.tabnum, { color: palette.sage, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                    {`${consistencyReport.consistencyPct}%`}
                  </Text>
                </View>
                <View>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    SETS
                  </Text>
                  <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                    {periodStats.workingSets}
                  </Text>
                </View>
              </View>

              <View
                testID="stats-daily-activity-card"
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
                <View style={styles.dayHead}>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    DAILY ACTIVITY
                  </Text>
                  <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                    {`${consistencyReport.activeDays} of ${consistencyReport.expectedActiveDays} planned days`}
                  </Text>
                </View>
                <View style={styles.dailyBarsRow}>
                  {consistencyReport.dailyBars.map((bar) => {
                    const ratio = bar.workingSets > 0 ? Math.max(0.18, bar.workingSets / maxDailyBarSets) : 0.08;
                    return (
                      <View key={bar.dateKey} style={styles.dailyBarTrack}>
                        <View
                          style={{
                            width: '100%',
                            height: `${Math.round(ratio * 100)}%`,
                            backgroundColor: bar.isActive ? palette.accent : palette.wellBorder,
                            borderRadius: 2,
                          }}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>

              {workouts.length >= 3 ? (
                <LineCurveChart
                  headline={`${statsWindowStr}-day session volume`}
                  points={volumeTrendPoints}
                  unitLabel={unit}
                  accessibilitySummary={`${periodStats.sessions} sessions totaling ${formatTonnage(periodStats.volumeKg, unit).compact}`}
                />
              ) : (
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.md,
                      padding: spacing.md,
                    },
                  ]}
                >
                  <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize }}>
                    {`Log ${plural(3 - workouts.length, 'more session')} to unlock your session volume curve.`}
                  </Text>
                </View>
              )}
            </>
          )}

          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
              marginTop: spacing.xs,
            }}
          >
            MUSCLE BALANCE HEAT MAP
          </Text>
          <View
            style={[
              styles.card,
              elevation.surface,
              {
                height: 368,
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.bevelTop,
                borderRadius: radii.lg,
                paddingVertical: spacing.xs,
                overflow: 'hidden',
              },
            ]}
          >
            <SculptedAnatomyStage
              side={statsAnatomySide}
              onChangeSide={setStatsAnatomySide}
              selectedRegionId={activeRegionSpec.id}
              focusSetsSummary={formatSetCount(periodStats.muscleSets[activeRegionSpec.canonicalMuscle] ?? 0)}
              focusRestSummary={`${recoveryByRegion[activeRegionSpec.id]?.freshnessPct ?? 100}% fresh`}
              onInspectMuscle={(region) => setSelectedMuscleRegionId(region.id)}
            />
          </View>

          <View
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
            <Text
              style={{
                color: palette.inkTertiary,
                fontFamily: fonts.monoMedium,
                fontSize: typeScale.monoMicro.fontSize,
              }}
            >
              {statsWindowDays === 7 ? 'WEEKLY SETS BY MUSCLE' : 'AVG WEEKLY SETS BY MUSCLE'}
            </Text>
            {CANONICAL_MUSCLE_ORDER.map((muscle, mIdx) => {
              const eff = effectiveWeeklyTargets[muscle];
              const isSkipped = eff.isExcluded;
              const rawSets = periodStats.muscleSets[muscle] ?? 0;
              const weeklyAvg =
                statsWindowDays === 7
                  ? rawSets
                  : Math.round(((rawSets * 7) / statsWindowDays) * 10) / 10;
              const target = eff.targetSets;
              const metTarget = !isSkipped && target > 0 && weeklyAvg >= target;
              const ratio = target > 0 ? Math.min(1, weeklyAvg / target) : 0;
              return (
                <View key={muscle} style={{ gap: 4 }}>
                  <View style={styles.muscleBalanceRow}>
                    <Text
                      style={{
                        color: isSkipped ? palette.inkTertiary : palette.inkPrimary,
                        fontFamily: fonts.sansMedium,
                        fontSize: typeScale.meta.fontSize,
                      }}
                    >
                      {formatMuscleLabel(muscle)}
                    </Text>
                    <Text
                      style={[
                        styles.tabnum,
                        {
                          color: isSkipped
                            ? palette.inkTertiary
                            : metTarget
                              ? palette.sage
                              : palette.inkSecondary,
                          fontFamily: fonts.monoMedium,
                          fontSize: typeScale.monoMeta.fontSize,
                        },
                      ]}
                    >
                      {isSkipped ? 'Skipped (by choice)' : `${weeklyAvg} / ${target} target`}
                    </Text>
                  </View>
                  {!isSkipped ? (
                    <AnimatedProgressBar
                      progress={ratio}
                      tone={metTarget ? 'sage' : 'accent'}
                      height={5}
                      delay={Math.min(mIdx, 6) * 28}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        </DirectionPanel>
      ) : null}

      {mode === 'prs' ? (
        <DirectionPanel activeKey="prs" direction={modeDirection} style={{ gap: spacing.md }}>
          <Text
            style={{
              color: palette.inkTertiary,
              fontFamily: fonts.monoMedium,
              fontSize: typeScale.monoMicro.fontSize,
            }}
          >
            BEST EXERCISES (ESTIMATED 1-REP MAX)
          </Text>
          {bestLifts.length === 0 ? (
            <View
              testID="prs-empty-card"
              style={[
                styles.emptyCard,
                elevation.surface,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.hairline,
                  borderRadius: radii.lg,
                  padding: spacing.lg,
                  gap: spacing.xs,
                },
              ]}
            >
              <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                No personal records ranked yet
              </Text>
              <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
                Log working sets between 1 and 10 reps to calculate Estimated 1-Rep Maxes and rank your best exercises.
              </Text>
            </View>
          ) : (
            bestLifts.map((item) => (
              <Press
                key={item.exerciseKey}
                testID={`best-lift-${item.exerciseKey}`}
                depth={press.card}
                scaleOnTap="card"
                tilt={0}
                haptics={false}
                accessibilityRole="button"
                accessibilityLabel={`Open dossier for ${item.name}`}
                onPress={() => {
                  haptic.light();
                  onOpenLiftDossier?.(item.exerciseKey);
                }}
                style={[
                  styles.prCard,
                  elevation.surface,
                  {
                    minHeight: targets.min,
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderRadius: radii.md,
                    padding: spacing.md,
                  },
                ]}
              >
                <View style={styles.titleCol}>
                  <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                    {item.name}
                  </Text>
                  <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                    {`${formatSessionCount(item.sessionCount)}   ${item.lastDateKey ? formatDateShort(item.lastDateKey) : ''}`}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: palette.accent,
                      fontFamily: fonts.monoBold,
                      fontSize: typeScale.rowTitle.fontSize,
                    },
                  ]}
                >
                  {formatLoadWithUnit(item.bestE1rmKg, unit)}
                </Text>
              </Press>
            ))
          )}

          {prRows.length > 0 ? (
            <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
              <Text
                style={{
                  color: palette.inkTertiary,
                  fontFamily: fonts.monoMedium,
                  fontSize: typeScale.monoMicro.fontSize,
                }}
              >
                RECENT PERSONAL RECORDS
              </Text>
              {prRows.map((pr) => (
                <View
                  key={pr.id}
                  style={[
                    styles.prCard,
                    {
                      backgroundColor: palette.well,
                      borderColor: palette.wellBorder,
                      borderRadius: radii.md,
                      padding: spacing.sm,
                    },
                  ]}
                >
                  <View style={styles.titleCol}>
                    <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansMedium, fontSize: typeScale.meta.fontSize }}>
                      {pr.exerciseName}
                    </Text>
                    <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                      {formatDateShort(pr.dateKey)}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.tabnum,
                      {
                        color: palette.sage,
                        fontFamily: fonts.monoBold,
                        fontSize: typeScale.monoMeta.fontSize,
                      },
                    ]}
                  >
                    {`${pr.weightKg !== null ? formatLoadWithUnit(pr.weightKg, unit) : 'BW'} × ${pr.reps}`}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </DirectionPanel>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  monthBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
  },
  settingsBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoUp: {
    flexDirection: 'row',
  },
  pushTile: {
    flex: 1,
    borderWidth: 1,
    justifyContent: 'center',
  },
  pushTileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  searchInput: {
    borderWidth: 1,
    minHeight: 46,
  },
  emptyCard: {
    borderWidth: 1,
  },
  weekCard: {
    borderWidth: 1,
  },
  weekHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekMetaRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 2,
  },
  miniShareBtn: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniBarsRow: {
    flexDirection: 'row',
    height: 36,
    gap: 4,
    marginTop: 4,
  },
  miniBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  miniBarTrack: {
    flex: 1,
    width: '100%',
    borderRadius: 3,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  dayCard: {
    borderWidth: 1,
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayLiftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dayFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayShareLink: {
    justifyContent: 'center',
  },
  calBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  calNavBtn: {
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  calCard: {
    borderWidth: 1,
  },
  calWeekHeaders: {
    flexDirection: 'row',
  },
  calHeaderCell: {
    flex: 1,
    textAlign: 'center',
  },
  calCellsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayCell: {
    width: '14.285%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  calDot: {
    width: 5,
    height: 5,
    borderRadius: 99,
    marginTop: 2,
  },
  statsSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    borderWidth: 1,
  },
  dailyBarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 44,
    gap: 2,
  },
  dailyBarTrack: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  card: {
    borderWidth: 1,
  },
  muscleBalanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  prCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    gap: 10,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
