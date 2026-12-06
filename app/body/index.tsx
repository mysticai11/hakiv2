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
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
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
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';
import { SheetScaffold } from '../../src/ui/primitives/SheetScaffold';
import { SwipeRow } from '../../src/ui/primitives/SwipeRow';

export type MeasurementSiteKey =
  | 'waistCm'
  | 'chestCm'
  | 'shouldersCm'
  | 'armsCm'
  | 'thighsCm'
  | 'calvesCm'
  | 'neckCm'
  | 'bodyFatPct';

interface SiteSpec {
  readonly key: MeasurementSiteKey;
  readonly label: string;
  readonly unitLabel: 'cm' | '%';
  readonly defaultVal: number;
  readonly min: number;
  readonly max: number;
  readonly isBilateral?: boolean;
}

export const MEASUREMENT_SITES: readonly SiteSpec[] = [
  { key: 'waistCm', label: 'Waist', unitLabel: 'cm', defaultVal: 80.0, min: 40, max: 180 },
  { key: 'chestCm', label: 'Chest', unitLabel: 'cm', defaultVal: 100.0, min: 55, max: 180 },
  { key: 'shouldersCm', label: 'Shoulders', unitLabel: 'cm', defaultVal: 118.0, min: 70, max: 200 },
  { key: 'armsCm', label: 'Arms', unitLabel: 'cm', defaultVal: 36.0, min: 18, max: 70, isBilateral: true },
  { key: 'thighsCm', label: 'Thighs', unitLabel: 'cm', defaultVal: 58.0, min: 30, max: 110, isBilateral: true },
  { key: 'calvesCm', label: 'Calves', unitLabel: 'cm', defaultVal: 37.0, min: 20, max: 70, isBilateral: true },
  { key: 'neckCm', label: 'Neck', unitLabel: 'cm', defaultVal: 38.0, min: 22, max: 65 },
  { key: 'bodyFatPct', label: 'Body Fat', unitLabel: '%', defaultVal: 15.0, min: 3, max: 55 },
];

type DateChipMode = 'today' | 'yesterday' | 'pick';
type SiteSheetMode = 'detail' | 'log';

function formatSiteValue(val: number, unitLabel: 'cm' | '%'): string {
  const num = formatLoadNumber(val, 'kg');
  return unitLabel === '%' ? `${num}%` : `${num} cm`;
}

function formatSiteDelta(delta: number, unitLabel: 'cm' | '%'): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) return unitLabel === '%' ? '0.0%' : '0.0 cm';
  const sign = rounded > 0 ? '+' : '−';
  const abs = formatBodyweightNumber(Math.abs(rounded), 'kg');
  return unitLabel === '%' ? `${sign}${abs}%` : `${sign}${abs} cm`;
}

