import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bodyTrend } from '../../src/domain';
import {
  formatBodyweight,
  formatBodyweightDelta,
  formatDateShort,
  formatLoadNumber,
  kgToUnit,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import { EditorialSurface, TactileButton, WeightConeChart } from '../../src/kit';
import { haptics } from '../../src/native/haptics';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme';
import { WeighInSheet } from './WeighInSheet';

export interface BodyTrendScreenProps {
  readonly onBack: () => void;
}

/**
 * Bodyweight Trend, Goal Arrival Window & Tape Measurements Studio (`AGENTS.md` §6):
 * - Displays EWMA smoothed trend + 12-week confidence cone via `bodyTrend.computeBodyTrend`.
 * - Arrival projection always framed as a window (`earliest` to `latest` date), never a single promise date.
 * - Includes body weight log management (Delete + Undo) AND Tape Measurements logger (Waist / Chest / Arms / Thighs).
 */
export function BodyTrendScreen({ onBack }: BodyTrendScreenProps): React.JSX.Element {
  const { palette, fonts, typeScale, radii, spacing, targets, elevation } = useTheme();
  const insets = useSafeAreaInsets();
  const unit = usePreferencesStore((s) => s.unit);
  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
  const deleteWeightEntry = useActiveSessionStore((s) => s.deleteWeightEntry);
  const undoDeleteWeight = useActiveSessionStore((s) => s.undoDeleteWeight);
  const lastDeletedWeight = useActiveSessionStore((s) => s.lastDeletedWeight);
  const logMeasurementEntry = useActiveSessionStore((s) => s.logMeasurementEntry);
  const deleteMeasurementEntry = useActiveSessionStore((s) => s.deleteMeasurementEntry);
  const undoDeleteMeasurement = useActiveSessionStore((s) => s.undoDeleteMeasurement);
  const lastDeletedMeasurement = useActiveSessionStore((s) => s.lastDeletedMeasurement);

  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const measurements = useMemo(() => profile?.measurements ?? [], [profile?.measurements]);
  const goalKg = profile?.weightGoal?.targetWeightKg ?? null;

  const [weighInOpen, setWeighInOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState(() =>
    goalKg ? formatLoadNumber(goalKg, unit) : ''
  );

  // Tape measurement draft inputs (stored in canonical cm)
  const [waistStr, setWaistStr] = useState('');
  const [chestStr, setChestStr] = useState('');
  const [armsStr, setArmsStr] = useState('');
  const [thighsStr, setThighsStr] = useState('');

  const todayKey = getLocalDateKey(Date.now());
  const trendResult = useMemo(
    () =>
      bodyTrend.computeBodyTrend({
        entries: weights,
        goalKg,
        todayKey,
      }),
    [weights, goalKg, todayKey]
  );

  const chartSamples = useMemo(
    () =>
      trendResult.points.map((pt, idx) => {
        const conePt = trendResult.cone[Math.min(idx, Math.max(0, trendResult.cone.length - 1))];
        const rawDisp = kgToUnit(pt.rawKg, unit);
        const trendDisp = kgToUnit(pt.trendKg, unit);
        return {
          label: formatDateShort(pt.dateKey),
          rawValue: Math.round(rawDisp * 10) / 10,
          trendValue: Math.round(trendDisp * 10) / 10,
          coneLow: conePt ? Math.round(kgToUnit(conePt.lowKg, unit) * 10) / 10 : Math.round(trendDisp * 10) / 10,
          coneHigh: conePt ? Math.round(kgToUnit(conePt.highKg, unit) * 10) / 10 : Math.round(trendDisp * 10) / 10,
          displayTrend: formatLoadNumber(pt.trendKg, unit),
        };
      }),
    [trendResult.points, trendResult.cone, unit]
  );

  const handleSaveGoal = async () => {
    const parsed = Number.parseFloat(goalDraft.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 20) {
      await updateProfile({ weightGoal: null });
      haptics.lightTick();
      return;
    }
    const targetKg = Math.round(unitToKg(parsed, unit) * 100) / 100;
    const currentKg = weights[0]?.weightKg ?? targetKg;
    await updateProfile({
      weightGoal: {
        targetWeightKg: targetKg,
        direction: targetKg < currentKg ? 'lose' : targetKg > currentKg ? 'gain' : 'maintain',
      },
    });
    haptics.confirm();
  };

  const handleSaveTape = async () => {
    const parseNum = (s: string): number | null => {
      const n = Number.parseFloat(s.replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
    };
    const waistCm = parseNum(waistStr);
    const chestCm = parseNum(chestStr);
    const armsCm = parseNum(armsStr);
    const thighsCm = parseNum(thighsStr);
    if (!waistCm && !chestCm && !armsCm && !thighsCm) return;

    await logMeasurementEntry({
      dateKey: todayKey,
      waistCm,
      chestCm,
      armsCm,
      thighsCm,
    });
    haptics.confirm();
    setWaistStr('');
    setChestStr('');
    setArmsStr('');
    setThighsStr('');
  };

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
            testID="body-trend-back-btn"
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

          <TactileButton
            testID="body-trend-weigh-in-btn"
            label="+ Log Weight"
            variant="primary"
            onPress={() => setWeighInOpen(true)}
          />
        </View>

        <View>
          <Text
            style={{
              color: palette.inkPrimary,
              fontFamily: fonts.displayMedium,
              fontSize: typeScale.heroTitle.fontSize,
              lineHeight: typeScale.heroTitle.lineHeight,
            }}
          >
            Body &amp; Tape
          </Text>
          <Text style={[styles.tabnum, { color: palette.inkSecondary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize, marginTop: 2 }]}>
            {trendResult.trendKg !== null
              ? `Smoothed average: ${formatBodyweight(trendResult.trendKg, unit)}  /  ${formatBodyweightDelta(trendResult.weeklyRateKg, unit)}`
              : trendResult.message}
          </Text>
        </View>

        <WeightConeChart
          headline="Smoothed weight trend"
          samples={chartSamples}
          goalValue={goalKg ? kgToUnit(goalKg, unit) : null}
          goalLabel={goalKg ? `Goal: ${formatBodyweight(goalKg, unit)}` : undefined}
          unitLabel={unit}
          accessibilitySummary={trendResult.message}
        />

        {/* Arrival Window & Goal Weight */}
        <View
          testID="body-goal-card"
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
            GOAL TARGET &amp; WINDOW
          </Text>
          <Text style={{ color: palette.inkPrimary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
            {trendResult.arrival
              ? `Expected window: ${formatDateShort(trendResult.arrival.earliestDateKey)} – ${trendResult.arrival.latestDateKey ? formatDateShort(trendResult.arrival.latestDateKey) : 'Open ended'}`
              : trendResult.message}
          </Text>
          <View style={[styles.goalRow, { gap: spacing.xs }]}>
            <TextInput
              testID="body-goal-input"
              accessibilityLabel="Goal body weight"
              accessibilityHint={`Enter target body weight in ${unit}`}
              keyboardType="decimal-pad"
              value={goalDraft}
              onChangeText={setGoalDraft}
              placeholder={`Goal (${unit})`}
              placeholderTextColor={palette.inkTertiary}
              style={[
                styles.smallInput,
                {
                  flex: 1,
                  backgroundColor: palette.well,
                  borderColor: palette.wellBorder,
                  borderRadius: radii.md,
                  color: palette.inkPrimary,
                  fontFamily: fonts.monoRegular,
                  paddingHorizontal: spacing.md,
                },
              ]}
            />
            <TactileButton testID="body-save-goal-btn" label="Set Goal" variant="secondary" onPress={() => void handleSaveGoal()} />
          </View>
        </View>

        {/* Tape Measurements Section */}
        <View
          testID="tape-measurements-card"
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
            TAPE MEASUREMENTS (CM)
          </Text>
          <View style={[styles.tapeGrid, { gap: spacing.xs }]}>
            <TextInput
              testID="tape-waist-input"
              accessibilityLabel="Waist circumference in centimeters"
              accessibilityHint="Enter waist measurement in cm"
              keyboardType="decimal-pad"
              placeholder="Waist cm"
              placeholderTextColor={palette.inkTertiary}
              value={waistStr}
              onChangeText={setWaistStr}
              style={[styles.tapeInput, { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, color: palette.inkPrimary, fontFamily: fonts.monoRegular }]}
            />
            <TextInput
              testID="tape-chest-input"
              accessibilityLabel="Chest circumference in centimeters"
              accessibilityHint="Enter chest measurement in cm"
              keyboardType="decimal-pad"
              placeholder="Chest cm"
              placeholderTextColor={palette.inkTertiary}
              value={chestStr}
              onChangeText={setChestStr}
              style={[styles.tapeInput, { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, color: palette.inkPrimary, fontFamily: fonts.monoRegular }]}
            />
            <TextInput
              testID="tape-arms-input"
              accessibilityLabel="Arm circumference in centimeters"
              accessibilityHint="Enter biceps/arm measurement in cm"
              keyboardType="decimal-pad"
              placeholder="Arms cm"
              placeholderTextColor={palette.inkTertiary}
              value={armsStr}
              onChangeText={setArmsStr}
              style={[styles.tapeInput, { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, color: palette.inkPrimary, fontFamily: fonts.monoRegular }]}
            />
            <TextInput
              testID="tape-thighs-input"
              accessibilityLabel="Thigh circumference in centimeters"
              accessibilityHint="Enter thigh measurement in cm"
              keyboardType="decimal-pad"
              placeholder="Thighs cm"
              placeholderTextColor={palette.inkTertiary}
              value={thighsStr}
              onChangeText={setThighsStr}
              style={[styles.tapeInput, { backgroundColor: palette.well, borderColor: palette.wellBorder, borderRadius: radii.md, color: palette.inkPrimary, fontFamily: fonts.monoRegular }]}
            />
          </View>
          <TactileButton testID="tape-save-btn" label="Save Measurements" variant="primary" onPress={() => void handleSaveTape()} />

          {lastDeletedMeasurement ? (
            <TactileButton testID="tape-undo-btn" label="Undo deleted tape entry" variant="secondary" onPress={() => void undoDeleteMeasurement()} />
          ) : null}

          {measurements.slice(0, 6).map((m) => (
            <View key={m.id} style={styles.logRow}>
              <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoRegular, fontSize: typeScale.monoMeta.fontSize, flex: 1 }]}>
                {[
                  formatDateShort(m.dateKey),
                  m.waistCm ? `W ${m.waistCm}` : null,
                  m.chestCm ? `C ${m.chestCm}` : null,
                  m.armsCm ? `A ${m.armsCm}` : null,
                  m.thighsCm ? `T ${m.thighsCm}` : null,
                ]
                  .filter(Boolean)
                  .join('  /  ')}
              </Text>
              <Pressable
                testID={`tape-delete-${m.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Delete measurement from ${formatDateShort(m.dateKey)}`}
                onPress={() => {
                  haptics.lightTick();
                  void deleteMeasurementEntry(m.id);
                }}
                style={styles.deleteBtn}
              >
                <Text style={{ color: palette.danger, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                  Remove
                </Text>
              </Pressable>
            </View>
          ))}
        </View>

        {/* Recent Weigh-Ins */}
        <View
          style={[
            styles.card,
            elevation.surface,
            {
              backgroundColor: palette.surface,
              borderColor: palette.hairline,
              borderRadius: radii.lg,
              padding: spacing.md,
              gap: spacing.xs,
            },
          ]}
        >
          <Text style={{ color: palette.inkTertiary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
            WEIGH-IN LOGBOOK
          </Text>
          {lastDeletedWeight ? (
            <TactileButton testID="weight-undo-btn" label="Undo deleted weigh-in" variant="secondary" onPress={() => void undoDeleteWeight()} />
          ) : null}
          {weights.length === 0 ? (
            <Text style={{ color: palette.inkSecondary, fontFamily: fonts.sansRegular, fontSize: typeScale.body.fontSize }}>
              No weigh-ins logged yet.
            </Text>
          ) : (
            weights.slice(0, 12).map((w) => (
              <View key={w.id} style={styles.logRow}>
                <Text style={[styles.tabnum, { color: palette.inkPrimary, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMeta.fontSize }]}>
                  {`${formatDateShort(w.dateKey)}  /  ${formatBodyweight(w.weightKg, unit)}`}
                </Text>
                <Pressable
                  testID={`weight-delete-${w.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete weigh-in ${formatBodyweight(w.weightKg, unit)}`}
                  onPress={() => {
                    haptics.lightTick();
                    void deleteWeightEntry(w.id);
                  }}
                  style={styles.deleteBtn}
                >
                  <Text style={{ color: palette.danger, fontFamily: fonts.monoMedium, fontSize: typeScale.monoMicro.fontSize }}>
                    Remove
                  </Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <WeighInSheet visible={weighInOpen} onDismiss={() => setWeighInOpen(false)} />
    </EditorialSurface>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    justifyContent: 'center',
  },
  card: {
    borderWidth: 1,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallInput: {
    borderWidth: 1,
    minHeight: 48,
  },
  tapeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tapeInput: {
    width: '48%',
    borderWidth: 1,
    minHeight: 46,
    paddingHorizontal: 12,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  deleteBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  tabnum: {
    fontVariant: ['tabular-nums'],
  },
});
