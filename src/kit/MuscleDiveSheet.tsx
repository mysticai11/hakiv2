import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TrueSheet } from '@lodev09/react-native-true-sheet';
import Svg, { Path } from 'react-native-svg';
import { formatLoadWithUnit } from '../domain/formatters';
import type { WeightUnit } from '../domain/types';
import { haptics } from '../native/haptics';
import { registerOpenSheet, unregisterOpenSheet } from '../navigation/sheetRegistry';
import { useTheme } from '../theme';
import { TactileButton } from './TactileButton';

export interface MuscleDiveExerciseSummary {
  readonly id: string;
  readonly name: string;
  readonly setsLabel: string;
}

export interface MuscleDiveSheetProps {
  readonly visible: boolean;
  readonly muscleTitle: string;
  readonly bestE1rmKg: number | null;
  readonly lastWeightKg: number | null;
  readonly lastReps: number;
  readonly unit: WeightUnit;
  readonly exercises: readonly MuscleDiveExerciseSummary[];
  readonly onDismiss: () => void;
  readonly onStartMuscle: () => void;
  readonly onOpenHistory: () => void;
  readonly onSelectExercise?: (exerciseId: string) => void;
}

const SHEET_ID = 'muscle-dive-sheet';

/**
 * Tactile `TrueSheet` anatomy inspection drawer wired to the 4-level Android Back Arbiter.
 */
export function MuscleDiveSheet({
  visible,
  muscleTitle,
  bestE1rmKg,
  lastWeightKg,
  lastReps,
  unit,
  exercises,
  onDismiss,
  onStartMuscle,
  onOpenHistory,
  onSelectExercise,
}: MuscleDiveSheetProps): React.JSX.Element {
  const sheetRef = useRef<TrueSheet>(null);
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();

  useEffect(() => {
    if (visible) {
      registerOpenSheet(SHEET_ID, () => {
        void sheetRef.current?.dismiss();
      });
      void sheetRef.current?.present();
    } else {
      unregisterOpenSheet(SHEET_ID);
      void sheetRef.current?.dismiss();
    }
    return () => {
      unregisterOpenSheet(SHEET_ID);
    };
  }, [visible]);

  const e1rmText = formatLoadWithUnit(bestE1rmKg, unit);
  const lastText =
    lastWeightKg !== null && lastReps > 0
      ? `${formatLoadWithUnit(lastWeightKg, unit)} × ${lastReps}`
      : '—';

  return (
    <TrueSheet
      ref={sheetRef}
      name={SHEET_ID}
      detents={['auto', 0.72]}
      cornerRadius={radii.sheet}
      backgroundColor={palette.surface}
      grabber
      dimmed
      onDidDismiss={() => {
        unregisterOpenSheet(SHEET_ID);
        onDismiss();
      }}
    >
      <View
        style={[
          styles.content,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.xl,
          },
        ]}
      >
        <Text
          style={{
            color: palette.inkPrimary,
            fontFamily: fonts.displayMedium,
            fontSize: typeScale.sheetTitle.fontSize,
            lineHeight: typeScale.sheetTitle.lineHeight,
            letterSpacing: typeScale.sheetTitle.letterSpacing,
          }}
        >
          {muscleTitle}
        </Text>

        <View
          style={[
            styles.metaRow,
            {
              borderBottomColor: palette.hairline,
              marginTop: spacing.xs,
              paddingBottom: spacing.md,
              gap: spacing.lg,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            Best E1RM{' '}
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.sansSemiBold }]}>
              {e1rmText}
            </Text>
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
            }}
          >
            Last{' '}
            <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.sansSemiBold }]}>
              {lastText}
            </Text>
          </Text>
        </View>

        <View>
          {exercises.map((ex, idx) => (
            <Pressable
              key={ex.id}
              accessibilityRole="button"
              accessibilityLabel={`Select ${ex.name}`}
              onPress={() => {
                haptics.keyTap();
                onSelectExercise?.(ex.id);
              }}
              style={[
                styles.exerciseRow,
                {
                  minHeight: targets.primary,
                  borderBottomColor: palette.hairline,
                  borderBottomWidth: idx < exercises.length - 1 ? 1 : 0,
                  paddingVertical: spacing.sm,
                },
              ]}
            >
              <View style={styles.exerciseCopy}>
                <Text
                  style={{
                    color: palette.inkPrimary,
                    fontFamily: fonts.sansMedium,
                    fontSize: typeScale.rowTitle.fontSize,
                    lineHeight: typeScale.rowTitle.lineHeight,
                  }}
                >
                  {ex.name}
                </Text>
                <Text
                  style={[
                    styles.tabnum,
                    {
                      color: palette.inkSecondary,
                      fontFamily: fonts.sansRegular,
                      fontSize: typeScale.meta.fontSize,
                      marginTop: spacing.xxs / 2,
                    },
                  ]}
                >
                  {ex.setsLabel}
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

        <View style={[styles.actionsRow, { marginTop: spacing.md, gap: spacing.sm }]}>
          <TactileButton
            label={`Start ${muscleTitle.split(' ')[0] ?? muscleTitle}`}
            variant="primary"
            style={styles.primaryCol}
            onPress={() => {
              void sheetRef.current?.dismiss();
              onStartMuscle();
            }}
          />
          <TactileButton
            label="History"
            variant="secondary"
            style={styles.secondaryCol}
            onPress={() => {
              void sheetRef.current?.dismiss();
              onOpenHistory();
            }}
          />
        </View>
      </View>
    </TrueSheet>
  );
}

const styles = StyleSheet.create({
  content: {},
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderBottomWidth: 1,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  exerciseCopy: {
    flex: 1,
    paddingEnd: 12,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primaryCol: {
    flex: 1.4,
  },
  secondaryCol: {
    flex: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
