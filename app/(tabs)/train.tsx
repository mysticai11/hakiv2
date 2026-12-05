import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getExerciseById } from '../../src/domain/exercises/catalog';
import { formatSetCount } from '../../src/domain/formatters';
import type { ProgramDay } from '../../src/domain/types';
import type { MainTabParamList, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { LiveSessionClock } from '../../src/ui/clocks/LiveSessionClock';
import { Button } from '../../src/ui/primitives/Button';
import { ScreenStateFrame } from '../../src/ui/primitives/ChartLowData';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Train'>,
  NativeStackScreenProps<RootStackParamList>
>;

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TrainScreen({ navigation }: Props): React.JSX.Element {
  const tokens = useTheme();
  const status = useActiveSessionStore((s) => s.status);
  const errorMessage = useActiveSessionStore((s) => s.errorMessage);
  const profile = useActiveSessionStore((s) => s.profile);
  const activeSession = useActiveSessionStore((s) => s.activeSession);
  const hydrate = useActiveSessionStore((s) => s.hydrate);
  const startProgramDaySession = useActiveSessionStore((s) => s.startProgramDaySession);
  const startEmptySession = useActiveSessionStore((s) => s.startEmptySession);

  const todayKey = useMemo(() => getTodayDateKey(), []);
  const program = profile?.program ?? null;
  const days = program?.days ?? [];

  const handleStartDay = async (day: ProgramDay): Promise<void> => {
    if (activeSession && activeSession.programDayId === day.id) {
      navigation.navigate('WorkoutLogger', { id: activeSession.id });
      return;
    }
    const created = await startProgramDaySession(day, todayKey);
    navigation.navigate('WorkoutLogger', { id: created.id });
  };

  const handleStartEmpty = async (): Promise<void> => {
    const created = await startEmptySession('Custom Workout', todayKey);
    navigation.navigate('WorkoutLogger', { id: created.id });
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.screen, { backgroundColor: tokens.color.bg.canvas }]}
    >
      <ScreenStateFrame
        status={
          status === 'loading'
            ? 'loading'
            : status === 'error'
              ? 'error'
              : !profile
                ? 'empty'
                : 'content'
        }
        errorMessage={errorMessage ?? undefined}
        onRetry={() => void hydrate()}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <Text
              style={[
                styles.title,
                {
                  color: tokens.color.text.primary,
                  fontSize: tokens.typography.size.h1,
                },
              ]}
            >
              Train
            </Text>
            <Text style={[styles.subtitle, { color: tokens.color.text.secondary }]}>
              {program?.name ?? 'Program workouts'}
            </Text>
          </View>

          {activeSession && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.accent,
                  borderRadius: tokens.radius.card,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Text style={[styles.kicker, { color: tokens.color.accent.ember }]}>
                  In progress
                </Text>
                <LiveSessionClock />
              </View>
              <Text
                numberOfLines={2}
                style={[
                  styles.dayTitle,
                  {
                    color: tokens.color.text.primary,
                    fontSize: tokens.typography.size.h3,
                  },
                ]}
              >
                {activeSession.name}
              </Text>
              <Button
                label={`Resume ${activeSession.name}`}
                tier="primary"
                fullWidth
                onPress={() =>
                  navigation.navigate('WorkoutLogger', { id: activeSession.id })
                }
              />
            </View>
          )}

          {days.map((day, idx) => {
            const totalSets = day.lifts.reduce((sum, l) => sum + (l.sets || 3), 0);
            const isPrimaryChoice = !activeSession && idx === 0;
            const isCurrentActive = activeSession?.programDayId === day.id;

            return (
              <View
                key={day.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.dayTitle,
                      {
                        color: tokens.color.text.primary,
                        fontSize: tokens.typography.size.h3,
                      },
                    ]}
                  >
                    {day.title}
                  </Text>
                  <Text
                    style={[
                      styles.metaMono,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {day.lifts.length} lifts · {formatSetCount(totalSets)}
                  </Text>
                </View>

                <View style={styles.liftList}>
                  {day.lifts.map((lift) => {
                    const cat = getExerciseById(
                      lift.exerciseId,
                      profile?.customExercises ?? []
                    );
                    return (
                      <View key={lift.exerciseId} style={styles.liftRow}>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.liftName,
                            { color: tokens.color.text.secondary },
                          ]}
                        >
                          {cat?.name ?? lift.exerciseId}
                        </Text>
                        <Text
                          style={[
                            styles.liftScheme,
                            {
                              color: tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                            },
                          ]}
                        >
                          {lift.sets}×{lift.repMin}–{lift.repMax}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <Button
                  label={isCurrentActive ? `Continue ${day.title}` : `Start ${day.title}`}
                  tier={isPrimaryChoice ? 'primary' : 'secondary'}
                  fullWidth
                  onPress={() => void handleStartDay(day)}
                />
              </View>
            );
          })}

          <View style={styles.extraActions}>
            <Button
              label="Start empty workout"
              tier="secondary"
              fullWidth
              onPress={() => void handleStartEmpty()}
            />

            <View style={styles.quickLinksRow}>
              <View style={styles.quickLinkSlot}>
                <Button
                  label="Weekly split"
                  tier="secondary"
                  compact
                  fullWidth
                  onPress={() => navigation.navigate('SplitManager')}
                />
              </View>
              <View style={styles.quickLinkSlot}>
                <Button
                  label="Exercises"
                  tier="secondary"
                  compact
                  fullWidth
                  onPress={() => navigation.navigate('ExerciseLibrary')}
                />
              </View>
              <View style={styles.quickLinkSlot}>
                <Button
                  label="PRs"
                  tier="secondary"
                  compact
                  fullWidth
                  onPress={() => navigation.navigate('PRsList')}
                />
              </View>
            </View>

            {__DEV__ && (
              <Button
                label="Open dev component gallery"
                tier="tertiary"
                fullWidth
                onPress={() => navigation.navigate('ComponentGallery')}
              />
            )}
          </View>
        </ScrollView>
      </ScreenStateFrame>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  header: {
    gap: 4,
  },
  title: {
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 14,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kicker: {
    fontSize: 13,
    fontWeight: '600',
  },
  dayTitle: {
    fontWeight: '700',
    flex: 1,
  },
  metaMono: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  liftList: {
    gap: 6,
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  liftName: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  liftScheme: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  extraActions: {
    gap: 8,
    paddingTop: 4,
  },
  quickLinksRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickLinkSlot: {
    flex: 1,
  },
});
