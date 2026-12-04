import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Plus,
  ChevronRight,
  ChevronDown,
  Check,
  TrendingDown,
  TrendingUp,
  Download,
  X,
} from 'lucide-react';
import { store, getLocalDateKey } from '../data/store.js';
import { WEEKDAY_LABELS } from '../data/templates.js';
import { getBlockWeekInfo } from '../data/program.js';
import { computePeriodAnalytics, computeBodyWeightProgress, hasCompletedSets } from '../data/analytics.js';
import { buildTrainingInsights } from '../insights/engine.js';
import { areInsightsVisible, subscribeInsightsVisibility } from '../insights/visibility.js';
import {
  formatWeightNumber,
  formatTonnageDisplay,
  formatMuscleList,
  formatDuration,
  getHardSetsCount,
  formatElapsedClock,
} from '../data/formatters.js';
import { nativeBridge } from '../data/native.js';
import { getExerciseById, MUSCLE_META } from '../data/exercises.js';
import { feedback } from '../lib/feedback.js';
import {
  Surface,
  SectionHeader,
  ListRow,
  Button,
  useSkin,
} from '../ui/index.js';
import RollingNumber from '../components/RollingNumber.jsx';

function formatTodayWorkoutTitle(w, customExercises = []) {
  const raw = String(w?.name || '').trim();
  if (raw && !/^freestyle session$/i.test(raw)) return raw;
  const ex = (w?.exercises || []).find((e) => (e.sets || []).some((s) => s.isCompleted !== false))
    || (w?.exercises || [])[0];
  if (ex) {
    const catEx = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const m = ex.primaryMuscle || catEx?.primaryMuscle;
    if (m && m !== 'other') {
      return `${MUSCLE_META[m]?.label || m} Session`;
    }
  }
  return raw || 'Workout';
}

function WeightMiniSparkline({ weights = [], activeIdx = null, onScrubIdx = null }) {
  const svgRef = React.useRef(null);
  const lastIdxRef = React.useRef(null);
  const recent = [...(Array.isArray(weights) ? weights : [])]
    .filter((w) => w && Number.isFinite(Number(w.weightKg)))
    .slice(0, 10)
    .reverse();

  if (recent.length < 2) {
    return (
      <div className="h-8 flex items-center">
        <div className="w-full border-t border-dashed border-line-strong" />
      </div>
    );
  }

  const vals = recent.map((w) => Number(w.weightKg));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(0.4, max - min);
  const W = 350;
  const H = 40;
  const padY = 6;

  const pts = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * (W - 12) + 6;
    const y = padY + (H - padY * 2) * (1 - (v - min) / span);
    return { x, y };
  });

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const focusIdx = activeIdx != null && pts[activeIdx] ? activeIdx : pts.length - 1;
  const activePt = pts[focusIdx];

  const pickIdx = (clientX) => {
    if (!svgRef.current || !onScrubIdx) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(ratio * (recent.length - 1));
    if (lastIdxRef.current !== idx) {
      lastIdxRef.current = idx;
    }
    onScrubIdx(recent[idx], idx);
  };

  return (
    <div
      ref={svgRef}
      data-no-tab-swipe="true"
      onPointerDown={(e) => {
        if (!onScrubIdx) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pickIdx(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!onScrubIdx || !e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
        pickIdx(e.clientX);
      }}
      onPointerUp={() => {
        lastIdxRef.current = null;
        onScrubIdx?.(null, null);
      }}
      onPointerCancel={() => {
        lastIdxRef.current = null;
        onScrubIdx?.(null, null);
      }}
      className="w-full py-1 touch-none select-none cursor-ew-resize"
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-10 block overflow-visible" aria-hidden="true">
        <line x1="6" y1={H - 1} x2={W - 6} y2={H - 1} stroke="var(--chart-grid)" strokeWidth="1" />
        {activeIdx != null && (
          <line
            x1={activePt.x}
            y1={0}
            x2={activePt.x}
            y2={H}
            stroke="var(--hairline-strong)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}
        <path
          d={lineD}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {pts.slice(0, -1).map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="2" fill="var(--surface-1)" stroke="var(--primary)" strokeWidth="1" />
        ))}
        <circle cx={activePt.x} cy={activePt.y} r="3" fill="var(--ember)" stroke="var(--surface-1)" strokeWidth="1" />
      </svg>
    </div>
  );
}

