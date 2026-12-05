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
import { Button } from '../../src/ui/primitives/Button';

const WEEKDAYS = WEEKDAY_LABELS.map((w) => ({
  key: String(w.day),
  label: w.label,
}));

/**
 * Weekly Split Manager (Stage 6 M6.3):
 * - Allows assigning any Program Day or Rest to each Mon–Sun slot.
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
          Weekly split
        </Text>
        <Button label="Save" tier="primary" compact onPress={() => void handleSave()} />
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.card,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <Text
            style={[
              styles.sectionTitle,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
              },
            ]}
          >
            {draft.name}
          </Text>
          <Text style={[styles.subText, { color: tokens.color.text.secondary }]}>
            Tap any weekday to cycle between your training days and Rest.
          </Text>

          {savedHint && (
            <Text style={[styles.savedCopy, { color: tokens.color.accent.ember }]}>
              Weekly split saved to vault.
            </Text>
          )}

          {WEEKDAYS.map((wd) => {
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
                style={[
                  styles.dayRow,
                  {
                    backgroundColor: tokens.color.bg.well,
                    borderColor: assignedDay
                      ? tokens.color.border.selected
                      : tokens.color.border.hairline,
                    borderRadius: tokens.radius.sm,
                  },
                ]}
              >
                <Text style={[styles.dayLabel, { color: tokens.color.text.primary }]}>
                  {wd.label}
                </Text>
                <Text
                  style={[
                    styles.slotLabel,
                    {
                      color: assignedDay
                        ? tokens.color.accent.ember
                        : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {assignedDay ? assignedDay.title : 'Rest'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Program Day Lifts Preview */}
        {draft.days.map((day) => (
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
            <Text
              style={[
                styles.sectionTitle,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                },
              ]}
            >
              {day.title}
            </Text>
            {day.lifts.map((lift) => {
              const def = getExerciseById(lift.exerciseId, profile?.customExercises ?? []);
              return (
                <View key={`${day.id}_${lift.exerciseId}`} style={styles.liftRow}>
                  <Text
                    numberOfLines={2}
                    style={[styles.liftName, { color: tokens.color.text.primary }]}
                  >
                    {def?.name ?? lift.exerciseId}
                  </Text>
                  <Text
                    style={[
                      styles.liftMeta,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {`${lift.sets} × ${lift.repMin}–${lift.repMax}`}
                  </Text>
                </View>
              );
            })}
          </View>
        ))}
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
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 14,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  subText: {
    fontSize: 13,
    lineHeight: 18,
  },
  savedCopy: {
    fontSize: 13,
    fontWeight: '600',
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
  },
  dayLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  slotLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  liftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 4,
  },
  liftName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  liftMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
