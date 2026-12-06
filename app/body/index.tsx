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
  formatBodyweightNumber,
  formatDateShort,
  formatLoadNumber,
  kgToUnit,
  unitToKg,
} from '../../src/domain/formatters';
import { getLocalDateKey } from '../../src/domain/program';
import type { MeasurementEntry, WeightEntry, WeightGoal } from '../../src/domain/types';
import { snapVernierValue } from '../../src/domain/vernier';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { haptics } from '../../src/native/haptics';
import type { BodySubTab, RootStackParamList } from '../../src/navigation/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useTheme } from '../../src/theme/ThemeProvider';
import { VernierRuler } from '../../src/ui/controls/VernierRuler';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
} from '../../src/ui/icons/HakiIcons';
import { CustomKeypad } from '../../src/ui/keypad/CustomKeypad';
import type { KeypadDraftState } from '../../src/ui/keypad/keypadLogic';
import { Button } from '../../src/ui/primitives/Button';
import { ChartLowData } from '../../src/ui/primitives/ChartLowData';
import { ForgedSurface } from '../../src/ui/primitives/ForgedSurface';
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
  readonly defaultCm: number;
  readonly isBilateral?: boolean;
}

export const MEASUREMENT_SITES: readonly SiteSpec[] = [
  { key: 'waistCm', label: 'Waist', defaultCm: 80.0 },
  { key: 'chestCm', label: 'Chest', defaultCm: 100.0 },
  { key: 'armsCm', label: 'Arms', defaultCm: 36.0, isBilateral: true },
  { key: 'thighsCm', label: 'Thighs', defaultCm: 58.0, isBilateral: true },
  { key: 'shouldersCm', label: 'Shoulders', defaultCm: 118.0 },
  { key: 'neckCm', label: 'Neck', defaultCm: 38.0 },
  { key: 'calvesCm', label: 'Calves', defaultCm: 37.0, isBilateral: true },
];

type DateChipMode = 'today' | 'yesterday' | 'pick';

interface WeightProjectionChartProps {
  readonly weights: readonly WeightEntry[];
  readonly goal: WeightGoal | null;
  readonly weeklyRateKg: number | null;
  readonly unit: 'kg' | 'lb';
}

