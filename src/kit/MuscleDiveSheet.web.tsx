import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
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
 * Web preview fallback for `MuscleDiveSheet` avoiding optional DOM peer `@radix-ui/react-dialog`
 * required by `TrueSheet.web.js`, while preserving native Android/iOS `TrueSheet` in `MuscleDiveSheet.tsx`.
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
  const { palette, fonts, typeScale, radii, spacing, targets } = useTheme();

  useEffect(() => {
    if (visible) {
      registerOpenSheet(SHEET_ID, onDismiss);
    } else {
      unregisterOpenSheet(SHEET_ID);
    }
    return () => {
      unregisterOpenSheet(SHEET_ID);
    };
  }, [visible, onDismiss]);

  const e1rmText = formatLoadWithUnit(bestE1rmKg, unit);
  const lastText =
    lastWeightKg !== null && lastReps > 0
      ? `${formatLoadWithUnit(lastWeightKg, unit)} × ${lastReps}`
      : '—';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={[styles.backdrop, { backgroundColor: palette.scrim }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close muscle dive sheet"
          style={styles.dismissArea}
          onPress={onDismiss}
        />
        <View
          style={[
            styles.sheetCard,
            {
              backgroundColor: palette.surface,
              borderTopColor: palette.hairlineStrong,
              borderTopLeftRadius: radii.sheet,
              borderTopRightRadius: radii.sheet,
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.sm,
              paddingBottom: spacing.xl,
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: palette.hairlineStrong, marginBottom: spacing.md }]} />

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
                        marginTop: 2,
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
                onDismiss();
                onStartMuscle();
              }}
            />
            <TactileButton
              label="History"
              variant="secondary"
              style={styles.secondaryCol}
              onPress={() => {
                onDismiss();
                onOpenHistory();
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheetCard: {
    borderTopWidth: 1,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 99,
    alignSelf: 'center',
  },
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
