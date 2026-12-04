import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Award,
  Share2,
  Trash2,
  RotateCcw,
  Plus,
  Search,
  Pencil,
  Check,
  SlidersHorizontal,
  HelpCircle,
  X,
} from 'lucide-react';
import { store, getLocalDateKey, uid } from '../data/store.js';
import { resolveProgramDay } from '../data/program.js';
import { useSwipeNavigation } from '../data/gestures.js';
import { feedback } from '../lib/feedback.js';
import { getGlossaryEntry } from '../copy/glossary.js';
import { buildTrainingInsights } from '../insights/engine.js';
import { areInsightsVisible, subscribeInsightsVisibility } from '../insights/visibility.js';
import {
  ANALYTICS_MUSCLES,
  computePeriodAnalytics,
  computeWorkoutVolumeKg,
  getWorkoutMuscles,
  hasCompletedSets,
} from '../data/analytics.js';
import { MUSCLE_META, getExerciseById } from '../data/exercises.js';
import {
  formatDateShort,
  formatChartDate,
  formatDuration,
  formatTonnageDisplay,
  formatWeightNumber,
  getHardSetsCount,
  isExerciseBodyweight,
} from '../data/formatters.js';
import TrendChart from '../components/TrendChart.jsx';
import RollingNumber from '../components/RollingNumber.jsx';
import DateQuickPicker from '../components/DateQuickPicker.jsx';
import ExercisePickerModal from '../components/ExercisePickerModal.jsx';
import {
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
const ShareCardModal = lazy(() => import('../components/ShareCardModal.jsx'));

const HISTORY_TABS = [
  { id: 'workouts', label: 'Workouts' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'stats', label: 'Stats' },
];

const PERIOD_OPTIONS = [
  { id: 7, label: '7D' },
  { id: 30, label: '30D' },
  { id: 90, label: '90D' },
];

function getWorkoutFocusMuscles(w, customExercises = []) {
  return getWorkoutMuscles(w, customExercises, { limit: 3 }).map((m) => m.id);
}

function getWorkoutDisplayTitle(w, customExercises = []) {
  const raw = String(w?.name || '').trim();
  if (raw && !/^freestyle session$/i.test(raw)) return raw;
  const focus = getWorkoutFocusMuscles(w, customExercises);
  if (focus.length > 0) {
    const label = MUSCLE_META[focus[0]]?.label || focus[0];
    return `${label} Session`;
  }
  return raw || 'Workout';
}

export default function HistoryScreen({
  initialDate = null,
  initialWorkoutId = null,
  initialTab = null,
  onStartWorkoutForDate,
  onRepeatWorkout,
  onOpenBody,
  onInspectLift,
  onSwipeBoundaryLeft,
  onSwipeBoundaryRight,
  onEdgeBack,
  onToast,
}) {
  const { skin } = useSkin();
  const profile = store.activeProfile;
  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const isLb = unit === 'lb';
  const workouts = profile.workouts || [];
  const weights = profile.weights || [];
  const customExercises = profile.customExercises || [];
  const activeProgram = store.getActiveProgram();
  const resolvedTargets = store.getResolvedMuscleTargets();

  const normalizedInitTab = initialTab === 'analytics' ? 'stats' : initialTab;
  const [tab, setTab] = useState(normalizedInitTab || (initialDate ? 'calendar' : 'workouts'));
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyPRs, setOnlyPRs] = useState(false);
  const [periodDays, setPeriodDays] = useState(7);
  const [selectedDateKey, setSelectedDateKey] = useState(initialDate || getLocalDateKey());
  const [monthCursor, setMonthCursor] = useState(() => {
    const base = initialDate ? new Date(`${initialDate}T12:00:00`) : new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const initWorkout = initialWorkoutId ? workouts.find((w) => w.id === initialWorkoutId) || null : null;
  const [detailWorkout, setDetailWorkout] = useState(initWorkout);
  const [editingSets, setEditingSets] = useState(false);
  const [draftExercises, setDraftExercises] = useState(() =>
    initWorkout ? JSON.parse(JSON.stringify(initWorkout.exercises || [])) : []
  );
  const [draftNotes, setDraftNotes] = useState(() => initWorkout?.notes || '');
  const [editMinutes, setEditMinutes] = useState(() =>
    initWorkout ? String(initWorkout.durationMinutes || 45) : ''
  );

  const [targetsOpen, setTargetsOpen] = useState(false);
  const [epleyInfoOpen, setEpleyInfoOpen] = useState(false);
  const [muscleInfoOpen, setMuscleInfoOpen] = useState(false);
  const [selectedMuscleId, setSelectedMuscleId] = useState('chest');
  const [targetDrafts, setTargetDrafts] = useState({});
  const [shareSession, setShareSession] = useState(null);
  const [recapShare, setRecapShare] = useState(null);
  const [historyPickerOpen, setHistoryPickerOpen] = useState(false);
  const [showAllPRs, setShowAllPRs] = useState(false);
  const [showInsights, setShowInsights] = useState(() => areInsightsVisible());

  useEffect(() => subscribeInsightsVisibility(setShowInsights), []);

  const toDisp = (kg) => formatWeightNumber(kg, unit);
  const toKg = (dispVal) => {
    const n = parseFloat(dispVal);
    if (!Number.isFinite(n) || n < 0) return 0;
    return isLb ? Math.round((n / 2.20462) * 100) / 100 : n;
  };

  const validWorkouts = useMemo(() => workouts.filter(hasCompletedSets), [workouts]);
  const trainingInsights = useMemo(() => {
    if (!showInsights || validWorkouts.length === 0) return null;
    return buildTrainingInsights({
      workouts,
      customExercises,
      muscleTargets: resolvedTargets,
      programTargets: activeProgram?.muscleTargets || null,
      split: profile.split,
      unit,
      plannedDaysPerWeek: store.getWeeklyGoalTarget(),
      todayKey: getLocalDateKey(),
    });
  }, [
    showInsights,
    validWorkouts.length,
    workouts,
    customExercises,
    resolvedTargets,
    activeProgram,
    profile.split,
    unit,
  ]);

  const filteredWorkouts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validWorkouts.filter((w) => {
      if (onlyPRs && !w.hasPR) return false;
      if (!q) return true;
      return (
        (w.name || '').toLowerCase().includes(q) ||
        (w.exercises || []).some((ex) => {
          if ((ex.name || '').toLowerCase().includes(q)) return true;
          const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
          return Array.isArray(cat?.legacyNames) && cat.legacyNames.some((ln) => ln.toLowerCase().includes(q));
        })
      );
    });
  }, [validWorkouts, searchQuery, onlyPRs, customExercises]);

  const workoutsByDate = useMemo(() => {
    const map = new Map();
    for (const w of workouts) {
      const list = map.get(w.dateKey) || [];
      list.push(w);
      map.set(w.dateKey, list);
    }
    return map;
  }, [workouts]);

  const weightDates = useMemo(() => new Set(weights.map((w) => w.dateKey)), [weights]);

  const prList = useMemo(() => {
    const bestMap = store.getPersonalBestMap();
    return Array.from(bestMap.entries())
      .map(([key, val]) => ({ key, ...val }))
      .sort((a, b) => b.e1rm - a.e1rm || b.maxBwReps - a.maxBwReps);
  }, [workouts]);

  const periodReport = useMemo(() => {
    return computePeriodAnalytics({
      workouts,
      customExercises,
      split: profile.split,
      muscleTargets: resolvedTargets,
      programTargets: activeProgram?.targets || null,
      days: periodDays,
    });
  }, [workouts, customExercises, profile.split, resolvedTargets, activeProgram, periodDays]);

  const cadenceBars = useMemo(() => {
    const bars = [];
    const now = new Date();
    const spanDays = periodDays === 7 ? 7 : periodDays === 30 ? 15 : 12;
    const stepDays = periodDays === 90 ? 7 : periodDays === 30 ? 2 : 1;

    for (let slot = spanDays - 1; slot >= 0; slot--) {
      let volKg = 0;
      let hasPR = false;
      let trained = false;
      let labelDk = '';
      for (let dOff = 0; dOff < stepDays; dOff++) {
        const d = new Date(now);
        d.setDate(now.getDate() - (slot * stepDays + dOff));
        const dk = getLocalDateKey(d);
        if (!labelDk) labelDk = dk;
        const dayWorkouts = (workoutsByDate.get(dk) || []).filter(hasCompletedSets);
        if (dayWorkouts.length > 0) trained = true;
        for (const w of dayWorkouts) {
          if (w.hasPR) hasPR = true;
          volKg += computeWorkoutVolumeKg(w);
        }
      }
      bars.push({ dateKey: labelDk, volKg, trained, hasPR });
    }
    const maxVol = Math.max(100, ...bars.map((b) => b.volKg));
    return bars.map((b) => ({
      ...b,
      heightPct: b.trained ? Math.max(18, Math.round((b.volKg / maxVol) * 100)) : 8,
    }));
  }, [workoutsByDate, periodDays]);

  const sessionTonnageData = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - periodDays);
    const ck = getLocalDateKey(cutoff);
    const inPeriod = [...validWorkouts]
      .filter((w) => (w.dateKey || '') >= ck)
      .sort((a, b) => {
        const cmp = (a.dateKey || '').localeCompare(b.dateKey || '');
        if (cmp !== 0) return cmp;
        return (a.startedAtMs || a.completedAtMs || 0) - (b.startedAtMs || b.completedAtMs || 0);
      });
    const points = inPeriod
      .map((w, seq) => {
        const volKg = computeWorkoutVolumeKg(w);
        const val = Math.round(isLb ? volKg * 2.20462 : volKg);
        return { dateKey: w.dateKey, value: val, seq };
      })
      .filter((p) => p.value > 0);
    const avgVal = points.length > 0 ? points.reduce((s, p) => s + p.value, 0) / points.length : 0;
    return {
      points,
      avgText: points.length > 0 ? `Avg ${Math.round(avgVal).toLocaleString()} ${unit}` : '—',
    };
  }, [validWorkouts, periodDays, isLb, unit]);

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const leadBlanks = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = getLocalDateKey();

  const calendarCells = [];
  for (let i = 0; i < leadBlanks; i++) calendarCells.push(null);
  const blockStartMs = activeProgram?.block?.startDate ? Date.parse(`${activeProgram.block.startDate}T12:00:00`) : null;
  const blockSpanDays = activeProgram?.block?.lengthWeeks ? activeProgram.block.lengthWeeks * 7 : null;
  for (let day = 1; day <= daysInMonth; day++) {
    const dk = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayPlan = activeProgram
      ? resolveProgramDay(activeProgram, dk, customExercises)
      : store.getSplitDay(dk);
    let insideBlock = true;
    if (activeProgram && blockStartMs != null && blockSpanDays != null) {
      const diff = Math.floor((Date.parse(`${dk}T12:00:00`) - blockStartMs) / 86400000);
      insideBlock = diff >= 0 && diff < blockSpanDays;
    }
    const dayWorkouts = (workoutsByDate.get(dk) || []).filter(hasCompletedSets);
    calendarCells.push({
      day,
      dateKey: dk,
      hasWorkout: dayWorkouts.length > 0,
      hasPR: dayWorkouts.some((w) => w.hasPR),
      isPlanned: Boolean(!dayPlan.isRest && insideBlock),
      hasWeight: weightDates.has(dk),
      isToday: dk === todayKey,
    });
  }

  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthStats = useMemo(() => {
    const inMonth = workouts.filter((w) => (w.dateKey || '').startsWith(monthPrefix) && hasCompletedSets(w));
    const workingSets = inMonth.reduce((sum, w) => sum + getHardSetsCount(w), 0);
    const volumeKg = inMonth.reduce((sum, w) => sum + computeWorkoutVolumeKg(w), 0);
    const volDisp = formatTonnageDisplay(volumeKg, unit);
    return {
      count: inMonth.length,
      workingSets,
      volumeKg,
      volumeCompact: volumeKg > 0 ? volDisp.compact : (inMonth.length > 0 ? 'BW' : '—'),
    };
  }, [workouts, monthPrefix, unit]);
  const monthWorkoutCount = monthStats.count;

  const workoutsByMonth = useMemo(() => {
    const rest = filteredWorkouts.slice(1);
    const groups = [];
    const byKey = new Map();
    for (const w of rest) {
      const mKey = (w.dateKey || '').slice(0, 7) || 'other';
      let bucket = byKey.get(mKey);
      if (!bucket) {
        let label = 'Earlier';
        if (/^\d{4}-\d{2}$/.test(mKey)) {
          const dt = new Date(`${mKey}-01T12:00:00`);
          if (!Number.isNaN(dt.getTime())) {
            label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
          }
        }
        bucket = { key: mKey, label, items: [], totalVolKg: 0 };
        byKey.set(mKey, bucket);
        groups.push(bucket);
      }
      bucket.items.push(w);
      bucket.totalVolKg += computeWorkoutVolumeKg(w);
    }
    return groups;
  }, [filteredWorkouts]);

  const selectedDayWorkouts = workoutsByDate.get(selectedDateKey) || [];
  const selectedDayWeights = weights.filter((w) => w.dateKey === selectedDateKey);

  const openDetail = (w, startEditing = false) => {
    setDetailWorkout(w);
    setEditMinutes(String(w.durationMinutes || 45));
    setDraftNotes(w.notes || '');
    setDraftExercises(JSON.parse(JSON.stringify(w.exercises || [])));
    setEditingSets(startEditing);
  };

  const handleSaveWorkoutEdits = () => {
    if (!detailWorkout) return;
    const mins = Math.max(1, Math.min(600, parseInt(editMinutes, 10) || 45));
    const updated = store.updateWorkout(detailWorkout.id, {
      durationMinutes: mins,
      durationSeconds: mins * 60,
      notes: draftNotes.trim(),
      exercises: draftExercises,
    });
    if (updated) {
      setDetailWorkout(updated);
      setDraftExercises(JSON.parse(JSON.stringify(updated.exercises || [])));
      setEditingSets(false);
      onToast?.('Workout updated');
    }
  };

  const openTargetsSheet = () => {
    const init = {};
    for (const m of ANALYTICS_MUSCLES) {
      const v = resolvedTargets[m.id];
      init[m.id] = v !== undefined && Number.isFinite(Number(v)) ? Number(v) : m.weeklyTarget;
    }
    setTargetDrafts(init);
    setTargetsOpen(true);
  };

  const totalTonnageDisp = formatTonnageDisplay(periodReport.current.volumeKg, unit);
  const subTabs = ['workouts', 'calendar', 'stats'];
  const modalOpen = Boolean(detailWorkout || targetsOpen || epleyInfoOpen || muscleInfoOpen || shareSession || recapShare || historyPickerOpen);
  const swipeHandlers = useSwipeNavigation({
    enabled: !modalOpen,
    onEdgeSwipeRight: onEdgeBack || onSwipeBoundaryRight,
    onSwipeLeft: () => {
      const idx = subTabs.indexOf(tab);
      if (idx >= 0 && idx < subTabs.length - 1) setTab(subTabs[idx + 1]);
      else onSwipeBoundaryLeft?.();
    },
    onSwipeRight: () => {
      const idx = subTabs.indexOf(tab);
      if (idx > 0) setTab(subTabs[idx - 1]);
      else onSwipeBoundaryRight?.();
    },
  });

  return (
    <div {...swipeHandlers} className="space-y-4 touch-pan-y">
      {/* Sticky Monochrome Segmented Sub-Tabs */}
      <div className="sticky top-0 z-20 bg-bg px-screen py-2 border-b border-line">
        <SegmentedControl
          options={HISTORY_TABS}
          value={tab}
          onChange={setTab}
        />
      </div>

      {/* TAB 1: WORKOUTS */}
      {tab === 'workouts' && (
        <div className="px-screen space-y-4">
          {workouts.length > 0 && (
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search size={16} strokeWidth={skin.iconStroke} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-3 pointer-events-none" />
                <input
                  type="text"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search workouts..."
                  className={`w-full h-12 pl-9 ${searchQuery ? 'pr-9' : 'pr-3'} rounded-full bg-surface-1 border border-line text-meta text-text-1 placeholder:text-text-3`}
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear workout search"
                    onClick={() => setSearchQuery('')}
                    className="w-9 h-12 absolute right-0 top-0 flex items-center justify-center text-text-3 hover:text-text-1 ui-press"
                  >
                    <X size={14} strokeWidth={skin.iconStroke} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOnlyPRs((v) => !v)}
                className={`h-12 px-3 rounded-full text-meta font-semibold shrink-0 flex items-center gap-1.5 border transition-colors ui-press ${
                  onlyPRs
                    ? 'bg-primary border-primary text-primary-ink'
                    : 'bg-surface-1 border-line text-text-2'
                }`}
              >
                <Award size={15} strokeWidth={skin.iconStroke} />
                <span>PRs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  setRecapShare({ period: 'week' });
                }}
                aria-label="Share weekly or monthly recap"
                className="h-12 px-3 rounded-full bg-surface-1 border border-line text-meta font-semibold text-text-1 shrink-0 inline-flex items-center gap-1.5 ui-press"
              >
                <Share2 size={15} strokeWidth={skin.iconStroke} />
                <span>Recap</span>
              </button>
            </div>
          )}

          {filteredWorkouts.length === 0 ? (
            <Surface level={1} padding="md">
              <EmptyState
                icon={CalendarIcon}
                title={workouts.length === 0 ? 'No workouts logged yet' : 'No matching workouts'}
                body={
                  workouts.length === 0
                    ? 'Completed sessions, personal records, and exercise breakdowns appear here.'
                    : 'Try another search term or clear the PRs filter.'
                }
                actionLabel={workouts.length === 0 && onStartWorkoutForDate ? 'Log first workout' : undefined}
                onAction={workouts.length === 0 && onStartWorkoutForDate ? () => onStartWorkoutForDate(todayKey) : undefined}
              />
            </Surface>
          ) : (
            <div className="space-y-4">
              {(() => {
                const heroW = filteredWorkouts[0];
                const hardSets = getHardSetsCount(heroW);
                const volKg = computeWorkoutVolumeKg(heroW);
                const volDisp = formatTonnageDisplay(volKg, unit);
                const prCount = (heroW.exercises || []).reduce(
                  (acc, ex) => acc + (ex.sets || []).filter((s) => s.isCompleted !== false && s.setType !== 'warmup' && s.isPR).length,
                  0
                ) || (heroW.hasPR ? 1 : 0);
                const completedExercises = (heroW.exercises || []).filter((ex) =>
                  (ex.sets || []).some((s) => s.isCompleted !== false)
                );
                const focusMuscles = getWorkoutFocusMuscles(heroW, customExercises);
                const displayTitle = getWorkoutDisplayTitle(heroW, customExercises);
                const heroNumber = volKg > 0 ? volDisp.compact : `${hardSets}`;
                const heroSub = volKg > 0 ? `${hardSets} ${hardSets === 1 ? 'set' : 'sets'}` : (hardSets === 1 ? 'working set' : 'working sets');
                const previewExercises = [...completedExercises]
                  .sort((a, b) => {
                    const aPr = (a.sets || []).some((s) => s.isCompleted !== false && s.isPR) ? 1 : 0;
                    const bPr = (b.sets || []).some((s) => s.isCompleted !== false && s.isPR) ? 1 : 0;
                    return bPr - aPr;
                  })
                  .slice(0, 4);
                const hiddenLiftCount = Math.max(0, completedExercises.length - previewExercises.length);

                return (
                  <Surface
                    key={heroW.id}
                    level={2}
                    padding="none"
                    className="haki-stagger-in haki-cv-row overflow-hidden"
                    style={{ '--stagger-i': 0 }}
                  >
                    <button
                      type="button"
                      onClick={() => openDetail(heroW, false)}
                      className="w-full p-4 space-y-3 text-left ui-press"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5 text-caption font-medium text-text-3 font-tabular">
                            <span>Latest · {formatChartDate(heroW.dateKey)} · {formatDuration(heroW.durationMinutes || 45)}</span>
                            {focusMuscles.length > 0 && (
                              <span>· {focusMuscles.map((m) => MUSCLE_META[m]?.label || m).join(' · ')}</span>
                            )}
                          </div>
                          <h3 className="font-heading text-h2 font-medium text-text-1 leading-snug break-words">
                            {displayTitle}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                          {prCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-surface-3 border border-ember-border text-ember text-caption font-medium whitespace-nowrap flex items-center gap-1">
                              <Award size={12} strokeWidth={skin.iconStroke} />
                              <span>{prCount} PR</span>
                            </span>
                          )}
                          <ChevronRight size={16} strokeWidth={skin.iconStroke} className="text-text-3" />
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between gap-x-3 gap-y-1 flex-wrap pt-0.5">
                        <span className="haki-hero-numeral text-text-1 whitespace-nowrap">{heroNumber}</span>
                        <span className="text-caption font-clock text-text-3 text-right shrink-0">
                          {heroSub} · {completedExercises.length} {completedExercises.length === 1 ? 'lift' : 'lifts'}
                        </span>
                      </div>

                      {previewExercises.length > 0 && (
                        <div className="border-t border-line pt-2 divide-y divide-line">
                          {previewExercises.map((ex, idx) => {
                            const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
                            const isBW = isExerciseBodyweight(ex, catEx);
                            const doneSets = (ex.sets || []).filter((s) => s.isCompleted !== false);
                            const hasExPr = doneSets.some((s) => s.isPR);
                            const topSet = doneSets.reduce((best, cur) => {
                              const bw = Number(best?.weightKg) || 0;
                              const cw = Number(cur?.weightKg) || 0;
                              if (cw > bw) return cur;
                              if (cw === bw && (Number(cur?.reps) || 0) > (Number(best?.reps) || 0)) return cur;
                              return best;
                            }, doneSets[0]);
                            const topW = Number(topSet?.weightKg) || 0;
                            const topR = Number(topSet?.reps) || 0;
                            const topSummary = !topSet
                              ? ''
                              : topW > 0
                                ? (isBW ? `BW+${toDisp(topW)} ${unit} × ${topR}` : `${toDisp(topW)} ${unit} × ${topR}`)
                                : isBW
                                  ? `BW × ${topR}`
                                  : `${topR} reps`;
                            return (
                              <div key={idx} className="py-1.5 flex items-baseline justify-between gap-3">
                                <span className="text-meta font-medium text-text-1 break-words min-w-0 flex items-center gap-1.5">
                                  {hasExPr && <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />}
                                  <span>{ex.name}</span>
                                </span>
                                <span className="text-caption font-clock text-text-2 text-right shrink-0 whitespace-nowrap">
                                  {doneSets.length}×{topSummary ? ` ${topSummary}` : ''}
                                </span>
                              </div>
                            );
                          })}
                          {hiddenLiftCount > 0 && (
                            <div className="pt-2 text-caption font-medium text-text-3">
                              +{hiddenLiftCount} more {hiddenLiftCount === 1 ? 'movement' : 'movements'} · Tap for full log
                            </div>
                          )}
                        </div>
                      )}
                    </button>
                  </Surface>
                );
              })()}

              {workoutsByMonth.map((group, gIdx) => {
                const grpVolDisp = formatTonnageDisplay(group.totalVolKg, unit);
                return (
                  <div key={group.key} className="space-y-2 haki-stagger-in" style={{ '--stagger-i': Math.min(4, gIdx + 1) }}>
                    <div className="flex items-baseline justify-between gap-2 px-0.5">
                      <h3 className="text-caption font-medium text-text-2">
                        {group.label}
                      </h3>
                      <span className="text-caption font-clock text-text-3">
                        {group.items.length} {group.items.length === 1 ? 'session' : 'sessions'}
                        {group.totalVolKg > 0 ? ` · ${grpVolDisp.compact}` : ''}
                      </span>
                    </div>

                    <Surface level={1} divided padding="none" className="overflow-hidden">
                      {group.items.map((w) => {
                        const hardSets = getHardSetsCount(w);
                        const volKg = computeWorkoutVolumeKg(w);
                        const volDisp = formatTonnageDisplay(volKg, unit);
                        const prCount = (w.exercises || []).reduce(
                          (acc, ex) => acc + (ex.sets || []).filter((s) => s.isCompleted !== false && s.setType !== 'warmup' && s.isPR).length,
                          0
                        ) || (w.hasPR ? 1 : 0);
                        const displayTitle = getWorkoutDisplayTitle(w, customExercises);
                        const focusMuscles = getWorkoutFocusMuscles(w, customExercises);
                        const dt = w.dateKey ? new Date(`${w.dateKey}T12:00:00`) : null;
                        const monShort = dt && !Number.isNaN(dt.getTime())
                          ? dt.toLocaleDateString('en-US', { month: 'short' })
                          : '';
                        const dayNum = dt && !Number.isNaN(dt.getTime()) ? String(dt.getDate()) : '—';

                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => openDetail(w, false)}
                            className="haki-cv-row-sm w-full px-3.5 py-3 flex items-center gap-3 text-left ui-press"
                          >
                            <div className="w-11 h-11 rounded-md bg-surface-2 border border-line flex flex-col items-center justify-center shrink-0">
                              <span className="text-caption font-medium text-text-3 leading-none">
                                {monShort}
                              </span>
                              <span className="font-clock text-meta font-semibold text-text-1 leading-none mt-1">
                                {dayNum}
                              </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="text-body font-medium text-text-1 leading-snug break-words">
                                {displayTitle}
                              </div>
                              <div className="text-caption text-text-3 break-words">
                                {focusMuscles.length > 0
                                  ? focusMuscles.map((m) => MUSCLE_META[m]?.label || m).join(' · ')
                                  : formatDuration(w.durationMinutes || 45)}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <div className="font-clock text-meta font-semibold text-text-1 leading-snug">
                                  {volKg > 0 ? volDisp.compact : `${hardSets} sets`}
                                </div>
                                <div className="font-clock text-caption text-text-3 flex items-center justify-end gap-1.5">
                                  {prCount > 0 && <span className="text-ember font-semibold">{prCount} PR</span>}
                                  <span>{volKg > 0 ? `${hardSets}s` : ''} · {formatDuration(w.durationMinutes || 45)}</span>
                                </div>
                              </div>
                              <ChevronRight size={15} strokeWidth={skin.iconStroke} className="text-text-3" />
                            </div>
                          </button>
                        );
                      })}
                    </Surface>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CALENDAR */}
      {tab === 'calendar' && (
        <div className="px-screen space-y-4">
          <Surface level={1} padding="md" className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
                className="w-12 h-12 rounded-full bg-surface-2 border border-line text-text-1 flex items-center justify-center ui-press"
              >
                <ChevronLeft size={16} strokeWidth={skin.iconStroke} />
              </button>
              <div className="text-center">
                <span className="font-heading text-body font-semibold text-text-1 block">
                  {monthCursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                </span>
                <span className="text-caption font-tabular text-text-3">
                  {monthWorkoutCount} {monthWorkoutCount === 1 ? 'session' : 'sessions'} logged
                </span>
              </div>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
                className="w-12 h-12 rounded-full bg-surface-2 border border-line text-text-1 flex items-center justify-center ui-press"
              >
                <ChevronRight size={16} strokeWidth={skin.iconStroke} />
              </button>
            </div>

            <div className="rounded-md ui-well border border-line grid grid-cols-3 divide-x divide-line py-2.5 text-center">
              <div>
                <span className="text-caption text-text-3 block">Sessions</span>
                <span className="font-clock text-meta font-semibold text-text-1">{monthStats.count}</span>
              </div>
              <div>
                <span className="text-caption text-text-3 block">Working sets</span>
                <span className="font-clock text-meta font-semibold text-text-1">{monthStats.workingSets}</span>
              </div>
              <div>
                <span className="text-caption text-text-3 block">Volume</span>
                <span className="font-clock text-meta font-semibold text-text-1">{monthStats.volumeCompact}</span>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center text-caption font-medium text-text-3">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, i) => {
                if (!cell) return <div key={`empty_${i}`} className="min-h-12" />;
                const isSelected = cell.dateKey === selectedDateKey;
                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => {
                      feedback.tap();
                      setSelectedDateKey(cell.dateKey);
                    }}
                    className={`min-h-12 rounded-md flex flex-col items-center justify-center gap-1 border transition-colors ui-press ${
                      isSelected
                        ? 'bg-primary border-primary text-primary-ink'
                        : cell.isToday
                          ? 'bg-surface-2 border-ember text-text-1'
                          : cell.hasWorkout
                            ? 'bg-surface-2 border-line text-text-1'
                            : 'border-transparent hover:bg-surface-2 text-text-2'
                    }`}
                  >
                    <span className="text-meta font-tabular font-semibold leading-none">{cell.day}</span>
                    <div className="flex gap-1 h-1.5 items-center">
                      {cell.hasWorkout ? (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-primary-ink' : cell.hasPR ? 'bg-ember' : 'bg-primary'
                          }`}
                        />
                      ) : cell.isPlanned ? (
                        <span
                          aria-label="Planned workout"
                          className={`w-3 h-0.5 rounded-full ${isSelected ? 'bg-primary-ink/70' : 'bg-text-3'}`}
                        />
                      ) : null}
                      {cell.hasWeight && (
                        <span className={`w-1 h-1 rounded-full ${isSelected ? 'bg-primary-ink' : 'bg-text-2'}`} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-4 pt-1 text-caption text-text-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Workout
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-ember" /> PR
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 rounded-full bg-text-3" /> Planned
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1 h-1 rounded-full bg-text-2" /> Weigh-in
              </span>
            </div>

            {monthWorkoutCount > 0 && (
              <div className="pt-2 border-t border-line">
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  icon={<Share2 size={15} strokeWidth={skin.iconStroke} />}
                  onClick={() => {
                    feedback.tap();
                    setRecapShare({
                      period: 'month',
                      monthPrefix: `${year}-${String(month + 1).padStart(2, '0')}`,
                    });
                  }}
                >
                  Share {monthCursor.toLocaleDateString('en-US', { month: 'long' })} Recap
                </Button>
              </div>
            )}
          </Surface>

          <Surface level={1} padding="md" className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <span className="text-body font-semibold text-text-1 block">
                  {formatDateShort(selectedDateKey)}
                </span>
                {selectedDayWorkouts.length === 0 && (() => {
                  const splitHint = store.getSplitDay(selectedDateKey);
                  const plannedNames = (splitHint.exercises || []).slice(0, 3).map((e) => e.name).filter(Boolean);
                  return (
                    <>
                      <span className="text-caption text-text-2 block mt-0.5">
                        {splitHint.isRest
                          ? 'Scheduled: Rest Day'
                          : `Scheduled: ${splitHint.name} · ${(splitHint.exercises || []).length} lifts`}
                      </span>
                      {!splitHint.isRest && plannedNames.length > 0 && (
                        <span className="text-caption text-text-3 block mt-0.5">
                          {plannedNames.join(' · ')}
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center gap-1.5">
                {selectedDateKey !== todayKey && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const now = new Date();
                      setSelectedDateKey(todayKey);
                      setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                    }}
                  >
                    Today
                  </Button>
                )}
                {selectedDateKey <= todayKey && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus size={14} strokeWidth={skin.iconStroke} />}
                    onClick={() => onStartWorkoutForDate?.(selectedDateKey)}
                  >
                    Log session
                  </Button>
                )}
              </div>
            </div>

            {selectedDayWorkouts.length === 0 && selectedDayWeights.length === 0 ? (
              <p className="text-meta text-text-3">Nothing logged on this day.</p>
            ) : (
              <div className="divide-y divide-line border-t border-line">
                {selectedDayWorkouts.map((w) => {
                  const wVolKg = computeWorkoutVolumeKg(w);
                  const wVol = wVolKg > 0 ? formatTonnageDisplay(wVolKg, unit).compact : null;
                  const wSets = getHardSetsCount(w);
                  return (
                    <ListRow
                      key={w.id}
                      title={getWorkoutDisplayTitle(w, customExercises)}
                      subtitle={`${w.durationMinutes} min · ${wSets} working sets${w.hasPR ? ' · PR' : ''}`}
                      value={wVol}
                      chevron
                      onPress={() => openDetail(w)}
                    />
                  );
                })}
                {selectedDayWeights.map((wt) => (
                  <ListRow
                    key={wt.id}
                    title="Body Weight"
                    value={`${toDisp(wt.weightKg)} ${unit}`}
                    chevron
                    onPress={() => onOpenBody?.()}
                  />
                ))}
              </div>
            )}
          </Surface>
        </div>
      )}

      {/* TAB 3: STATS */}
      {tab === 'stats' && (
        <div className="px-screen space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-h2 font-semibold text-text-1 shrink-0">Overview</h2>
            <div className="flex items-center gap-2">
              <div className="w-40">
                <SegmentedControl
                  options={PERIOD_OPTIONS}
                  value={periodDays}
                  onChange={setPeriodDays}
                />
              </div>
              <button
                type="button"
                aria-label="Share training recap"
                onClick={() => {
                  feedback.tap();
                  setRecapShare({ period: periodDays <= 7 ? 'week' : 'month' });
                }}
                className="w-11 h-11 rounded-full bg-surface-1 border border-line text-text-1 flex items-center justify-center shrink-0 ui-press"
              >
                <Share2 size={16} strokeWidth={skin.iconStroke} />
              </button>
            </div>
          </div>

          {/* Hero Period Telemetry Slab */}
          <Surface level={2} padding="md" className="haki-stagger-in space-y-4" style={{ '--stagger-i': 0 }}>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-caption font-medium text-text-3">
                  Total volume · {periodDays}d
                </span>
                {periodReport.volumeDeltaPct != null && (
                  <span
                    className={`px-2 py-0.5 rounded-full font-clock text-caption font-medium border ${
                      periodReport.volumeDeltaPct >= 0
                        ? 'bg-surface-1 border-ember-border text-ember'
                        : 'bg-surface-1 border-line text-text-2'
                    }`}
                  >
                    {periodReport.volumeDeltaPct >= 0 ? '+' : ''}{periodReport.volumeDeltaPct}% vs prev {periodDays}d
                  </span>
                )}
              </div>
              <div className="haki-hero-numeral text-text-1">
                {periodReport.current.volumeKg > 0 ? (
                  <RollingNumber value={totalTonnageDisp.compact} />
                ) : periodReport.current.sessions > 0 ? (
                  'BW'
                ) : (
                  '—'
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
              <div className="px-1">
                <span className="text-caption text-text-3 block">Workouts</span>
                <span className="font-clock text-body font-semibold text-text-1">
                  {periodReport.current.sessions}
                </span>
                {periodReport.current.avgMinutes > 0 && (
                  <span className="text-caption font-clock text-text-3 block">
                    {periodReport.current.avgMinutes}m avg
                  </span>
                )}
              </div>
              <div className="px-1">
                <span className="text-caption text-text-3 block">Consistency</span>
                <span className="font-clock text-body font-semibold text-text-1">
                  {periodReport.consistencyPct}%
                </span>
                <span className="text-caption font-clock text-text-3 block">
                  {periodReport.current.uniqueDays}/{periodReport.expectedSessions}
                </span>
              </div>
              <div className="px-1">
                <span className="text-caption text-text-3 block">Working sets</span>
                <span className="font-clock text-body font-semibold text-text-1">
                  {periodReport.current.workingSets}
                </span>
                <span className="text-caption font-clock text-text-3 block">
                  {periodReport.current.sessions > 0
                    ? `${Math.round(periodReport.current.workingSets / periodReport.current.sessions)}/sess`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-line space-y-2">
              <div className="flex items-center justify-between text-caption">
                <span className="font-medium text-text-2">Last {periodDays} days</span>
                <div className="flex items-center gap-3 text-text-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-1 rounded-sm bg-text-2" /> Workout
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-ember" /> PR
                  </span>
                </div>
              </div>
              <div className="rounded-md ui-well border border-line px-3 py-2.5 space-y-2">
                <div
                  className="grid gap-1.5 items-end"
                  style={{ gridTemplateColumns: `repeat(${cadenceBars.length}, minmax(0, 1fr))` }}
                >
                  {cadenceBars.map((bar, bIdx) => (
                    <div key={bar.dateKey || bIdx} className="flex flex-col items-center gap-1 justify-end">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          bar.trained && bar.hasPR ? 'bg-ember' : 'opacity-0'
                        }`}
                      />
                      <div className="relative w-full h-14 flex items-end rounded-sm bg-surface-2 overflow-hidden">
                        <div
                          className={`w-full rounded-t-sm ${
                            !bar.trained
                              ? 'bg-transparent'
                              : bar.hasPR
                                ? 'bg-primary'
                                : 'bg-text-2'
                          }`}
                          style={{ height: `${bar.heightPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                {periodDays === 7 && (
                  <div className="grid grid-cols-7 gap-1.5 text-center">
                    {cadenceBars.map((bar, bIdx) => {
                      const dt = bar.dateKey ? new Date(`${bar.dateKey}T12:00:00`) : null;
                      const dayInit = dt && !Number.isNaN(dt.getTime())
                        ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dt.getDay()]
                        : '';
                      return (
                        <span
                          key={`lbl_${bar.dateKey || bIdx}`}
                          className={`text-caption font-clock font-semibold ${
                            bIdx === cadenceBars.length - 1 ? 'text-ember' : 'text-text-3'
                          }`}
                        >
                          {dayInit}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </Surface>

          {/* Volume Per Workout Trend */}
          <ChartFrame
            title="Volume per workout"
            actions={
              <span className="text-caption font-clock font-semibold text-text-2">
                {sessionTonnageData.avgText}
              </span>
            }
          >
            {periodReport.current.volumeKg <= 0 ? (
              <div className="rounded-md bg-surface-2 px-4 py-5 text-center space-y-1">
                <p className="text-meta font-medium text-text-1">
                  {periodReport.current.sessions > 0 ? 'Unweighted workouts only' : 'No volume recorded in this window'}
                </p>
                <p className="text-caption text-text-2">
                  Add weights to sets to chart workout volume trend.
                </p>
              </div>
            ) : sessionTonnageData.points.length < 2 ? (
              <div className="rounded-md bg-surface-2 px-4 py-5 text-center space-y-1">
                <p className="text-meta font-medium text-text-1">1 weighted session logged so far</p>
                <p className="text-caption text-text-2">
                  Log at least 2 weighted sessions within {periodDays} days to chart volume trend.
                </p>
              </div>
            ) : (
              <TrendChart
                points={sessionTonnageData.points}
                unitLabel={unit}
                yDecimals={0}
                height={166}
                xMode="sequential"
              />
            )}
          </ChartFrame>

          {/* Muscle Balance Map + Targets */}
          <Surface level={1} padding="md" className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <div className="min-w-0">
                  <h3 className="text-body font-bold text-text-1">Muscle balance</h3>
                  <span className="text-caption text-text-2 block mt-0.5">
                    Completed sets · last {periodDays} days
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMuscleInfoOpen(true)}
                  aria-label="How muscle balance sets are counted"
                  className="w-12 h-12 rounded-full flex items-center justify-center text-text-3 hover:text-text-1 shrink-0"
                >
                  <HelpCircle size={15} strokeWidth={skin.iconStroke} />
                </button>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon={<SlidersHorizontal size={13} strokeWidth={skin.iconStroke} />}
                onClick={openTargetsSheet}
              >
                Targets
              </Button>
            </div>

            <Suspense fallback={<Skeleton height={320} />}>
              <BodyHeatmapSvg
                muscleBreakdown={periodReport.muscleBreakdown}
                selectedMuscleId={selectedMuscleId}
                onSelectMuscle={(id) => {
                  setSelectedMuscleId(id);
                }}
              />
            </Suspense>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-line">
              {periodReport.muscleBreakdown.map((m) => {
                const isSel = selectedMuscleId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMuscleId(m.id);
                    }}
                    className={`min-h-12 px-2 -mx-1 rounded-sm text-left flex flex-col justify-center gap-1 transition-colors ${
                      isSel ? 'bg-surface-2' : 'hover:bg-surface-2/60'
                    }`}
                  >
                    <div className="flex items-center justify-between text-caption w-full">
                      <span className={`font-medium ${isSel ? 'text-text-1 font-semibold' : 'text-text-2'}`}>
                        {m.label}
                      </span>
                      <span className="font-clock font-semibold text-text-1">
                        {m.inPlan !== false ? (
                          <>
                            {m.sets}<span className="text-text-3">/{m.target}</span>
                          </>
                        ) : m.sets > 0 ? (
                          <span className="text-text-2">{m.sets} · Bonus</span>
                        ) : (
                          <span className="text-text-3 font-normal">Off plan</span>
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden w-full">
                      <div
                        className={`h-full w-full rounded-full origin-left ${
                          isSel
                            ? 'bg-ember'
                            : m.inPlan === false
                              ? 'bg-surface-3'
                              : m.sets >= m.target
                                ? 'bg-primary'
                                : 'bg-text-3'
                        }`}
                        style={{
                          transform: `scaleX(${Math.max(0, Math.min(1, (m.inPlan !== false ? m.pct : 0) / 100))})`,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </Surface>

          {trainingInsights && (trainingInsights.notices.length > 0 || trainingInsights.prs.prs.length > 0) && (
            <Surface level={1} padding="md" className="space-y-3">
              <div>
                <h3 className="text-body font-bold text-text-1">Momentum &amp; Plateaus</h3>
                <span className="text-caption text-text-2 block mt-0.5">
                  {trainingInsights.consistency.statusLabel} · Excludes warm-ups
                </span>
              </div>
              <div className="divide-y divide-line border-t border-line">
                {trainingInsights.notices.map((n) => (
                  <ListRow
                    key={`hist_notice_${n.exerciseKey}`}
                    title={n.name}
                    subtitle={n.copy}
                    value={`${n.deltaLabel}`}
                    chevron
                    onPress={() => onInspectLift?.({ key: n.exerciseKey, name: n.name })}
                  />
                ))}
              </div>
            </Surface>
          )}

          {/* Best Lifts / PRs */}
          <Surface level={1} padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-body font-bold text-text-1">Best lifts</h3>
                <span className="text-caption text-text-2 block mt-0.5">
                  Estimated 1-rep max &amp; bodyweight bests
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEpleyInfoOpen(true)}
                aria-label="How estimated 1RM is calculated"
                className="w-12 h-12 rounded-full bg-surface-2 border border-line flex items-center justify-center text-text-2 ui-press"
              >
                <HelpCircle size={15} strokeWidth={skin.iconStroke} />
              </button>
            </div>

            {prList.length === 0 ? (
              <div className="py-6 text-center space-y-1.5">
                <Award size={22} strokeWidth={skin.iconStroke} className="mx-auto text-text-3" />
                <p className="text-meta font-semibold text-text-1">No personal records yet</p>
                <p className="text-caption text-text-2">Complete weighted or bodyweight sets to track PRs.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="divide-y divide-line border-t border-line">
                  {(showAllPRs ? prList : prList.slice(0, 6)).map((pr, idx) => {
                    const muscleLabel = MUSCLE_META[pr.primaryMuscle]?.label;
                    return (
                      <ListRow
                        key={pr.key || idx}
                        leading={
                          <span className={`font-clock text-caption font-semibold ${idx === 0 ? 'text-ember' : 'text-text-3'}`}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        }
                        title={pr.name}
                        subtitle={`${pr.e1rm > 0 ? `${toDisp(pr.weightKg)} ${unit} × ${pr.reps}` : 'Bodyweight best'}${muscleLabel && muscleLabel !== 'Other' ? ` · ${muscleLabel}` : ''} · ${formatChartDate(pr.dateKey)}`}
                        value={pr.e1rm > 0 ? `${toDisp(pr.e1rm)} ${unit}` : `${pr.maxBwReps} reps`}
                        chevron
                        onPress={() => onInspectLift?.({ key: pr.key, name: pr.name })}
                      />
                    );
                  })}
                </div>
                {prList.length > 6 && (
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    onClick={() => setShowAllPRs((v) => !v)}
                  >
                    {showAllPRs ? 'Show top 6 lifts' : `Show all (${prList.length})`}
                  </Button>
                )}
              </div>
            )}
          </Surface>
        </div>
      )}

      {/* Muscle Credit Methodology Sheet */}
      <Sheet isOpen={muscleInfoOpen} onClose={() => setMuscleInfoOpen(false)} title="How sets are counted">
        <div className="space-y-3 text-meta text-text-2 leading-relaxed">
          <p>
            Muscle balance counts <strong className="text-text-1">completed working sets</strong> (warm-up sets excluded) using direct and secondary stimulus credit:
          </p>
          <Surface level="well" padding="sm" className="font-tabular font-semibold text-text-1 space-y-1 text-caption">
            <div>Primary muscle = 1.0 set</div>
            <div>Secondary muscle = 0.5 set</div>
            <div>Drop set = 0.5× multiplier</div>
          </Surface>
          <p className="text-caption">
            White bars indicate weekly volume target reached; muted bars indicate sets below weekly target.
          </p>
        </div>
      </Sheet>

      {/* Estimated 1RM Info Sheet */}
      <Sheet
        isOpen={epleyInfoOpen}
        onClose={() => setEpleyInfoOpen(false)}
        title={getGlossaryEntry('e1rm')?.term || 'How estimated 1RM works'}
      >
        <div className="space-y-3 text-meta text-text-2 leading-relaxed">
          <p>{getGlossaryEntry('e1rm')?.explanation}</p>
          <Surface level="well" padding="sm" className="font-clock font-semibold text-text-1 text-center">
            Est. 1RM = Weight × (1 + Reps / 30)
          </Surface>
          <p className="text-caption">{getGlossaryEntry('warmupSets')?.explanation}</p>
        </div>
      </Sheet>

      {/* Custom Weekly Muscle Targets Sheet */}
      <Sheet
        isOpen={targetsOpen}
        onClose={() => setTargetsOpen(false)}
        title="Custom Weekly Muscle Targets"
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => {
              store.updateMuscleTargets(targetDrafts);
              setTargetsOpen(false);
              onToast?.('Weekly targets updated');
            }}
          >
            Save Targets
          </Button>
        }
      >
        <div className="space-y-3">
          <p className="text-caption text-text-2">Set weekly working-set targets per muscle group.</p>
          <Surface level={2} divided padding="none">
            {ANALYTICS_MUSCLES.map((m) => (
              <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                <span className="text-meta font-semibold text-text-1">{m.label}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTargetDrafts((d) => {
                      const cur = d[m.id] !== undefined ? d[m.id] : m.weeklyTarget;
                      return { ...d, [m.id]: Math.max(0, cur - 1) };
                    })}
                    className="w-12 h-12 rounded-sm bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-clock text-body font-bold text-text-1">
                    {targetDrafts[m.id] !== undefined ? targetDrafts[m.id] : m.weeklyTarget}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTargetDrafts((d) => {
                      const cur = d[m.id] !== undefined ? d[m.id] : m.weeklyTarget;
                      return { ...d, [m.id]: Math.min(30, cur + 1) };
                    })}
                    className="w-12 h-12 rounded-sm bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </Surface>
        </div>
      </Sheet>

      {/* Past Workout Detail & Inline Set Editor Sheet */}
      <Sheet
        isOpen={Boolean(detailWorkout)}
        onClose={() => {
          setHistoryPickerOpen(false);
          setDetailWorkout(null);
        }}
        title={detailWorkout ? getWorkoutDisplayTitle(detailWorkout, customExercises) : 'Workout Details'}
        footer={
          detailWorkout && (
            editingSets ? (
              <div className="flex gap-2">
                <Button variant="secondary" size="lg" onClick={() => setEditingSets(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="lg"
                  className="flex-1"
                  icon={<Check size={15} strokeWidth={2.4} />}
                  onClick={handleSaveWorkoutEdits}
                >
                  Save Changes
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  icon={<Share2 size={15} strokeWidth={skin.iconStroke} />}
                  onClick={() => setShareSession(detailWorkout)}
                >
                  Share
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  icon={<RotateCcw size={15} strokeWidth={skin.iconStroke} />}
                  onClick={() => {
                    const target = detailWorkout;
                    setDetailWorkout(null);
                    onRepeatWorkout?.(target);
                  }}
                >
                  Repeat
                </Button>
                <Button
                  variant="destructive"
                  size="md"
                  icon={<Trash2 size={15} strokeWidth={skin.iconStroke} />}
                  onClick={() => {
                    feedback.destructive();
                    const removed = store.deleteWorkout(detailWorkout.id);
                    setDetailWorkout(null);
                    if (removed) {
                      onToast?.('Workout deleted', () => store.restoreWorkout(removed));
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            )
          )
        }
      >
        {detailWorkout && (() => {
          const sheetExercises = editingSets ? draftExercises : (detailWorkout.exercises || []);
          const workingSetCount = sheetExercises.reduce(
            (sum, ex) =>
              sum +
              (ex.sets || []).filter(
                (s) => s.setType !== 'warmup' && (editingSets || s.isCompleted !== false)
              ).length,
            0
          );
          const sheetVolumeKg = computeWorkoutVolumeKg(
            { exercises: sheetExercises },
            { includeIncomplete: editingSets }
          );
          const sheetVolumeDisp = formatTonnageDisplay(sheetVolumeKg, unit);
          const displayMins = Math.max(1, Math.min(600, parseInt(editMinutes, 10) || detailWorkout.durationMinutes || 45));

          const adjustDurationBy = (delta) => {
            feedback.tap();
            const cur = parseInt(editMinutes, 10) || detailWorkout.durationMinutes || 45;
            const next = Math.max(1, Math.min(600, cur + delta));
            setEditMinutes(String(next));
            if (!editingSets) {
              const updated = store.updateWorkout(detailWorkout.id, {
                durationMinutes: next,
                durationSeconds: next * 60,
              });
              if (updated) setDetailWorkout(updated);
            }
          };

          const cycleDraftSetRir = (exIndex, setIndex) => {
            feedback.select();
            const next = [...draftExercises];
            const st = next[exIndex]?.sets?.[setIndex];
            if (!st) return;
            const isSelected = Boolean(st.effortSelected);
            const curVal = Number(st.rir) >= 3 ? 3 : Math.max(0, Number(st.rir) || 0);
            if (!isSelected) {
              st.effortSelected = true;
              st.rir = 0;
            } else if (curVal < 3) {
              st.rir = curVal + 1;
            } else {
              st.effortSelected = false;
              st.rir = 2;
            }
            setDraftExercises(next);
          };

          return (
            <div className="space-y-4">
              {/* Top 3-Metric Hardware Summary Strip */}
              <Surface level={2} padding="none" className="grid grid-cols-3 divide-x divide-line text-center py-3">
                <div>
                  <span className="font-clock text-caption uppercase tracking-wider text-text-3 block">Duration</span>
                  <span className="font-clock text-h3 font-bold text-text-1">{displayMins}m</span>
                </div>
                <div>
                  <span className="font-clock text-caption uppercase tracking-wider text-text-3 block">Hard sets</span>
                  <span className="font-clock text-h3 font-bold text-text-1">{workingSetCount}</span>
                </div>
                <div>
                  <span className="font-clock text-caption uppercase tracking-wider text-text-3 block">Volume</span>
                  <span className="font-clock text-h3 font-bold text-text-1">
                    {sheetVolumeKg > 0 ? sheetVolumeDisp.compact : 'BW'}
                  </span>
                </div>
              </Surface>

              {/* Metadata Card (Date + Stepper Duration) */}
              <Surface level={2} padding="sm" className="space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-caption font-semibold text-text-2">Date</span>
                  <DateQuickPicker
                    value={detailWorkout.dateKey}
                    onChange={(nextDk) => {
                      const updated = store.updateWorkout(detailWorkout.id, { dateKey: nextDk });
                      if (updated) setDetailWorkout(updated);
                    }}
                    label="Workout date"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                  <span className="text-caption font-semibold text-text-2">Duration (min)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Decrease duration by 5 minutes"
                      onClick={() => adjustDurationBy(-5)}
                      className="w-11 h-11 rounded-md bg-surface-1 border border-line font-clock text-caption font-bold text-text-1 ui-press"
                    >
                      -5
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label="Duration minutes"
                      min="1"
                      max="600"
                      value={editMinutes}
                      onChange={(e) => setEditMinutes(e.target.value)}
                      onBlur={() => {
                        if (!editingSets) {
                          const mins = Math.max(1, Math.min(600, parseInt(editMinutes, 10) || 45));
                          setEditMinutes(String(mins));
                          const updated = store.updateWorkout(detailWorkout.id, {
                            durationMinutes: mins,
                            durationSeconds: mins * 60,
                          });
                          if (updated) setDetailWorkout(updated);
                        }
                      }}
                      className="w-16 h-11 px-2 rounded-md ui-well border border-line font-clock text-meta font-bold text-center text-text-1"
                    />
                    <button
                      type="button"
                      aria-label="Increase duration by 5 minutes"
                      onClick={() => adjustDurationBy(5)}
                      className="w-11 h-11 rounded-md bg-surface-1 border border-line font-clock text-caption font-bold text-text-1 ui-press"
                    >
                      +5
                    </button>
                  </div>
                </div>
              </Surface>

              {editingSets ? (
                <div>
                  <label className="block text-caption font-semibold text-text-2 mb-1.5">Workout Notes</label>
                  <textarea
                    rows={2}
                    value={draftNotes}
                    onChange={(e) => setDraftNotes(e.target.value)}
                    placeholder="Optional session note..."
                    className="w-full p-3 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3 resize-none"
                  />
                </div>
              ) : (
                detailWorkout.notes && (
                  <Surface level={2} padding="sm" className="space-y-1">
                    <span className="font-clock text-caption uppercase tracking-wider font-semibold text-text-3 block">
                      Session Note
                    </span>
                    <p className="text-meta text-text-2 leading-relaxed">{detailWorkout.notes}</p>
                  </Surface>
                )
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-clock text-caption uppercase tracking-wider font-semibold text-text-3">
                  Exercises ({sheetExercises.length})
                </span>
                {!editingSets && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Pencil size={13} strokeWidth={skin.iconStroke} />}
                    onClick={() => setEditingSets(true)}
                  >
                    Edit Sets
                  </Button>
                )}
              </div>

              <div className="space-y-3">
                {sheetExercises.map((ex, i) => {
                  const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
                  const isBW = isExerciseBodyweight(ex, catEx);
                  const muscleLabel = MUSCLE_META[ex.primaryMuscle || catEx?.primaryMuscle]?.label;
                  const visibleSets = (ex.sets || []).filter((s) => editingSets || s.isCompleted !== false);
                  return (
                    <Surface key={ex.id || i} level={2} padding="none" className="overflow-hidden">
                      <div className="px-4 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
                        {editingSets || !onInspectLift ? (
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <span className="font-clock text-caption uppercase tracking-wider font-semibold text-text-3 block">
                              {String(i + 1).padStart(2, '0')}
                              {muscleLabel ? ` · ${muscleLabel}` : ''}
                            </span>
                            <div className="font-heading text-h3 font-extrabold text-text-1 leading-tight break-words">
                              {ex.name}
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onInspectLift({ key: ex.exerciseId || ex.id || ex.name, name: ex.name })}
                            className="min-h-11 min-w-0 flex-1 text-left flex items-center justify-between gap-2 group"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <span className="font-clock text-caption uppercase tracking-wider font-semibold text-text-3 block">
                                {String(i + 1).padStart(2, '0')}
                                {muscleLabel ? ` · ${muscleLabel}` : ''}
                              </span>
                              <div className="font-heading text-h3 font-extrabold text-text-1 leading-tight break-words group-hover:underline">
                                {ex.name}
                              </div>
                            </div>
                            <ChevronRight size={15} strokeWidth={skin.iconStroke} className="text-text-3 shrink-0" />
                          </button>
                        )}
                        {editingSets && (
                          <div className="flex items-center gap-1 shrink-0 -mr-1">
                            <button
                              type="button"
                              onClick={() => {
                                feedback.tap();
                                const next = [...draftExercises];
                                const sets = next[i].sets || [];
                                const last = sets[sets.length - 1];
                                sets.push({
                                  id: uid('set'),
                                  setNumber: sets.length + 1,
                                  setType: 'working',
                                  weightKg: last ? last.weightKg : 0,
                                  reps: last ? last.reps : 10,
                                  rir: last?.rir ?? 2,
                                  effortSelected: false,
                                  isCompleted: true,
                                });
                                next[i].sets = sets;
                                setDraftExercises(next);
                              }}
                              className="min-h-11 px-2.5 text-caption font-semibold text-text-1 inline-flex items-center gap-1 ui-press"
                            >
                              <Plus size={13} strokeWidth={skin.iconStroke} />
                              <span>Set</span>
                            </button>
                            {draftExercises.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Remove ${ex.name}`}
                                onClick={() => {
                                  feedback.destructive();
                                  setDraftExercises((prev) => prev.filter((_, idx) => idx !== i));
                                }}
                                className="w-11 h-11 rounded-md flex items-center justify-center text-text-3 hover:text-red ui-press"
                              >
                                <Trash2 size={15} strokeWidth={skin.iconStroke} />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {visibleSets.length > 0 && (
                        editingSets ? (
                          <div className="px-4 py-1.5 border-y border-line bg-well/60 grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.75rem] gap-1.5 items-center text-caption font-clock uppercase tracking-wider font-semibold text-text-3">
                            <span>Set</span>
                            <span className="text-center">{isBW ? `+${unit}` : unit.toUpperCase()}</span>
                            <span className="text-center">Reps</span>
                            <span className="text-center">RIR</span>
                            <span className="text-right">Del</span>
                          </div>
                        ) : (
                          <div className="px-4 py-1.5 border-y border-line bg-well/60 grid grid-cols-[3rem_minmax(0,1fr)_auto] gap-2 items-center text-caption font-clock uppercase tracking-wider font-semibold text-text-3">
                            <span>Set</span>
                            <span>Load × Reps</span>
                            <span className="text-right">Info</span>
                          </div>
                        )
                      )}

                      <div className="divide-y divide-line min-w-0">
                        {visibleSets.map((s, si) => {
                          const wtKg = Number(s.weightKg) || 0;
                          const repsNum = Number(s.reps) || 0;
                          const rirTag = s.effortSelected && s.setType !== 'warmup'
                            ? (Number(s.rir) === 0 ? '0 RIR' : Number(s.rir) >= 3 ? '3+ RIR' : `${Number(s.rir)} RIR`)
                            : null;
                          const detailLoad = isBW
                            ? (wtKg > 0 ? `BW+${toDisp(wtKg)} ${unit} × ${repsNum}` : `Bodyweight × ${repsNum}`)
                            : wtKg > 0
                              ? `${toDisp(wtKg)} ${unit} × ${repsNum}`
                              : `${repsNum} reps`;

                          return editingSets ? (
                            <div
                              key={s.id || si}
                              className="px-4 py-2 grid grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,1fr)_3rem_2.75rem] gap-1.5 items-center text-meta min-w-0 max-w-full"
                            >
                              <span className="font-clock text-text-2 font-semibold">
                                {s.setType === 'warmup' ? 'W' : String(si + 1).padStart(2, '0')}
                              </span>
                              <input
                                type="text"
                                size={3}
                                inputMode="decimal"
                                aria-label={`Set ${si + 1} weight`}
                                value={s._wDraft !== undefined ? s._wDraft : String(toDisp(s.weightKg))}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                                  const next = [...draftExercises];
                                  next[i].sets[si]._wDraft = cleaned;
                                  next[i].sets[si].weightKg = cleaned === '' ? 0 : toKg(cleaned);
                                  setDraftExercises(next);
                                }}
                                onBlur={() => {
                                  const next = [...draftExercises];
                                  delete next[i].sets[si]._wDraft;
                                  setDraftExercises(next);
                                }}
                                className="w-full min-w-0 max-w-full h-12 px-2 rounded-md ui-well border border-line font-clock text-center font-bold text-text-1"
                              />
                              <input
                                type="text"
                                size={3}
                                inputMode="numeric"
                                aria-label={`Set ${si + 1} reps`}
                                value={s._rDraft !== undefined ? s._rDraft : String(s.reps)}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^0-9]/g, '');
                                  const next = [...draftExercises];
                                  next[i].sets[si]._rDraft = cleaned;
                                  next[i].sets[si].reps = cleaned === '' ? 0 : Math.max(0, parseInt(cleaned, 10) || 0);
                                  setDraftExercises(next);
                                }}
                                onBlur={() => {
                                  const next = [...draftExercises];
                                  delete next[i].sets[si]._rDraft;
                                  setDraftExercises(next);
                                }}
                                className="w-full min-w-0 max-w-full h-12 px-2 rounded-md ui-well border border-line font-clock text-center font-bold text-text-1"
                              />
                              {s.setType === 'warmup' ? (
                                <span className="font-clock text-caption text-text-3 text-center">—</span>
                              ) : (
                                <button
                                  type="button"
                                  aria-label={`Cycle RIR for set ${si + 1}`}
                                  onClick={() => cycleDraftSetRir(i, si)}
                                  className={`h-12 px-1 rounded-md border font-clock text-caption font-bold flex items-center justify-center gap-1 ui-press ${
                                    s.effortSelected
                                      ? 'bg-surface-1 border-line-strong text-text-1'
                                      : 'bg-transparent border-line text-text-3'
                                  }`}
                                >
                                  {s.effortSelected && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
                                  )}
                                  <span>
                                    {s.effortSelected
                                      ? (Number(s.rir) >= 3 ? '3+' : String(Number(s.rir) || 0))
                                      : '—'}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label="Remove set"
                                disabled={(ex.sets || []).length <= 1}
                                onClick={() => {
                                  feedback.tap();
                                  const next = [...draftExercises];
                                  next[i].sets.splice(si, 1);
                                  setDraftExercises(next);
                                }}
                                className="w-11 h-12 rounded-md flex items-center justify-center justify-self-end text-text-3 hover:text-red disabled:opacity-25 ui-press"
                              >
                                <Trash2 size={15} strokeWidth={skin.iconStroke} />
                              </button>
                            </div>
                          ) : (
                            <div
                              key={si}
                              className="px-4 py-2.5 grid grid-cols-[3rem_minmax(0,1fr)_auto] gap-2 items-center text-meta font-tabular text-text-2"
                            >
                              <span className="font-clock text-text-3 font-semibold">
                                {s.setType === 'warmup' ? 'W' : s.setType === 'dropset' ? 'DROP' : String(si + 1).padStart(2, '0')}
                              </span>
                              <span className="font-clock font-semibold text-text-1">
                                {detailLoad}
                              </span>
                              <span className="flex items-center justify-end gap-1.5">
                                {rirTag && (
                                  <span className="px-1.5 py-0.5 rounded-sm border border-line bg-surface-1 font-clock text-caption font-semibold text-text-2 shrink-0">
                                    {rirTag}
                                  </span>
                                )}
                                {s.isPR && (
                                  <span className="px-1.5 py-0.5 rounded-sm bg-primary text-primary-ink font-clock text-caption font-bold shrink-0">
                                    PR
                                  </span>
                                )}
                                {!rirTag && !s.isPR && (
                                  <span className="font-clock text-caption text-text-3">—</span>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </Surface>
                  );
                })}

                {editingSets && (
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    icon={<Plus size={15} strokeWidth={skin.iconStroke} />}
                    onClick={() => {
                      feedback.tap();
                      setHistoryPickerOpen(true);
                    }}
                  >
                    Add Exercise
                  </Button>
                )}
              </div>
            </div>
          );
        })()}
      </Sheet>

      {(shareSession || recapShare) && (
        <Suspense fallback={null}>
          <ShareCardModal
            isOpen={Boolean(shareSession || recapShare)}
            onClose={() => {
              setShareSession(null);
              setRecapShare(null);
            }}
            session={shareSession}
            recapMode={recapShare?.period || null}
            recapMonthPrefix={recapShare?.monthPrefix || null}
            workouts={workouts}
            onToast={onToast}
          />
        </Suspense>
      )}

      <ExercisePickerModal
        isOpen={historyPickerOpen}
        onClose={() => setHistoryPickerOpen(false)}
        mode="add"
        onSelect={(picked) => {
          if (!picked) return;
          const defSets = Math.max(1, Math.min(6, Number(picked.sets) || 3));
          const repParts = String(picked.reps || '8-12').match(/\d+/);
          const defReps = repParts ? parseInt(repParts[0], 10) : 10;
          setDraftExercises((prev) => [
            ...prev,
            {
              id: uid('ex'),
              exerciseId: picked.id,
              name: picked.name,
              primaryMuscle: picked.primaryMuscle,
              secondaryMuscle: picked.secondaryMuscle || null,
              equipment: picked.equipment,
              bodyweight: Boolean(picked.bodyweight),
              sets: Array.from({ length: defSets }, (_, idx) => ({
                id: uid('set'),
                setNumber: idx + 1,
                setType: 'working',
                weightKg: 0,
                reps: defReps,
                rir: 2,
                effortSelected: false,
                isCompleted: true,
              })),
            },
          ]);
          setHistoryPickerOpen(false);
        }}
      />
    </div>
  );
}
