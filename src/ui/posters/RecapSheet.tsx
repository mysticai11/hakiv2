import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  buildMonthlyRecapModel,
  buildWeeklyRecapModel,
} from '../../domain/posters';
import { getLocalDateKey } from '../../domain/program';
import { renderAndExportRecapPoster } from '../../graphics/posters/skiaPosterRenderer';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../primitives/Button';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface RecapSheetProps {
  readonly visible: boolean;
  readonly initialKind?: 'weekly' | 'monthly';
  readonly onClose: () => void;
}

/**
 * Weekly & Monthly Recap Poster Sheet (Stage 6 M6.2):
 * - Weekly Recap adapts cleanly for 1–3 session weeks with a 7-day Mon–Sun bar chart.
 * - Monthly Recap uses strict calendar month (`DEC-2`) with fixed 2×2 aggregate grid.
 * - Exports 1080×1350 Skia PNG with bundled `.ttf` fonts.
 */
export function RecapSheet({
  visible,
  initialKind = 'weekly',
  onClose,
}: RecapSheetProps): React.JSX.Element {
  const tokens = useTheme();
  const profile = useActiveSessionStore((s) => s.profile);
  const unit = usePreferencesStore((s) => s.unit);
  const themeMode = usePreferencesStore((s) => s.theme);

  const [kind, setKind] = useState<'weekly' | 'monthly'>(initialKind);
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const workouts = useMemo(() => profile?.workouts ?? [], [profile?.workouts]);
  const customExercises = useMemo(() => profile?.customExercises ?? [], [profile?.customExercises]);

  const weeklyModel = useMemo(
    () =>
      buildWeeklyRecapModel({
        workouts,
        anchorDateKey: todayKey,
        unit,
        customExercises,
      }),
    [workouts, todayKey, unit, customExercises]
  );

  const monthlyModel = useMemo(
    () =>
      buildMonthlyRecapModel({
        workouts,
        monthPrefix: todayKey.slice(0, 7),
        unit,
        customExercises,
      }),
    [workouts, todayKey, unit, customExercises]
  );

  const handleExport = async (action: 'save' | 'share'): Promise<void> => {
    if (exporting) return;
    setExporting(true);
    setToastMsg(null);
    try {
      const res = await renderAndExportRecapPoster({
        kind,
        weekly: weeklyModel,
        monthly: monthlyModel,
        themeMode,
        action,
      });
      haptics.workoutSaved();
      if (action === 'save') {
        setToastMsg(res.savedToGallery ? 'Saved to Gallery' : res.fallbackMessage ?? 'Recap ready');
      } else if (res.fallbackMessage) {
        setToastMsg(res.fallbackMessage);
      }
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to export recap.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SheetScaffold
      visible={visible}
      title="Training recap"
      subtitle={kind === 'weekly' ? weeklyModel.rangeLabel : monthlyModel.monthLabel}
      onClose={onClose}
      footer={
        <View style={styles.exportRow}>
          <View style={styles.flexOne}>
            <Button
              label={exporting ? 'Rendering…' : 'Save PNG'}
              tier="primary"
              fullWidth
              disabled={exporting}
              onPress={() => void handleExport('save')}
            />
          </View>
          <View style={styles.flexOne}>
            <Button
              label="Share"
              tier="secondary"
              fullWidth
              disabled={exporting}
              onPress={() => void handleExport('share')}
            />
          </View>
        </View>
      }
    >
      <View style={styles.stack}>
        <SegmentedControl<'weekly' | 'monthly'>
          value={kind}
          onChange={(v) => {
            setKind(v);
            setToastMsg(null);
          }}
          options={[
            { value: 'weekly', label: 'This week' },
            { value: 'monthly', label: 'This month' },
          ]}
        />

        {/* Preview Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: tokens.color.bg.well,
              borderColor: tokens.color.border.hairline,
              borderRadius: tokens.radius.card,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text
              style={[
                styles.brandMono,
                {
                  color: tokens.color.accent.ember,
                  fontFamily: tokens.typography.family.monoBold,
                },
              ]}
            >
              | HAKI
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
              {kind === 'weekly' ? 'WEEKLY RECAP' : 'MONTHLY RECAP'}
            </Text>
          </View>

          {kind === 'weekly' ? (
            <>
              <Text
                style={[
                  styles.recapTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {weeklyModel.rangeLabel}
              </Text>

              {/* 7-Day Activity Bar Chart */}
              <View
                style={[
                  styles.barChart,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                {weeklyModel.dayBars.map((d) => (
                  <View key={d.dateKey} style={styles.barCol}>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: d.isActive ? `${Math.round(d.barRatio * 100)}%` : 4,
                            backgroundColor: d.isActive
                              ? tokens.color.accent.ember
                              : tokens.color.border.subtle,
                            borderRadius: tokens.radius.xs,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.dayLabel,
                        {
                          color: d.isActive
                            ? tokens.color.text.primary
                            : tokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {d.weekdayShort.slice(0, 1)}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.grid}>
                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: tokens.color.bg.card,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
                    Sessions
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {weeklyModel.sessionCount}
                  </Text>
                </View>

                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: tokens.color.bg.card,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
                    Working sets
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {weeklyModel.totalWorkingSets}
                  </Text>
                </View>

                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: tokens.color.bg.card,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
                    Tonnage
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {weeklyModel.totalVolumeLabel}
                  </Text>
                </View>

                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: tokens.color.bg.card,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.sm,
                    },
                  ]}
                >
                  <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
                    New PRs
                  </Text>
                  <Text
                    style={[
                      styles.tileValue,
                      {
                        color: tokens.color.accent.ember,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {weeklyModel.totalPRs}
                  </Text>
                </View>
              </View>

              {weeklyModel.topMuscles.length > 0 && (
                <Text
                  style={[
                    styles.topMuscles,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`Top muscles · ${weeklyModel.topMuscles.join(' · ')}`}
                </Text>
              )}
            </>
          ) : (
            <>
              <Text
                style={[
                  styles.recapTitle,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {monthlyModel.monthLabel}
              </Text>

              <View style={styles.grid}>
                {monthlyModel.gridCells.map((cell) => (
                  <View
                    key={cell.label}
                    style={[
                      styles.tile,
                      {
                        backgroundColor: tokens.color.bg.card,
                        borderColor: tokens.color.border.hairline,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text style={[styles.tileLabel, { color: tokens.color.text.muted }]}>
                      {cell.label}
                    </Text>
                    <Text
                      style={[
                        styles.tileValue,
                        {
                          color: tokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                        },
                      ]}
                    >
                      {cell.value}
                    </Text>
                  </View>
                ))}
              </View>

              {monthlyModel.topMuscles.length > 0 && (
                <Text
                  style={[
                    styles.topMuscles,
                    {
                      color: tokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  {`Top muscles · ${monthlyModel.topMuscles.join(' · ')}`}
                </Text>
              )}
            </>
          )}
        </View>

        {toastMsg && (
          <View
            style={[
              styles.toastBanner,
              {
                backgroundColor: tokens.color.accent.emberSoft,
                borderColor: tokens.color.border.accent,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text
              style={[
                styles.toastText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                },
              ]}
            >
              {toastMsg}
            </Text>
          </View>
        )}
      </View>
    </SheetScaffold>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: 14,
  },
  flexOne: {
    flex: 1,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  card: {
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandMono: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  metaMono: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  recapTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    height: 112,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: 14,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
  },
  dayLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  tile: {
    width: '48.5%',
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  tileValue: {
    fontSize: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  topMuscles: {
    fontSize: 12,
    fontWeight: '600',
  },
  toastBanner: {
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  toastText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
