import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { formatDateShort, formatDuration, formatTonnage } from '../../src/domain/formatters';
import { loadModes } from '../../src/domain';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';

export interface HistoryScreenProps {
  readonly onOpenWorkoutDetail: (workoutId: string) => void;
  readonly onOpenBodyTrend: () => void;
  readonly onOpenIronPassport: () => void;
  readonly onOpenSettings: () => void;
}

/**
 * Quiet History Logbook (`History` Tab — Phase 3A/3B):
 * Displays past workouts with mode-aware tonnage via FlashList + cleanly pushed tiles
 * for `Weight Trend` and `Strength Record` (`IronPassport`). Honest empty state when unlogged.
 */
export function HistoryScreen({
  onOpenWorkoutDetail,
  onOpenBodyTrend,
  onOpenIronPassport,
  onOpenSettings,
}: HistoryScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);

  const workouts = useMemo(
    () =>
      [...(profile?.workouts ?? [])].sort((a, b) =>
        b.dateKey.localeCompare(a.dateKey) || (b.startTime ?? '').localeCompare(a.startTime ?? '')
      ),
    [profile?.workouts]
  );

  const loadCtx = useMemo(
    () => ({
      customExercises: profile?.customExercises ?? [],
      weights: profile?.weights ?? [],
    }),
    [profile?.customExercises, profile?.weights]
  );

  const header = (
    <View style={{ gap: spacing.lg, marginBottom: spacing.md }}>
      <View style={styles.headerBar}>
        <View style={styles.titleCol}>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            History
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              marginTop: spacing.xxs,
            }}
          >
            Past workouts, bodyweight trend, and strength milestones.
          </Text>
        </View>

        <Pressable
          testID="history-settings-btn"
          accessibilityRole="button"
          accessibilityLabel="Open preferences and vault settings"
          onPress={() => {
            haptics.lightTick();
            onOpenSettings();
          }}
          style={[
            styles.settingsBtn,
            {
              minWidth: targets.min,
              minHeight: targets.min,
              borderRadius: radii.pill,
              backgroundColor: palette.surface,
              borderColor: palette.hairlineStrong,
            },
          ]}
        >
          <Svg width={18} height={18} viewBox="0 0 18 18" fill="none">
            <Circle cx="9" cy="9" r="3" stroke={palette.inkPrimary} strokeWidth="1.5" />
            <Circle
              cx="9"
              cy="9"
              r="6.5"
              stroke={palette.inkSecondary}
              strokeWidth="1.3"
              strokeDasharray="2.5 2.5"
            />
          </Svg>
        </Pressable>
      </View>

      {/* Vast Two-Up Pushed Destinations */}
      <View style={[styles.twoUp, { gap: spacing.sm }]}>
        <Pressable
          testID="history-body-trend-btn"
          accessibilityRole="button"
          accessibilityLabel="Open Weight Trend and measurements"
          onPress={() => {
            haptics.keyTap();
            onOpenBodyTrend();
          }}
          style={[
            styles.pushTile,
            elevation.surface,
            {
              minHeight: targets.primary * 1.4,
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.rowTitle.fontSize,
            }}
          >
            Weight Trend
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            Goal dates &amp; tape
          </Text>
        </Pressable>

        <Pressable
          testID="history-passport-btn"
          accessibilityRole="button"
          accessibilityLabel="Open Strength Record and milestones"
          onPress={() => {
            haptics.keyTap();
            onOpenIronPassport();
          }}
          style={[
            styles.pushTile,
            elevation.surface,
            {
              minHeight: targets.primary * 1.4,
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderTopColor: palette.specularRim,
              borderRadius: radii.lg,
              padding: spacing.md,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.rowTitle.fontSize,
            }}
          >
            Strength Record
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.meta.fontSize,
              marginTop: 2,
            }}
          >
            All-time milestones
          </Text>
        </Pressable>
      </View>

      <Text
        style={{
          color: palette.inkTertiary,
          fontFamily: fonts.monoMedium,
          fontSize: typeScale.monoMicro.fontSize,
        }}
      >
        WORKOUT LOGBOOK
      </Text>
    </View>
  );

  return (
    <FlashList
      data={workouts}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={header}
      contentContainerStyle={{
        paddingTop: Math.max(insets.top, spacing.md),
        paddingHorizontal: spacing.xl,
        paddingBottom: spacing.xxl * 2,
      }}
      ListEmptyComponent={
        <View
          style={[
            styles.emptyCard,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.lg,
            },
          ]}
        >
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.sansSemiBold,
              fontSize: typeScale.rowTitle.fontSize,
            }}
          >
            No workouts recorded yet
          </Text>
          <Text
            style={{
              color: palette.inkSecondary,
              fontFamily: fonts.sansRegular,
              fontSize: typeScale.body.fontSize,
              marginTop: spacing.xs,
            }}
          >
            Finish a session from Train or import past logs in Settings to build your history.
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const tonnageKg = loadModes.getWorkoutTonnageWithModes(item, {
          ...loadCtx,
          dateKey: item.dateKey,
        });
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Inspect ${item.name} from ${formatDateShort(item.dateKey)}`}
            onPress={() => {
              haptics.keyTap();
              onOpenWorkoutDetail(item.id);
            }}
            style={[
              styles.workoutRow,
              elevation.surface,
              {
                minHeight: targets.primary * 1.25,
                backgroundColor: palette.surface,
                borderColor: palette.hairline,
                borderTopColor: palette.specularRim,
                borderRadius: radii.lg,
                padding: spacing.md,
                marginBottom: spacing.sm,
                gap: spacing.sm,
              },
            ]}
          >
            <View style={styles.titleCol}>
              <Text
                style={{
                  color: palette.inkPrimary,
                  fontFamily: fonts.sansSemiBold,
                  fontSize: typeScale.rowTitle.fontSize,
                }}
              >
                {item.name}
              </Text>
              <Text
                style={[
                  styles.tabnum,
                  {
                    color: palette.inkSecondary,
                    fontFamily: fonts.monoRegular,
                    fontSize: typeScale.monoMeta.fontSize,
                    marginTop: 2,
                  },
                ]}
              >
                {`${formatDateShort(item.dateKey)}  /  ${formatTonnage(tonnageKg, unit).compact}  /  ${formatDuration(item.durationMinutes)}`}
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
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
  },
  settingsBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  twoUp: {
    flexDirection: 'row',
  },
  pushTile: {
    flex: 1,
    borderWidth: 1,
    justifyContent: 'center',
  },
  emptyCard: {
    borderWidth: 1,
  },
  workoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
