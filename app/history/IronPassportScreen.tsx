import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { passport } from '../../src/domain';
import {
  formatDateShort,
  formatIntegerWithCommas,
  formatLoadWithUnit,
  formatTonnage,
} from '../../src/domain/formatters';
import { ArchivalPixelSeal, EditorialSurface } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { useTheme } from '../../src/theme';

export interface IronPassportScreenProps {
  readonly onBack: () => void;
}

/**
 * Strength Record & Lifetime Iron Passport (`AGENTS.md` §6):
 * Renders calm factual milestones (`16×16` pixel-foil archival seals) with zero XP inflation:
 * lifetime workouts/sets/tonnage, Club SBD total, Plate & Bodyweight milestones, and Chapters.
 */
export function IronPassportScreen({ onBack }: IronPassportScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const chapters = useV3EnginesStore((s) => s.chapters);

  const model = useMemo(
    () =>
      passport.computePassport({
        workouts: profile?.workouts ?? [],
        weights: profile?.weights ?? [],
        chapters,
        customExercises: profile?.customExercises ?? [],
      }),
    [profile?.workouts, profile?.weights, chapters, profile?.customExercises]
  );

  return (
    <EditorialSurface>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.sm),
          paddingHorizontal: spacing.xl,
          paddingBottom: Math.max(insets.bottom, spacing.xxl * 2),
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Pressable
            testID="passport-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Back to History"
            onPress={() => {
              haptics.lightTick();
              onBack();
            }}
            style={[styles.backBtn, { minHeight: targets.min }]}
          >
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansMedium, fontSize: typeScale.body.fontSize }}>
              ‹ History
            </Text>
          </Pressable>
        </View>

        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: palette.inkPrimary,
                fontFamily: fonts.displayMedium,
                fontSize: typeScale.heroTitle.fontSize,
                lineHeight: typeScale.heroTitle.lineHeight,
              }}
            >
              Strength Record
            </Text>
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize, marginTop: 2 }}>
              {`${model.achievedStamps.length} of ${model.stamps.length} archival stamps earned`}
            </Text>
          </View>
          <ArchivalPixelSeal seal="club" size={48} label="RECORD" />
        </View>

        {/* Lifetime Totals */}
        <View
          testID="passport-lifetime-card"
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.sm,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            LIFETIME TOTALS
          </Text>
          <View style={styles.statGrid}>
            <View>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                WORKOUTS
              </Text>
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                {formatIntegerWithCommas(model.lifetime.workouts)}
              </Text>
            </View>
            <View>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                SETS
              </Text>
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                {formatIntegerWithCommas(model.lifetime.sets)}
              </Text>
            </View>
            <View>
              <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }}>
                TONNAGE
              </Text>
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoBold, fontSize: typeScale.rowTitle.fontSize }]}>
                {formatTonnage(model.lifetime.tonnageKg, unit, { compactTonnes: true }).compact}
              </Text>
            </View>
          </View>
          <Text style={[styles.tabnum, { color: palette.accent, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }]}>
            {`Combined Squat + Bench + Deadlift est. total: ${formatLoadWithUnit(model.clubTotalKg, unit)}`}
          </Text>
        </View>

        {/* Archival Stamps */}
        <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
          MILESTONE STAMPS
        </Text>
        <View style={{ gap: spacing.xs }}>
          {model.stamps.map((stamp) => {
            const achieved = Boolean(stamp.achievedDateKey);
            return (
              <View
                key={stamp.id}
                testID={`stamp-${stamp.id}`}
                style={[
                  styles.stampRow,
                  {
                    backgroundColor: achieved ? palette.surface : palette.well,
                    borderColor: achieved ? palette.accentBorder : palette.wellBorder,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <ArchivalPixelSeal
                  seal={stamp.kind === 'club' ? 'club' : stamp.kind === 'bw_multiple' ? 'pr' : 'plate'}
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: achieved ? palette.inkPrimary : palette.inkSecondary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                    {stamp.label}
                  </Text>
                  <Text style={[styles.tabnum, { color: achieved ? palette.sage : palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                    {stamp.achievedDateKey
                      ? `Earned ${formatDateShort(stamp.achievedDateKey)}`
                      : `Best so far: ${formatLoadWithUnit(stamp.bestKg, unit)} (${Math.round(stamp.progress * 100)}%)`}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

        {model.chapters.length > 0 ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
              COMPLETED CHAPTERS
            </Text>
            {model.chapters.map((ch) => (
              <View
                key={ch.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.hairline,
                    borderRadius: radii.md,
                    padding: spacing.md,
                    gap: 2,
                  },
                ]}
              >
                <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                  {ch.name}
                </Text>
                <Text style={{ color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize }}>
                  {`${ch.workoutCount} sessions  /  ${ch.totalSets} working sets  /  ${formatDateShort(ch.startDateKey)} – ${formatDateShort(ch.endDateKey)}`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    justifyContent: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  card: {
    borderWidth: 1,
  },
  statGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  stampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
