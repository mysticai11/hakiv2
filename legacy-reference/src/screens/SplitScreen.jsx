import React, { useState, useMemo } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import {
  Plus,
  Trash2,
  Check,
  GripVertical,
  Play,
  Share2,
  Upload,
  BookmarkPlus,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  Pencil,
} from 'lucide-react';
import { store, getLocalDateKey } from '../data/store.js';
import {
  PushHeader,
  Surface,
  SegmentedControl,
  Switch,
  Button,
  Sheet,
  EmptyState,
  useSkin,
} from '../ui/index.js';
import { formatRest } from '../data/formatters.js';
import { useSwipeNavigation } from '../data/gestures.js';
import { SPLIT_PRESETS, WEEKDAY_LABELS } from '../data/templates.js';
import {
  computePlannedWeeklyVolume,
  getBlockWeekInfo,
  getProgramTrainingDaysCount,
} from '../data/program.js';
import { ANALYTICS_MUSCLES } from '../data/analytics.js';
import { EXERCISE_CATALOG } from '../data/exercises.js';
import { nativeBridge } from '../data/native.js';
import { feedback } from '../lib/feedback.js';
import ExercisePickerModal from '../components/ExercisePickerModal.jsx';

const REP_PRESETS = ['5-8', '6-8', '6-10', '8-12', '10-15'];
const REST_PRESETS = [60, 90, 120, 150];

