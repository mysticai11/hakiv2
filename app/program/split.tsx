import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getExerciseById } from '../../src/domain/exercises/catalog';
import {
  createFullBody3DayProgram,
  deriveProgramTargets,
  WEEKDAY_LABELS,
} from '../../src/domain/program';
import type { ProgramScheduleSlot, TrainingProgram } from '../../src/domain/types';
import { haptics } from '../../src/native/haptics';
import type { RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { ChevronLeftIcon } from '../../src/ui/icons/HakiIcons';
import { Button } from '../../src/ui/primitives/Button';

const WEEKDAYS = WEEKDAY_LABELS.map((w) => ({
  key: String(w.day),
  label: w.label,
}));

const REP_RANGE_PRESETS: ReadonlyArray<{ readonly min: number; readonly max: number }> = [
  { min: 4, max: 6 },
  { min: 6, max: 10 },
  { min: 8, max: 12 },
  { min: 10, max: 15 },
];

/**
 * Iron Ledger Weekly Split & Program Builder:
 * - Assigns any Program Day or Rest to each Mon–Sun slot.
 * - Inline working-set stepper (`-` / `+`) and rep-range cycling per lift.
 * - Saves directly into `profile.program` via write-through SQLite WAL.
 */
export function SplitManagerScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const updateProgram = useActiveSessionStore((s) => s.updateProgram);

  const activeProgram = useMemo<TrainingProgram>(
    () => profile?.program ?? createFullBody3DayProgram(null),
    [profile?.program]
  );
  const [draft, setDraft] = useState<TrainingProgram>(activeProgram);
  const [savedHint, setSavedHint] = useState(false);

  const cycleDaySlot = (weekdayKey: string): void => {
    haptics.lightTick();
    setSavedHint(false);
    const currentSlot = draft.weekSchedule[weekdayKey];
    const dayIds = draft.days.map((d) => d.id);
    let nextSlot: ProgramScheduleSlot;

    if (!currentSlot || currentSlot.rest) {
      nextSlot = { dayId: dayIds[0] };
    } else {
      const idx = dayIds.indexOf(currentSlot.dayId ?? '');
      if (idx === -1 || idx === dayIds.length - 1) {
        nextSlot = { rest: true };
      } else {
        nextSlot = { dayId: dayIds[idx + 1] };
      }
    }

    setDraft((prev) => {
      const nextSchedule = {
        ...prev.weekSchedule,
        [weekdayKey]: nextSlot,
      };
      return {
        ...prev,
        weekSchedule: nextSchedule,
        targets: deriveProgramTargets(
          { weekSchedule: nextSchedule, days: prev.days },
          profile?.customExercises ?? []
        ),
      };
    });
  };

  const adjustLiftSets = (dayId: string, exerciseId: string, delta: 1 | -1): void => {
    haptics.clockTick();
    setSavedHint(false);
    setDraft((prev) => {
      const nextDays = prev.days.map((day) => {
        if (day.id !== dayId) return day;
        return {
          ...day,
          lifts: day.lifts.map((lift) => {
            if (lift.exerciseId !== exerciseId) return lift;
            const nextSets = Math.max(1, Math.min(8, lift.sets + delta));
            return { ...lift, sets: nextSets };
          }),
        };
      });
      return {
        ...prev,
        days: nextDays,
        targets: deriveProgramTargets(
          { weekSchedule: prev.weekSchedule, days: nextDays },
          profile?.customExercises ?? []
        ),
      };
    });
  };

  const cycleLiftRepRange = (dayId: string, exerciseId: string): void => {
    haptics.lightTick();
    setSavedHint(false);
    setDraft((prev) => {
      const nextDays = prev.days.map((day) => {
        if (day.id !== dayId) return day;
        return {
          ...day,
          lifts: day.lifts.map((lift) => {
            if (lift.exerciseId !== exerciseId) return lift;
            const currentIdx = REP_RANGE_PRESETS.findIndex(
              (p) => p.min === lift.repMin && p.max === lift.repMax
            );
            const nextPreset =
              REP_RANGE_PRESETS[(currentIdx + 1) % REP_RANGE_PRESETS.length] ??
              REP_RANGE_PRESETS[1]!;
            return { ...lift, repMin: nextPreset.min, repMax: nextPreset.max };
          }),
        };
      });
      return {
        ...prev,
        days: nextDays,
      };
    });
  };

  const handleSave = async (): Promise<void> => {
    haptics.workoutSaved();
    await updateProgram(draft);
    setSavedHint(true);
  };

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
        <Button label="Save split" tier="primary" compact onPress={() => void handleSave()} />
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
      >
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
            PROGRAM BUILDER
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
            {draft.name}
          </Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.surface1,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.sectionTitle,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.bold,
              },
            ]}
          >
            Weekly cadence
          </Text>
          <Text
            style={[
              styles.subText,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.regular,
              },
            ]}
          >
            Tap any weekday to cycle between your training days and Rest.
          </Text>

          {savedHint && (
            <View
              style={[
                styles.savedStrip,
                {
                  backgroundColor: tokens.color.accent.emberTint,
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <View
                style={[
                  styles.savedRail,
                  { backgroundColor: tokens.color.accent.ember },
                ]}
              />
              <Text
                style={[
                  styles.savedCopy,
                  {
                    color: tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                WEEKLY SPLIT SAVED TO VAULT
              </Text>
            </View>
          )}

          <View style={styles.weekdayList}>
            {WEEKDAYS.map((wd, idx) => {
              const slot = draft.weekSchedule[wd.key];
              const assignedDay = slot?.dayId
                ? draft.days.find((d) => d.id === slot.dayId) ?? null
                : null;

              return (
                <Pressable
                  key={wd.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Change ${wd.label} workout`}
                  onPress={() => cycleDaySlot(wd.key)}
                  style={({ pressed }) => [
                    styles.dayRow,
                    {
                      backgroundColor: pressed ? tokens.color.bg.surface2 : 'transparent',
                    },
                    idx > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: tokens.color.border.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayLabel,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    {wd.label}
                  </Text>
                  <Text
                    style={[
                      styles.slotLabel,
                      {
                        color: assignedDay
                          ? tokens.color.accent.ember
                          : tokens.color.text.muted,
                        fontFamily: assignedDay
                          ? tokens.typography.family.monoBold
                          : tokens.typography.family.mono,
                        fontWeight: assignedDay
                          ? tokens.typography.weight.bold
                          : tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {assignedDay ? assignedDay.title : 'Rest'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Forged Program Day Builder Cards */}
        {draft.days.map((day) => {
          const totalSets = day.lifts.reduce((sum, l) => sum + l.sets, 0);
          return (
            <View
              key={day.id}
              style={[
                styles.card,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderRadius: tokens.radius.card,
                  boxShadow: tokens.shadow.surface,
                },
              ]}
            >
              <View style={styles.dayHeaderRow}>
                <Text
                  style={[
                    styles.sectionTitle,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {day.title}
                </Text>
                <Text
                  style={[
                    styles.daySetsTotal,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {`${day.lifts.length} lifts · ${totalSets} sets`}
                </Text>
              </View>

              <View style={styles.weekdayList}>
                {day.lifts.map((lift, idx) => {
                  const def = getExerciseById(lift.exerciseId, profile?.customExercises ?? []);
                  return (
                    <View
                      key={`${day.id}_${lift.exerciseId}`}
                      style={[
                        styles.liftRow,
                        idx > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: tokens.color.border.hairline,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.liftName,
                          {
                            color: tokens.color.text.primary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        {def?.name ?? lift.exerciseId}
                      </Text>

                      <View style={styles.liftControls}>
                        <View
                          style={[
                            styles.stepperWell,
                            {
                              backgroundColor: tokens.color.bg.well,
                              borderRadius: tokens.radius.sm,
                              boxShadow: tokens.shadow.well,
                            },
                          ]}
                        >
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease sets for ${def?.name ?? lift.exerciseId}`}
                            hitSlop={4}
                            onPress={() => adjustLiftSets(day.id, lift.exerciseId, -1)}
                            style={styles.stepBtn}
                          >
                            <Text
                              style={[
                                styles.stepGlyph,
                                {
                                  color: tokens.color.text.secondary,
                                  fontFamily: tokens.typography.family.monoBold,
                                  fontWeight: tokens.typography.weight.bold,
                                },
                              ]}
                            >
                              −
                            </Text>
                          </Pressable>
                          <Text
                            style={[
                              styles.stepVal,
                              {
                                color: tokens.color.text.primary,
                                fontFamily: tokens.typography.family.monoBold,
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {`${lift.sets}s`}
                          </Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase sets for ${def?.name ?? lift.exerciseId}`}
                            hitSlop={4}
                            onPress={() => adjustLiftSets(day.id, lift.exerciseId, 1)}
                            style={styles.stepBtn}
                          >
                            <Text
                              style={[
                                styles.stepGlyph,
                                {
                                  color: tokens.color.text.secondary,
                                  fontFamily: tokens.typography.family.monoBold,
                                  fontWeight: tokens.typography.weight.bold,
                                },
                              ]}
                            >
                              +
                            </Text>
                          </Pressable>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Cycle rep range for ${def?.name ?? lift.exerciseId}`}
                          hitSlop={4}
                          onPress={() => cycleLiftRepRange(day.id, lift.exerciseId)}
                          style={({ pressed }) => [
                            styles.repChip,
                            {
                              backgroundColor: pressed
                                ? tokens.color.bg.surface2
                                : tokens.color.bg.well,
                              borderRadius: tokens.radius.sm,
                              boxShadow: tokens.shadow.well,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.liftMeta,
                              {
                                color: tokens.color.text.secondary,
                                fontFamily: tokens.typography.family.mono,
                                fontWeight: tokens.typography.weight.regular,
                              },
                            ]}
                          >
                            {`${lift.repMin}–${lift.repMax}r`}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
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
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 14,
  },
  editorialHeader: {
    gap: 4,
    paddingHorizontal: 2,
  },
  kicker: {
    fontSize: 10,
    letterSpacing: 1.0,
  },
  heroTitle: {
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.6,
  },
  card: {
    padding: 16,
    gap: 10,
  },
  dayHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 8,
  },
  daySetsTotal: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    fontSize: 17,
  },
  subText: {
    fontSize: 13,
    lineHeight: 18,
  },
  savedStrip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  savedRail: {
    width: 2.5,
  },
  savedCopy: {
    fontSize: 11,
    letterSpacing: 0.8,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  weekdayList: {
    gap: 0,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    minHeight: 50,
  },
  dayLabel: {
    fontSize: 15,
  },
  slotLabel: {
    fontSize: 13,
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 11,
    minHeight: 54,
  },
  liftName: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
  liftControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepperWell: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 36,
    paddingHorizontal: 2,
  },
  stepBtn: {
    width: 30,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepGlyph: {
    fontSize: 15,
  },
  stepVal: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  repChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liftMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
