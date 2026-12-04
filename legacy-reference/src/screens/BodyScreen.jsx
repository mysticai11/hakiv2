import React, { useState, useMemo, lazy, Suspense } from 'react';
import {
  Trash2,
  Plus,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  Minus,
  Delete,
  Check,
  X,
  Scale,
  Ruler,
} from 'lucide-react';
import { store, getLocalDateKey } from '../data/store.js';
import { useSwipeNavigation } from '../data/gestures.js';
import {
  computeSmoothedWeightSeries,
  computeBodyWeightProgress,
  computePeriodAnalytics,
  getMeasurementSeries,
} from '../data/analytics.js';
import { formatWeightNumber, formatChartDate } from '../data/formatters.js';
import TrendChart from '../components/TrendChart.jsx';
import DateQuickPicker from '../components/DateQuickPicker.jsx';
import RollingNumber from '../components/RollingNumber.jsx';
import { feedback } from '../lib/feedback.js';
import { getGlossaryEntry } from '../copy/glossary.js';
import {
  PushHeader,
  Surface,
  ListRow,
  SectionHeader,
  SegmentedControl,
  Button,
  Sheet,
  ChartFrame,
  EmptyState,
  Skeleton,
  useSkin,
} from '../ui/index.js';

const BodyHeatmapSvg = lazy(() => import('../components/BodyHeatmapSvg.jsx'));

const MEAS_METRICS = [
  { key: 'waistCm', label: 'Waist', unit: 'cm', placeholder: '80.0' },
  { key: 'chestCm', label: 'Chest', unit: 'cm', placeholder: '102.0' },
  { key: 'armsCm', label: 'Arms', unit: 'cm', placeholder: '38.0' },
  { key: 'thighsCm', label: 'Thighs', unit: 'cm', placeholder: '58.0' },
];

const BODY_TABS = [
  { id: 'weight', label: 'Weight' },
  { id: 'measurements', label: 'Measure' },
  { id: 'muscles', label: 'Muscles' },
];

const WEIGHT_RANGES = [
  { id: 30, label: '30D' },
  { id: 90, label: '90D' },
  { id: 0, label: 'All' },
];

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'];