function MiniSiteSparkline({
  values,
  unitLabel,
}: {
  readonly values: readonly number[];
  readonly unitLabel: 'cm' | '%';
}): React.JSX.Element {
  const tokens = useTheme();
  // Values arrive newest-first; reverse for chronological left -> right
  const chrono = useMemo(() => [...values].reverse().slice(-12), [values]);
  const minVal = Math.min(...chrono);
  const maxVal = Math.max(...chrono);
  const pad = Math.max(0.5, (maxVal - minVal) * 0.22);
  const low = minVal - pad;
  const high = maxVal + pad;
  const left = 12;
  const right = 268;
  const top = 12;
  const bottom = 74;

  const points = chrono.map((v, idx) => {
    const x = chrono.length <= 1 ? left : left + (idx / (chrono.length - 1)) * (right - left);
    const y = bottom - ((v - low) / (high - low || 1)) * (bottom - top);
    return { x, y, v };
  });
  const pathD = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`)
    .join(' ');
  const lastPt = points[points.length - 1];

  return (
    <View
      style={[
        styles.sparklineWell,
        {
          backgroundColor: tokens.color.bg.well,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.md,
        },
      ]}
    >
      <View style={styles.sparklineHeader}>
        <Text
          style={[
            styles.caption,
            { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
          ]}
        >
          TREND ({chrono.length} LOGS)
        </Text>
        <Text
          style={[
            styles.caption,
            { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
          ]}
        >
          {`${formatSiteValue(minVal, unitLabel)} – ${formatSiteValue(maxVal, unitLabel)}`}
        </Text>
      </View>
      <Svg width="100%" height={86} viewBox="0 0 280 86">
        <Line
          x1={left}
          y1={top}
          x2={right}
          y2={top}
          stroke={tokens.color.chart.gridLine}
          strokeDasharray="2 4"
          strokeWidth={1}
        />
        <Line
          x1={left}
          y1={bottom}
          x2={right}
          y2={bottom}
          stroke={tokens.color.chart.gridLine}
          strokeDasharray="2 4"
          strokeWidth={1}
        />
        {pathD.length > 0 && (
          <Path
            d={pathD}
            fill="none"
            stroke={tokens.color.accent.ember}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {lastPt && (
          <Circle cx={lastPt.x} cy={lastPt.y} r={4} fill={tokens.color.accent.ember} />
        )}
      </Svg>
    </View>
  );
}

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
  const left = 24;
  const right = 296;
  const top = 18;
  const bottom = 142;
  const yFor = (value: number): number =>
    bottom - ((value - low) / (high - low || 1)) * (bottom - top);
  const xForIndex = (index: number): number =>
    series.length <= 1 ? left : left + (index / (series.length - 1)) * 184;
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
    <View
      style={[
        styles.surfaceCard,
        {
          backgroundColor: tokens.color.bg.surface1,
          borderColor: tokens.color.border.hairline,
          borderRadius: tokens.radius.card,
        },
      ]}
    >
      <View style={styles.projectionHeader}>
        <Text
          style={[
            styles.projectionTitle,
            {
              color: tokens.color.text.primary,
              fontFamily: tokens.typography.family.heading,
              fontWeight: tokens.typography.weight.bold,
            },
          ]}
        >
          Trend & Goal Projection
        </Text>
        <Text
          style={[
            styles.projectionSubtitle,
            { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
          ]}
        >
          {goal ? `TARGET ${formatBodyweight(goal.targetWeightKg, unit)}` : 'EWMA'}
        </Text>
      </View>

      <ChartLowData
        title="EWMA TREND"
        currentCount={series.length}
        minRequired={2}
        unitHint={unit.toUpperCase()}
        readoutValue={latest ? formatBodyweight(latest.smoothedKg, unit) : EMPTY_METRIC}
      >
        <Svg
          width="100%"
          height={168}
          viewBox="0 0 320 168"
          accessibilityLabel="Smoothed bodyweight and goal projection chart"
        >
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

      <Text
        style={[
          styles.projectionNote,
          { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.body },
        ]}
      >
        {series.length < 2
          ? 'Log at least 2 weigh-ins to plot your smoothed EWMA trend.'
          : goal && arrivalDays !== null
            ? `Estimated arrival window: ~${Math.max(1, Math.round(arrivalDays / 7))} wks at current pace.`
            : goal
              ? 'Trend direction does not currently converge toward your target.'
              : 'Tap Set Goal above to project your arrival window.'}
      </Text>
    </View>
  );
}

/**
 * Flagship Pure OLED Body Screen:
 * - Weight Tab: Hero EWMA Trend Card with Set Goal sheet, 168 dp Projection Card, Hairline Ledger.
 * - Measure Tab: 2-Column Interactive Site Card Grid (Waist, Chest, Shoulders, Arms, Thighs,
 *   Calves, Neck, Body Fat %) opening a rich Site Detail + Vernier Log TrueSheet.
 * - Swipe left/right anywhere to switch Weight ⇄ Measure.
 */
export function BodyScreen(): React.JSX.Element {
  const tokens = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Body'>>();

  const profile = useActiveSessionStore((s) => s.profile);
  const updateProfile = useActiveSessionStore((s) => s.updateProfile);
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

  // Weight Goal sheet state
  const [goalSheetVisible, setGoalSheetVisible] = useState(false);
  const [goalDispVal, setGoalDispVal] = useState<number>(defaultWeightDisp);

  // Measure site detail & log sheet state
  const [selectedSite, setSelectedSite] = useState<MeasurementSiteKey>('waistCm');
  const [siteSheetVisible, setSiteSheetVisible] = useState(false);
  const [siteSheetMode, setSiteSheetMode] = useState<SiteSheetMode>('detail');
  const [measureVal, setMeasureVal] = useState<number>(80.0);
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

  const bodySwipeGesture = useMemo(() => {
    const swipeBodyTab = (direction: -1 | 1): void => {
      const next: BodySubTab = direction > 0 ? 'measure' : 'weight';
      if (next === subTab) return;
      haptics.clockTick();
      setSubTab(next);
    };
    return Gesture.Pan()
      .activeOffsetX([-20, 20])
      .failOffsetY([-12, 12])
      .onEnd((event) => {
        if (Math.abs(event.translationX) >= 50) {
          scheduleOnRN(swipeBodyTab, event.translationX < 0 ? 1 : -1);
        }
      });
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

  const openGoalSheet = (): void => {
    haptics.lightTick();
    const baseKg = profile?.weightGoal?.targetWeightKg ?? weightProgress.latestKg ?? 72.0;
    setGoalDispVal(snapVernierValue(kgToUnit(baseKg, unit), minWeightDisp, maxWeightDisp, 0.1));
    setGoalSheetVisible(true);
  };

  const handleSaveGoal = async (): Promise<void> => {
    const targetWeightKg = Math.round(unitToKg(goalDispVal, unit) * 10) / 10;
    const latestKg = weightProgress.latestKg ?? targetWeightKg;
    const direction: WeightGoal['direction'] =
      targetWeightKg < latestKg - 0.5
        ? 'lose'
        : targetWeightKg > latestKg + 0.5
          ? 'gain'
          : 'maintain';
    await updateProfile({
      weightGoal: {
        targetWeightKg,
        direction,
        weeklyRateKg: direction === 'maintain' ? 0 : 0.35,
      },
    });
    haptics.workoutSaved();
    setGoalSheetVisible(false);
  };

  const handleClearGoal = async (): Promise<void> => {
    await updateProfile({ weightGoal: null });
    haptics.lightTick();
    setGoalSheetVisible(false);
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
        message: unit === 'kg' ? 'Range: 25.0–350.0' : 'Range: 55.0–770.0',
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

  // Site summaries for the 2-column Measure Card Grid
  const siteCardSummaries = useMemo(() => {
    return MEASUREMENT_SITES.map((spec) => {
      const entries = measurements
        .map((entry) => ({ entry, val: entry[spec.key] ?? null }))
        .filter(
          (row): row is { entry: MeasurementEntry; val: number } =>
            row.val !== null && Number.isFinite(row.val) && row.val > 0
        );
      const latest = entries[0] ?? null;
      const previous = entries[1] ?? null;
      const delta = latest && previous ? latest.val - previous.val : null;
      return {
        spec,
        entries,
        latest,
        delta,
      };
    });
  }, [measurements]);

  const activeSiteSummary =
    siteCardSummaries.find((s) => s.spec.key === selectedSite) ?? siteCardSummaries[0]!;
  const activeSiteSpec = activeSiteSummary.spec;
  const siteLogs = activeSiteSummary.entries;

  const openSiteSheet = (siteKey: MeasurementSiteKey, mode: SiteSheetMode = 'detail'): void => {
    haptics.lightTick();
    const summary =
      siteCardSummaries.find((s) => s.spec.key === siteKey) ?? siteCardSummaries[0]!;
    setSelectedSite(siteKey);
    const baseVal = summary.latest?.val ?? summary.spec.defaultVal;
    const snapped = snapVernierValue(baseVal, summary.spec.min, summary.spec.max, 0.1);
    setMeasureVal(snapped);
    setMeasureBuffer(formatLoadNumber(snapped, 'kg'));
    setMeasureOverwrite(true);
    setMeasureKeypadOpen(false);
    setBilateralSide('none');
    setMeasureDateChip('today');
    setMeasureCustomDate(todayKey);
    setMeasureSaveError(null);
    // If no logs yet for this site, open directly into logging mode so 1 tap starts logging!
    setSiteSheetMode(summary.entries.length === 0 ? 'log' : mode);
    setSiteSheetVisible(true);
  };

  const measureValidation = useMemo(() => {
    const rawStr = measureKeypadOpen ? measureBuffer.trim() : String(measureVal);
    if (!rawStr) return { valid: false, message: '' };
    const parsed = Number(rawStr);
    if (!Number.isFinite(parsed) || parsed < activeSiteSpec.min || parsed > activeSiteSpec.max) {
      return {
        valid: false,
        message: `Range: ${activeSiteSpec.min}–${activeSiteSpec.max} ${activeSiteSpec.unitLabel}`,
      };
    }
    return { valid: true, message: '' };
  }, [measureKeypadOpen, measureBuffer, measureVal, activeSiteSpec]);

  const handleMeasureDigit = (key: string): void => {
    if (key === '.' && !measureOverwrite && measureBuffer.includes('.')) return;
    const raw = measureOverwrite ? (key === '.' ? '0.' : key) : measureBuffer + key;
    if (raw.length > 5) return;
    setMeasureOverwrite(false);
    setMeasureBuffer(raw);
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= activeSiteSpec.min && parsed <= activeSiteSpec.max) {
      setMeasureVal(snapVernierValue(parsed, activeSiteSpec.min, activeSiteSpec.max, 0.1));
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
    if (Number.isFinite(parsed) && parsed >= activeSiteSpec.min && parsed <= activeSiteSpec.max) {
      setMeasureVal(snapVernierValue(parsed, activeSiteSpec.min, activeSiteSpec.max, 0.1));
    }
  };

  const handleMeasureStep = (direction: 1 | -1, overrideStep?: number): void => {
    const delta = overrideStep ?? 0.5;
    const next = snapVernierValue(
      measureVal + direction * delta,
      activeSiteSpec.min,
      activeSiteSpec.max,
      0.1
    );
    setMeasureVal(next);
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
    const rawVal = measureKeypadOpen ? Number(measureBuffer.trim()) : measureVal;
    const snappedVal = Math.round(rawVal * 10) / 10;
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
        [selectedSite]: snappedVal,
        note: sideNote,
      });
      haptics.workoutSaved();
      setSiteSheetMode('detail');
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
    : formatLoadNumber(measureVal, 'kg');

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

      <GestureDetector gesture={bodySwipeGesture}>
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
              {/* Hero EWMA Trend Card */}
              <View
                style={[
                  styles.heroCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.hero,
                  },
                ]}
              >
                <View style={styles.heroHeaderRow}>
                  <Text
                    style={[
                      styles.caption,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.mono,
                      },
                    ]}
                  >
                    CURRENT WEIGHT
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Set bodyweight goal"
                    onPress={openGoalSheet}
                    style={({ pressed }) => [
                      styles.goalPillBtn,
                      {
                        backgroundColor: pressed
                          ? tokens.color.bg.well
                          : tokens.color.bg.surface2,
                        borderColor: profile?.weightGoal
                          ? tokens.color.accent.ember
                          : tokens.color.border.hairline,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.goalPillText,
                        {
                          color: profile?.weightGoal
                            ? tokens.color.accent.ember
                            : tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {profile?.weightGoal
                        ? `Goal ${formatBodyweight(profile.weightGoal.targetWeightKg, unit)}`
                        : 'Set Goal'}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.heroReadoutRow}>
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
                  <View
                    style={[
                      styles.deltaBadge,
                      {
                        backgroundColor: tokens.color.bg.well,
                        borderColor: tokens.color.border.hairline,
                        borderRadius: tokens.radius.pill,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.deltaBadgeText,
                        {
                          color:
                            weightProgress.weeklyDeltaKg !== null
                              ? tokens.color.accent.ember
                              : tokens.color.text.secondary,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {weightProgress.weeklyDeltaKg !== null
                        ? `${formatBodyweightDelta(weightProgress.weeklyDeltaKg, unit)}/wk`
                        : 'Baseline'}
                    </Text>
                  </View>
                </View>

                <Button
                  label="Log weigh-in"
                  tier="primary"
                  fullWidth
                  onPress={openWeighInSheet}
                />
              </View>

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
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.md,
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

              {/* Hairline Weigh-In History Ledger */}
              <View
                style={[
                  styles.surfaceCard,
                  {
                    backgroundColor: tokens.color.bg.surface1,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.card,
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
                  {`Weigh-in history (${weights.length})`}
                </Text>
                {weights.length === 0 ? (
                  <Text
                    style={[
                      styles.emptyCopy,
                      {
                        color: tokens.color.text.muted,
                        fontFamily: tokens.typography.family.body,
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
                              {formatBodyweight(entry.weightKg, unit)}
                            </Text>
                            {entry.note && (
                              <Text
                                style={[
                                  styles.entryNote,
                                  {
                                    color: tokens.color.text.secondary,
                                    fontFamily: tokens.typography.family.body,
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

          {/* MEASURE SUB-TAB — 2-Column Interactive Site Card Grid */}
          {subTab === 'measure' && (
            <>
              <View style={styles.measureIntroRow}>
                <Text
                  style={[
                    styles.caption,
                    {
                      color: tokens.color.text.muted,
                      fontFamily: tokens.typography.family.mono,
                    },
                  ]}
                >
                  TAP ANY SITE TO INSPECT OR LOG
                </Text>
              </View>

              {lastDeletedMeasurement && (
                <View
                  style={[
                    styles.undoBar,
                    {
                      backgroundColor: tokens.color.bg.surface1,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.md,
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

              <View style={styles.siteCardGrid}>
                {siteCardSummaries.map(({ spec, latest, delta }) => (
                  <Pressable
                    key={spec.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${spec.label}: ${latest ? formatSiteValue(latest.val, spec.unitLabel) : 'not logged'}. Tap to inspect or log.`}
                    onPress={() => openSiteSheet(spec.key, 'detail')}
                    style={({ pressed }) => [
                      styles.siteCard,
                      {
                        backgroundColor: pressed
                          ? tokens.color.bg.surface2
                          : tokens.color.bg.surface1,
                        borderColor: tokens.color.border.hairline,
                        borderRadius: tokens.radius.card,
                      },
                    ]}
                  >
                    <View style={styles.siteCardHeader}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.siteCardLabel,
                          {
                            color: tokens.color.text.secondary,
                            fontFamily: tokens.typography.family.heading,
                            fontWeight: tokens.typography.weight.semibold,
                          },
                        ]}
                      >
                        {spec.label}
                      </Text>
                      <View
                        style={[
                          styles.siteDot,
                          {
                            backgroundColor: latest
                              ? tokens.color.accent.ember
                              : tokens.color.border.control,
                          },
                        ]}
                      />
                    </View>

                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      style={[
                        styles.siteCardValue,
                        {
                          color: latest ? tokens.color.text.primary : tokens.color.text.muted,
                          fontFamily: tokens.typography.family.monoBold,
                          fontWeight: tokens.typography.weight.bold,
                        },
                      ]}
                    >
                      {latest ? formatSiteValue(latest.val, spec.unitLabel) : EMPTY_METRIC}
                    </Text>

                    <Text
                      numberOfLines={1}
                      style={[
                        styles.siteCardMeta,
                        {
                          color:
                            delta !== null
                              ? tokens.color.accent.ember
                              : tokens.color.text.muted,
                          fontFamily: tokens.typography.family.mono,
                        },
                      ]}
                    >
                      {delta !== null
                        ? formatSiteDelta(delta, spec.unitLabel)
                        : latest
                          ? formatDateShort(latest.entry.dateKey)
                          : 'Tap to log'}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      </GestureDetector>

      {/* Weight Goal Editor Sheet */}
      <SheetScaffold
        visible={goalSheetVisible}
        title="Bodyweight Goal"
        subtitle={`Target weight (${unit})`}
        onClose={() => setGoalSheetVisible(false)}
        footer={
          <View style={styles.goalFooterRow}>
            {profile?.weightGoal && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear bodyweight goal"
                onPress={() => void handleClearGoal()}
                style={({ pressed }) => [
                  styles.goalClearBtn,
                  {
                    backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                    borderColor: tokens.color.border.hairline,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.goalClearText,
                    {
                      color: tokens.color.semantic.danger,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.semibold,
                    },
                  ]}
                >
                  Clear
                </Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save bodyweight goal"
              onPress={() => void handleSaveGoal()}
              style={({ pressed }) => [
                styles.emberSaveBtn,
                styles.flexOne,
                {
                  backgroundColor: pressed
                    ? tokens.color.bg.surface2
                    : tokens.color.control.primaryBg,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.emberSaveText,
                  {
                    color: tokens.color.control.primaryInk,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`Save ${formatBodyweight(unitToKg(goalDispVal, unit), unit)}`}
              </Text>
            </Pressable>
          </View>
        }
      >
        <View style={styles.formStack}>
          <View style={styles.heroDialBtn}>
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
                {formatBodyweightNumber(unitToKg(goalDispVal, unit), unit)}
              </Text>
              <Text
                style={[
                  styles.dialHeroUnit,
                  { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
                ]}
              >
                {unit}
              </Text>
            </View>
            <Text
              style={[
                styles.dialTapHint,
                { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
              ]}
            >
              SLIDE TO SET TARGET WEIGHT
            </Text>
          </View>

          <VernierRuler
            value={goalDispVal}
            min={minWeightDisp}
            max={maxWeightDisp}
            step={0.1}
            majorEvery={10}
            midEvery={5}
            pxPerStep={11}
            height={64}
            accessibilityLabel={`Target bodyweight vernier dial in ${unit}`}
            onChange={setGoalDispVal}
          />
        </View>
      </SheetScaffold>

      {/* Hardware Log Weigh-In Sheet */}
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
                    ? tokens.color.bg.surface2
                    : tokens.color.control.primaryBg,
                borderRadius: tokens.radius.md,
              },
            ]}
          >
            <Text
              style={[
                styles.emberSaveText,
                {
                  color: weightValidation.valid
                    ? tokens.color.control.primaryInk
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
                  { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
                ]}
              >
                {unit}
              </Text>
            </View>
            <Text
              style={[
                styles.dialTapHint,
                {
                  color: weightKeypadOpen ? tokens.color.accent.ember : tokens.color.text.muted,
                  fontFamily: tokens.typography.family.mono,
                },
              ]}
            >
              {weightKeypadOpen ? 'KEYPAD ACTIVE' : 'DRAG SCALE OR TAP VALUE'}
            </Text>
          </Pressable>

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
                  fontFamily: tokens.typography.family.mono,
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
                  fontFamily: tokens.typography.family.body,
                },
              ]}
            />
          )}
        </View>
      </SheetScaffold>

      {/* Interactive Site Detail & Vernier Log Sheet */}
      <SheetScaffold
        visible={siteSheetVisible}
        title={siteSheetMode === 'log' ? `Log ${activeSiteSpec.label}` : activeSiteSpec.label}
        subtitle={
          siteSheetMode === 'log'
            ? activeSiteSpec.unitLabel === '%'
              ? 'Body composition (%)'
              : 'Tape measurement (cm)'
            : siteLogs[0]
              ? `Latest: ${formatSiteValue(siteLogs[0].val, activeSiteSpec.unitLabel)}`
              : 'No measurements logged yet'
        }
        onClose={() => setSiteSheetVisible(false)}
        footer={
          siteSheetMode === 'detail' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Log new ${activeSiteSpec.label} measurement`}
              onPress={() => {
                haptics.lightTick();
                const base = siteLogs[0]?.val ?? activeSiteSpec.defaultVal;
                const snapped = snapVernierValue(base, activeSiteSpec.min, activeSiteSpec.max, 0.1);
                setMeasureVal(snapped);
                setMeasureBuffer(formatLoadNumber(snapped, 'kg'));
                setMeasureOverwrite(true);
                setMeasureKeypadOpen(false);
                setSiteSheetMode('log');
              }}
              style={({ pressed }) => [
                styles.emberSaveBtn,
                {
                  backgroundColor: pressed
                    ? tokens.color.bg.surface2
                    : tokens.color.control.primaryBg,
                  borderRadius: tokens.radius.md,
                },
              ]}
            >
              <Text
                style={[
                  styles.emberSaveText,
                  {
                    color: tokens.color.control.primaryInk,
                    fontFamily: tokens.typography.family.heading,
                    fontWeight: tokens.typography.weight.bold,
                  },
                ]}
              >
                {`Log ${activeSiteSpec.label}`}
              </Text>
            </Pressable>
          ) : (
            <View style={styles.goalFooterRow}>
              {siteLogs.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to history"
                  onPress={() => {
                    haptics.lightTick();
                    setSiteSheetMode('detail');
                  }}
                  style={({ pressed }) => [
                    styles.goalClearBtn,
                    {
                      backgroundColor: pressed ? tokens.color.bg.well : tokens.color.bg.surface2,
                      borderColor: tokens.color.border.hairline,
                      borderRadius: tokens.radius.md,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.goalClearText,
                      {
                        color: tokens.color.text.primary,
                        fontFamily: tokens.typography.family.heading,
                        fontWeight: tokens.typography.weight.semibold,
                      },
                    ]}
                  >
                    History
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Save ${activeSiteSpec.label} measurement`}
                disabled={!measureValidation.valid}
                onPress={() => void handleSaveMeasurement()}
                style={({ pressed }) => [
                  styles.emberSaveBtn,
                  styles.flexOne,
                  {
                    backgroundColor: !measureValidation.valid
                      ? tokens.color.bg.surface2
                      : pressed
                        ? tokens.color.bg.surface2
                        : tokens.color.control.primaryBg,
                    borderRadius: tokens.radius.md,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.emberSaveText,
                    {
                      color: measureValidation.valid
                        ? tokens.color.control.primaryInk
                        : tokens.color.text.muted,
                      fontFamily: tokens.typography.family.heading,
                      fontWeight: tokens.typography.weight.bold,
                    },
                  ]}
                >
                  {measureValidation.valid
                    ? `Save ${measureHeroDisplay}${activeSiteSpec.unitLabel === '%' ? '%' : ' cm'}`
                    : 'Enter value'}
                </Text>
              </Pressable>
            </View>
          )
        }
      >
        {siteSheetMode === 'detail' ? (
          <View style={styles.formStack}>
            {siteLogs.length >= 2 && (
              <MiniSiteSparkline
                values={siteLogs.map((r) => r.val)}
                unitLabel={activeSiteSpec.unitLabel}
              />
            )}

            <View style={styles.ledgerList}>
              {siteLogs.slice(0, 8).map(({ entry, val }, idx) => (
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
                        {formatSiteValue(val, activeSiteSpec.unitLabel)}
                      </Text>
                      {entry.note && (
                        <Text
                          style={[
                            styles.entryNote,
                            {
                              color: tokens.color.text.secondary,
                              fontFamily: tokens.typography.family.body,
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
                        { color: tokens.color.text.muted, fontFamily: tokens.typography.family.mono },
                      ]}
                    >
                      {formatDateShort(entry.dateKey)}
                    </Text>
                  </View>
                </SwipeRow>
              ))}
            </View>
          </View>
        ) : (
          <View style={styles.formStack}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Tap to type ${activeSiteSpec.label} value`}
              onPress={() => {
                haptics.lightTick();
                setMeasureBuffer(formatLoadNumber(measureVal, 'kg'));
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
                    { color: tokens.color.text.secondary, fontFamily: tokens.typography.family.mono },
                  ]}
                >
                  {activeSiteSpec.unitLabel}
                </Text>
              </View>
              <Text
                style={[
                  styles.dialTapHint,
                  {
                    color: measureKeypadOpen ? tokens.color.accent.ember : tokens.color.text.muted,
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              >
                {measureKeypadOpen ? 'KEYPAD ACTIVE' : 'DRAG SCALE OR TAP VALUE'}
              </Text>
            </Pressable>

            <VernierRuler
              value={measureVal}
              min={activeSiteSpec.min}
              max={activeSiteSpec.max}
              step={0.1}
              majorEvery={10}
              midEvery={5}
              pxPerStep={11}
              height={58}
              accessibilityLabel={`${activeSiteSpec.label} vernier dial`}
              onChange={(nextVal) => {
                setMeasureVal(nextVal);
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
                  setBadgeLabel={activeSiteSpec.unitLabel.toUpperCase()}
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
                    fontFamily: tokens.typography.family.mono,
                  },
                ]}
              />
            )}
          </View>
        )}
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
    paddingBottom: 56,
    gap: 18,
  },
  heroCard: {
    padding: 18,
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  goalPillBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  goalPillText: {
    fontSize: 11,
    letterSpacing: 0.4,
  },
  heroReadoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    flexWrap: 'wrap',
    gap: 10,
  },
  caption: {
    fontSize: 10,
    letterSpacing: 0.9,
  },
  heroValue: {
    fontSize: 34,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  deltaBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
  },
  deltaBadgeText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  surfaceCard: {
    padding: 18,
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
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
    borderWidth: StyleSheet.hairlineWidth,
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
  measureIntroRow: {
    paddingHorizontal: 2,
  },
  siteCardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  siteCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 106,
    padding: 15,
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  siteCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  siteCardLabel: {
    fontSize: 14,
  },
  siteDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  siteCardValue: {
    fontSize: 22,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  siteCardMeta: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  sparklineWell: {
    padding: 12,
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sparklineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  goalFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  goalClearBtn: {
    minHeight: 52,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  goalClearText: {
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
    fontSize: 12,
    lineHeight: 17,
  },
});