function formatDateFull(dateKey) {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function DraggableExerciseRow({
  ex,
  index = 0,
  onInspectLift,
  onEditPrescription,
  onRemove,
  metaLabel,
}) {
  const { skin } = useSkin();
  const dragControls = useDragControls();
  return (
    <Reorder.Item
      value={ex}
      dragListener={false}
      dragControls={dragControls}
      className="py-2 flex items-center justify-between gap-2 bg-surface-1"
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${ex.name}`}
        onPointerDown={(e) => {
          dragControls.start(e);
        }}
        className="w-12 h-12 -ml-2 rounded-sm flex items-center justify-center text-text-3 touch-none cursor-grab active:cursor-grabbing shrink-0"
      >
        <GripVertical size={16} strokeWidth={skin.iconStroke} />
      </button>

      <div className="min-w-0 flex-1 space-y-0.5">
        {onInspectLift ? (
          <button
            type="button"
            onClick={() => onInspectLift({ key: ex.id || ex.exerciseId || ex.name, name: ex.name })}
            className="w-full min-h-12 -my-1.5 text-left flex items-center gap-2 min-w-0"
          >
            <span className="text-caption font-clock font-semibold text-text-3 w-5 shrink-0">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="text-meta font-semibold text-text-1 leading-snug break-words">
              {ex.name}
            </span>
          </button>
        ) : (
          <div className="w-full min-h-12 -my-1.5 flex items-center gap-2 min-w-0">
            <span className="text-caption font-clock font-semibold text-text-3 w-5 shrink-0">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="text-meta font-semibold text-text-1 leading-snug break-words">
              {ex.name}
            </span>
          </div>
        )}

        <div className="pl-7">
          <button
            type="button"
            onClick={onEditPrescription}
            className="min-h-12 min-w-12 -my-2 px-2.5 rounded-sm inline-flex items-center gap-1.5 font-clock text-caption font-semibold text-text-2 hover:text-text-1 active:bg-surface-2 whitespace-nowrap"
          >
            <span className="px-2 py-0.5 rounded-sm bg-surface-2 text-text-1">
              {metaLabel}
            </span>
            <span className="text-caption font-sans text-text-3">Edit</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        aria-label={`Remove ${ex.name}`}
        onClick={onRemove}
        className="w-12 h-12 -mr-2 rounded-full flex items-center justify-center text-text-3 hover:text-red shrink-0 ui-press"
      >
        <Trash2 size={15} strokeWidth={skin.iconStroke} />
      </button>
    </Reorder.Item>
  );
}

export default function SplitScreen({
  initialTab = null,
  onBack = null,
  onStartRoutine,
  onResumeWorkout = null,
  onInspectLift,
  onOpenAnalytics,
  onSwipeBoundaryRight,
  onEdgeBack,
  onToast,
}) {
  const { skin } = useSkin();
  const activeProgram = store.getActiveProgram();
  const savedProgram = store.getProgram();
  const split = store.activeProfile.split;
  const routines = store.activeProfile.routines || [];
  const customExercises = store.activeProfile.customExercises || [];
  const resolvedTargets = store.getResolvedMuscleTargets();
  const blockInfo = activeProgram ? getBlockWeekInfo(activeProgram.block, getLocalDateKey()) : null;
  const savedSplits = routines.filter((r) => r?.kind === 'split' && r.split?.days);
  const trainingDaysCount = activeProgram
    ? getProgramTrainingDaysCount(activeProgram)
    : WEEKDAY_LABELS.filter((wd) => split?.days?.[wd.day] && !split.days[wd.day].isRest).length;

  const jsToday = new Date().getDay();
  const [tab, setTab] = useState(initialTab === 'routines' ? 'routines' : 'schedule');
  const [selectedDayNum, setSelectedDayNum] = useState(jsToday);
  const [pickerTarget, setPickerTarget] = useState(null); // null | 'day' | 'routine'
  const [editingExIdx, setEditingExIdx] = useState(null);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [volumeExpanded, setVolumeExpanded] = useState(true);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [newRoutineName, setNewRoutineName] = useState('');
  const [showNewRoutineForm, setShowNewRoutineForm] = useState(false);

  const [editingRoutineId, setEditingRoutineId] = useState(null);
  const [routineDraftName, setRoutineDraftName] = useState('');
  const [routineDraftExercises, setRoutineDraftExercises] = useState([]);
  const [editingRoutineExIdx, setEditingRoutineExIdx] = useState(null);

  const selectedDayMeta = WEEKDAY_LABELS.find((w) => w.day === selectedDayNum) || WEEKDAY_LABELS[0];
  const dayCfg = split?.days?.[selectedDayNum] || { name: 'Rest Day', isRest: true, exercises: [] };
  const dayExercises = dayCfg.exercises || [];

  const updateDay = (patch) => {
    store.updateSplitDay(selectedDayNum, {
      name: dayCfg.name,
      isRest: dayCfg.isRest,
      exercises: dayExercises,
      ...patch,
    });
  };

  const updateEx = (idx, patch) => {
    const list = dayExercises.map((ex, i) => (i === idx ? { ...ex, ...patch } : ex));
    updateDay({ exercises: list });
  };

  const openRoutineEditor = (routine) => {
    if (!routine) return;
    setEditingRoutineId(routine.id);
    setRoutineDraftName(routine.name || 'Routine');
    setRoutineDraftExercises(
      (routine.exercises || []).map((ex, idx) => ({
        uid: `${ex.exerciseId || ex.id || 'ex'}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        exerciseId: ex.exerciseId || ex.id,
        name: ex.name,
        primaryMuscle: ex.primaryMuscle || ex.muscle,
        secondaryMuscle: ex.secondaryMuscle,
        equipment: ex.equipment,
        bilateralDumbbell: ex.bilateralDumbbell,
        bodyweight: ex.bodyweight,
        cue: ex.cue,
        supersetGroup: ex.supersetGroup,
        sets: Number(ex.sets) || 3,
        repRange: ex.repRange || ex.reps || '8-12',
        restSeconds: Number(ex.restSeconds || ex.rest) || 90,
      }))
    );
    setEditingRoutineExIdx(null);
  };

  const handleSaveRoutineDraft = () => {
    if (!editingRoutineId) return;
    store.updateRoutine(editingRoutineId, {
      name: routineDraftName.trim() || 'Routine',
      exercises: routineDraftExercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        name: ex.name,
        primaryMuscle: ex.primaryMuscle,
        secondaryMuscle: ex.secondaryMuscle,
        equipment: ex.equipment,
        bilateralDumbbell: ex.bilateralDumbbell,
        bodyweight: ex.bodyweight,
        cue: ex.cue,
        supersetGroup: ex.supersetGroup,
        sets: ex.sets,
        repRange: ex.repRange,
        restSeconds: ex.restSeconds,
      })),
    });
    setEditingRoutineId(null);
    setEditingRoutineExIdx(null);
    onToast?.('Routine updated');
  };

  const plannedWeeklyMuscles = useMemo(() => {
    const counts = computePlannedWeeklyVolume(activeProgram || split, customExercises);
    return ANALYTICS_MUSCLES.map((m) => {
      const planned = counts[m.id] || 0;
      const hasOverride = resolvedTargets[m.id] !== undefined && Number.isFinite(Number(resolvedTargets[m.id]));
      const target = hasOverride
        ? Number(resolvedTargets[m.id])
        : (activeProgram ? (activeProgram.targets?.[m.id] ?? 0) : m.weeklyTarget);
      const inPlan = target > 0;
      return {
        ...m,
        planned,
        target,
        inPlan,
        deficit: inPlan ? Math.max(0, target - planned) : 0,
        pct: inPlan ? Math.min(100, Math.round((planned / target) * 100)) : 0,
      };
    });
  }, [activeProgram, split, customExercises, resolvedTargets]);

  const handleFillGaps = () => {
    const underTarget = plannedWeeklyMuscles
      .filter((m) => m.inPlan && m.deficit >= 2)
      .sort((a, b) => b.deficit - a.deficit);
    if (underTarget.length === 0) {
      onToast?.('All muscle targets are already covered');
      return;
    }

    const activeDays = WEEKDAY_LABELS.filter((wd) => {
      const c = split?.days?.[wd.day];
      return c && !c.isRest;
    });
    if (activeDays.length === 0) {
      onToast?.('Mark at least one training day first');
      return;
    }

    const prevSnapshot = JSON.parse(JSON.stringify(split.days));
    const addedMuscles = [];
    for (const gap of underTarget.slice(0, 3)) {
      const candidate =
        EXERCISE_CATALOG.find(
          (ex) =>
            ex.primaryMuscle === gap.id &&
            !activeDays.some((d) => (split.days[d.day]?.exercises || []).some((e) => e.id === ex.id))
        ) || EXERCISE_CATALOG.find((ex) => ex.primaryMuscle === gap.id);

      if (!candidate) continue;
      const targetDay = [...activeDays].sort(
        (a, b) => (split.days[a.day]?.exercises?.length || 0) - (split.days[b.day]?.exercises?.length || 0)
      )[0];
      const curDay = store.activeProfile.split.days[targetDay.day];
      const nextSets = Math.min(4, Math.max(2, gap.deficit));
      store.updateSplitDay(targetDay.day, {
        ...curDay,
        exercises: [
          ...(curDay.exercises || []),
          {
            id: candidate.id,
            name: candidate.name,
            muscle: candidate.primaryMuscle,
            sets: nextSets,
            reps: candidate.reps || '8-12',
            rest: candidate.rest || 90,
            cue: candidate.cue || '',
          },
        ],
      });
      addedMuscles.push(gap.label || gap.id);
    }

    if (addedMuscles.length > 0) {
      onToast?.(`Added sets: ${addedMuscles.join(', ')}`, () => {
        for (const wd of WEEKDAY_LABELS) {
          if (prevSnapshot[wd.day]) store.updateSplitDay(wd.day, prevSnapshot[wd.day]);
        }
      });
    } else {
      onToast?.('Schedule is balanced');
    }
  };

  const handleShareCode = async (payloadObj, filename) => {
    const json = store.exportRoutineShare(payloadObj, filename.includes('split') ? 'split' : 'routine');
    if (navigator?.clipboard?.writeText && !nativeBridge.isNative) {
      try {
        await navigator.clipboard.writeText(json);
        onToast?.('Copied routine JSON to clipboard');
        return;
      } catch {}
    }
    const res = await nativeBridge.shareOrDownloadFile({
      filename,
      content: json,
      mimeType: 'application/json',
      title: 'HAKI Routine Share',
    });
    if (res.ok) onToast?.('Shared routine');
  };

  const handleImportSubmit = (e) => {
    e.preventDefault();
    try {
      const res = store.importRoutineShare(importText);
      setImportOpen(false);
      setImportText('');
      onToast?.(`Imported ${res.kind}: ${res.name}`);
    } catch (err) {
      onToast?.(err?.message || 'Invalid HAKI routine JSON');
    }
  };

  const modalOpen = Boolean(pickerTarget || editingExIdx !== null || presetsOpen || importOpen || editingRoutineId);
  const swipeHandlers = useSwipeNavigation({
    enabled: !modalOpen,
    onEdgeSwipeRight: onEdgeBack || onBack || onSwipeBoundaryRight,
    onSwipeLeft: () => {
      if (tab === 'schedule') setTab('routines');
    },
    onSwipeRight: () => {
      if (tab === 'routines') setTab('schedule');
      else (onBack || onSwipeBoundaryRight)?.();
    },
  });

  const splitTabs = [
    { id: 'schedule', label: 'Weekly schedule' },
    { id: 'routines', label: `Saved routines (${routines.length})` },
  ];

  return (
    <div {...swipeHandlers} className="flex-1 min-h-0 flex flex-col bg-bg touch-pan-y">
      <PushHeader
        title="Split"
        subtitle={split?.name || 'Weekly schedule'}
        onBack={onBack}
      />

      {/* Fixed Segmented Sub-Tab Strip above scroll viewport */}
      <div className="shrink-0 px-screen py-2.5 bg-bg border-b border-line">
        <SegmentedControl
          options={splitTabs}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="scroll-area flex-1 min-h-0 px-screen pt-4 pb-16 space-y-4">
        {tab === 'schedule' && (
          <>
            {/* Active Split Hero Card */}
            <Surface level={2} padding="md" className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption font-medium text-text-3">
                  {activeProgram ? 'Active program' : 'Active split'}
                </span>
                <span className="text-caption font-clock font-semibold text-text-2">
                  {trainingDaysCount} training {trainingDaysCount === 1 ? 'day' : 'days'}/wk
                </span>
              </div>

              <div>
                <h2 className="font-heading text-h2 font-medium text-text-1 break-words leading-snug">
                  {activeProgram?.name || split?.name || 'Custom Split'}
                </h2>
                {activeProgram && blockInfo && (
                  <p className="text-caption font-tabular text-text-2 mt-1">
                    Week {blockInfo.weekNumber} of {blockInfo.lengthWeeks} · Starts {formatDateFull(activeProgram.block.startDate)}
                    {blockInfo.isDeload ? ' · Deload week' : ''}
                  </p>
                )}
              </div>

              {activeProgram && (
                <div className="pt-2.5 border-t border-line space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-caption font-semibold text-text-2">Block length</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Decrease block weeks"
                        onClick={() => {
                          feedback.select();
                          store.updateProgramBlock({ lengthWeeks: Math.max(1, activeProgram.block.lengthWeeks - 1) });
                        }}
                        className="w-12 h-12 rounded-sm bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                      >
                        -
                      </button>
                      <span className="w-16 text-center font-clock text-meta font-semibold text-text-1">
                        {activeProgram.block.lengthWeeks} wks
                      </span>
                      <button
                        type="button"
                        aria-label="Increase block weeks"
                        onClick={() => {
                          feedback.select();
                          store.updateProgramBlock({ lengthWeeks: Math.min(24, activeProgram.block.lengthWeeks + 1) });
                        }}
                        className="w-12 h-12 rounded-sm bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-caption font-semibold text-text-2 block">Deload week</span>
                      <span className="text-caption text-text-3">
                        {activeProgram.block.deload.enabled
                          ? `Week ${activeProgram.block.deload.week} at ${Math.round(activeProgram.block.deload.setMultiplier * 100)}% sets`
                          : 'Off (default)'}
                      </span>
                    </div>
                    <Switch
                      checked={Boolean(activeProgram.block.deload.enabled)}
                      label="Deload week"
                      onChange={(next) => {
                        store.updateProgramBlock({
                          deload: {
                            ...activeProgram.block.deload,
                            enabled: next,
                          },
                        });
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2 border-t border-line">
                <Button
                  variant="secondary"
                  size="md"
                  className="flex-1"
                  icon={<SlidersHorizontal size={14} strokeWidth={skin.iconStroke} />}
                  onClick={() => setPresetsOpen(true)}
                >
                  Switch split
                </Button>
                <button
                  type="button"
                  aria-label="Share active split"
                  onClick={() => handleShareCode(split, 'haki-split.json')}
                  className="w-12 h-12 rounded-md bg-surface-1 border border-line flex items-center justify-center text-text-2 shrink-0 ui-press"
                >
                  <Share2 size={16} strokeWidth={skin.iconStroke} />
                </button>
              </div>
            </Surface>

            {/* Mon–Sun Day Bar */}
            <Surface level={1} padding="none" className="p-1.5 grid grid-cols-7 gap-1">
              {WEEKDAY_LABELS.map((wd) => {
                const isSelected = selectedDayNum === wd.day;
                const isToday = wd.day === jsToday;
                const cfg = split?.days?.[wd.day];
                const isTrain = cfg && !cfg.isRest;
                return (
                  <button
                    key={wd.day}
                    type="button"
                    onClick={() => {
                      feedback.tap();
                      setSelectedDayNum(wd.day);
                    }}
                    className={`min-h-12 rounded-sm flex flex-col items-center justify-center gap-1 border transition-colors ui-press ${
                      isSelected
                        ? 'bg-primary border-primary text-primary-ink'
                        : isToday
                          ? 'bg-surface-2 border-ember text-text-1'
                          : 'border-transparent text-text-2 hover:bg-surface-2/60'
                    }`}
                  >
                    <span className="text-caption font-semibold">{wd.short}</span>
                    <span
                      className={`w-3 h-0.5 rounded-full ${
                        isTrain
                          ? isSelected
                            ? 'bg-primary-ink'
                            : isToday
                              ? 'bg-ember'
                              : 'bg-text-2'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </Surface>

            {/* Daily Workout Editor */}
            <Surface level={1} padding="md" className="space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-caption font-medium text-text-3">
                    {selectedDayMeta.full}{selectedDayNum === jsToday ? ' · Today' : ''}
                  </span>
                  <span className="text-caption font-clock text-text-2">
                    {dayCfg.isRest ? 'Recovery' : `${dayExercises.length} ${dayExercises.length === 1 ? 'lift' : 'lifts'}`}
                  </span>
                </div>

                {dayCfg.isRest ? (
                  <h3 className="font-heading text-h2 font-medium text-text-1">Rest day</h3>
                ) : (
                  <div className="flex items-center gap-2 border-b border-line pb-2 focus-within:border-line-strong transition-colors">
                    <input
                      type="text"
                      aria-label="Session Name"
                      value={dayCfg.name}
                      onChange={(e) => updateDay({ name: e.target.value })}
                      placeholder="Session name..."
                      className="flex-1 min-w-0 min-h-12 bg-transparent font-heading text-h2 font-medium text-text-1 focus:outline-none"
                    />
                    <Pencil size={14} strokeWidth={skin.iconStroke} className="text-text-3 shrink-0" />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={selectedDayNum === jsToday && Boolean(store.activeSession)}
                    onClick={() => updateDay({
                      isRest: !dayCfg.isRest,
                      name: dayCfg.isRest ? (dayCfg.name === 'Rest Day' ? 'Training Day' : dayCfg.name) : 'Rest Day',
                    })}
                  >
                    {dayCfg.isRest ? 'Make training day' : 'Set rest day'}
                  </Button>
                  {selectedDayNum === jsToday && store.activeSession && onResumeWorkout ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="flex-1 min-w-0"
                      icon={<Play size={13} fill="currentColor" strokeWidth={skin.iconStroke} />}
                      onClick={onResumeWorkout}
                    >
                      Resume {store.activeSession.name || 'Session'}
                    </Button>
                  ) : !dayCfg.isRest && onStartRoutine ? (
                    <Button
                      variant="primary"
                      size="md"
                      className="flex-1"
                      icon={<Play size={13} fill="currentColor" strokeWidth={skin.iconStroke} />}
                      onClick={() => onStartRoutine(dayCfg)}
                    >
                      Start session
                    </Button>
                  ) : null}
                </div>
              </div>

              {!dayCfg.isRest && (
                <>
                  {dayExercises.length === 0 ? (
                    <p className="py-5 text-meta text-text-2 text-center border-t border-line">
                      No exercises assigned to {selectedDayMeta.full}.
                    </p>
                  ) : (
                    <Reorder.Group
                      axis="y"
                      values={dayExercises}
                      onReorder={(nextOrder) => updateDay({ exercises: nextOrder })}
                      className="divide-y divide-line border-t border-line"
                    >
                      {dayExercises.map((ex, idx) => (
                        <DraggableExerciseRow
                          key={ex.uid || ex.id || idx}
                          ex={ex}
                          index={idx}
                          onInspectLift={onInspectLift}
                          metaLabel={`${ex.sets || 3}×${ex.reps || '8-12'} · ${formatRest(ex.rest || 90)}`}
                          onEditPrescription={() => setEditingExIdx(idx)}
                          onRemove={() => {
                            const list = [...dayExercises];
                            list.splice(idx, 1);
                            updateDay({ exercises: list });
                          }}
                        />
                      ))}
                    </Reorder.Group>
                  )}

                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
                    onClick={() => setPickerTarget('day')}
                  >
                    Add lift
                  </Button>
                </>
              )}
            </Surface>

            {/* Collapsible Weekly Planned Volume Strip */}
            {(() => {
              const totalPlannedSets = plannedWeeklyMuscles.reduce((sum, m) => sum + m.planned, 0);
              const deficitCount = plannedWeeklyMuscles.filter((m) => m.deficit > 0).length;
              return (
                <Surface level={1} padding="md" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setVolumeExpanded((v) => !v)}
                      className="min-h-12 flex-1 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="min-w-0">
                        <h2 className="text-body font-semibold text-text-1">Planned weekly volume</h2>
                        <p className="text-caption text-text-2 font-tabular mt-0.5">
                          {totalPlannedSets} sets planned{deficitCount > 0 ? ` · ${deficitCount} under target` : ' · Targets met'}
                        </p>
                      </div>
                      <ChevronDown
                        size={18}
                        strokeWidth={skin.iconStroke}
                        className={`text-text-2 shrink-0 transition-transform duration-base ${volumeExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Plus size={14} strokeWidth={skin.iconStroke} />}
                      onClick={handleFillGaps}
                    >
                      Add missing
                    </Button>
                  </div>

                  {volumeExpanded && (
                    <div className="space-y-3 pt-2 border-t border-line">
                      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                        {plannedWeeklyMuscles.map((m) => (
                          <div key={m.id} className="space-y-1">
                            <div className="flex items-center justify-between text-caption">
                              <span className="font-medium text-text-2">{m.label}</span>
                              <span className="font-clock font-semibold text-text-1">
                                {m.inPlan
                                  ? `${m.planned}/${m.target}`
                                  : m.planned > 0
                                    ? `${m.planned} · Bonus`
                                    : 'Off plan'}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  !m.inPlan
                                    ? 'bg-surface-3'
                                    : m.planned >= m.target
                                      ? 'bg-primary'
                                      : 'bg-text-3'
                                }`}
                                style={{ width: `${m.inPlan ? m.pct : 0}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                      {onOpenAnalytics && (
                        <Button
                          variant="secondary"
                          size="md"
                          fullWidth
                          onClick={onOpenAnalytics}
                        >
                          <span>Compare completed volume</span>
                          <ChevronRight size={14} strokeWidth={skin.iconStroke} />
                        </Button>
                      )}
                    </div>
                  )}
                </Surface>
              );
            })()}
          </>
        )}

        {tab === 'routines' && (
          <>
            <div className="flex gap-2">
              <Button
                variant="primary"
                size="md"
                className="flex-1"
                icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
                onClick={() => setShowNewRoutineForm((v) => !v)}
              >
                Create routine
              </Button>
              <Button
                variant="secondary"
                size="md"
                icon={<Upload size={15} strokeWidth={skin.iconStroke} />}
                onClick={() => setImportOpen(true)}
              >
                Import
              </Button>
            </div>

            {showNewRoutineForm && (
              <Surface level={1} padding="sm">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRoutineName.trim()) return;
                    const created = store.saveAsRoutine({ name: newRoutineName.trim(), exercises: [] });
                    setNewRoutineName('');
                    setShowNewRoutineForm(false);
                    if (created) openRoutineEditor(created);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newRoutineName}
                    onChange={(e) => setNewRoutineName(e.target.value)}
                    placeholder="Routine name (e.g. Heavy Push)..."
                    className="flex-1 h-12 px-3.5 rounded-md bg-surface-2 text-meta text-text-1 placeholder:text-text-3"
                  />
                  <Button type="submit" variant="primary" size="md">
                    Create
                  </Button>
                </form>
              </Surface>
            )}

            {routines.length === 0 ? (
              <Surface level={1} padding="md">
                <EmptyState
                  icon={BookmarkPlus}
                  title="No saved routines yet"
                  body="Save any completed workout or create a custom template to launch anytime."
                />
              </Surface>
            ) : (
              <div className="space-y-3">
                {routines.map((r) => {
                  const isSplitArchive = r.kind === 'split' && r.split?.days;
                  const splitDaysCount = isSplitArchive
                    ? WEEKDAY_LABELS.filter((wd) => r.split.days[wd.day] && !r.split.days[wd.day].isRest).length
                    : 0;
                  return (
                    <Surface key={r.id} level={1} padding="md" className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-body font-semibold text-text-1 break-words">{r.name}</span>
                            {isSplitArchive && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-2 border border-line text-text-2 text-caption font-medium">
                                Saved split
                              </span>
                            )}
                          </div>
                          <div className="text-meta text-text-2 mt-0.5 leading-snug">
                            {isSplitArchive
                              ? `${splitDaysCount} training days/wk · Previous weekly split`
                              : (r.exercises?.length || 0) === 0
                                ? 'Empty template — tap Edit to add exercises'
                                : `${r.exercises.length} exercises · ${r.exercises.map((e) => e.name).slice(0, 4).join(', ')}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {!isSplitArchive && (
                            <button
                              type="button"
                              aria-label={`Edit ${r.name}`}
                              onClick={() => {
                                openRoutineEditor(r);
                              }}
                              className="w-12 h-12 rounded-full flex items-center justify-center text-text-2 hover:text-text-1 ui-press"
                            >
                              <Pencil size={15} strokeWidth={skin.iconStroke} />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={isSplitArchive ? 'Share split' : 'Share routine'}
                            onClick={() => handleShareCode(isSplitArchive ? r.split : r, `haki-${isSplitArchive ? 'split' : 'routine'}-${r.name.toLowerCase().replace(/\s+/g, '-')}.json`)}
                            className="w-12 h-12 rounded-full flex items-center justify-center text-text-2 hover:text-text-1 ui-press"
                          >
                            <Share2 size={15} strokeWidth={skin.iconStroke} />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete routine"
                            onClick={() => {
                              store.deleteRoutine(r.id);
                              onToast?.('Routine removed');
                            }}
                            className="w-12 h-12 rounded-full flex items-center justify-center text-text-3 hover:text-red ui-press"
                          >
                            <Trash2 size={15} strokeWidth={skin.iconStroke} />
                          </button>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {isSplitArchive ? (
                          <Button
                            variant="primary"
                            size="md"
                            fullWidth
                            icon={<Check size={15} strokeWidth={2.4} />}
                            onClick={() => {
                              store.switchToSavedSplit(r.id);
                              setTab('schedule');
                              onToast?.(`Switched back to ${r.name}`);
                            }}
                          >
                            Activate split
                          </Button>
                        ) : (
                          <>
                            <Button
                              variant="secondary"
                              size="md"
                              onClick={() => {
                                openRoutineEditor(r);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="primary"
                              size="md"
                              className="flex-1"
                              icon={<Play size={15} fill="currentColor" strokeWidth={skin.iconStroke} />}
                              onClick={() => onStartRoutine?.(r)}
                            >
                              Start routine
                            </Button>
                          </>
                        )}
                      </div>
                    </Surface>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Split Preset Switcher Sheet */}
      <Sheet isOpen={presetsOpen} onClose={() => setPresetsOpen(false)} title="Split & program">
        <div className="space-y-3">
          {savedProgram && (
            <button
              type="button"
              onClick={() => {
                store.switchToProgram();
                setPresetsOpen(false);
                feedback.select();
                onToast?.(`Active program: ${savedProgram.name}`);
              }}
              className={`w-full p-4 rounded-card border text-left transition-colors flex items-center justify-between gap-3 ui-press ${
                activeProgram ? 'bg-surface-2 border-ember-border' : 'bg-surface-2 border-transparent'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-body font-semibold text-text-1 break-words">{savedProgram.name}</span>
                  <span className="px-2 py-0.5 rounded-full bg-surface-3 text-text-1 text-caption font-medium">
                    Program
                  </span>
                </div>
                <div className="text-caption text-text-2 mt-0.5 leading-snug">
                  Mon / Wed / Fri · {savedProgram.block.lengthWeeks}-week block
                </div>
              </div>
              {activeProgram && (
                <span className="w-6 h-6 rounded-full bg-ember text-primary-ink flex items-center justify-center shrink-0">
                  <Check size={13} strokeWidth={2.4} />
                </span>
              )}
            </button>
          )}

          {savedSplits.map((rtn) => {
            const active = !activeProgram && split?.name === rtn.split?.name;
            const daysCnt = WEEKDAY_LABELS.filter((wd) => rtn.split.days[wd.day] && !rtn.split.days[wd.day].isRest).length;
            return (
              <button
                key={rtn.id}
                type="button"
                onClick={() => {
                  store.switchToSavedSplit(rtn.id);
                  setPresetsOpen(false);
                  feedback.select();
                  onToast?.(`Switched back to ${rtn.name}`);
                }}
                className={`w-full p-4 rounded-card border text-left transition-colors flex items-center justify-between gap-3 ui-press ${
                  active ? 'bg-surface-2 border-ember-border' : 'bg-surface-2 border-transparent'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-body font-semibold text-text-1 break-words">{rtn.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-surface-3 text-text-2 text-caption font-medium">
                      Saved
                    </span>
                  </div>
                  <div className="text-caption text-text-2 mt-0.5 leading-snug">
                    {daysCnt} training days/wk · Preserved previous split
                  </div>
                </div>
                {active && (
                  <span className="w-6 h-6 rounded-full bg-ember text-primary-ink flex items-center justify-center shrink-0">
                    <Check size={13} strokeWidth={2.4} />
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-1 text-caption font-medium text-text-3 px-1">Preset templates</div>

          {SPLIT_PRESETS.map((preset) => {
            const active = !activeProgram && split?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  store.applySplitPreset(preset.id);
                  setPresetsOpen(false);
                  feedback.select();
                  onToast?.(`Applied ${preset.name}`);
                }}
                className={`w-full p-4 rounded-card border text-left transition-colors flex items-center justify-between gap-3 ui-press ${
                  active ? 'bg-surface-2 border-ember-border' : 'bg-surface-2 border-transparent'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-body font-semibold text-text-1 break-words">{preset.name}</div>
                  <div className="text-caption text-text-2 mt-0.5 leading-snug">{preset.description}</div>
                </div>
                {active && (
                  <span className="w-6 h-6 rounded-full bg-ember text-primary-ink flex items-center justify-center shrink-0">
                    <Check size={13} strokeWidth={2.4} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </Sheet>

      {/* Exercise Prescription Sheet */}
      <Sheet
        isOpen={editingExIdx !== null && Boolean(dayExercises[editingExIdx])}
        onClose={() => setEditingExIdx(null)}
        title={editingExIdx !== null ? dayExercises[editingExIdx]?.name : 'Edit prescription'}
      >
        {editingExIdx !== null && dayExercises[editingExIdx] && (() => {
          const ex = dayExercises[editingExIdx];
          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-meta font-semibold text-text-1">Target sets</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateEx(editingExIdx, { sets: Math.max(1, (ex.sets || 3) - 1) })}
                    className="w-12 h-12 rounded-md bg-surface-2 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-clock text-body font-semibold text-text-1">
                    {ex.sets || 3}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateEx(editingExIdx, { sets: Math.min(10, (ex.sets || 3) + 1) })}
                    className="w-12 h-12 rounded-md bg-surface-2 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-caption font-medium text-text-2 block">Rep range</span>
                <div className="grid grid-cols-5 gap-1.5">
                  {REP_PRESETS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateEx(editingExIdx, { reps: r })}
                      className={`h-12 rounded-md font-clock text-caption font-semibold transition-colors ${
                        (ex.reps || '8-12') === r
                          ? 'bg-primary text-primary-ink'
                          : 'bg-surface-2 text-text-2'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-caption font-medium text-text-2 block">Rest timer</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {REST_PRESETS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => updateEx(editingExIdx, { rest: sec })}
                      className={`h-12 rounded-md font-clock text-caption font-semibold transition-colors ${
                        (ex.rest || 90) === sec
                          ? 'bg-primary text-primary-ink'
                          : 'bg-surface-2 text-text-2'
                      }`}
                    >
                      {formatRest(sec)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}
      </Sheet>

      <Sheet isOpen={importOpen} onClose={() => setImportOpen(false)} title="Import routine / split">
        <form onSubmit={handleImportSubmit} className="space-y-3">
          <p className="text-meta text-text-2">
            Paste JSON shared via Share Split or Share Routine. Your existing workout history stays untouched.
          </p>
          <textarea
            rows={6}
            required
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder='{"hakiShare":"routine_v1", ...}'
            className="w-full p-3 rounded-md bg-surface-2 font-clock text-caption text-text-1 placeholder:text-text-3"
          />
          <Button type="submit" variant="primary" size="lg" fullWidth>
            Import now
          </Button>
        </form>
      </Sheet>

      <Sheet
        isOpen={Boolean(editingRoutineId)}
        onClose={() => {
          setEditingRoutineId(null);
          setEditingRoutineExIdx(null);
        }}
        title="Edit saved routine"
        footer={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="lg"
              icon={<Plus size={15} strokeWidth={skin.iconStroke} />}
              onClick={() => setPickerTarget('routine')}
            >
              Add lift
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              icon={<Check size={16} strokeWidth={2.4} />}
              onClick={handleSaveRoutineDraft}
            >
              Save routine
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-caption font-medium text-text-2 mb-1">Routine name</label>
            <input
              type="text"
              value={routineDraftName}
              onChange={(e) => setRoutineDraftName(e.target.value)}
              placeholder="Routine name..."
              className="w-full h-12 px-3.5 rounded-md bg-surface-2 text-meta font-semibold text-text-1"
            />
          </div>

          {routineDraftExercises.length === 0 ? (
            <Surface level={2} padding="md" className="text-center space-y-1">
              <p className="text-meta font-semibold text-text-1">No exercises in this routine</p>
              <p className="text-caption text-text-2">Tap Add lift below to build your template.</p>
            </Surface>
          ) : (
            <Surface level={1} padding="none" className="overflow-hidden">
              <Reorder.Group
                axis="y"
                values={routineDraftExercises}
                onReorder={setRoutineDraftExercises}
                className="divide-y divide-line"
              >
                {routineDraftExercises.map((ex, idx) => (
                  <DraggableExerciseRow
                    key={ex.uid}
                    ex={ex}
                    index={idx}
                    onInspectLift={onInspectLift}
                    metaLabel={`${ex.sets}×${ex.repRange} · ${formatRest(ex.restSeconds || 90)}`}
                    onEditPrescription={() => setEditingRoutineExIdx(editingRoutineExIdx === idx ? null : idx)}
                    onRemove={() => {
                      setRoutineDraftExercises((prev) => prev.filter((_, i) => i !== idx));
                      if (editingRoutineExIdx === idx) setEditingRoutineExIdx(null);
                    }}
                  />
                ))}
              </Reorder.Group>
            </Surface>
          )}

          {editingRoutineExIdx !== null && routineDraftExercises[editingRoutineExIdx] && (() => {
            const rex = routineDraftExercises[editingRoutineExIdx];
            const patchRoutineEx = (patch) => {
              setRoutineDraftExercises((prev) =>
                prev.map((item, i) => (i === editingRoutineExIdx ? { ...item, ...patch } : item))
              );
            };
            return (
              <Surface level={2} padding="md" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-meta font-semibold text-text-1 break-words">{rex.name}</span>
                  <button
                    type="button"
                    onClick={() => setEditingRoutineExIdx(null)}
                    className="min-h-12 px-3 text-caption font-semibold text-text-2"
                  >
                    Done
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-caption text-text-2">Sets</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => patchRoutineEx({ sets: Math.max(1, rex.sets - 1) })}
                      className="w-12 h-12 rounded-md bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-clock text-body font-semibold text-text-1">
                      {rex.sets}
                    </span>
                    <button
                      type="button"
                      onClick={() => patchRoutineEx({ sets: Math.min(10, rex.sets + 1) })}
                      className="w-12 h-12 rounded-md bg-surface-1 border border-line font-clock text-body font-semibold text-text-1 ui-press"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-1">
                  {REP_PRESETS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => patchRoutineEx({ repRange: r })}
                      className={`h-12 rounded-sm font-clock text-caption font-semibold ${
                        rex.repRange === r ? 'bg-primary text-primary-ink' : 'bg-surface-1 text-text-2'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {REST_PRESETS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => patchRoutineEx({ restSeconds: sec })}
                      className={`h-12 rounded-sm font-clock text-caption font-semibold ${
                        rex.restSeconds === sec ? 'bg-primary text-primary-ink' : 'bg-surface-1 text-text-2'
                      }`}
                    >
                      {formatRest(sec)}
                    </button>
                  ))}
                </div>
              </Surface>
            );
          })()}
        </div>
      </Sheet>

      <ExercisePickerModal
        isOpen={Boolean(pickerTarget)}
        onClose={() => setPickerTarget(null)}
        onSelect={(picked) => {
          if (pickerTarget === 'routine') {
            setRoutineDraftExercises((prev) => [
              ...prev,
              {
                uid: `${picked.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                exerciseId: picked.id,
                name: picked.name,
                sets: picked.sets || 3,
                repRange: picked.reps || '8-12',
                restSeconds: picked.rest || 90,
              },
            ]);
          } else {
            updateDay({
              isRest: false,
              exercises: [
                ...dayExercises,
                {
                  id: picked.id,
                  name: picked.name,
                  muscle: picked.primaryMuscle,
                  sets: picked.sets || 3,
                  reps: picked.reps || '8-12',
                  rest: picked.rest || 90,
                  cue: picked.cue || '',
                },
              ],
            });
          }
          onToast?.(`Added ${picked.name}`);
        }}
      />
    </div>
  );
}