function WeightProjectionChart({
  weights,
  goal,
  weeklyRateKg,
  unit,
}: WeightProjectionChartProps): React.JSX.Element {
  const tokens = useTheme();
  const series = useMemo(() => computeSmoothedWeightSeries(weights), [weights]);
  const latest = series[series.length - 1];
  const canProject =
    Boolean(goal && latest && weeklyRateKg !== null && Math.abs(weeklyRateKg) >= 0.05) &&
    Boolean(goal && weeklyRateKg && (goal.targetWeightKg - (latest?.smoothedKg ?? 0)) * weeklyRateKg > 0);
  const arrivalDays =
    canProject && goal && latest && weeklyRateKg
      ? Math.abs((goal.targetWeightKg - latest.smoothedKg) / weeklyRateKg) * 7
      : null;
  const values = [
    ...series.flatMap((point) => [point.rawKg, point.smoothedKg]),
    ...(goal ? [goal.targetWeightKg] : []),
  ];
  const minValue = values.length > 0 ? Math.min(...values) : 0;
  const maxValue = values.length > 0 ? Math.max(...values) : 1;
  const padding = Math.max(0.5, (maxValue - minValue) * 0.16);
  const low = minValue - padding;
  const high = maxValue + padding;
  const left = 32;
  const right = 294;
  const top = 18;
  const bottom = 138;
  const yFor = (value: number): number =>
    bottom - ((value - low) / (high - low || 1)) * (bottom - top);
  const xForIndex = (index: number): number =>
    series.length <= 1
      ? left
      : left + (index / (series.length - 1)) * 174;
  const trendPath = series
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xForIndex(index)} ${yFor(point.smoothedKg)}`)
    .join(' ');
  const finalX = series.length > 0 ? xForIndex(series.length - 1) : left;
  const finalY = latest ? yFor(latest.smoothedKg) : bottom;
  const projectionX = (days: number): number =>
    finalX + (Math.min(365, days) / 365) * (right - finalX);
  const windowRadius = arrivalDays === null ? 0 : Math.max(7, arrivalDays * 0.2);
  const windowStartX =
    arrivalDays === null ? 0 : projectionX(Math.max(0, arrivalDays - windowRadius));
  const windowEndX =
    arrivalDays === null ? 0 : projectionX(Math.min(365, arrivalDays + windowRadius));
  const goalY = goal ? yFor(goal.targetWeightKg) : null;
  const projectionPath =
    goalY === null || arrivalDays === null
      ? ''
      : `M ${finalX} ${finalY} L ${projectionX(arrivalDays)} ${goalY}`;

  return (
    <View style={styles.projectionCard}>
      <View style={styles.projectionHeader}>
        <Text
          style={[
            styles.projectionTitle,
            { color: tokens.color.text.primary, fontFamily: tokens.typography.family.heading },
          ]}
        >
          Bodyweight goal projection
        </Text>
        <Text
          style={[
            styles.projectionSubtitle,
            { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
          ]}
        >
          {goal ? formatBodyweight(goal.targetWeightKg, unit) : 'Trend'}
        </Text>
      </View>
      <ChartLowData
        title="EWMA TREND"
        currentCount={series.length}
        minRequired={2}
        unitHint={unit.toUpperCase()}
        readoutValue={latest ? formatBodyweight(latest.smoothedKg, unit) : EMPTY_METRIC}
      >
        <Svg width="100%" height={164} viewBox="0 0 320 164" accessibilityLabel="Smoothed bodyweight and goal projection chart">
          {[0, 1, 2, 3].map((index) => {
            const y = top + ((bottom - top) / 3) * index;
            return (
              <Line
                key={`grid-${index}`}
                x1={left}
                y1={y}
                x2={right}
                y2={y}
                stroke={tokens.color.chart.gridLine}
                strokeDasharray="2 4"
                strokeWidth={1}
              />
            );
          })}
          {arrivalDays !== null && (
            <Rect
              x={windowStartX}
              y={top}
              width={Math.max(1, windowEndX - windowStartX)}
              height={bottom - top}
              fill={tokens.color.accent.emberTint}
            />
          )}
          {goalY !== null && (
            <Line
              x1={left}
              y1={goalY}
              x2={right}
              y2={goalY}
              stroke={tokens.color.accent.ember}
              strokeDasharray="5 4"
              strokeWidth={1.5}
            />
          )}
          {trendPath.length > 0 && (
            <Path
              d={trendPath}
              fill="none"
              stroke={tokens.color.chart.linePrimary}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {arrivalDays !== null && projectionPath.length > 0 && (
            <Path
              d={projectionPath}
              fill="none"
              stroke={tokens.color.accent.ember}
              strokeDasharray="4 4"
              strokeWidth={1.5}
            />
          )}
          {series.map((point, index) => {
            const x = xForIndex(index);
            const y = yFor(point.rawKg);
            return (
              <Path
              key={point.dateKey}
                d={`M ${x - 3} ${y - 3} L ${x + 3} ${y + 3} M ${x + 3} ${y - 3} L ${x - 3} ${y + 3}`}
                fill="none"
                stroke={tokens.color.text.secondary}
                strokeWidth={1.5}
            />
            );
          })}
        </Svg>
      </ChartLowData>
      <Text style={[styles.projectionNote, { color: tokens.color.text.secondary }]}>
        {series.length < 2
          ? 'Add one more weigh-in to reveal your trend.'
          : goal && arrivalDays !== null
            ? 'A window, not a date.'
            : goal
              ? 'Projection needs a consistent trend toward your target.'
              : 'Set a bodyweight goal to see a realistic arrival window.'}
      </Text>
    </View>
  );
}

/**
 * Pure Body Screen (2026 Hardware-Instrument Edition):
 * - Borderless 4-tier containment (`bg.canvas` -> `bg.surface1` -> `bg.well` + hairlines).
 * - `Log Weigh-In`: `42 sp` mono hero readout + `64 dp` `VernierRuler` (`0.1` step) +
 *   tap hero numeral to toggle inline `CustomKeypad` (zero Gboard, never clips Save footer),
 *   permanently reserved `18 dp` validation slot, recessed `Today | Yesterday | Pick`,
 *   collapsed `+ Add note`, and machined `Log XX.X kg` Ember CTA.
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

  const weights = useMemo(() => profile?.weights ?? [], [profile?.weights]);
  const measurements = useMemo(() => profile?.measurements ?? [], [profile?.measurements]);

  const weightProgress = useMemo(
    () => computeBodyWeightProgress(weights, profile?.weightGoal ?? null),
    [weights, profile?.weightGoal]
  );

  // Weigh-in hardware dial state
  const minWeightDisp = unit === 'kg' ? 30 : 66;
  const maxWeightDisp = unit === 'kg' ? 220 : 485;
  const defaultWeightDisp = useMemo(() => {
    const baseKg = weightProgress.latestKg ?? 72.0;
    return snapVernierValue(kgToUnit(baseKg, unit), minWeightDisp, maxWeightDisp, 0.1);
  }, [weightProgress.latestKg, unit, minWeightDisp, maxWeightDisp]);

  const [weighInSheetVisible, setWeighInSheetVisible] = useState(false);
  const [weightDispVal, setWeightDispVal] = useState<number>(defaultWeightDisp);
  const [weightBuffer, setWeightBuffer] = useState<string>('');
  const [weightOverwrite, setWeightOverwrite] = useState<boolean>(true);
  const [weightKeypadOpen, setWeightKeypadOpen] = useState<boolean>(false);
  const [dateChip, setDateChip] = useState<DateChipMode>('today');
  const [customDateKey, setCustomDateKey] = useState(todayKey);
  const [weightNoteExpanded, setWeightNoteExpanded] = useState(false);
  const [weightNote, setWeightNote] = useState('');
  const [weighInSaveError, setWeighInSaveError] = useState<string | null>(null);

  // Measure tab & hardware dial state
  const [selectedSite, setSelectedSite] = useState<MeasurementSiteKey>('waistCm');
  const [measureSheetVisible, setMeasureSheetVisible] = useState(false);
  const [measureCmVal, setMeasureCmVal] = useState<number>(80.0);
  const [measureBuffer, setMeasureBuffer] = useState<string>('80.0');
  const [measureOverwrite, setMeasureOverwrite] = useState<boolean>(true);
  const [measureKeypadOpen, setMeasureKeypadOpen] = useState<boolean>(false);
  const [bilateralSide, setBilateralSide] = useState<'none' | 'left' | 'right'>('none');
  const [measureDateChip, setMeasureDateChip] = useState<DateChipMode>('today');
  const [measureCustomDate, setMeasureCustomDate] = useState(todayKey);
  const [measureSaveError, setMeasureSaveError] = useState<string | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [subTab]);

  const openWeighInSheet = (): void => {
    haptics.lightTick();
    setWeightDispVal(defaultWeightDisp);
    setWeightBuffer(formatBodyweightNumber(unitToKg(defaultWeightDisp, unit), unit));
    setWeightOverwrite(true);
    setWeightKeypadOpen(false);
    setDateChip('today');
    setCustomDateKey(todayKey);
    setWeightNote('');
    setWeightNoteExpanded(false);
    setWeighInSaveError(null);
    setWeighInSheetVisible(true);
  };

  const weightValidation = useMemo(() => {
    const rawStr = weightKeypadOpen ? weightBuffer.trim() : String(weightDispVal);
    if (!rawStr) return { valid: false, message: '' };
    const parsed = Number(rawStr);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { valid: false, message: 'Enter a positive bodyweight.' };
    }
    const kgVal = unitToKg(parsed, unit);
    if (kgVal < 25 || kgVal > 350) {
      return {
        valid: false,
        message:
          unit === 'kg'
            ? 'Range: 25.0–350.0'
            : 'Range: 55.0–770.0',
      };
    }
    return { valid: true, message: '' };
  }, [weightKeypadOpen, weightBuffer, weightDispVal, unit]);

  const handleWeightDigit = (key: string): void => {
    if (key === '.' && !weightOverwrite && weightBuffer.includes('.')) return;
    const raw = weightOverwrite ? (key === '.' ? '0.' : key) : weightBuffer + key;
    if (raw.length > 6) return;
    setWeightOverwrite(false);
    setWeightBuffer(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= minWeightDisp && parsed <= maxWeightDisp) {
      setWeightDispVal(snapVernierValue(parsed, minWeightDisp, maxWeightDisp, 0.1));
    }
  };

  const handleWeightBackspace = (clearAll?: boolean): void => {
    if (clearAll) {
      setWeightBuffer('');
      setWeightOverwrite(false);
      return;
    }
    const next = weightOverwrite ? '' : weightBuffer.slice(0, -1);
    setWeightOverwrite(false);
    setWeightBuffer(next);
    const parsed = Number(next);
    if (Number.isFinite(parsed) && parsed >= minWeightDisp && parsed <= maxWeightDisp) {
      setWeightDispVal(snapVernierValue(parsed, minWeightDisp, maxWeightDisp, 0.1));
    }
  };

  const handleWeightStep = (direction: 1 | -1, overrideStep?: number): void => {
    const delta = overrideStep ?? 0.1;
    const next = snapVernierValue(
      weightDispVal + direction * delta,
      minWeightDisp,
      maxWeightDisp,
      0.1
    );
    setWeightDispVal(next);
    setWeightBuffer(formatBodyweightNumber(unitToKg(next, unit), unit));
    setWeightOverwrite(true);
  };

  const weightKeypadDraft = useMemo<KeypadDraftState>(
    () => ({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightText: weightBuffer,
      repsText: '',
      freshWeight: weightOverwrite,
      freshReps: false,
      isBodyweight: false,
      rir: null,
      validationBanner: null,
    }),
    [weightBuffer, weightOverwrite]
  );

  const resolvedWeighDate =
    dateChip === 'today'
      ? todayKey
      : dateChip === 'yesterday'
        ? yesterdayKey
        : /^\d{4}-\d{2}-\d{2}$/.test(customDateKey)
          ? customDateKey
          : todayKey;

  const currentWeightKg = useMemo(() => {
    const raw = weightKeypadOpen ? Number(weightBuffer.trim()) : weightDispVal;
    return Number.isFinite(raw) && raw > 0 ? unitToKg(raw, unit) : unitToKg(weightDispVal, unit);
  }, [weightKeypadOpen, weightBuffer, weightDispVal, unit]);

  const handleSaveWeighIn = async (): Promise<void> => {
    if (!weightValidation.valid) return;
    setWeighInSaveError(null);
    try {
      await logWeightEntry({
        weightKg: currentWeightKg,
        dateKey: resolvedWeighDate,
        note: weightNote.trim() || undefined,
      });
      haptics.workoutSaved();
      setWeighInSheetVisible(false);
    } catch (err) {
      haptics.destructiveConfirm();
      setWeighInSaveError(
        err instanceof Error ? err.message : 'Could not save weigh-in. Please try again.'
      );
    }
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

  const openMeasureSheet = (): void => {
    haptics.lightTick();
    const baseCm = siteLogs[0]?.valueCm ?? activeSiteSpec.defaultCm;
    const snapped = snapVernierValue(baseCm, 15, 220, 0.1);
    setMeasureCmVal(snapped);
    setMeasureBuffer(formatLoadNumber(snapped, 'kg'));
    setMeasureOverwrite(true);
    setMeasureKeypadOpen(false);
    setBilateralSide('none');
    setMeasureDateChip('today');
    setMeasureCustomDate(todayKey);
    setMeasureSaveError(null);
    setMeasureSheetVisible(true);
  };

  const measureValidation = useMemo(() => {
    const rawStr = measureKeypadOpen ? measureBuffer.trim() : String(measureCmVal);
    if (!rawStr) return { valid: false, message: '' };
    const parsed = Number(rawStr);
    if (!Number.isFinite(parsed) || parsed < 10 || parsed > 250) {
      return { valid: false, message: 'Enter a measurement between 10 and 250 cm.' };
    }
    return { valid: true, message: '' };
  }, [measureKeypadOpen, measureBuffer, measureCmVal]);

  const handleMeasureDigit = (key: string): void => {
    if (key === '.' && !measureOverwrite && measureBuffer.includes('.')) return;
    const raw = measureOverwrite ? (key === '.' ? '0.' : key) : measureBuffer + key;
    if (raw.length > 5) return;
    setMeasureOverwrite(false);
    setMeasureBuffer(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 220) {
      setMeasureCmVal(snapVernierValue(parsed, 15, 220, 0.1));
    }
  };

  const handleMeasureBackspace = (clearAll?: boolean): void => {
    if (clearAll) {
      setMeasureBuffer('');
      setMeasureOverwrite(false);
      return;
    }
    const next = measureOverwrite ? '' : measureBuffer.slice(0, -1);
    setMeasureOverwrite(false);
    setMeasureBuffer(next);
    const parsed = Number(next);
    if (Number.isFinite(parsed) && parsed >= 15 && parsed <= 220) {
      setMeasureCmVal(snapVernierValue(parsed, 15, 220, 0.1));
    }
  };

  const handleMeasureStep = (direction: 1 | -1, overrideStep?: number): void => {
    const delta = overrideStep ?? 0.5;
    const next = snapVernierValue(measureCmVal + direction * delta, 15, 220, 0.1);
    setMeasureCmVal(next);
    setMeasureBuffer(formatLoadNumber(next, 'kg'));
    setMeasureOverwrite(true);
  };

  const measureKeypadDraft = useMemo<KeypadDraftState>(
    () => ({
      exerciseIndex: 0,
      setIndex: 0,
      field: 'weight',
      weightText: measureBuffer,
      repsText: '',
      freshWeight: measureOverwrite,
      freshReps: false,
      isBodyweight: false,
      rir: null,
      validationBanner: null,
    }),
    [measureBuffer, measureOverwrite]
  );

  const handleSaveMeasurement = async (): Promise<void> => {
    if (!measureValidation.valid) return;
    setMeasureSaveError(null);
    const rawVal = measureKeypadOpen ? Number(measureBuffer.trim()) : measureCmVal;
    const cmVal = Math.round(rawVal * 10) / 10;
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

    try {
      await logMeasurementEntry({
        dateKey,
        [selectedSite]: cmVal,
        note: sideNote,
      });
      haptics.workoutSaved();
      setMeasureSheetVisible(false);
    } catch (err) {
      haptics.destructiveConfirm();
      setMeasureSaveError(
        err instanceof Error ? err.message : 'Could not save measurement. Please try again.'
      );
    }
  };

  const weighInHeroDisplay = weightKeypadOpen
    ? weightBuffer.length > 0
      ? weightBuffer
      : EMPTY_METRIC
    : formatBodyweightNumber(unitToKg(weightDispVal, unit), unit);

  const measureHeroDisplay = measureKeypadOpen
    ? measureBuffer.length > 0
      ? measureBuffer
      : EMPTY_METRIC
    : formatLoadNumber(measureCmVal, 'kg');

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: tokens.color.bg.canvas }]}
      edges={['top', 'bottom']}
    >
      {/* Borderless Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: tokens.color.border.hairline }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.goBack();
          }}
          style={styles.backBtn}
        >
          <ChevronLeftIcon size={20} color={tokens.color.text.primary} />
          <Text
            style={[
              styles.backText,
              {
                color: tokens.color.text.primary,
                fontFamily: tokens.typography.family.heading,
                fontWeight: tokens.typography.weight.semibold,
              },
            ]}
          >
            Back
          </Text>
        </Pressable>

        <Text
          accessibilityRole="header"
          style={[
            styles.screenTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Body
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open muscle distribution in Stats"
          hitSlop={4}
          onPress={() => {
            haptics.lightTick();
            navigation.navigate('MainTabs', {
              screen: 'History',
              params: { initialTab: 'stats', focusMuscles: true },
            });
          }}
          style={styles.musclesLinkBtn}
        >
          <Text
            style={[
              styles.musclesLink,
              {
                color: tokens.color.text.secondary,
                fontFamily: tokens.typography.family.body,
                fontWeight: tokens.typography.weight.medium,
              },
            ]}
          >
            Muscles
          </Text>
          <ChevronRightIcon size={15} color={tokens.color.text.secondary} />
        </Pressable>
      </View>

      {/* Recessed Weight & Measure Segmented Switch */}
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
        showsHorizontalScrollIndicator={false}
      >
        {/* WEIGHT SUB-TAB */}
        {subTab === 'weight' && (
          <>
            <ForgedSurface
              variant="surface1"
              showcase
              radius={tokens.radius.hero}
              style={styles.heroCard}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.flexOne}>
                  <Text
                    style={[
                      styles.caption,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    LATEST BODYWEIGHT
                  </Text>
                  <Text
                    style={[
                      styles.heroValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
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
                        fontWeight: tokens.typography.weight.regular,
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
                  onPress={openWeighInSheet}
                />
              </View>
            </ForgedSurface>

            <WeightProjectionChart
              weights={weights}
              goal={profile?.weightGoal ?? null}
              weeklyRateKg={weightProgress.weeklyDeltaKg}
              unit={unit}
            />

            {lastDeletedWeight && (
              <View
                style={[
                  styles.undoBar,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderRadius: tokens.radius.md,
                    boxShadow: tokens.shadow.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.undoBarRail,
                    { backgroundColor: tokens.color.accent.ember },
                  ]}
                />
                <Text
                  style={[
                    styles.undoCopy,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  {`Deleted ${formatBodyweight(lastDeletedWeight.weightKg, unit)}`}
                </Text>
                <Button
                  label="Undo"
                  tier="secondary"
                  compact
                  onPress={() => void undoDeleteWeight()}
                />
              </View>
            )}

            {/* Borderless Hairline Weigh-In Ledger */}
            <View
              style={[
                styles.ledgerPanel,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderRadius: tokens.radius.card,
                  boxShadow: tokens.shadow.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.sectionLabel,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`Weigh-in log (${weights.length})`}
              </Text>
              {weights.length === 0 ? (
                <Text
                  style={[
                    styles.emptyCopy,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  No weigh-ins logged yet. Tap Log weigh-in above to record your first entry.
                </Text>
              ) : (
                <View style={styles.ledgerList}>
                  {weights.map((entry, idx) => (
                    <SwipeRow
                      key={entry.id}
                      onDelete={() => void deleteWeightEntry(entry.id)}
                    >
                      <View
                        style={[
                          styles.entryRow,
                          {
                            backgroundColor: tokens.color.bg.surface1,
                          },
                          idx > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: tokens.color.border.hairline,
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
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {formatBodyweight(entry.weightKg, unit)}
                          </Text>
                          {entry.note && (
                            <Text
                              style={[
                                styles.entryNote,
                                {
                                  color: tokens.color.text.secondary,
                                  fontFamily: tokens.typography.family.body,
                                  fontWeight: tokens.typography.weight.regular,
                                },
                              ]}
                            >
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
                              fontWeight: tokens.typography.weight.regular,
                            },
                          ]}
                        >
                          {formatDateShort(entry.dateKey)}
                        </Text>
                      </View>
                    </SwipeRow>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* MEASURE SUB-TAB */}
        {subTab === 'measure' && (
          <>
            {/* Site Selector with Fixed Dot Slot (0 px indent shift across sites) */}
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
                      styles.siteChip,
                      {
                        backgroundColor: selected
                          ? tokens.color.bg.surface2
                          : tokens.color.bg.well,
                        borderRadius: tokens.radius.sm,
                        boxShadow: selected ? tokens.shadow.surface : tokens.shadow.well,
                      },
                    ]}
                  >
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
                            ? tokens.color.text.primary
                            : tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.heading,
                          fontWeight: selected
                            ? tokens.typography.weight.semibold
                            : tokens.typography.weight.medium,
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
                  backgroundColor: tokens.color.bg.surface1,
                  borderRadius: tokens.radius.card,
                  boxShadow: tokens.shadow.surface,
                },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.flexOne}>
                  <Text
                    style={[
                      styles.caption,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {`${activeSiteSpec.label.toUpperCase()} · LATEST`}
                  </Text>
                  <Text
                    style={[
                      styles.heroValue,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.monoBold,
                        fontWeight: tokens.typography.weight.bold,
                      },
                    ]}
                  >
                    {siteLogs[0]
                      ? `${formatLoadNumber(siteLogs[0].valueCm, 'kg')} cm`
                      : EMPTY_METRIC}
                  </Text>
                  <Text
                    style={[
                      styles.deltaText,
                      {
                        color: tokens.color.text.secondary,
                        fontFamily: tokens.typography.family.mono,
                        fontWeight: tokens.typography.weight.regular,
                      },
                    ]}
                  >
                    {siteLogs[0]
                      ? formatDateShort(siteLogs[0].entry.dateKey)
                      : `No ${activeSiteSpec.label.toLowerCase()} measurements yet`}
                  </Text>
                </View>

                <Button
                  label={`Log ${activeSiteSpec.label.toLowerCase()}`}
                  tier="primary"
                  compact
                  onPress={openMeasureSheet}
                />
              </View>
            </View>

            {lastDeletedMeasurement && (
              <View
                style={[
                  styles.undoBar,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderRadius: tokens.radius.md,
                    boxShadow: tokens.shadow.surface,
                  },
                ]}
              >
                <View
                  style={[
                    styles.undoBarRail,
                    { backgroundColor: tokens.color.accent.ember },
                  ]}
                />
                <Text
                  style={[
                    styles.undoCopy,
                    {
                      color: tokens.color.text.primary,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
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

            {/* Borderless Hairline Per-Site History */}
            <View
              style={[
                styles.ledgerPanel,
                {
                  backgroundColor: tokens.color.bg.surface1,
                  borderRadius: tokens.radius.card,
                  boxShadow: tokens.shadow.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.sectionLabel,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`${activeSiteSpec.label} history (${siteLogs.length})`}
              </Text>
              {siteLogs.length === 0 ? (
                <Text
                  style={[
                    styles.emptyCopy,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.body,
                      fontWeight: tokens.typography.weight.regular,
                    },
                  ]}
                >
                  Swipe left on any saved entry to delete it with instant Undo.
                </Text>
              ) : (
                <View style={styles.ledgerList}>
                  {siteLogs.map(({ entry, valueCm }, idx) => (
                    <SwipeRow
                      key={entry.id}
                      onDelete={() => void deleteMeasurementEntry(entry.id)}
                    >
                      <View
                        style={[
                          styles.entryRow,
                          { backgroundColor: tokens.color.bg.surface1 },
                          idx > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: tokens.color.border.hairline,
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
                                fontWeight: tokens.typography.weight.bold,
                              },
                            ]}
                          >
                            {`${formatLoadNumber(valueCm, 'kg')} cm`}
                          </Text>
                          {entry.note && (
                            <Text
                              style={[
                                styles.entryNote,
                                {
                                  color: tokens.color.text.secondary,
                                  fontFamily: tokens.typography.family.body,
                                  fontWeight: tokens.typography.weight.regular,
                                },
                              ]}
                            >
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
                              fontWeight: tokens.typography.weight.regular,
                            },
                          ]}
                        >
                          {formatDateShort(entry.dateKey)}
                        </Text>
                      </View>
                    </SwipeRow>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Hardware Log Weigh-In Sheet (`42 sp` Hero + `64 dp` VernierRuler + inline CustomKeypad) */}
      <SheetScaffold
        visible={weighInSheetVisible}
        title="Log Weigh-In"
        subtitle={formatDateShort(resolvedWeighDate)}
        onClose={() => setWeighInSheetVisible(false)}
        footer={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Log ${formatBodyweight(currentWeightKg, unit)}`}
            disabled={!weightValidation.valid}
            onPress={() => void handleSaveWeighIn()}
            style={({ pressed }) => [
              styles.emberSaveBtn,
              {
                backgroundColor: !weightValidation.valid
                  ? tokens.color.bg.surface2
                  : pressed
                    ? tokens.color.accent.ember
                    : tokens.color.accent.emberFill,
                borderRadius: tokens.radius.md,
                boxShadow: weightValidation.valid ? tokens.shadow.surface : undefined,
              },
            ]}
          >
            <Text
              style={[
                styles.emberSaveText,
                {
                  color: weightValidation.valid
                    ? tokens.color.accent.onEmber
                    : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {weightValidation.valid
                ? `Log ${formatBodyweight(currentWeightKg, unit)}`
                : 'Enter bodyweight'}
            </Text>
          </Pressable>
        }
      >
        <View style={styles.formStack}>
          {/* Centered `42 sp` Hero Readout — tap to toggle inline CustomKeypad */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tap to type bodyweight with keypad"
            onPress={() => {
              haptics.lightTick();
              setWeightBuffer(formatBodyweightNumber(unitToKg(weightDispVal, unit), unit));
              setWeightOverwrite(true);
              setWeightKeypadOpen((prev) => !prev);
            }}
            style={({ pressed }) => [
              styles.heroDialBtn,
              {
                backgroundColor: weightKeypadOpen
                  ? tokens.color.bg.surface2
                  : pressed
                    ? tokens.color.bg.well
                    : 'transparent',
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.heroDialValueRow}>
              <Text
                style={[
                  styles.dialHeroNum,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {weighInHeroDisplay}
              </Text>
              <Text
                style={[
                  styles.dialHeroUnit,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                {unit}
              </Text>
            </View>
            <Text
              style={[
                styles.dialTapHint,
                {
                  color: weightKeypadOpen
                    ? tokens.color.accent.ember
                    : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {weightKeypadOpen ? 'KEYPAD ACTIVE' : 'DRAG SCALE OR TAP VALUE'}
            </Text>
          </Pressable>

          {/* Full-Bleed `64 dp` Hardware Vernier Ruler (`0.1` precision) */}
          <VernierRuler
            value={weightDispVal}
            min={minWeightDisp}
            max={maxWeightDisp}
            step={0.1}
            majorEvery={10}
            midEvery={5}
            pxPerStep={11}
            height={64}
            accessibilityLabel={`Bodyweight vernier dial in ${unit}`}
            onChange={(nextVal) => {
              setWeightDispVal(nextVal);
              setWeightBuffer(formatBodyweightNumber(unitToKg(nextVal, unit), unit));
              setWeightOverwrite(true);
            }}
          />

          {/* Inline CustomKeypad (never opens Gboard, never clips bottom Save CTA) */}
          {weightKeypadOpen && (
            <View style={[styles.inlineKeypadWrap, { borderRadius: tokens.radius.md }]}>
              <CustomKeypad
                draft={weightKeypadDraft}
                unit={unit}
                stepValue={0.5}
                isSetAlreadyLogged={false}
                hideRirBar
                confirmLabel="SET"
                setBadgeLabel={unit.toUpperCase()}
                onDigit={handleWeightDigit}
                onBackspace={handleWeightBackspace}
                onStep={handleWeightStep}
                onSwitchField={() => undefined}
                onSelectRir={() => undefined}
                onLogSet={() => {
                  haptics.lightTick();
                  setWeightKeypadOpen(false);
                }}
                onDismiss={() => setWeightKeypadOpen(false)}
              />
            </View>
          )}

          {/* Permanently Reserved `18 dp` Validation Slot (0 px bounce) */}
          <View style={styles.validationSlot}>
            {(weighInSaveError || weightValidation.message.length > 0) && (
              <Text
                style={[
                  styles.validationText,
                  {
                    color: weighInSaveError
                      ? tokens.color.semantic.danger
                      : tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                {weighInSaveError ?? weightValidation.message}
              </Text>
            )}
          </View>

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
                  borderRadius: tokens.radius.sm,
                  boxShadow: tokens.shadow.well,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            />
          )}

          {!weightNoteExpanded ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add weigh-in note"
              onPress={() => {
                haptics.lightTick();
                setWeightNoteExpanded(true);
              }}
              style={[
                styles.collapsedNoteRow,
                { borderTopColor: tokens.color.border.hairline },
              ]}
            >
              <PlusIcon size={15} color={tokens.color.text.muted} />
              <Text
                style={[
                  styles.collapsedNoteText,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                Add note (optional)
              </Text>
            </Pressable>
          ) : (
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
                  borderRadius: tokens.radius.sm,
                  boxShadow: tokens.shadow.well,
                  fontFamily: tokens.typography.family.body,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            />
          )}
        </View>
      </SheetScaffold>

      {/* Hardware Log Measurement Sheet */}
      <SheetScaffold
        visible={measureSheetVisible}
        title={`Log ${activeSiteSpec.label}`}
        subtitle="Tape measurement (cm)"
        onClose={() => setMeasureSheetVisible(false)}
        footer={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Save ${activeSiteSpec.label} measurement`}
            disabled={!measureValidation.valid}
            onPress={() => void handleSaveMeasurement()}
            style={({ pressed }) => [
              styles.emberSaveBtn,
              {
                backgroundColor: !measureValidation.valid
                  ? tokens.color.bg.surface2
                  : pressed
                    ? tokens.color.accent.ember
                    : tokens.color.accent.emberFill,
                borderRadius: tokens.radius.md,
                boxShadow: measureValidation.valid ? tokens.shadow.surface : undefined,
              },
            ]}
          >
            <Text
              style={[
                styles.emberSaveText,
                {
                  color: measureValidation.valid
                    ? tokens.color.accent.onEmber
                    : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.heading,
                  fontWeight: tokens.typography.weight.bold,
                },
              ]}
            >
              {measureValidation.valid
                ? `Log ${measureHeroDisplay} cm`
                : 'Enter measurement'}
            </Text>
          </Pressable>
        }
      >
        <View style={styles.formStack}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tap to type ${activeSiteSpec.label} measurement`}
            onPress={() => {
              haptics.lightTick();
              setMeasureBuffer(formatLoadNumber(measureCmVal, 'kg'));
              setMeasureOverwrite(true);
              setMeasureKeypadOpen((prev) => !prev);
            }}
            style={({ pressed }) => [
              styles.heroDialBtn,
              {
                backgroundColor: measureKeypadOpen
                  ? tokens.color.bg.surface2
                  : pressed
                    ? tokens.color.bg.well
                    : 'transparent',
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <View style={styles.heroDialValueRow}>
              <Text
                style={[
                  styles.dialHeroNum,
                  {
                    color: tokens.color.text.primary,
                    fontFamily: tokens.typography.family.monoBold,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {measureHeroDisplay}
              </Text>
              <Text
                style={[
                  styles.dialHeroUnit,
                  {
                    color: tokens.color.text.secondary,
                    fontFamily: tokens.typography.family.mono,
                    fontWeight: tokens.typography.weight.regular,
                  },
                ]}
              >
                cm
              </Text>
            </View>
            <Text
              style={[
                styles.dialTapHint,
                {
                  color: measureKeypadOpen
                    ? tokens.color.accent.ember
                    : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
                },
              ]}
            >
              {measureKeypadOpen ? 'KEYPAD ACTIVE' : 'DRAG SCALE OR TAP VALUE'}
            </Text>
          </Pressable>

          <VernierRuler
            value={measureCmVal}
            min={15}
            max={220}
            step={0.1}
            majorEvery={10}
            midEvery={5}
            pxPerStep={11}
            height={58}
            accessibilityLabel={`${activeSiteSpec.label} vernier dial in centimeters`}
            onChange={(nextVal) => {
              setMeasureCmVal(nextVal);
              setMeasureBuffer(formatLoadNumber(nextVal, 'kg'));
              setMeasureOverwrite(true);
            }}
          />

          {measureKeypadOpen && (
            <View style={[styles.inlineKeypadWrap, { borderRadius: tokens.radius.md }]}>
              <CustomKeypad
                draft={measureKeypadDraft}
                unit="kg"
                stepValue={0.5}
                isSetAlreadyLogged={false}
                hideRirBar
                confirmLabel="SET"
                setBadgeLabel="CM"
                onDigit={handleMeasureDigit}
                onBackspace={handleMeasureBackspace}
                onStep={handleMeasureStep}
                onSwitchField={() => undefined}
                onSelectRir={() => undefined}
                onLogSet={() => {
                  haptics.lightTick();
                  setMeasureKeypadOpen(false);
                }}
                onDismiss={() => setMeasureKeypadOpen(false)}
              />
            </View>
          )}

          <View style={styles.validationSlot}>
            {(measureSaveError || measureValidation.message.length > 0) && (
              <Text
                style={[
                  styles.validationText,
                  {
                    color: measureSaveError
                      ? tokens.color.semantic.danger
                      : tokens.color.accent.ember,
                    fontFamily: tokens.typography.family.body,
                    fontWeight: tokens.typography.weight.medium,
                  },
                ]}
              >
                {measureSaveError ?? measureValidation.message}
              </Text>
            )}
          </View>

          {activeSiteSpec.isBilateral && (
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
          )}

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
                  borderRadius: tokens.radius.sm,
                  boxShadow: tokens.shadow.well,
                  fontFamily: tokens.typography.family.mono,
                  fontWeight: tokens.typography.weight.regular,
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backText: {
    fontSize: 15,
  },
  screenTitle: {
    fontSize: 17,
  },
  musclesLinkBtn: {
    minHeight: 48,
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  musclesLink: {
    fontSize: 14,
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
    padding: 16,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  caption: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  heroValue: {
    fontSize: 30,
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  deltaText: {
    fontSize: 12,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  undoBar: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingStart: 16,
    paddingEnd: 12,
    gap: 12,
  },
  undoBarRail: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2.5,
  },
  undoCopy: {
    fontSize: 14,
    flex: 1,
  },
  ledgerPanel: {
    padding: 16,
    gap: 10,
  },
  ledgerList: {
    gap: 0,
  },
  sectionLabel: {
    fontSize: 14,
  },
  emptyCopy: {
    fontSize: 13,
    lineHeight: 19,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    minHeight: 52,
    gap: 10,
  },
  entryValue: {
    fontSize: 16,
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
  siteChip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: 12,
    gap: 6,
  },
  dotSlot: {
    width: 8,
    height: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  siteDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  siteLabel: {
    fontSize: 13,
  },
  formStack: {
    gap: 12,
  },
  heroDialBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    gap: 3,
  },
  heroDialValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  dialHeroNum: {
    fontSize: 42,
    lineHeight: 48,
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  dialHeroUnit: {
    fontSize: 16,
  },
  dialTapHint: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  inlineKeypadWrap: {
    overflow: 'hidden',
  },
  validationSlot: {
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  validationText: {
    fontSize: 12,
  },
  textInput: {
    minHeight: 48,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  collapsedNoteRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  collapsedNoteText: {
    fontSize: 14,
  },
  emberSaveBtn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emberSaveText: {
    fontSize: 15,
    letterSpacing: 0.2,
  },
  projectionCard: {
    gap: 8,
  },
  projectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  projectionTitle: {
    fontSize: 15,
    letterSpacing: -0.2,
  },
  projectionSubtitle: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  projectionNote: {
    fontSize: 11,
    lineHeight: 15,
  },
});
