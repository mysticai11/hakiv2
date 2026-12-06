import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import {
  buildMonthlyRecapModel,
  buildWeeklyRecapModel,
} from '../../domain/posters';
import { getLocalDateKey } from '../../domain/program';
import type { ThemeMode } from '../../domain/types';
import { renderAndExportRecapPoster } from '../../graphics/posters/skiaPosterRenderer';
import { haptics } from '../../native/haptics';
import { useActiveSessionStore } from '../../state/activeSessionStore';
import { usePreferencesStore } from '../../state/preferencesStore';
import { useTheme } from '../../theme/ThemeProvider';
import { getThemeTokens } from '../../theme/tokens';
import { ShareIcon } from '../icons/HakiIcons';
import { SegmentedControl } from '../primitives/SegmentedControl';
import { SheetScaffold } from '../primitives/SheetScaffold';

export interface RecapSheetProps {
  readonly visible: boolean;
  readonly initialKind?: 'weekly' | 'monthly';
  readonly onClose: () => void;
}

/**
 * Borderless 2026 Weekly & Monthly Recap Poster Sheet:
 * - Supports Dark / Light poster export toggle.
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
  const appTheme = usePreferencesStore((s) => s.theme);

  const [kind, setKind] = useState<'weekly' | 'monthly'>(initialKind);
  const [posterTheme, setPosterTheme] = useState<ThemeMode>(appTheme);
  const [exporting, setExporting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const recapSwipeGesture = useMemo(() => {
    const swipeKind = (direction: -1 | 1): void => {
      const next: 'weekly' | 'monthly' = direction > 0 ? 'monthly' : 'weekly';
      if (next === kind) return;
      haptics.clockTick();
      setKind(next);
      setToastMsg(null);
    };
    return Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (Math.abs(event.translationX) >= 48) {
          scheduleOnRN(swipeKind, event.translationX < 0 ? 1 : -1);
        }
      });
  }, [kind]);

  const previewTokens = useMemo(() => getThemeTokens(posterTheme), [posterTheme]);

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
        themeMode: posterTheme,
        action,
      });
      if (res.status === 'written') {
        haptics.workoutSaved();
      } else {
        haptics.destructiveConfirm();
      }
      setToastMsg(
        res.fallbackMessage ??
          (res.status === 'written'
            ? action === 'save'
              ? 'Saved to Gallery.'
              : 'Share sheet opened.'
            : 'Unable to export recap.')
      );
    } catch (err) {
      setToastMsg(err instanceof Error ? err.message : 'Unable to export recap.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SheetScaffold
      visible={visible}
      title="Training Recap"
      subtitle={kind === 'weekly' ? weeklyModel.rangeLabel : monthlyModel.monthLabel}
      onClose={onClose}
      footer={
        <View style={styles.exportRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share training recap poster"
            disabled={exporting}
            onPress={() => void handleExport('share')}
            style={({ pressed }) => [
              styles.sharePrimaryBtn,
              {
                backgroundColor: exporting
                  ? tokens.color.bg.surface2
                  : pressed
                    ? tokens.color.bg.surface2
                    : tokens.color.control.primaryBg,
                borderRadius: tokens.radius.md,
                boxShadow: tokens.shadow.surface,
              },
            ]}
          >
            <ShareIcon
              size={16}
              color={exporting ? tokens.color.text.muted : tokens.color.control.primaryInk}
            />
            <Text
              style={[
                styles.sharePrimaryText,
                {
                  color: exporting ? tokens.color.text.muted : tokens.color.control.primaryInk,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {exporting ? 'Rendering…' : 'Share'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Save recap PNG"
            disabled={exporting}
            onPress={() => void handleExport('save')}
            style={({ pressed }) => [
              styles.saveSecondaryBtn,
              {
                backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                borderRadius: tokens.radius.md,
                borderColor: tokens.color.border.hairline,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              style={[
                styles.saveSecondaryText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.semibold,
                },
              ]}
            >
              Save
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={styles.stack}>
        <SegmentedControl<'weekly' | 'monthly'>
          compact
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
        <SegmentedControl<ThemeMode>
          compact
          value={posterTheme}
          onChange={setPosterTheme}
          options={[
            { value: 'dark', label: 'Dark' },
            { value: 'light', label: 'Light' },
          ]}
        />

        {/* Borderless Swiss Preview Sheet (swipe to toggle Weekly <-> Monthly) */}
        <GestureDetector gesture={recapSwipeGesture}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: previewTokens.color.bg.canvas,
              borderRadius: tokens.radius.card,
              boxShadow: tokens.shadow.surface,
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.brandBar,
                  { backgroundColor: previewTokens.color.accent.ember },
                ]}
              />
              <Text
                style={[
                  styles.brandMono,
                  {
                    color: previewTokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                HAKI
              </Text>
            </View>
            <Text
              style={[
                styles.metaMono,
                {
                  color: previewTokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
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
                    color: previewTokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {weeklyModel.rangeLabel}
              </Text>

              <View
                style={[
                  styles.barChart,
                  {
                    backgroundColor: previewTokens.color.bg.well,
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
                              ? previewTokens.color.accent.ember
                              : previewTokens.color.bg.surface2,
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
                            ? previewTokens.color.text.primary
                            : previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {d.weekdayShort.slice(0, 1)}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.grid}>
                {[
                  { label: 'SESSIONS', value: String(weeklyModel.sessionCount), accent: false },
                  { label: 'WORKING SETS', value: String(weeklyModel.totalWorkingSets), accent: false },
                  { label: 'TONNAGE', value: weeklyModel.totalVolumeLabel, accent: false },
                  { label: 'NEW PRS', value: String(weeklyModel.totalPRs), accent: true },
                ].map((tile) => (
                  <View
                    key={tile.label}
                    style={[
                      styles.tile,
                      {
                        backgroundColor: previewTokens.color.bg.surface1,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tileLabel,
                        {
                          color: previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {tile.label}
                    </Text>
                    <Text
                      style={[
                        styles.tileValue,
                        {
                          color: tile.accent
                            ? previewTokens.color.accent.ember
                            : previewTokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {tile.value}
                    </Text>
                  </View>
                ))}
              </View>

              {weeklyModel.topMuscles.length > 0 && (
                <Text
                  style={[
                    styles.topMuscles,
                    {
                      color: previewTokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {weeklyModel.topMuscles.join(' · ').toUpperCase()}
                </Text>
              )}
            </>
          ) : (
            <>
              <Text
                style={[
                  styles.recapTitle,
                  {
                    color: previewTokens.color.text.primary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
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
                        backgroundColor: previewTokens.color.bg.surface1,
                        borderRadius: tokens.radius.sm,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tileLabel,
                        {
                          color: previewTokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                          fontWeight: tokens.typography.weight.regular,
                        },
                      ]}
                    >
                      {cell.label.toUpperCase()}
                    </Text>
                    <Text
                      style={[
                        styles.tileValue,
                        {
                          color: previewTokens.color.text.primary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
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
                      color: previewTokens.color.accent.ember,
                      fontFamily: tokens.typography.family.mono,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  {monthlyModel.topMuscles.join(' · ').toUpperCase()}
                </Text>
              )}
            </>
          )}
        </View>
        </GestureDetector>

        {toastMsg && (
          <View
            style={[
              styles.toastBanner,
              {
                backgroundColor: tokens.color.accent.emberTint,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <View
              style={[
                styles.toastBar,
                { backgroundColor: tokens.color.accent.ember },
              ]}
            />
            <Text
              style={[
                styles.toastText,
                {
                  color: tokens.color.text.primary,
                  fontFamily: tokens.typography.family.monoBold,
                  fontWeight: tokens.typography.weight.bold,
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
    gap: 12,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sharePrimaryBtn: {
    flex: 6,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sharePrimaryText: {
    fontSize: 15,
  },
  saveSecondaryBtn: {
    flex: 4,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSecondaryText: {
    fontSize: 14,
  },
  card: {
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandBar: {
    width: 2.5,
    height: 12,
  },
  brandMono: {
    fontSize: 12,
    letterSpacing: 1,
  },
  metaMono: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  recapTitle: {
    fontSize: 19,
  },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    height: 104,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    height: '100%',
  },
  barTrack: {
    flex: 1,
    width: 12,
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
  },
  dayLabel: {
    fontSize: 11,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  tile: {
    width: '48.5%',
    padding: 12,
    gap: 4,
  },
  tileLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  tileValue: {
    fontSize: 17,
    fontVariant: ['tabular-nums'],
  },
  topMuscles: {
    fontSize: 11,
    letterSpacing: 0.6,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'stretch',
    overflow: 'hidden',
  },
  toastBar: {
    width: 2.5,
  },
  toastText: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    fontSize: 12,
  },
});