function BiometricKeypadSheet({
  isOpen,
  title,
  unitLabel,
  initialValue,
  previousValue = null,
  dateValue,
  onDateChange,
  quickSteps = [-0.5, -0.1, 0.1, 0.5],
  warningText = null,
  saveLabel = 'Save Entry',
  onSave,
  onClose,
}) {
  const { skin } = useSkin();
  const [valStr, setValStr] = useState(initialValue || '');
  const [fresh, setFresh] = useState(Boolean(initialValue));
  const syncKey = isOpen ? `${title}:${initialValue}` : null;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

  if (syncKey !== null && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setValStr(initialValue || '');
    setFresh(Boolean(initialValue));
  } else if (syncKey === null && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  const numericVal = parseFloat(valStr) || 0;

  const appendDigit = (d) => {
    feedback.tap();
    if (d === '.') {
      if (fresh) {
        setFresh(false);
        setValStr('0.');
        return;
      }
      if (valStr.includes('.')) return;
      setValStr((valStr || '0') + '.');
      return;
    }
    if (fresh) {
      setFresh(false);
      setValStr(d);
      return;
    }
    if (valStr === '0') {
      setValStr(d);
      return;
    }
    if (valStr.includes('.') && valStr.split('.')[1]?.length >= 1) return;
    if (valStr.length >= 6) return;
    setValStr(valStr + d);
  };

  const stepBy = (delta) => {
    feedback.detent();
    setFresh(false);
    setValStr((prev) => {
      const cur = parseFloat(prev) || 0;
      const next = Math.max(0, Math.round((cur + delta) * 10) / 10);
      return next.toFixed(1);
    });
  };

  const showWarning = typeof warningText === 'function' ? warningText(numericVal) : warningText;
  const liveDelta = previousValue != null && Number.isFinite(Number(previousValue)) && numericVal > 0
    ? Math.round((numericVal - Number(previousValue)) * 10) / 10
    : null;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Check size={16} strokeWidth={2.4} />}
          onClick={() => onSave?.(numericVal)}
        >
          {showWarning
            ? `Confirm · ${valStr || '0'} ${unitLabel}`
            : `${saveLabel} · ${valStr || '0'} ${unitLabel}`}
        </Button>
      }
    >
      <div className="space-y-3.5">
        <div className="rounded-lg ui-well border border-line px-4 py-3.5 text-center space-y-1">
          <div className="flex items-baseline justify-center gap-1.5">
            <span className="haki-hero-numeral text-text-1">
              {valStr || '0'}
            </span>
            <span className="text-body font-medium text-text-2">{unitLabel}</span>
          </div>
          {liveDelta !== null ? (
            <div className="font-clock text-caption text-text-3">
              {liveDelta === 0
                ? 'Same as last'
                : `${liveDelta > 0 ? '+' : ''}${liveDelta.toFixed(1)} ${unitLabel} vs last`}
            </div>
          ) : (
            <div className="text-caption text-text-3">Digital scale input</div>
          )}
        </div>

        <div className="flex justify-center">
          <DateQuickPicker value={dateValue} onChange={onDateChange} label="Entry date" />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {quickSteps.map((step) => (
            <button
              key={step}
              type="button"
              onClick={() => stepBy(step)}
              className="h-12 rounded-md bg-surface-2 border border-line font-clock text-caption font-semibold text-text-1 ui-press"
            >
              {step > 0 ? `+${step}` : step}
            </button>
          ))}
        </div>

        {showWarning && (
          <Surface level={2} padding="sm" className="flex items-center gap-2 text-caption text-amber font-medium">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{showWarning}</span>
          </Surface>
        )}

        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => appendDigit(k)}
              className="min-h-12 py-3 rounded-md ui-keycap font-clock text-h2 font-bold text-text-1 flex items-center justify-center ui-press"
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            aria-label="Backspace"
            onClick={() => {
              setFresh(false);
              setValStr((prev) => prev.slice(0, -1));
            }}
            className="min-h-12 py-3 rounded-md ui-keycap text-text-1 flex items-center justify-center ui-press"
          >
            <Delete size={19} strokeWidth={skin.iconStroke} />
          </button>
        </div>
      </div>
    </Sheet>
  );
}

