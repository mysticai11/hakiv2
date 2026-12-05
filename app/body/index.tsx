import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addDaysToDateKey,
  computeBodyWeightProgress,
  computeSmoothedWeightSeries,
} from '../../src/domain/analytics';
import {
  EMPTY_METRIC,
  formatBodyweight,
  formatBodyweightDelta,
  formatDateShort,
  formatLoadNumber,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { MeasurementEntry } from '../../src/domain/types';
import { WeeklyVolumeChart, type ChartDataPoint } from '../../src/graphics/charts/WeeklyVolumeChart';
import { haptics } from '../../src/native/haptics';
import type { BodySubTab, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { Button } from '../../src/ui/primitives/Button';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';

export type MeasurementSiteKey =
  | 'waistCm'
  | 'chestCm'
  | 'armsCm'
  | 'thighsCm'
  | 'shouldersCm'
  | 'neckCm'
  | 'calvesCm';

interface SiteSpec {
  readonly key: MeasurementSiteKey;
  readonly label: string;
  readonly isBilateral?: boolean;
}

export const MEASUREMENT_SITES: readonly SiteSpec[] = [
  { key: 'waistCm', label: 'Waist' },
  { key: 'chestCm', label: 'Chest' },
  { key: 'armsCm', label: 'Arms', isBilateral: true },
  { key: 'thighsCm', label: 'Thighs', isBilateral: true },
  { key: 'shouldersCm', label: 'Shoulders' },
  { key: 'neckCm', label: 'Neck' },
  { key: 'calvesCm', label: 'Calves', isBilateral: true },
];

type DateChipMode = 'today' | 'yesterday' | 'pick';

/**
 * Pure Body Screen (Stage 5 M5.3):
 * - Sub-tabs strictly `Weight` and `Measure` + quick navigation link to `Stats -> Muscles`.
 * - Resets `scrollTop = 0` immediately on every sub-tab switch.
 * - `Log Weigh-In`: fixed-height validation slot (`0 px` keypad bounce on single digit `5`),
 *   `Today | Yesterday | Pick` backfill chips, `<ChartLowData />` (`< 2` entries).
 * - `Measure`: single site selector, fixed dot slot (`0 px` indent shift), nested per-site logs
 *   inside `SwipeRow` (swipe-to-delete + Undo banner), optional Left/Right note for Arms/Thighs/Calves.
 * - Zero nutrition or calorie guidance.
 */
export function BodyScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Body'>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const logWeightEntry = useActiveSessionStore((s) => s.logWeightEntry);
  const deleteWeightEntry = useActiveSessionStore((s) => s.deleteWeightEntry);
  const undoDeleteWeight = useActiveSessionStore((s) => s.undoDeleteWeight);
  const lastDeletedWeight = useActiveSessionStore((s) => s.lastDeletedWeight);
  const logMeasurementEntry = useActiveSessionStore((s) => s.logMeasurementEntry);
  const deleteMeasurementEntry = useActiveSessionStore((s) => s.deleteMeasurementEntry);
  const undoDeleteMeasurement = useActiveSessionStore((s) => s.undoDeleteMeasurement);
  const lastDeletedMeasurement = useActiveSessionStore((s) => s.lastDeletedMeasurement);
  const unit = usePreferencesStore((s) => s.unit);

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const yesterdayKey = useMemo(() => addDaysToDateKey(todayKey, -1), [todayKey]);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [subTab, setSubTab] = useState<BodySubTab>(route.params?.initialTab ?? 'weight');

  // Weigh-in sheet state
  const [weighInSheetVisible, setWeighInSheetVisible] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [dateChip, setDateChip] = useState<DateChipMode>('today');
  const [customDateKey, setCustomDateKey] = useState(todayKey);
  const [weightNote, setWeightNote] = useState('');

  // Measure tab state
  const [selectedSite, setSelectedSite] = useState<MeasurementSiteKey>('waistCm');
  const [measureSheetVisible, setMeasureSheetVisible] = useState(false);
  const [measureInput, setMeasureInput] = useState('');
  const [bilateralSide, setBilateralSide] = useState<'none' | 'left' | 'right'>('none');
  const [measureDateChip, setMeasureDateChip] = useState<DateChipMode>('today');
  const [measureCustomDate, setMeasureCustomDate] = useState(todayKey);

  // Reset scrollTop = 0 immediately on sub-tab switch
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [subTab]);

  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const measurements = useMemo(() => profile?.measurements ?? [], [profile?.measurements]);

  const weightProgress = useMemo(
    () => computeBodyWeightProgress(weights, profile?.weightGoal ?? null),
    [weights, profile?.weightGoal]
  );

  const weightChartPoints = useMemo<ChartDataPoint[]>(() => {
    return computeSmoothedWeightSeries(weights).map((pt) => ({
      id: pt.dateKey,
      dateKey: pt.dateKey,
      value: pt.smoothedKg,
    }));
  }, [weights]);

  // Real-time bodyweight validation (fixed-height slot so entering "5" causes 0px layout shift)
  const weightValidation = useMemo(() => {
    const trimmed = weightInput.trim();
    if (!trimmed) return { valid: false, message: '' };
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { valid: false, message: 'Enter a positive number.' };
    }
    const kgVal = unitToKg(parsed, unit);
    if (kgVal < 25 || kgVal > 350) {
      return {
        valid: false,
        message: `Enter a realistic bodyweight (${unit === 'kg' ? '25–350 kg' : '55–770 lb'}).`,
      };
    }
    return { valid: true, message: '' };
  }, [weightInput, unit]);

  const resolvedWeighDate =
    dateChip === 'today'
      ? todayKey
      : dateChip === 'yesterday'
        ? yesterdayKey
        : /^\d{4}-\d{2}-\d{2}$/.test(customDateKey)
          ? customDateKey
          : todayKey;

  const handleSaveWeighIn = async (): Promise<void> => {
    if (!weightValidation.valid) return;
    const kgVal = unitToKg(Number(weightInput.trim()), unit);
    haptics.workoutSaved();
    await logWeightEntry({
      weightKg: kgVal,
      dateKey: resolvedWeighDate,
      note: weightNote.trim() || undefined,
    });
    setWeighInSheetVisible(false);
    setWeightInput('');
    setWeightNote('');
    setDateChip('today');
  };

  // Selected site logs
  const activeSiteSpec =
    MEASUREMENT_SITES.find((s) => s.key === selectedSite) ?? MEASUREMENT_SITES[0]!;

  const siteLogs = useMemo(() => {
    return measurements
      .map((entry) => ({ entry, valueCm: entry[selectedSite] ?? null }))
      .filter((row): row is { entry: MeasurementEntry; valueCm: number } =>
        row.valueCm !== null && Number.isFinite(row.valueCm) && row.valueCm > 0
      );
  }, [measurements, selectedSite]);

  const siteHasData = (key: MeasurementSiteKey): boolean =>
    measurements.some((m) => (m[key] ?? 0) > 0);

  const measureValidation = useMemo(() => {
    const trimmed = measureInput.trim();
    if (!trimmed) return { valid: false, message: '' };
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 10 || parsed > 250) {
      return { valid: false, message: 'Enter a measurement between 10 and 250 cm.' };
    }
    return { valid: true, message: '' };
  }, [measureInput]);

  const handleSaveMeasurement = async (): Promise<void> => {
    if (!measureValidation.valid) return;
    const cmVal = Math.round(Number(measureInput.trim()) * 10) / 10;
    const dateKey =
      measureDateChip === 'today'
        ? todayKey
        : measureDateChip === 'yesterday'
          ? yesterdayKey
          : /^\d{4}-\d{2}-\d{2}$/.test(measureCustomDate)
            ? measureCustomDate
            : todayKey;

    const sideNote =
      activeSiteSpec.isBilateral && bilateralSide !== 'none'
        ? bilateralSide === 'left'
          ? 'Left side'
          : 'Right side'
        : undefined;

    haptics.workoutSaved();
    await logMeasurementEntry({
      dateKey,
      [selectedSite]: cmVal,
      note: sideNote,
    });
    setMeasureSheetVisible(false);
    setMeasureInput('');
    setBilateralSide('none');
    setMeasureDateChip('today');
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Top Bar */}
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
          Body
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open muscle distribution in Stats"
          hitSlop={8}
          onPress={() => {
            haptics.lightTick();
            navigation.navigate('MainTabs', {
              screen: 'History',
              params: { initialTab: 'stats', focusMuscles: true },
            });
          }}
        >
          <Text style={[styles.musclesLink, { color: tokens.color.text.secondary }]}>
            Muscles ›
          </Text>
        </Pressable>
      </View>

      {/* Pure Weight & Measure Segmented Switch */}
      <View style={styles.segmentWrap}>
        <SegmentedControl<BodySubTab>
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'weight', label: 'Weight' },
            { value: 'measure', label: 'Measure' },
          ]}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* WEIGHT SUB-TAB */}
        {subTab === 'weight' && (
          <>
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.card,
                  borderCurve: 'continuous',
                  boxShadow: tokens.shadow.card,
                },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.caption, { color: tokens.color.text.muted }]}>
                    Latest bodyweight
                  </Text>
                  <Text
                    style={[
                      styles.heroValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {formatBodyweight(weightProgress.latestKg, unit)}
                  </Text>
                  <Text
                    style={[
                      styles.deltaText,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    {weightProgress.weeklyDeltaKg !== null
                      ? `Trend ${formatBodyweightDelta(weightProgress.weeklyDeltaKg, unit)}`
                      : weightProgress.summary}
                  </Text>
                </View>

                <Button
                  label="Log weigh-in"
                  tier="primary"
                  compact
                  onPress={() => {
                    haptics.lightTick();
                    setWeighInSheetVisible(true);
                  }}
                />
              </View>
            </View>

            <WeeklyVolumeChart
              title="Smoothed bodyweight trend"
              points={weightChartPoints}
              unit={unit}
              minRequired={2}
              valueFormatter={(kg) => formatBodyweight(kg, unit)}
            />

            {lastDeletedWeight && (
              <View
                style={[
                  styles.undoBar,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.accent,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text style={[styles.undoCopy, { color: tokens.color.text.primary }]}>
                  Deleted {formatBodyweight(lastDeletedWeight.weightKg, unit)}
                </Text>
                <Button
                  label="Undo"
                  tier="secondary"
                  compact
                  onPress={() => void undoDeleteWeight()}
                />
              </View>
            )}

            {/* Weigh-In History Rows */}
            <View style={styles.listSection}>
              <Text
                style={[
                  styles.sectionLabel,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                Weigh-in log ({weights.length})
              </Text>
              {weights.length === 0 ? (
                <Text style={[styles.emptyCopy, { color: tokens.color.text.muted }]}>
                  No weigh-ins logged yet. Tap Log weigh-in above to record your first entry.
                </Text>
              ) : (
                weights.map((entry) => (
                  <SwipeRow
                    key={entry.id}
                    onDelete={() => void deleteWeightEntry(entry.id)}
                  >
                    <View
                      style={[
                        styles.entryRow,
                        {
                          backgroundColor: tokens.color.bg.card,
                          borderColor: tokens.color.border.hairline,
                          borderRadius: tokens.radius.md,
                        },
                      ]}
                    >
                      <View style={styles.flexOne}>
                        <Text
                          style={[
                            styles.entryValue,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.monoBold,
                            },
                          ]}
                        >
                          {formatBodyweight(entry.weightKg, unit)}
                        </Text>
                        {entry.note && (
                          <Text style={[styles.entryNote, { color: tokens.color.text.secondary }]}>
                            {entry.note}
                          </Text>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.entryDate,
                          {
                            color: tokens.color.text.muted,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {formatDateShort(entry.dateKey)}
                      </Text>
                    </View>
                  </SwipeRow>
                ))
              )}
            </View>
          </>
        )}

        {/* MEASURE SUB-TAB */}
        {subTab === 'measure' && (
          <>
            {/* Single Site Selector with Fixed Dot Slot (0 px indent shift across sites) */}
            <View style={styles.siteGrid}>
              {MEASUREMENT_SITES.map((site) => {
                const selected = site.key === selectedSite;
                const populated = siteHasData(site.key);
                return (
                  <Pressable
                    key={site.key}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${site.label} measurements`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      haptics.lightTick();
                      setSelectedSite(site.key);
                    }}
                    style={[
                      styles.sitePill,
                      {
                        backgroundColor: selected
                          ? tokens.color.control.selectedBg
                          : tokens.color.control.secondaryBg,
                        borderColor: selected
                          ? tokens.color.control.selectedBorder
                          : tokens.color.control.secondaryBorder,
                        borderRadius: tokens.radius.sm,
                        borderCurve: 'continuous',
                      },
                    ]}
                  >
                    {/* Fixed 8px dot slot so labels never jump horizontally */}
                    <View style={styles.dotSlot}>
                      {populated && (
                        <View
                          style={[
                            styles.siteDot,
                            { backgroundColor: tokens.color.accent.ember },
                          ]}
                        />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.siteLabel,
                        {
                          color: selected
                            ? tokens.color.control.selectedInk
                            : tokens.color.control.secondaryInk,
                        },
                      ]}
                    >
                      {site.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Active Site Summary & Add CTA */}
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: tokens.color.bg.card,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.card,
                  borderCurve: 'continuous',
                },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.flexOne}>
                  <Text style={[styles.caption, { color: tokens.color.text.muted }]}>
                    {activeSiteSpec.label} (latest)
                  </Text>
                  <Text
                    style={[
                      styles.heroValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                      },
                    ]}
                  >
                    {siteLogs[0] ? `${formatLoadNumber(siteLogs[0].valueCm, 'kg')} cm` : EMPTY_METRIC}
                  </Text>
                  <Text style={[styles.deltaText, { color: tokens.color.text.secondary }]}>
                    {siteLogs[0]
                      ? formatDateShort(siteLogs[0].entry.dateKey)
                      : `No ${activeSiteSpec.label.toLowerCase()} measurements yet`}
                  </Text>
                </View>

                <Button
                  label={`Log ${activeSiteSpec.label.toLowerCase()}`}
                  tier="primary"
                  compact
                  onPress={() => {
                    haptics.lightTick();
                    setMeasureSheetVisible(true);
                  }}
                />
              </View>
            </View>

            {lastDeletedMeasurement && (
              <View
                style={[
                  styles.undoBar,
                  {
                    backgroundColor: tokens.color.bg.card,
                    borderColor: tokens.color.border.accent,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text style={[styles.undoCopy, { color: tokens.color.text.primary }]}>
                  Measurement deleted
                </Text>
                <Button
                  label="Undo"
                  tier="secondary"
                  compact
                  onPress={() => void undoDeleteMeasurement()}
                />
              </View>
            )}

            {/* Nested Per-Site Logs in SwipeRow */}
            <View style={styles.listSection}>
              <Text
                style={[
                  styles.sectionLabel,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                  },
                ]}
              >
                {activeSiteSpec.label} history ({siteLogs.length})
              </Text>
              {siteLogs.length === 0 ? (
                <Text style={[styles.emptyCopy, { color: tokens.color.text.muted }]}>
                  Swipe left on any saved entry to delete it with instant Undo.
                </Text>
              ) : (
                siteLogs.map(({ entry, valueCm }) => (
                  <SwipeRow
                    key={entry.id}
                    onDelete={() => void deleteMeasurementEntry(entry.id)}
                  >
                    <View
                      style={[
                        styles.entryRow,
                        {
                          backgroundColor: tokens.color.bg.card,
                          borderColor: tokens.color.border.hairline,
                          borderRadius: tokens.radius.md,
                        },
                      ]}
                    >
                      <View style={styles.flexOne}>
                        <Text
                          style={[
                            styles.entryValue,
                            {
                              color: tokens.color.text.primary,
                              fontFamily: tokens.typography.family.monoBold,
                            },
                          ]}
                        >
                          {`${formatLoadNumber(valueCm, 'kg')} cm`}
                        </Text>
                        {entry.note && (
                          <Text style={[styles.entryNote, { color: tokens.color.text.secondary }]}>
                            {entry.note}
                          </Text>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.entryDate,
                          {
                            color: tokens.color.text.muted,
                            fontFamily: tokens.typography.family.mono,
                          },
                        ]}
                      >
                        {formatDateShort(entry.dateKey)}
                      </Text>
                    </View>
                  </SwipeRow>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Log Weigh-In Sheet (Fixed-height validation slot -> 0px keypad bounce) */}
      <SheetScaffold
        visible={weighInSheetVisible}
        title="Log weigh-in"
        subtitle={`Unit: ${unit}`}
        onClose={() => setWeighInSheetVisible(false)}
        footer={
          <Button
            label="Save weigh-in"
            tier="primary"
            fullWidth
            disabled={!weightValidation.valid}
            onPress={() => void handleSaveWeighIn()}
          />
        }
      >
        <View style={styles.formStack}>
          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
            Bodyweight ({unit})
          </Text>
          <TextInput
            accessibilityLabel={`Bodyweight in ${unit}`}
            keyboardType="decimal-pad"
            placeholder={unit === 'kg' ? '72.4' : '160.0'}
            placeholderTextColor={tokens.color.text.muted}
            value={weightInput}
            onChangeText={setWeightInput}
            style={[
              styles.largeInput,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
                fontFamily: tokens.typography.family.monoBold,
              },
            ]}
          />
          {/* Permanently reserved 20px validation slot prevents layout jump on digit '5' */}
          <View style={styles.validationSlot}>
            {weightValidation.message.length > 0 && (
              <Text style={[styles.validationText, { color: tokens.color.accent.warning }]}>
                {weightValidation.message}
              </Text>
            )}
          </View>

          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>Date</Text>
          <SegmentedControl<DateChipMode>
            compact
            value={dateChip}
            onChange={setDateChip}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'yesterday', label: 'Yesterday' },
              { value: 'pick', label: 'Pick' },
            ]}
          />

          {dateChip === 'pick' && (
            <TextInput
              accessibilityLabel="Custom weigh-in date YYYY-MM-DD"
              placeholder="YYYY-MM-DD"
              placeholderTextColor={tokens.color.text.muted}
              value={customDateKey}
              onChangeText={setCustomDateKey}
              style={[
                styles.textInput,
                {
                  color: tokens.color.text.primary,
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.sm,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            />
          )}

          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
            Note (optional)
          </Text>
          <TextInput
            accessibilityLabel="Weigh-in note"
            placeholder="Morning fasted, post-training…"
            placeholderTextColor={tokens.color.text.muted}
            value={weightNote}
            onChangeText={setWeightNote}
            style={[
              styles.textInput,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.hairline,
                borderRadius: tokens.radius.sm,
              },
            ]}
          />
        </View>
      </SheetScaffold>

      {/* Log Measurement Sheet */}
      <SheetScaffold
        visible={measureSheetVisible}
        title={`Log ${activeSiteSpec.label.toLowerCase()}`}
        subtitle="Tape measurement (cm)"
        onClose={() => setMeasureSheetVisible(false)}
        footer={
          <Button
            label="Save measurement"
            tier="primary"
            fullWidth
            disabled={!measureValidation.valid}
            onPress={() => void handleSaveMeasurement()}
          />
        }
      >
        <View style={styles.formStack}>
          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
            {activeSiteSpec.label} (cm)
          </Text>
          <TextInput
            accessibilityLabel={`${activeSiteSpec.label} measurement in cm`}
            keyboardType="decimal-pad"
            placeholder="38.5"
            placeholderTextColor={tokens.color.text.muted}
            value={measureInput}
            onChangeText={setMeasureInput}
            style={[
              styles.largeInput,
              {
                color: tokens.color.text.primary,
                backgroundColor: tokens.color.bg.well,
                borderColor: tokens.color.border.strong,
                borderRadius: tokens.radius.sm,
                fontFamily: tokens.typography.family.monoBold,
              },
            ]}
          />
          <View style={styles.validationSlot}>
            {measureValidation.message.length > 0 && (
              <Text style={[styles.validationText, { color: tokens.color.accent.warning }]}>
                {measureValidation.message}
              </Text>
            )}
          </View>

          {activeSiteSpec.isBilateral && (
            <>
              <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>
                Side note (optional)
              </Text>
              <SegmentedControl<'none' | 'left' | 'right'>
                compact
                value={bilateralSide}
                onChange={setBilateralSide}
                options={[
                  { value: 'none', label: 'Both / Avg' },
                  { value: 'left', label: 'Left' },
                  { value: 'right', label: 'Right' },
                ]}
              />
            </>
          )}

          <Text style={[styles.fieldLabel, { color: tokens.color.text.secondary }]}>Date</Text>
          <SegmentedControl<DateChipMode>
            compact
            value={measureDateChip}
            onChange={setMeasureDateChip}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'yesterday', label: 'Yesterday' },
              { value: 'pick', label: 'Pick' },
            ]}
          />
          {measureDateChip === 'pick' && (
            <TextInput
              accessibilityLabel="Custom measurement date YYYY-MM-DD"
              placeholder="YYYY-MM-DD"
              placeholderTextColor={tokens.color.text.muted}
              value={measureCustomDate}
              onChangeText={setMeasureCustomDate}
              style={[
                styles.textInput,
                {
                  color: tokens.color.text.primary,
                  backgroundColor: tokens.color.bg.well,
                  borderColor: tokens.color.border.hairline,
                  borderRadius: tokens.radius.sm,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            />
          )}
        </View>
      </SheetScaffold>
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
  musclesLink: {
    fontSize: 14,
    fontWeight: '500',
  },
  segmentWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 48,
    gap: 14,
  },
  heroCard: {
    borderWidth: 1,
    padding: 16,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
  },
  heroValue: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  deltaText: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  undoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 12,
  },
  undoCopy: {
    fontSize: 14,
    fontWeight: '600',
  },
  listSection: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 19,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  entryValue: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  entryNote: {
    fontSize: 12,
    marginTop: 2,
  },
  entryDate: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  siteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    gap: 6,
  },
  dotSlot: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  siteDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  siteLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  formStack: {
    gap: 10,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  largeInput: {
    minHeight: 52,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  validationSlot: {
    height: 20,
    justifyContent: 'center',
  },
  validationText: {
    fontSize: 12,
    fontWeight: '500',
  },
  textInput: {
    minHeight: 46,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