export default function TodayScreen({
  onStartWorkout,
  onStartRoutine,
  onOpenBody,
  onQuickLogWeight,
  onInspectLift,
  onOpenHistory,
}) {
  const { skin } = useSkin();
  const [previewExercises, setPreviewExercises] = useState(false);
  const [scrubbedWeight, setScrubbedWeight] = useState(null);
  const [scrubbedWeightIdx, setScrubbedWeightIdx] = useState(null);
  const [showInsights, setShowInsights] = useState(() => areInsightsVisible());
  const [backupDismissed, setBackupDismissed] = useState(() => {
    try {
      const ts = Number(localStorage.getItem('haki_backup_prompt_dismissed_at') || 0);
      return ts > 0 && Date.now() - ts < 14 * 86400000;
    } catch {
      return false;
    }
  });

  useEffect(() => subscribeInsightsVisibility(setShowInsights), []);

  const profile = store.activeProfile;
  const todayKey = getLocalDateKey();
  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const customExercises = profile.customExercises || [];

  const activeProgram = store.getActiveProgram();
  const blockInfo = activeProgram ? getBlockWeekInfo(activeProgram.block, todayKey) : null;
  const scheduledDay = store.getSplitDay(todayKey);
  const nextInRotation = store.getNextScheduledWorkout(todayKey);
  const showNextAlt = !scheduledDay.isRest && nextInRotation && nextInRotation.cfg.name !== scheduledDay.name;

  const todaysCompleted = (profile.workouts || []).filter((w) => w.dateKey === todayKey && hasCompletedSets(w));
  const totalCompletedWorkouts = (profile.workouts || []).filter(hasCompletedSets).length;
  const lastBackupMs = profile.lastBackupAt ? Date.parse(profile.lastBackupAt) : 0;
  const backupStale = !lastBackupMs || !Number.isFinite(lastBackupMs) || Date.now() - lastBackupMs >= 14 * 86400000;
  const showBackupNudge = totalCompletedWorkouts >= 3 && backupStale && !backupDismissed;
  const activeSession = store.activeSession;
  const plannedDaysPerWeekForInsights = store.getWeeklyGoalTarget();

  const insights = useMemo(() => {
    if (!showInsights || totalCompletedWorkouts === 0) return null;
    return buildTrainingInsights({
      workouts: profile.workouts || [],
      customExercises,
      muscleTargets: store.getResolvedMuscleTargets(),
      programTargets: activeProgram?.muscleTargets || null,
      split: profile.split,
      unit,
      plannedDaysPerWeek: plannedDaysPerWeekForInsights,
      todayKey,
    });
  }, [
    showInsights,
    totalCompletedWorkouts,
    profile.workouts,
    customExercises,
    activeProgram,
    profile.split,
    unit,
    plannedDaysPerWeekForInsights,
    todayKey,
  ]);

  const routines = (profile.routines || []).filter((r) => r.kind !== 'split');
  const isExtraSession = Boolean(activeSession && (scheduledDay.isRest || activeSession.isFreestyle));
  const activeExercisesList = activeSession?.exercises || [];
  const streakDays = store.getStreakDays();

  const resolvedTargets = store.getResolvedMuscleTargets();
  const analytics7D = computePeriodAnalytics({
    workouts: profile.workouts || [],
    customExercises,
    split: profile.split,
    muscleTargets: resolvedTargets,
    programTargets: activeProgram?.targets || null,
    days: 7,
  });

  // Weight + 7-pt average delta & block rate
  const weights = profile.weights || [];
  const weightProgress = computeBodyWeightProgress(weights, profile.weightGoal, todayKey);
  const latestWeight = weights[0] || null;
  const last7Weights = weights.slice(0, 7);
  const avg7Kg = last7Weights.length
    ? last7Weights.reduce((sum, w) => sum + Number(w.weightKg), 0) / last7Weights.length
    : null;
  const weightDeltaAvg = latestWeight && avg7Kg != null
    ? Number(formatWeightNumber(latestWeight.weightKg, unit)) - Number(formatWeightNumber(avg7Kg, unit))
    : null;

  // Mon-Sun Consistency Strip
  const now = new Date();
  const jsDay = now.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  const weekDates = WEEKDAY_LABELS.map((wd, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dk = getLocalDateKey(d);
    const dayWorkouts = (profile.workouts || []).filter((w) => w.dateKey === dk && hasCompletedSets(w));
    const dayCfg = profile.split?.days?.[wd.day];
    return {
      ...wd,
      dateKey: dk,
      dayNum: d.getDate(),
      isToday: dk === todayKey,
      done: dayWorkouts.length > 0,
      firstWorkoutId: dayWorkouts[0]?.id || null,
      isRest: Boolean(dayCfg?.isRest),
    };
  });

  const trainingDaysList = WEEKDAY_LABELS.filter((wd) => {
    const cfg = profile.split?.days?.[wd.day];
    return cfg && !cfg.isRest;
  });
  const plannedDaysPerWeek = store.getWeeklyGoalTarget();
  const currentDayOrdinal = Math.max(
    1,
    trainingDaysList.findIndex((wd) => wd.day === jsDay) + 1
  );
  const weekCompletedCount = weekDates.filter((d) => d.done).length;
  const weekPct = Math.min(100, Math.round((weekCompletedCount / plannedDaysPerWeek) * 100));

  const scheduledExercises = scheduledDay.exercises || [];
  const visibleExercises = scheduledExercises;
  const scheduledSetsTotal = scheduledExercises.reduce((acc, e) => acc + (Number(e.sets) || 3), 0);
  const estMinutes = Math.max(20, Math.round(scheduledSetsTotal * 3 + scheduledExercises.length * 2));
  const focusMuscles = formatMuscleList(
    Array.from(new Set(scheduledExercises.map((ex) => ex.muscle || ex.primaryMuscle).filter(Boolean))).slice(0, 3)
  );

  let activeDoneSets = 0;
  let activeTotalSets = 0;
  if (activeSession) {
    for (const ex of activeSession.exercises || []) {
      for (const s of ex.sets || []) {
        activeTotalSets++;
        if (s.isCompleted) activeDoneSets++;
      }
    }
  }
  const allActiveDone = Boolean(activeSession && activeTotalSets > 0 && activeDoneSets >= activeTotalSets);

  const tonnage7D = formatTonnageDisplay(analytics7D.current.volumeKg, unit);
  const delta7D = analytics7D.volumeDeltaPct;

  const heroKicker = activeSession
    ? (allActiveDone ? 'Complete' : (isExtraSession ? 'Extra · Live' : 'Live'))
    : todaysCompleted.length > 0
      ? 'Completed'
      : scheduledDay.isRest
        ? 'Recovery'
        : "Today's session";

  const heroMeta = activeSession
    ? `${activeDoneSets}/${activeTotalSets} ${activeTotalSets === 1 ? 'set' : 'sets'} · ${formatElapsedClock(store.getActiveElapsedSeconds())}`
    : !scheduledDay.isRest && todaysCompleted.length === 0
      ? `${blockInfo ? `Wk ${blockInfo.weekNumber}/${blockInfo.lengthWeeks} · ` : ''}~${estMinutes}m · ${scheduledSetsTotal} sets`
      : `${blockInfo ? `Wk ${blockInfo.weekNumber}/${blockInfo.lengthWeeks} · ` : ''}${activeProgram?.name || profile.split?.name || ''}`;

  const heroTitle = activeSession
    ? activeSession.name
    : todaysCompleted.length > 0
      ? formatTodayWorkoutTitle(todaysCompleted[0], customExercises)
      : scheduledDay.isRest
        ? 'Recovery day'
        : scheduledDay.name;

  const activePct = activeTotalSets > 0 ? Math.min(100, Math.round((activeDoneSets / activeTotalSets) * 100)) : 0;

  return (
    <div className="px-screen pt-1 pb-6 space-y-5">
      {/* 1. Single Screen Hero: Next / Active Session */}
      <Surface level={2} padding="md" className="haki-stagger-in space-y-3.5" style={{ '--stagger-i': 0 }}>
        <div className="space-y-1">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 text-caption font-medium text-text-3 shrink-0">
              {activeSession && (
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-green shrink-0" />
              )}
              <span>{heroKicker}</span>
            </span>
            {heroMeta && (
              <span className="font-clock text-caption font-medium text-text-3 text-right">
                {heroMeta}
              </span>
            )}
          </div>

          <h2 className="font-heading text-h1 font-medium text-text-1 leading-tight break-words">
            {heroTitle}
          </h2>

          {!activeSession && !scheduledDay.isRest && todaysCompleted.length === 0 && focusMuscles.length > 0 && (
            <p className="text-meta text-text-2">
              {focusMuscles.join(' · ')}
            </p>
          )}
        </div>

        {activeSession ? (
          <div className="space-y-3.5">
            <div className="border-t border-line pt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-clock text-caption font-medium text-text-2">
                  {activeExercisesList.length} movements · {activeDoneSets}/{activeTotalSets} sets
                </span>
                {activeExercisesList.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={previewExercises}
                    onClick={() => {
                      feedback.tap();
                      setPreviewExercises((v) => !v);
                    }}
                    className="min-h-10 px-2 -my-1 -mr-1.5 text-caption font-medium text-text-1 inline-flex items-center gap-1 ui-press"
                  >
                    <span>{previewExercises ? 'Hide' : 'Preview'}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={skin.iconStroke}
                      className={`transition-transform duration-fast ${previewExercises ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>

              <div className="h-1 w-full bg-surface-3 rounded-full overflow-hidden">
                <div
                  className={`h-full w-full rounded-full origin-left will-change-transform transition-transform duration-base ${allActiveDone ? 'bg-green' : 'bg-ember'}`}
                  style={{ transform: `scaleX(${activePct / 100})` }}
                />
              </div>

              {previewExercises && activeExercisesList.length > 0 && (
                <div className="divide-y divide-line border-t border-line pt-1">
                  {activeExercisesList.map((ex, idx) => {
                    const sets = ex.sets || [];
                    const done = sets.filter((s) => s.isCompleted).length;
                    const isDone = sets.length > 0 && done === sets.length;
                    const isCurrent = idx === (activeSession.activeExerciseIndex ?? 0);
                    return (
                      <div key={ex.id || idx} className="py-2 flex items-baseline justify-between gap-3">
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span
                            className={`font-clock text-caption shrink-0 ${
                              isDone
                                ? 'text-green font-medium'
                                : isCurrent
                                  ? 'text-text-1 font-medium'
                                  : 'text-text-3'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-meta font-medium text-text-1 leading-snug break-words">
                            {ex.name}
                          </span>
                        </div>
                        <span className="font-clock text-caption text-text-2 shrink-0">
                          {done}/{sets.length}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {allActiveDone ? (
              <div className="space-y-1">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Check size={16} strokeWidth={2} />}
                  onClick={() => onStartWorkout?.('finish')}
                >
                  Review &amp; Finish
                </Button>
                <button
                  type="button"
                  onClick={() => onStartWorkout?.('resume')}
                  className="w-full min-h-12 text-meta font-medium text-text-2 ui-press flex items-center justify-center"
                >
                  Resume or add sets
                </button>
              </div>
            ) : (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Play size={15} fill="currentColor" strokeWidth={skin.iconStroke} />}
                onClick={() => onStartWorkout?.('resume')}
              >
                Continue {activeSession.name || 'workout'} · {activeDoneSets}/{activeTotalSets}
              </Button>
            )}
          </div>
        ) : todaysCompleted.length > 0 ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                feedback.tap();
                onOpenHistory?.(todayKey, todaysCompleted[0].id, 'workouts');
              }}
              className="w-full min-h-12 py-2.5 border-y border-line flex items-center justify-between gap-3 text-left ui-press"
            >
              <span className="font-clock text-meta text-text-2">
                {getHardSetsCount(todaysCompleted[0])} {getHardSetsCount(todaysCompleted[0]) === 1 ? 'working set' : 'working sets'} · {formatDuration(todaysCompleted[0].durationMinutes || 45)}
                {todaysCompleted.length > 1 ? ` · +${todaysCompleted.length - 1} more` : ''}
              </span>
              <span className="text-caption font-medium text-text-1 inline-flex items-center gap-0.5 shrink-0">
                <span>View session</span>
                <ChevronRight size={14} strokeWidth={skin.iconStroke} />
              </span>
            </button>

            <Button
              variant="secondary"
              size="lg"
              fullWidth
              icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
              onClick={() =>
                nextInRotation
                  ? onStartRoutine?.(nextInRotation.cfg)
                  : onStartWorkout?.('extra')
              }
            >
              {nextInRotation ? `Start ${nextInRotation.cfg.name}` : 'Start extra session'}
            </Button>
          </div>
        ) : scheduledDay.isRest ? (
          <div className="space-y-4">
            <p className="text-meta text-text-2 leading-relaxed">
              Scheduled rest day. Recover today, or begin the next workout in your rotation early.
            </p>
            <div className="space-y-1.5">
              {nextInRotation && (
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  icon={<Play size={15} fill="currentColor" strokeWidth={skin.iconStroke} />}
                  onClick={() => onStartRoutine?.(nextInRotation.cfg)}
                >
                  Start {nextInRotation.cfg.name}
                </Button>
              )}
              <Button
                variant={nextInRotation ? 'ghost' : 'primary'}
                size={nextInRotation ? 'md' : 'lg'}
                fullWidth
                onClick={() => onStartWorkout?.('freestyle')}
              >
                Start empty session
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {visibleExercises.length > 0 && (
              <div className="border-t border-line pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-clock text-caption font-medium text-text-3">
                    {visibleExercises.length} movements · {scheduledSetsTotal} sets
                  </span>
                  <button
                    type="button"
                    aria-expanded={previewExercises}
                    onClick={() => {
                      feedback.tap();
                      setPreviewExercises((v) => !v);
                    }}
                    className="min-h-11 px-2 -my-1 -mr-1.5 text-caption font-medium text-text-2 inline-flex items-center gap-1 ui-press"
                  >
                    <span>{previewExercises ? 'Hide' : 'Preview'}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={skin.iconStroke}
                      className={`transition-transform duration-fast ${previewExercises ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>

                {previewExercises && (
                  <div className="divide-y divide-line border-t border-line pt-1">
                    {visibleExercises.map((ex, i) => (
                      <button
                        key={ex.id || `${ex.name}_${i}`}
                        type="button"
                        onClick={() => {
                          feedback.tap();
                          onInspectLift?.({ key: ex.id || ex.exerciseId || ex.name, name: ex.name });
                        }}
                        className="w-full min-h-11 py-2 flex items-center justify-between gap-3 text-left ui-press"
                      >
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span className="font-clock text-caption font-medium text-text-3 w-5 shrink-0">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span className="text-meta font-medium text-text-1 break-words leading-snug">
                            {ex.name}
                          </span>
                        </div>
                        <span className="font-clock text-caption text-text-3 shrink-0 whitespace-nowrap">
                          {ex.sets} × {ex.reps}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Play size={15} fill="currentColor" strokeWidth={skin.iconStroke} />}
                onClick={() => onStartWorkout?.('scheduled')}
              >
                Start {scheduledDay.name || 'workout'}
              </Button>
              <button
                type="button"
                onClick={() => onStartWorkout?.('freestyle')}
                className="w-full min-h-11 text-caption font-medium text-text-3 hover:text-text-1 inline-flex items-center justify-center ui-press"
              >
                Start empty session
              </button>
            </div>

            {showNextAlt && (
              <div className="flex items-center justify-between flex-wrap gap-2 text-caption text-text-3">
                <span className="font-clock break-words">
                  Day {currentDayOrdinal} of {plannedDaysPerWeek} · {activeProgram?.name || profile.split?.name || 'Split'}
                </span>
                <button
                  type="button"
                  onClick={() => onStartRoutine?.(nextInRotation.cfg)}
                  className="min-h-12 -my-3 px-1 -mr-1 font-medium text-text-2 inline-flex items-center gap-0.5 ui-press shrink-0"
                >
                  <span>Next in split</span>
                  <ChevronRight size={13} strokeWidth={skin.iconStroke} />
                </button>
              </div>
            )}
          </div>
        )}
      </Surface>

      {/* 2. Demoted Weekly Summary Strip */}
      <button
        type="button"
        onClick={() => {
          feedback.tap();
          onOpenHistory?.(todayKey, null, 'stats');
        }}
        aria-label="Open weekly stats and training telemetry"
        style={{ '--stagger-i': 1 }}
        className="haki-stagger-in w-full ui-surface-1 grid grid-cols-3 divide-x divide-line text-left overflow-hidden ui-press"
      >
        <div className="px-3.5 py-3 space-y-1 min-w-0">
          <div className="text-caption font-medium text-text-3">
            Streak
          </div>
          <div className="font-clock text-body font-medium text-text-2 leading-none">
            {streakDays}d
          </div>
        </div>

        <div className="px-3.5 py-3 space-y-1.5 min-w-0">
          <div className="text-caption font-medium text-text-3">
            This week
          </div>
          <div className="font-clock text-body font-medium text-text-2 leading-none">
            {weekCompletedCount}/{plannedDaysPerWeek}
          </div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${plannedDaysPerWeek}, minmax(0, 1fr))` }}
            aria-hidden="true"
          >
            {Array.from({ length: plannedDaysPerWeek }).map((_, idx) => (
              <span
                key={idx}
                className={`h-1 rounded-full ${idx < weekCompletedCount ? 'bg-ember' : 'bg-surface-3'}`}
              />
            ))}
          </div>
        </div>

        <div className="px-3.5 py-3 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-caption font-medium text-text-3">
            <span>7d load</span>
            {delta7D != null && delta7D !== 0 && (
              <span className="font-clock text-text-3">{delta7D > 0 ? `+${delta7D}%` : `${delta7D}%`}</span>
            )}
          </div>
          <div className="font-clock text-body font-medium text-text-2 leading-none">
            {analytics7D.current.volumeKg > 0 ? (
              <RollingNumber value={tonnage7D.compact} />
            ) : (
              `${analytics7D.current.workingSets} sets`
            )}
          </div>
        </div>
      </button>

      {/* 3. Concise Training Highlight (No Duplicate Calendar Grid) */}
      {totalCompletedWorkouts > 0 && insights && (
        <section className="space-y-2.5">
          <SectionHeader
            title="Training highlight"
            rightAction={
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  onOpenHistory?.(todayKey, null, 'stats');
                }}
                className="min-h-12 -my-2 px-2 -mr-2 text-meta font-semibold text-text-2 inline-flex items-center gap-0.5 ui-press"
              >
                <span>Stats</span>
                <ChevronRight size={14} strokeWidth={skin.iconStroke} />
              </button>
            }
          />
          <Surface level={1} padding="md" className="space-y-3">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <span className="text-meta font-semibold text-text-1">
                {insights.consistency.statusLabel}
              </span>
              <span className="font-clock text-caption text-text-3">
                {analytics7D.current.workingSets} {analytics7D.current.workingSets === 1 ? 'set' : 'sets'} this wk
              </span>
            </div>
            <p className="text-caption text-text-2 leading-snug">
              {insights.muscleSummary.summaryLine}
            </p>
            {(() => {
              const singlePr = insights.prs.prs[0] || null;
              const singleNotice = !singlePr ? (insights.notices[0] || null) : null;
              const callout = singlePr || singleNotice;
              if (!callout) return null;
              return (
                  <button
                    type="button"
                    onClick={() => {
                      feedback.tap();
                      onInspectLift?.({ key: callout.exerciseKey, name: callout.name });
                    }}
                    className="w-full border-t border-line pt-3 flex items-center justify-between gap-2 text-left ui-press"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {singlePr && <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />}
                        <span className="text-meta font-semibold text-text-1 break-words">
                          {callout.name}
                        </span>
                      </div>
                      <div className="text-caption text-text-2 font-clock break-words mt-0.5">
                        {singlePr ? `Recent PR · ${singlePr.displayLoad}` : callout.copy}
                      </div>
                    </div>
                    <span className="font-clock text-caption font-semibold text-text-1 shrink-0">
                      {singlePr ? singlePr.metricLabel : callout.deltaLabel}
                    </span>
                  </button>
              );
            })()}
          </Surface>
        </section>
      )}

      {/* 4. At Most 2 Quick-Launch Shortcut Rows for Saved Routines */}
      {routines.length > 0 && !activeSession && (
        <section className="space-y-2.5">
          <SectionHeader title="Quick routines" />
          <Surface level={1} divided padding="none" className="px-4">
            {routines.slice(0, 2).map((rtn) => (
              <ListRow
                key={rtn.id}
                title={rtn.name}
                subtitle={`${rtn.exercises?.length || 0} exercises`}
                trailing={
                  <span className="inline-flex items-center gap-1 text-caption font-semibold text-text-1">
                    <Play size={13} fill="currentColor" strokeWidth={skin.iconStroke} />
                    <span>Start</span>
                  </span>
                }
                onPress={() => onStartRoutine?.(rtn)}
              />
            ))}
          </Surface>
        </section>
      )}

      {/* 5. Calm Body Weight Telemetry Card + Scrubbable Sparkline */}
      <Surface level={1} padding="md" className="space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              feedback.tap();
              onOpenBody?.();
            }}
            className="min-w-0 min-h-12 flex-1 text-left ui-press"
          >
            <span className="block text-caption font-medium text-text-3">Body weight</span>
            {latestWeight ? (() => {
              const displayW = scrubbedWeight || latestWeight;
              return (
                <div className="flex items-baseline gap-2.5 mt-1 flex-wrap">
                  <span className="font-clock text-h1 font-medium text-text-1 leading-none">
                    {formatWeightNumber(displayW.weightKg, unit)}
                    <span className="text-meta font-semibold text-text-2 ml-1">{unit}</span>
                  </span>
                  {scrubbedWeight ? (
                    <span className="font-clock text-caption font-semibold text-text-1">
                      {scrubbedWeight.dateKey}
                    </span>
                  ) : weightDeltaAvg != null && (
                    <span className="inline-flex items-center gap-1 font-clock text-caption text-text-2">
                      {weightDeltaAvg <= 0 ? (
                        <TrendingDown size={13} strokeWidth={skin.iconStroke} className="text-text-2" />
                      ) : (
                        <TrendingUp size={13} strokeWidth={skin.iconStroke} className="text-text-2" />
                      )}
                      <span>
                        {weightDeltaAvg > 0 ? '+' : ''}{weightDeltaAvg.toFixed(1)} {unit} vs 7d avg
                        {weightProgress.weeklyRatePct != null
                          ? ` · ${weightProgress.weeklyRatePct > 0 ? '+' : ''}${weightProgress.weeklyRatePct.toFixed(2)}%/wk`
                          : ''}
                      </span>
                    </span>
                  )}
                </div>
              );
            })() : (
              <div className="mt-1 space-y-0.5">
                <div className="font-heading text-h3 font-medium text-text-1">No weigh-ins yet</div>
                <div className="text-caption text-text-2">
                  Log your weight to track 7-day trend averages
                </div>
              </div>
            )}
          </button>

          {weights.length > 0 && (
            <button
              type="button"
              onClick={() => {
                feedback.tap();
                onOpenBody?.();
              }}
              aria-label="Open Body tracker"
              className="min-h-12 -my-1 px-2 -mr-2 text-meta font-semibold text-text-2 inline-flex items-center gap-0.5 ui-press shrink-0"
            >
              <span>History</span>
              <ChevronRight size={14} strokeWidth={skin.iconStroke} />
            </button>
          )}
        </div>

        {weights.length >= 2 && (
          <div className="border-t border-line pt-3">
            <WeightMiniSparkline
              weights={weights}
              activeIdx={scrubbedWeightIdx}
              onScrubIdx={(pt, idx) => {
                setScrubbedWeight(pt);
                setScrubbedWeightIdx(idx);
              }}
            />
          </div>
        )}

        <Button
          variant="secondary"
          size="md"
          fullWidth
          icon={<Plus size={15} strokeWidth={skin.iconStroke} />}
          onClick={() => {
            feedback.tap();
            if (onQuickLogWeight) onQuickLogWeight();
            else onOpenBody?.();
          }}
        >
          {latestWeight ? 'Log body weight' : 'Log first weight'}
        </Button>
      </Surface>

      {showBackupNudge && (
        <Surface level={1} padding="md" className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-meta font-semibold text-text-1">
              {lastBackupMs ? 'Backup over 14 days old' : 'Back up your training data'}
            </div>
            <div className="text-caption text-text-2">
              {totalCompletedWorkouts} workouts stored locally on this device
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={14} strokeWidth={skin.iconStroke} />}
              onClick={async () => {
                const bundle = store.exportVaultBundle();
                await nativeBridge.shareOrDownloadFile({
                  filename: `haki-backup-${todayKey}.json`,
                  content: JSON.stringify(bundle, null, 2),
                  mimeType: 'application/json',
                  title: 'HAKI JSON Backup',
                });
                feedback.success();
              }}
            >
              Export
            </Button>
            <button
              type="button"
              aria-label="Dismiss backup reminder"
              onClick={() => {
                try {
                  localStorage.setItem('haki_backup_prompt_dismissed_at', String(Date.now()));
                } catch {}
                setBackupDismissed(true);
              }}
              className="w-11 h-11 flex items-center justify-center rounded-full text-text-3 hover:text-text-1 ui-press"
            >
              <X size={15} strokeWidth={skin.iconStroke} />
            </button>
          </div>
        </Surface>
      )}
    </div>
  );
}