export default function BodyScreen({
  initialTab = null,
  openWeightSignal = 0,
  onBack = null,
  onOpenHistory,
  onSwipeBoundaryLeft,
  onSwipeBoundaryRight,
  onEdgeBack,
  onToast,
}) {
  const { skin } = useSkin();
  const profile = store.activeProfile;
  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const weights = profile.weights || [];
  const measurements = profile.measurements || [];
  const workouts = profile.workouts || [];
  const customExercises = profile.customExercises || [];
  const resolvedTargets = store.getResolvedMuscleTargets();
  const activeProgram = store.getActiveProgram();

  const toDispWeight = (kg) => Number(formatWeightNumber(kg, unit));
  const toKg = (dispVal) => (unit === 'lb' ? Number(dispVal) / 2.20462 : Number(dispVal));

  const latestWeight = weights[0] || null;
  const latestDisp = latestWeight ? toDispWeight(latestWeight.weightKg) : null;
  const weightGoal = profile.weightGoal || {};
  const weightProgress = useMemo(
    () => computeBodyWeightProgress(weights, weightGoal, getLocalDateKey()),
    [weights, weightGoal]
  );

  const [tab, setTab] = useState(
    initialTab === 'measurements' || initialTab === 'muscles' ? initialTab : 'weight'
  );
  const [rangeDays, setRangeDays] = useState(90);
  const [showAvg, setShowAvg] = useState(true);
  const [activeMetric, setActiveMetric] = useState('waistCm');

  const [weighSheetOpen, setWeighSheetOpen] = useState(() => openWeightSignal > 0);
  const [weightDate, setWeightDate] = useState(getLocalDateKey());
  const [confirmBigDelta, setConfirmBigDelta] = useState(false);
  const [prevWeightSignal, setPrevWeightSignal] = useState(openWeightSignal);

  if (openWeightSignal > 0 && openWeightSignal !== prevWeightSignal) {
    setPrevWeightSignal(openWeightSignal);
    setTab('weight');
    setConfirmBigDelta(false);
    setWeighSheetOpen(true);
  }

  const [measSheetMetric, setMeasSheetMetric] = useState(null);
  const [measDate, setMeasDate] = useState(getLocalDateKey());
  const [selectedMuscleId, setSelectedMuscleId] = useState(null);

  const last7Weights = weights.slice(0, 7);
  const avg7Kg = last7Weights.length
    ? last7Weights.reduce((sum, w) => sum + Number(w.weightKg), 0) / last7Weights.length
    : null;
  const deltaFromAvg = latestWeight && avg7Kg != null
    ? toDispWeight(latestWeight.weightKg) - toDispWeight(avg7Kg)
    : null;

  const smoothedAll = useMemo(() => computeSmoothedWeightSeries(weights, unit), [weights, unit]);
  const chartPoints = useMemo(() => {
    if (!rangeDays) return smoothedAll;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - rangeDays);
    const ck = getLocalDateKey(cutoff);
    const filtered = smoothedAll.filter((p) => p.dateKey >= ck);
    return filtered.length >= 2 ? filtered : smoothedAll;
  }, [smoothedAll, rangeDays]);

  const summaryStats = useMemo(() => {
    const cutoff30 = new Date();
    cutoff30.setDate(cutoff30.getDate() - 30);
    const ck30 = getLocalDateKey(cutoff30);
    const asc30 = smoothedAll.filter((p) => p.dateKey >= ck30);
    const series = asc30.length >= 2 ? asc30 : smoothedAll;
    let delta30 = null;
    let weeklyRate = null;
    if (series.length >= 2) {
      const first = series[0];
      const last = series[series.length - 1];
      delta30 = Math.round((last.value - first.value) * 10) / 10;
      const daysSpan = Math.max(
        1,
        Math.round((Date.parse(`${last.dateKey}T12:00:00`) - Date.parse(`${first.dateKey}T12:00:00`)) / 86400000)
      );
      weeklyRate = Math.round((delta30 / Math.max(1, daysSpan / 7)) * 100) / 100;
    }
    return { delta30, weeklyRate };
  }, [smoothedAll]);

  const weeklyMuscleReport = useMemo(() => {
    return computePeriodAnalytics({
      workouts,
      customExercises,
      split: profile.split,
      muscleTargets: resolvedTargets,
      programTargets: activeProgram?.targets || null,
      days: 7,
    });
  }, [workouts, customExercises, profile.split, resolvedTargets, activeProgram]);

  const selectedMuscleDetail = useMemo(() => {
    if (!selectedMuscleId) return null;
    const row = weeklyMuscleReport.muscleBreakdown.find((m) => m.id === selectedMuscleId) || null;
    if (!row) return null;
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const ck = getLocalDateKey(cutoff);
    const exerciseMap = new Map();
    for (const w of workouts) {
      if ((w.dateKey || '') < ck) continue;
      for (const ex of w.exercises || []) {
        const done = (ex.sets || []).filter((s) => s.isCompleted !== false && s.setType !== 'warmup');
        if (done.length === 0) continue;
        if (ex.primaryMuscle === selectedMuscleId || ex.secondaryMuscle === selectedMuscleId) {
          const factor = ex.primaryMuscle === selectedMuscleId ? 1 : 0.5;
          const prev = exerciseMap.get(ex.name) || 0;
          exerciseMap.set(ex.name, prev + done.length * factor);
        }
      }
    }
    const contributors = Array.from(exerciseMap.entries())
      .map(([name, sets]) => ({ name, sets }))
      .sort((a, b) => b.sets - a.sets);
    return { ...row, contributors };
  }, [selectedMuscleId, weeklyMuscleReport, workouts]);

  const handleSaveWeightVal = (num) => {
    if (!Number.isFinite(num) || num <= 0) {
      onToast?.('Enter a valid body weight');
      return;
    }
    const bigJump = latestWeight && Math.abs(toKg(num) - Number(latestWeight.weightKg)) > 3.0;
    if (bigJump && !confirmBigDelta) {
      setConfirmBigDelta(true);
      return;
    }
    store.logWeight({ dateKey: weightDate || getLocalDateKey(), weightKg: toKg(num) });
    setConfirmBigDelta(false);
    setWeighSheetOpen(false);
    onToast?.(`Saved ${num.toFixed(1)} ${unit}`);
  };

  const quickAdjustLatest = (step) => {
    const todayKey = getLocalDateKey();
    const prevToday = weights.find((w) => w.dateKey === todayKey) || null;
    const base = latestDisp ?? (unit === 'lb' ? 165 : 75);
    const next = Math.max(20, Math.min(500, Math.round((base + step) * 10) / 10));
    const entry = store.logWeight({ dateKey: todayKey, weightKg: toKg(next) });
    onToast?.(`Logged ${next.toFixed(1)} ${unit} for today`, () => {
      if (prevToday) {
        store.logWeight({ dateKey: prevToday.dateKey, weightKg: prevToday.weightKg });
      } else if (entry?.id) {
        store.deleteWeight(entry.id);
      }
    });
  };

  const measMetricMeta = MEAS_METRICS.find((m) => m.key === activeMetric) || MEAS_METRICS[0];
  const measSeries = useMemo(() => getMeasurementSeries(measurements, activeMetric), [measurements, activeMetric]);
  const latestMeasVal = measSeries.length > 0 ? measSeries[measSeries.length - 1].value : null;

  const latestByMetric = useMemo(() => {
    const out = {};
    for (const meta of MEAS_METRICS) {
      const series = getMeasurementSeries(measurements, meta.key);
      if (series.length > 0) {
        const latest = series[series.length - 1];
        const prev = series.length >= 2 ? series[series.length - 2] : null;
        out[meta.key] = {
          value: latest.value,
          dateKey: latest.dateKey,
          delta: prev ? Math.round((latest.value - prev.value) * 10) / 10 : null,
        };
      }
    }
    return out;
  }, [measurements]);

  const handleSaveSingleMetric = (num) => {
    if (!measSheetMetric) return;
    if (!Number.isFinite(num) || num <= 0) {
      onToast?.(`Enter a valid ${measSheetMetric.label.toLowerCase()}`);
      return;
    }
    store.logMeasurement({
      dateKey: measDate || getLocalDateKey(),
      [measSheetMetric.key]: num,
    });
    onToast?.(`Saved ${measSheetMetric.label} ${num.toFixed(1)} ${measSheetMetric.unit}`);
    setMeasSheetMetric(null);
  };

  const tabOrder = ['weight', 'measurements', 'muscles'];
  const modalOpen = Boolean(weighSheetOpen || measSheetMetric || selectedMuscleId);
  const swipeHandlers = useSwipeNavigation({
    enabled: !modalOpen,
    onEdgeSwipeRight: onEdgeBack || onBack || onSwipeBoundaryRight,
    onSwipeLeft: () => {
      const idx = tabOrder.indexOf(tab);
      if (idx < tabOrder.length - 1) setTab(tabOrder[idx + 1]);
      else onSwipeBoundaryLeft?.();
    },
    onSwipeRight: () => {
      const idx = tabOrder.indexOf(tab);
      if (idx > 0) setTab(tabOrder[idx - 1]);
      else (onBack || onSwipeBoundaryRight)?.();
    },
  });

  return (
    <div {...swipeHandlers} className="flex-1 min-h-0 flex flex-col bg-bg touch-pan-y">
      <PushHeader
        title="Body"
        subtitle="Weight & tape tracker"
        onBack={onBack}
      />

      {/* Fixed Segmented Sub-Tab Strip (never slices under header) */}
      <div className="shrink-0 px-screen py-2.5 bg-bg border-b border-line">
        <SegmentedControl
          options={BODY_TABS}
          value={tab}
          onChange={setTab}
        />
      </div>

      {/* Independent Scrollable Viewport */}
      <div className="scroll-area flex-1 min-h-0 px-screen pt-4 pb-16 space-y-4">
        {tab === 'weight' && (
          <>
            {weights.length === 0 ? (
              <Surface level={1} padding="md">
                <EmptyState
                  icon={Scale}
                  title="No weigh-ins yet"
                  body="Track daily weight, 7-day rolling average, and weekly rate."
                  actionLabel="Log first weight"
                  onAction={() => {
                    setConfirmBigDelta(false);
                    setWeighSheetOpen(true);
                  }}
                />
              </Surface>
            ) : (
              <>
                <Surface level={2} padding="md" className="haki-stagger-in space-y-4" style={{ '--stagger-i': 0 }}>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmBigDelta(false);
                        setWeighSheetOpen(true);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2 text-caption font-medium text-text-3">
                        <span>Body weight</span>
                        {latestWeight?.dateKey && (
                          <span>· {formatChartDate(latestWeight.dateKey)}</span>
                        )}
                      </div>
                      <div className="haki-hero-numeral text-text-1 mt-1.5 py-0.5 flex items-baseline overflow-visible">
                        <RollingNumber value={latestDisp} format={(v) => Number(v).toFixed(1)} />
                        <span className="text-body font-medium text-text-2 ml-1.5">{unit}</span>
                      </div>
                      {weights.length === 1 ? (
                        <div className="text-caption text-text-3 mt-1.5">
                          Baseline weigh-in · log another day to track trend
                        </div>
                      ) : deltaFromAvg != null && (
                        <div className="flex items-center gap-1.5 text-meta font-tabular text-text-2 mt-1.5">
                          {deltaFromAvg <= 0 ? (
                            <TrendingDown size={14} strokeWidth={skin.iconStroke} className="text-text-2" />
                          ) : (
                            <TrendingUp size={14} strokeWidth={skin.iconStroke} className="text-text-1" />
                          )}
                          <span>
                            {deltaFromAvg > 0 ? '+' : ''}{deltaFromAvg.toFixed(1)} {unit} vs 7-day avg
                          </span>
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0 pt-1">
                      <button
                        type="button"
                        aria-label={`Quick log -0.1 ${unit}`}
                        onClick={() => quickAdjustLatest(-0.1)}
                        className="w-12 h-12 rounded-md ui-keycap text-text-1 flex items-center justify-center ui-press"
                      >
                        <Minus size={17} strokeWidth={skin.iconStroke} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Quick log +0.1 ${unit}`}
                        onClick={() => quickAdjustLatest(0.1)}
                        className="w-12 h-12 rounded-md ui-keycap text-text-1 flex items-center justify-center ui-press"
                      >
                        <Plus size={17} strokeWidth={skin.iconStroke} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
                    <div className="px-1">
                      <span className="text-caption text-text-3 block">7-day avg</span>
                      <span className="text-meta font-clock font-semibold text-text-1">
                        {avg7Kg != null ? `${toDispWeight(avg7Kg).toFixed(1)} ${unit}` : '—'}
                      </span>
                    </div>
                    <div className="px-1">
                      <span className="text-caption text-text-3 block">30d change</span>
                      <span className="text-meta font-clock font-semibold text-text-1">
                        {summaryStats.delta30 != null
                          ? `${summaryStats.delta30 > 0 ? '+' : ''}${summaryStats.delta30.toFixed(1)} ${unit}`
                          : '—'}
                      </span>
                    </div>
                    <div className="px-1">
                      <span className="text-caption text-text-3 block">Weekly rate</span>
                      <span className="text-meta font-clock font-semibold text-text-1">
                        {weightProgress.weeklyRatePct != null
                          ? `${weightProgress.weeklyRatePct > 0 ? '+' : ''}${weightProgress.weeklyRatePct.toFixed(2)}%/wk`
                          : summaryStats.weeklyRate != null
                            ? `${summaryStats.weeklyRate > 0 ? '+' : ''}${summaryStats.weeklyRate.toFixed(1)}/wk`
                            : '—'}
                      </span>
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
                    onClick={() => {
                      setConfirmBigDelta(false);
                      setWeighSheetOpen(true);
                    }}
                  >
                    Log weight
                  </Button>
                </Surface>

                <ChartFrame
                  title="Weight trend"
                  subtitle={chartPoints.length >= 2 ? 'Scrub chart to inspect daily average' : undefined}
                  actions={
                    <button
                      type="button"
                      onClick={() => setShowAvg((v) => !v)}
                      className={`min-h-11 px-3 rounded-full text-caption font-semibold transition-colors ui-press ${
                        showAvg
                          ? 'bg-primary text-primary-ink'
                          : 'bg-surface-2 text-text-2 border border-line'
                      }`}
                    >
                      7-day avg
                    </button>
                  }
                >
                  <div className="space-y-3">
                    <SegmentedControl
                      options={WEIGHT_RANGES}
                      value={rangeDays}
                      onChange={setRangeDays}
                    />
                    {chartPoints.length < 2 ? (
                      <div className="rounded-md bg-surface-2 px-4 py-6 text-center space-y-1">
                        <p className="text-meta font-semibold text-text-1">First weigh-in recorded</p>
                        <p className="text-caption text-text-2">
                          Log one more entry on another day to chart your weight trend.
                        </p>
                      </div>
                    ) : (
                      <TrendChart points={chartPoints} unitLabel={unit} showAverage={showAvg} height={190} scrubOnly />
                    )}
                  </div>
                </ChartFrame>

                <Surface level={1} padding="md" className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-body font-bold text-text-1">Weight goal</div>
                      <div className="text-caption text-text-2">
                        Optional lean-gain target · {getGlossaryEntry('weightAverage')?.short}
                      </div>
                    </div>
                    {weightGoal.ratePctPerWeek && weightProgress.weeklyRatePct != null && (
                      <span className="text-caption font-clock font-bold text-text-1">
                        {weightProgress.weeklyRatePct > 0 ? '+' : ''}{weightProgress.weeklyRatePct.toFixed(2)}%/wk
                      </span>
                    )}
                  </div>
                  <SegmentedControl
                    size="sm"
                    ariaLabel="Weight goal rate"
                    options={[
                      { id: 'off', label: 'Off' },
                      { id: '0.25', label: '+0.25%' },
                      { id: '0.35', label: '+0.35%' },
                      { id: '0.5', label: '+0.5%' },
                    ]}
                    value={weightGoal.ratePctPerWeek == null ? 'off' : String(weightGoal.ratePctPerWeek)}
                    onChange={(id) => {
                      feedback.select();
                      store.updateWeightGoal({ ratePctPerWeek: id === 'off' ? null : Number(id) });
                    }}
                  />
                  {weightGoal.ratePctPerWeek && latestWeight && (
                    <p className="text-caption font-clock text-text-2">
                      At {latestDisp.toFixed(1)} {unit}: ≈ +{(latestDisp * (weightGoal.ratePctPerWeek / 100)).toFixed(2)} {unit}/wk
                    </p>
                  )}
                  {weightGoal.ratePctPerWeek && !weightProgress.hasEnoughData && (
                    <p className="text-caption text-text-3">
                      Need at least 4 weigh-ins across 10+ days to measure trend rate.
                    </p>
                  )}
                  {weightGoal.ratePctPerWeek && weightProgress.nudge && !weightProgress.suppressedByCooldown && (
                    <div className="pt-3 border-t border-line pl-3 border-l-2 border-l-ember flex items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5 py-0.5">
                        <div className="text-meta font-bold text-text-1">
                          {weightProgress.nudge === 'fast' ? 'Fast rate of gain' : 'Weight is flat'}
                        </div>
                        <p className="text-caption text-text-2 leading-relaxed">
                          {weightProgress.nudgeMessage}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss weight goal suggestion"
                        onClick={() => {
                          feedback.tap();
                          store.dismissWeightNudge(getLocalDateKey());
                        }}
                        className="w-12 h-12 -mr-2 -my-1.5 rounded-full flex items-center justify-center text-text-3 hover:text-text-1 shrink-0"
                      >
                        <X size={16} strokeWidth={skin.iconStroke} />
                      </button>
                    </div>
                  )}
                </Surface>
              </>
            )}

            {weights.length > 0 && (
              <div className="space-y-2">
                <SectionHeader
                  title="Recent entries"
                  action={`${weights.length} ${weights.length === 1 ? 'log' : 'logs'}`}
                />
                <Surface level={1} divided padding="none" className="px-4">
                  {weights.slice(0, 30).map((w, idx) => {
                    const prev = weights[idx + 1] || null;
                    const dayDelta = prev ? Math.round((toDispWeight(w.weightKg) - toDispWeight(prev.weightKg)) * 10) / 10 : null;
                    const deltaLabel = dayDelta === null
                      ? 'Baseline'
                      : dayDelta === 0
                        ? `0.0 ${unit}`
                        : `${dayDelta > 0 ? '+' : ''}${dayDelta.toFixed(1)} ${unit}`;
                    return (
                      <div key={w.id} className="flex items-center gap-1 -mr-3">
                        <div className="flex-1 min-w-0">
                          <ListRow
                            title={formatChartDate(w.dateKey)}
                            subtitle={deltaLabel}
                            value={`${toDispWeight(w.weightKg).toFixed(1)} ${unit}`}
                            onPress={() => onOpenHistory?.(w.dateKey, 'calendar')}
                          />
                        </div>
                        <button
                          type="button"
                          aria-label="Delete weight entry"
                          onClick={() => {
                            store.deleteWeight(w.id);
                            onToast?.('Entry removed');
                          }}
                          className="w-12 h-12 rounded-full flex items-center justify-center text-text-3 hover:text-red shrink-0 ui-press"
                        >
                          <Trash2 size={15} strokeWidth={skin.iconStroke} />
                        </button>
                      </div>
                    );
                  })}
                </Surface>
              </div>
            )}
          </>
        )}

        {tab === 'measurements' && (
          <>
            <Surface level={1} padding="md" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-caption font-medium text-text-3 block">{measMetricMeta.label}</span>
                  <div className="text-h1 font-clock font-extrabold text-text-1 mt-0.5 leading-none">
                    {latestMeasVal != null ? `${latestMeasVal} ${measMetricMeta.unit}` : '—'}
                  </div>
                </div>
                <Button
                  variant="primary"
                  size="md"
                  icon={<Plus size={15} strokeWidth={skin.iconStroke} />}
                  onClick={() => {
                    setMeasSheetMetric(measMetricMeta);
                  }}
                >
                  Log {measMetricMeta.label}
                </Button>
              </div>

              <SegmentedControl
                options={MEAS_METRICS.map((m) => ({ id: m.key, label: m.label }))}
                value={activeMetric}
                onChange={setActiveMetric}
              />

              <TrendChart points={measSeries} unitLabel={measMetricMeta.unit} height={175} scrubOnly />
            </Surface>

            <div className="space-y-2">
              <SectionHeader title="Body measurements" action="Latest" />
              <Surface level={1} divided padding="none" className="px-4">
                {MEAS_METRICS.map((m) => {
                  const latest = latestByMetric[m.key];
                  const isActiveMetric = m.key === activeMetric;
                  return (
                    <ListRow
                      key={m.key}
                      leading={(
                        <span className="inline-flex items-center gap-1.5">
                          <Ruler size={16} strokeWidth={skin.iconStroke} />
                          {isActiveMetric && <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" />}
                        </span>
                      )}
                      title={m.label}
                      subtitle={latest?.dateKey ? formatChartDate(latest.dateKey) : 'Tap to log'}
                      value={latest ? `${latest.value} ${m.unit}` : 'Log'}
                      chevron
                      onPress={() => {
                        setActiveMetric(m.key);
                        setMeasSheetMetric(m);
                      }}
                    />
                  );
                })}
              </Surface>
            </div>

            {measurements.length > 0 && (
              <div className="space-y-2">
                <SectionHeader title="Measurement logs" />
                <Surface level={1} divided padding="none" className="px-4">
                  {measurements.map((m) => {
                    const items = [
                      m.waistCm && `Waist ${m.waistCm}cm`,
                      m.chestCm && `Chest ${m.chestCm}cm`,
                      m.armsCm && `Arms ${m.armsCm}cm`,
                      m.thighsCm && `Thighs ${m.thighsCm}cm`,
                    ].filter(Boolean);
                    return (
                      <div key={m.id} className="flex items-center gap-1 -mr-3">
                        <div className="flex-1 min-w-0">
                          <ListRow
                            title={formatChartDate(m.dateKey)}
                            subtitle={items.join(' · ')}
                            onPress={() => onOpenHistory?.(m.dateKey, 'calendar')}
                          />
                        </div>
                        <button
                          type="button"
                          aria-label="Delete measurement"
                          onClick={() => {
                            store.deleteMeasurement(m.id);
                            onToast?.('Measurement removed');
                          }}
                          className="w-12 h-12 rounded-full flex items-center justify-center text-text-3 hover:text-red shrink-0 ui-press"
                        >
                          <Trash2 size={15} strokeWidth={skin.iconStroke} />
                        </button>
                      </div>
                    );
                  })}
                </Surface>
              </div>
            )}
          </>
        )}

        {tab === 'muscles' && (
          <Surface level={1} padding="md" className="space-y-4">
            <div>
              <h2 className="font-heading text-h2 font-extrabold text-text-1">
                Weekly muscle activation
              </h2>
              <p className="text-caption text-text-2 mt-0.5">
                Last 7 days · tap any muscle group to inspect sets and movements
              </p>
            </div>

            <Suspense fallback={<Skeleton height={320} />}>
              <BodyHeatmapSvg
                muscleBreakdown={weeklyMuscleReport.muscleBreakdown}
                selectedMuscleId={selectedMuscleId}
                onSelectMuscle={(id) => {
                  setSelectedMuscleId(id);
                }}
              />
            </Suspense>

            <div className="divide-y divide-line border-t border-line">
              {weeklyMuscleReport.muscleBreakdown.map((m) => (
                <ListRow
                  key={m.id}
                  title={m.label}
                  value={m.inPlan !== false ? `${m.sets}/${m.target} sets` : `${m.sets} sets`}
                  chevron
                  onPress={() => {
                    setSelectedMuscleId(m.id);
                  }}
                />
              ))}
            </div>
          </Surface>
        )}
      </div>

      {/* Numeric Keypad Sheet for Body Weight */}
      <BiometricKeypadSheet
        isOpen={weighSheetOpen}
        onClose={() => {
          setWeighSheetOpen(false);
          setConfirmBigDelta(false);
        }}
        title="Log Weigh-In"
        unitLabel={unit}
        initialValue={latestDisp != null ? latestDisp.toFixed(1) : ''}
        previousValue={latestDisp}
        dateValue={weightDate}
        onDateChange={(dk) => {
          setWeightDate(dk);
          setConfirmBigDelta(false);
        }}
        quickSteps={[-0.5, -0.1, 0.1, 0.5]}
        warningText={(val) => {
          if (latestWeight && val > 0 && Math.abs(toKg(val) - Number(latestWeight.weightKg)) > 3.0) {
            return `Large jump from ${latestDisp.toFixed(1)} ${unit}. Tap button below to confirm.`;
          }
          return null;
        }}
        saveLabel="Save Weigh-In"
        onSave={handleSaveWeightVal}
      />

      {/* Numeric Keypad Sheet for Tape Measurements */}
      <BiometricKeypadSheet
        isOpen={Boolean(measSheetMetric)}
        onClose={() => setMeasSheetMetric(null)}
        title={measSheetMetric ? `Log ${measSheetMetric.label}` : 'Log Measurement'}
        unitLabel={measSheetMetric?.unit || 'cm'}
        initialValue={
          measSheetMetric && latestByMetric[measSheetMetric.key]
            ? String(latestByMetric[measSheetMetric.key].value)
            : ''
        }
        dateValue={measDate}
        onDateChange={setMeasDate}
        quickSteps={[-1, -0.5, 0.5, 1]}
        saveLabel="Save Measurement"
        onSave={handleSaveSingleMetric}
      />

      {/* Muscle Breakdown Sheet */}
      <Sheet
        isOpen={Boolean(selectedMuscleDetail)}
        onClose={() => setSelectedMuscleId(null)}
        title={selectedMuscleDetail ? `${selectedMuscleDetail.label} · 7 days` : 'Muscle detail'}
      >
        {selectedMuscleDetail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 divide-x divide-line pb-3 border-b border-line text-center">
              <div>
                <span className="text-caption text-text-3 block">Logged sets</span>
                <span className="font-clock text-h1 font-medium text-text-1 leading-tight">
                  {selectedMuscleDetail.sets}
                </span>
              </div>
              <div>
                <span className="text-caption text-text-3 block">Weekly target</span>
                <span className="font-clock text-h1 font-medium text-text-2 leading-tight">
                  {selectedMuscleDetail.inPlan !== false ? selectedMuscleDetail.target : 'Optional'}
                </span>
              </div>
            </div>

            {selectedMuscleDetail.contributors.length === 0 ? (
              <p className="text-meta text-text-2">
                No completed working sets hit {selectedMuscleDetail.label} in the last 7 days.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {selectedMuscleDetail.contributors.map((item) => (
                  <ListRow
                    key={item.name}
                    title={item.name}
                    value={`${item.sets} ${item.sets === 1 ? 'set' : 'sets'}`}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
