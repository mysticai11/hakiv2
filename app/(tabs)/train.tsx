import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { computeExercisePRRecords } from '../../src/domain/analytics';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import { getLocalDateKey, getScheduledProgramDay } from '../../src/domain/program';
import type { ProgramDay } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import {
  CalendarIcon,
  ChevronRightIcon,
  LayersIcon,
  TrophyIcon,
} from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';
import { ForgedSurface } from '../../src/ui/primitives/ForgedSurface';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';

/**
 * HAKI 2026 Train Screen (`DESIGN_SYSTEM_2026.md` §5.3):
 * - Zero duplicate Resume/Continue CTAs: when a session is active, show a single
 *   `Resume <Workout>` primary CTA in the top Hero module, and on the matching template row
 *   below show ONLY a quiet `ACTIVE` hairline badge (no duplicate Continue button).
 * - Zero truncated utility pills: full-width `52 dp` borderless hairline-separated utility list
 *   (`Weekly Split`, `Exercise Library`, `Personal Records`) with left monoline icons, live counts, and chevrons.
 * - Zero leaked dev gallery buttons.
 */
export function TrainScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const swapActiveSessionToProgramDay = useActiveSessionStore(
    (s) => s.swapActiveSessionToProgramDay
  );

  const [pendingSwitchDay, setPendingSwitchDay] = useState<ProgramDay | null>(null);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const program = profile?.program ?? null;
  const days = useMemo(() => program?.days ?? [], [program?.days]);

  const nextScheduledDay = useMemo(
    () => getScheduledProgramDay(program, todayKey) ?? days[0] ?? null,
    [program, todayKey, days]
  );

  const exerciseCount = useMemo(
    () => EXERCISE_CATALOG.length + (profile?.customExercises.length ?? 0),
    [profile?.customExercises.length]
  );

  const prCount = useMemo(() => {
    const workouts = profile?.workouts ?? [];
    const customExercises = profile?.customExercises ?? [];
    const uniqueIds = new Set<string>();
    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (ex.exerciseId) uniqueIds.add(ex.exerciseId);
      }
    }
    let count = 0;
    for (const id of uniqueIds) {
      const rec = computeExercisePRRecords(workouts, id, customExercises);
      if (rec.heaviest || rec.bestE1rm || rec.bestRepsBW) count += 1;
    }
    return count;
  }, [profile?.workouts, profile?.customExercises]);

  const handleStartDay = async (day: ProgramDay): Promise<void> => {
    const session = await startProgramDaySession(day, todayKey);
    navigation.navigate('WorkoutLogger', { id: session.id });
  };

  const completedSetsInActiveSession = useMemo(() => {
    if (!activeSession) return 0;
    let count = 0;
    for (const ex of activeSession.exercises) {
      for (const s of ex.sets) {
        if (s.isCompleted) count += 1;
      }
    }
    return count;
  }, [activeSession]);

  const handleSelectTemplateDay = async (day: ProgramDay): Promise<void> => {
    if (!activeSession) {
      await handleStartDay(day);
      return;
    }
    const isActiveMatch =
      activeSession.programDayId === day.id || activeSession.name === day.title;
    if (isActiveMatch) {
      haptics.lightTick();
      navigation.navigate('WorkoutLogger', { id: activeSession.id });
      return;
    }
    // 0 sets logged -> swap template directly; >=1 set logged -> ask confirmation
    if (completedSetsInActiveSession === 0) {
      haptics.confirm();
      const switched = await swapActiveSessionToProgramDay(day, todayKey);
      navigation.navigate('WorkoutLogger', { id: switched.id });
      return;
    }
    haptics.lightTick();
    setPendingSwitchDay(day);
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: tokens.color.bg.canvas }]}
    >
      <ScreenStateFrame
        status={status === 'loading' ? 'loading' : status === 'error' ? 'error' : 'content'}
        errorMessage={errorMessage ?? undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
        >
          {/* Screen Header */}
          <View style={styles.headerBlock}>
            <Text
              numberOfLines={1}
              style={[
                styles.microCaps,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {(program?.name ?? 'STRENGTH PROGRAM').toUpperCase()}
            </Text>
            <Text
              accessibilityRole="header"
              style={[
                styles.screenTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                  fontSize: tokens.typography.size.screenTitle,
                  lineHeight: tokens.typography.lineHeight.screenTitle,
                },
              ]}
            >
              Train
            </Text>
          </View>

          {/* Single Active-Session Hero Module (sole Resume CTA when active) */}
          {activeSession && (
            <ForgedSurface
              variant="surface1"
              radius={tokens.radius.hero}
              style={styles.heroCard}
            >
              <View style={styles.heroMetaRow}>
                <Text
                  style={[
                    styles.microCaps,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.monoBold,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {activeSession.isPaused ? 'SESSION PAUSED' : 'SESSION IN PROGRESS'}
                </Text>
                <LiveSessionClock compact fontSize={12} />
              </View>
              <Text
                numberOfLines={2}
                style={[
                  styles.heroTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                    fontSize: tokens.typography.size.heroTitle,
                    lineHeight: tokens.typography.lineHeight.heroTitle,
                  },
                ]}
              >
                {activeSession.name}
              </Text>
              <Button
                label={`Resume ${activeSession.name}`}
                tier="primary"
                fullWidth
                onPress={() => navigation.navigate('WorkoutLogger', { id: activeSession.id })}
              />
            </ForgedSurface>
          )}

          {/* Borderless Hairline-Separated Workout Templates */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text
                style={[
                  styles.microCaps,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                SPLIT TEMPLATES
              </Text>
              <Text
                style={[
                  styles.countMono,
                  {
                    color: tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {`${days.length} days`}
              </Text>
            </View>

            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderColor: tokens.color.border.hairline,
                },
              ]}
            >
            {days.map((day, idx) => {
              const isActiveMatch =
                Boolean(activeSession) &&
                (activeSession?.programDayId === day.id ||
                  activeSession?.name === day.title);
              const isNext = !activeSession && nextScheduledDay?.id === day.id;
              const totalSets = day.lifts.reduce((acc, lift) => acc + lift.sets, 0);

              return (
                <Pressable
                  key={day.id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isActiveMatch
                      ? `Open active ${day.title}`
                      : activeSession
                        ? `Switch to ${day.title}`
                        : `Start ${day.title}`
                  }
                  onPress={() => void handleSelectTemplateDay(day)}
                  style={[
                    styles.templateRow,
                    idx > 0 && {
                      borderTopWidth: tokens.touch.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <View style={styles.templateInfo}>
                    <View style={styles.templateTitleRow}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.templateTitle,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                          },
                        ]}
                      >
                        {day.title}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.templateMeta,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {`${day.lifts.length} lifts · ${totalSets} sets`}
                      {isNext ? ' · Next up' : ''}
                    </Text>
                  </View>

                  {isActiveMatch ? (
                    <View
                      style={[
                        styles.activeHairlineBadge,
                        { borderColor: tokens.color.border.hairline },
                      ]}
                    >
                      <View
                        style={[
                          styles.activeDot,
                          { backgroundColor: tokens.color.accent.ember },
                        ]}
                      />
                      <Text
                        style={[
                          styles.activeBadgeText,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        ACTIVE
                      </Text>
                    </View>
                  ) : (
                    <Button
                      label={activeSession ? 'Switch' : 'Start'}
                      tier={isNext ? 'primary' : 'secondary'}
                      compact
                      onPress={() => void handleSelectTemplateDay(day)}
                    />
                  )}
                </Pressable>
              );
            })}
            </View>
          </View>

          {/* Borderless Full-Width 52dp Utility List (Zero Truncated Pills) */}
          <View style={styles.sectionBlock}>
            <Text
              style={[
                styles.microCaps,
                {
                  color: tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              TRAINING TOOLS
            </Text>

            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderColor: tokens.color.border.hairline,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Weekly Split"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('SplitManager');
                }}
                style={styles.utilityRowFirst}
              >
                <CalendarIcon size={20} color={tokens.color.text.secondary} />
                <Text
                  style={[
                    styles.utilityLabel,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  Weekly Split
                </Text>
                <Text
                  style={[
                    styles.utilityCount,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`${days.length}d`}
                </Text>
                <ChevronRightIcon size={16} color={tokens.color.text.muted} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Exercise Library"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('ExerciseLibrary');
                }}
                style={[
                  styles.utilityRow,
                  { borderTopColor: tokens.color.border.hairline },
                ]}
              >
                <LayersIcon size={20} color={tokens.color.text.secondary} />
                <Text
                  style={[
                    styles.utilityLabel,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  Exercise Library
                </Text>
                <Text
                  style={[
                    styles.utilityCount,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {String(exerciseCount)}
                </Text>
                <ChevronRightIcon size={16} color={tokens.color.text.muted} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Personal Records"
                onPress={() => {
                  haptics.lightTick();
                  navigation.navigate('PRsList');
                }}
                style={[
                  styles.utilityRow,
                  {
                    borderTopColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <TrophyIcon size={20} color={tokens.color.text.secondary} />
                <Text
                  style={[
                    styles.utilityLabel,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.body,
                    },
                  ]}
                >
                  Personal Records
                </Text>
                <Text
                  style={[
                    styles.utilityCount,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {String(prCount)}
                </Text>
                <ChevronRightIcon size={16} color={tokens.color.text.muted} />
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </ScreenStateFrame>

      <SheetScaffold
        visible={pendingSwitchDay !== null}
        title={pendingSwitchDay ? `Switch to ${pendingSwitchDay.title}?` : 'Switch template?'}
        subtitle="Your active session already has logged sets"
        onClose={() => setPendingSwitchDay(null)}
        footer={
          <View style={styles.switchSheetFooter}>
            <Button
              label="Keep current"
              tier="secondary"
              style={styles.switchSheetBtn}
              onPress={() => setPendingSwitchDay(null)}
            />
            <Button
              label="Switch template"
              tier="destructive"
              style={styles.switchSheetBtn}
              onPress={() => {
                const target = pendingSwitchDay;
                setPendingSwitchDay(null);
                if (!target) return;
                void (async () => {
                  haptics.destructiveConfirm();
                  const switched = await swapActiveSessionToProgramDay(target, todayKey);
                  navigation.navigate('WorkoutLogger', { id: switched.id });
                })();
              }}
            />
          </View>
        }
      >
        <Text
          style={{
            color: tokens.color.text.secondary,
            fontFamily: tokens.typography.family.body,
            fontSize: 14,
            lineHeight: 20,
          }}
        >
          {`You have ${completedSetsInActiveSession} logged ${
            completedSetsInActiveSession === 1 ? 'set' : 'sets'
          } in ${activeSession?.name ?? 'your current workout'}. Switching replaces the active workout draft with ${
            pendingSwitchDay?.title ?? 'the new day'
          }.`}
        </Text>
      </SheetScaffold>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  switchSheetFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  switchSheetBtn: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
    gap: 16,
  },
  headerBlock: {
    gap: 2,
  },
  microCaps: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.9,
    includeFontPadding: false,
  },
  screenTitle: {
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  heroCard: {
    padding: 18,
    gap: 12,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTitle: {
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  sectionBlock: {
    gap: 10,
  },
  groupCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  templateRow: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  templateInfo: {
    flex: 1,
    gap: 4,
  },
  templateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  templateTitle: {
    fontSize: 17,
    lineHeight: 22,
    includeFontPadding: false,
  },
  templateMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  activeHairlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 0.75,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  activeBadgeText: {
    fontSize: 11,
    letterSpacing: 0.6,
    includeFontPadding: false,
  },
  utilityRowFirst: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  utilityRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: 0.75,
    paddingVertical: 12,
  },
  utilityLabel: {
    flex: 1,
    fontSize: 15,
    includeFontPadding: false,
  },
  utilityCount: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
});
