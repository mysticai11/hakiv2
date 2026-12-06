import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { computeExercisePRRecords } from '../../src/domain/analytics';
import {
  EMPTY_METRIC,
  formatChartDate,
  formatE1RM,
  formatLoadWithUnit,
  formatSetSummary,
} from '../../src/domain/formatters';
import { computeExerciseRepMaxTable } from '../../src/domain/progression';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ExerciseAnalyticsSheet } from '../../src/ui/analytics/ExerciseAnalyticsSheet';
import { ChevronLeftIcon } from '../../src/ui/icons/HakiIcons';

interface RepMaxChipEntry {
  readonly repTarget: 1 | 3 | 5 | 8 | 10;
  readonly weightKg: number | null;
}

interface PRListEntry {
  readonly exerciseId: string;
  readonly exerciseName: string;
  readonly isBodyweight: boolean;
  readonly e1rmKg: number | null;
  readonly topWeightKg: number | null;
  readonly topReps: number;
  readonly dateKey: string;
  readonly repMaxes: readonly RepMaxChipEntry[];
}

/**
 * Iron Ledger Personal Records Vault:
 * - Self-comparison per exercise with `1RM / 3RM / 5RM / 8RM / 10RM` rep-max chips.
 * - Hairline-separated rows with Ember PR markers (zero card-outline soup).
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
      const rmTable = computeExerciseRepMaxTable(workouts, exerciseId, customExercises);
      const repMaxes: RepMaxChipEntry[] = (
        [
          { repTarget: 1, weightKg: rmTable.rm1Kg },
          { repTarget: 3, weightKg: rmTable.rm3Kg },
          { repTarget: 5, weightKg: rmTable.rm5Kg },
          { repTarget: 8, weightKg: rmTable.rm8Kg },
          { repTarget: 10, weightKg: rmTable.rm10Kg },
        ] as const
      ).filter((r) => r.weightKg !== null);
      if (rec.bestE1rm) {
        list.push({
          exerciseId,
          exerciseName: meta.name,
          isBodyweight: meta.isBW,
          e1rmKg: rec.bestE1rm.e1rmKg,
          topWeightKg: rec.bestE1rm.weightKg,
          topReps: rec.bestE1rm.reps,
          dateKey: rec.bestE1rm.dateKey,
          repMaxes,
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
          repMaxes,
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
          repMaxes,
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
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.goBack();
          }}
          style={styles.backBtn}
        >
          <ChevronLeftIcon size={20} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.backText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Back
          </Text>
        </Pressable>
        <Text
          style={[
            styles.countMeta,
            {
              color: tokens.color.text.muted,
              fontFamily: tokens.typography.family.mono,
              fontWeight: tokens.typography.weight.regular,
            },
          ]}
        >
          {`${prEntries.length} LIFTS`}
        </Text>
      </View>

      {prEntries.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text
            style={[
              styles.emptyCopy,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          >
            Complete working sets to record personal milestones for every lift.
          </Text>
        </View>
      ) : (
        <View style={styles.flexOne}>
          <FlashList
            data={prEntries}
            keyExtractor={(item) => item.exerciseId}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              <View style={styles.editorialHeader}>
                <Text
                  style={[
                    styles.kicker,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  STRENGTH LEDGER
                </Text>
                <Text
                  accessibilityRole="header"
                  style={[
                    styles.heroTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  Personal records
                </Text>
              </View>
            }
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open analytics for ${item.exerciseName}`}
                onPress={() => {
                  haptics.lightTick();
                  setAnalyticsTarget({ id: item.exerciseId, name: item.exerciseName });
                }}
                style={({ pressed }) => [
                  styles.rowWrap,
                  {
                    backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                  },
                  index > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: tokens.color.border.hairline,
                  },
                ]}
              >
                <View style={styles.rowItem}>
                  <View style={styles.leftCol}>
                    <View style={styles.nameWithMarker}>
                      <View
                        style={[
                          styles.prDiamond,
                          { backgroundColor: tokens.color.accent.ember },
                        ]}
                      />
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.exName,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        {item.exerciseName}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.metaMono,
                        {
                          color: tokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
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
                          fontWeight: tokens.typography.weight.bold,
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
                            fontWeight: tokens.typography.weight.regular,
                          },
                        ]}
                      >
                        {`Est. 1RM ${formatE1RM(item.e1rmKg, unit)}`}
                      </Text>
                    )}
                  </View>
                </View>

                {item.repMaxes.length > 0 && (
                  <View style={styles.repMaxRow}>
                    {item.repMaxes.map((rm) => (
                      <View
                        key={rm.repTarget}
                        style={[
                          styles.repMaxChip,
                          {
                            backgroundColor: tokens.color.bg.well,
                            borderRadius: tokens.radius.xs,
                            boxShadow: tokens.shadow.well,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.repMaxTag,
                            {
                              color: tokens.color.text.muted,
                              fontFamily: tokens.typography.family.mono,
                              fontWeight: tokens.typography.weight.regular,
                            },
                          ]}
                        >
                          {`${rm.repTarget}RM`}
                        </Text>
                        <Text
                          style={[
                            styles.repMaxVal,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.monoBold,
                              fontWeight: tokens.typography.weight.bold,
                            },
                          ]}
                        >
                          {rm.weightKg !== null
                            ? formatLoadWithUnit(rm.weightKg, unit)
                            : EMPTY_METRIC}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontSize: 15,
  },
  countMeta: {
    fontSize: 11,
    letterSpacing: 0.8,
    paddingEnd: 6,
    fontVariant: ['tabular-nums'],
  },
  editorialHeader: {
    paddingTop: 10,
    paddingBottom: 14,
    gap: 4,
  },
  kicker: {
    fontSize: 10,
    letterSpacing: 1.0,
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    paddingBottom: 48,
  },
  rowWrap: {
    paddingVertical: 14,
    gap: 10,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  leftCol: {
    flex: 1,
    gap: 3,
  },
  nameWithMarker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  prDiamond: {
    width: 5.5,
    height: 5.5,
    transform: [{ rotate: '45deg' }],
  },
  rightCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  exName: {
    fontSize: 15,
    lineHeight: 20,
    flexShrink: 1,
  },
  setMono: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  metaMono: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  repMaxRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingStart: 14,
  },
  repMaxChip: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  repMaxTag: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  repMaxVal: {
    fontSize: 11,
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
