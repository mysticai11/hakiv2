import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { passport } from '../../src/domain';
import {
  formatDateShort,
  formatIntegerWithCommas,
  formatLoadWithUnit,
  formatTonnage,
} from '../../src/domain/formatters';
import { ArchivalPixelSeal, EditorialSurface, ScreenHeader, useBottomOverlayHeight } from '../../src/kit';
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
  const { palette, fonts, typeScale, radii, spacing, elevation } = useTheme();
  const bottomOverlayPadding = useBottomOverlayHeight();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const chapters = useV3EnginesStore((s) => s.chapters);
  const [selectedStampId, setSelectedStampId] = useState<string | null>(null);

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
          paddingHorizontal: spacing.xl,
          paddingBottom: bottomOverlayPadding,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="Strength Record"
          subtitle={`${model.achievedStamps.length} of ${model.stamps.length} archival stamps earned   Unlocked automatically by lifting milestones.`}
          backLabel="History"
          backTestID="passport-back-btn"
          onBack={onBack}
          rightActions={<ArchivalPixelSeal seal="club" size={48} label="RECORD" />}
        />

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
            const expanded = selectedStampId === stamp.id;
            return (
              <Pressable
                key={stamp.id}
                testID={`stamp-${stamp.id}`}
                accessibilityRole="button"
                accessibilityLabel={`${stamp.label}, ${achieved ? 'earned' : 'locked'}. Tap for criteria.`}
                onPress={() => {
                  haptics.lightTick();
                  setSelectedStampId((curr) => (curr === stamp.id ? null : stamp.id));
                }}
                style={[
                  styles.stampRow,
                  {
                    backgroundColor: achieved ? palette.surface : palette.well,
                    borderColor: expanded ? palette.accent : achieved ? palette.accentBorder : palette.wellBorder,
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
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: achieved ? palette.inkPrimary : palette.inkSecondary, fontFamily: fonts.sansSemiBold, fontSize: typeScale.rowTitle.fontSize }}>
                    {stamp.label}
                  </Text>
                  <Text style={[styles.tabnum, { color: achieved ? palette.sage : palette.inkTertiary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMicro.fontSize }]}>
                    {stamp.achievedDateKey
                      ? `Earned ${formatDateShort(stamp.achievedDateKey)}`
                      : `Best so far: ${formatLoadWithUnit(stamp.bestKg, unit)} (${Math.round(stamp.progress * 100)}%)`}
                  </Text>
                  {expanded ? (
                    <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.meta.fontSize, marginTop: 2 }}>
                      {achieved
                        ? stamp.thresholdKg
                          ? `Milestone completed at ${formatLoadWithUnit(stamp.thresholdKg, unit)}.`
                          : 'Milestone completed.'
                        : stamp.thresholdKg
                          ? `Reach ${formatLoadWithUnit(stamp.thresholdKg, unit)} on a qualifying working set to earn this stamp.`
                          : 'Log qualifying working sets to earn this stamp.'}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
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
                  {`${ch.workoutCount} sessions   ${ch.totalSets} working sets   ${formatDateShort(ch.startDateKey)} – ${formatDateShort(ch.endDateKey)}`}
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
