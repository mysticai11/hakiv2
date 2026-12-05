import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { computeExercisePRRecords } from '../../src/domain/analytics';
import {
  formatChartDate,
  formatE1RM,
  formatSetSummary,
} from '../../src/domain/formatters';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ExerciseAnalyticsSheet } from '../../src/ui/analytics/ExerciseAnalyticsSheet';

interface PRListEntry {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly isBodyweight: boolean;
  readonly e1rmKg: number | null;
  readonly topWeightKg: number | null;
  readonly topReps: number;
  readonly dateKey: string;
}

/**
 * Dedicated Personal Records List Screen (Stage 6 M6.3):
 * - Self-comparison per exercise (zero cross-exercise #1–#6 rankings).
 * - Tapping any exercise opens `ExerciseAnalyticsSheet`.
 */
export function PRsListScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const unit = usePreferencesStore((s) => s.unit);

  const [analyticsTarget, setAnalyticsTarget] = useState<{
    readonly id: string;
    readonly name: string;
  } | null>(null);

  const prEntries = useMemo<PRListEntry[]>(() => {
    const workouts = profile?.workouts ?? [];
    const customExercises = profile?.customExercises ?? [];
    const seen = new Map<string, { name: string; isBW: boolean }>();

    for (const w of workouts) {
      for (const ex of w.exercises) {
        if (!seen.has(ex.exerciseId)) {
          seen.set(ex.exerciseId, { name: ex.name, isBW: Boolean(ex.bodyweight) });
        }
      }
    }

    const list: PRListEntry[] = [];
    for (const [exerciseId, meta] of seen.entries()) {
      const rec = computeExercisePRRecords(workouts, exerciseId, customExercises);
      if (rec.bestE1rm) {
        list.push({
          exerciseId,
          exerciseName: meta.name,
          isBodyweight: meta.isBW,
          e1rmKg: rec.bestE1rm.e1rmKg,
          topWeightKg: rec.bestE1rm.weightKg,
          topReps: rec.bestE1rm.reps,
          dateKey: rec.bestE1rm.dateKey,
        });
      } else if (rec.heaviest) {
        list.push({
          exerciseId,
          exerciseName: meta.name,
          isBodyweight: meta.isBW,
          e1rmKg: null,
          topWeightKg: rec.heaviest.weightKg,
          topReps: rec.heaviest.reps,
          dateKey: rec.heaviest.dateKey,
        });
      } else if (rec.bestRepsBW) {
        list.push({
          exerciseId,
          exerciseName: meta.name,
          isBodyweight: true,
          e1rmKg: null,
          topWeightKg: 0,
          topReps: rec.bestRepsBW.reps,
          dateKey: rec.bestRepsBW.dateKey,
        });
      }
    }

    return list.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [profile?.workouts, profile?.customExercises]);

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={10}
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
        >
          <Text style={[styles.backText, { color: tokens.color.text.primary }]}>‹ Back</Text>
        </Pressable>
        <Text
          accessibilityRole="header"
          style={[
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
            },
          ]}
        >
          Personal records
        </Text>
        <View style={styles.topSpacer} />
      </View>

      {prEntries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={[styles.emptyCopy, { color: tokens.color.text.secondary }]}>
            Complete working sets to record personal milestones for every lift.
          </Text>
        </View>
      ) : (
        <View style={styles.flexOne}>
          <FlashList
            data={prEntries}
            keyExtractor={(item) => item.exerciseId}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open analytics for ${item.exerciseName}`}
                onPress={() => {
                  haptics.lightTick();
                  setAnalyticsTarget({ id: item.exerciseId, name: item.exerciseName });
                }}
                style={[
                  styles.rowCard,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <View style={styles.leftCol}>
                  <Text
                    numberOfLines={2}
                    style={[styles.exName, { color: tokens.color.text.primary }]}
                  >
                    {item.exerciseName}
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
                    {formatChartDate(item.dateKey)}
                  </Text>
                </View>

                <View style={styles.rightCol}>
                  <Text
                    style={[
                      styles.setMono,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {formatSetSummary(
                      { weightKg: item.topWeightKg, reps: item.topReps },
                      item.isBodyweight,
                      unit
                    )}
                  </Text>
                  {item.e1rmKg !== null && (
                    <Text
                      style={[
                        styles.metaMono,
                        {
                          color: tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {`Est. 1RM ${formatE1RM(item.e1rmKg, unit)}`}
                    </Text>
                  )}
                </View>
              </Pressable>
            )}
          />
        </View>
      )}

      <ExerciseAnalyticsSheet
        visible={analyticsTarget !== null}
        exerciseId={analyticsTarget?.id ?? null}
        exerciseName={analyticsTarget?.name ?? null}
        workouts={profile?.workouts ?? []}
        customExercises={profile?.customExercises ?? []}
        unit={unit}
        onClose={() => setAnalyticsTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backBtn: {
    minHeight: 40,
    justifyContent: 'center',
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  topSpacer: {
    width: 48,
  },
  listContent: {
    padding: 16,
    paddingBottom: 48,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    padding: 14,
    marginBottom: 8,
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 2,
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  exName: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  setMono: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metaMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    padding: 32,
    alignItems: 'center',
  },
  emptyCopy: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
