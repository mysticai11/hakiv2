import React, { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense, memo } from 'react';
import {
  ArrowLeft,
  Check,
  Plus,
  Play,
  Dumbbell,
} from 'lucide-react';
import { store, getLocalDateKey, uid } from '../data/store.js';
import { WEEKDAY_LABELS } from '../data/templates.js';
import { restTimer } from '../data/restTimer.js';
import { feedback, isReducedMotionPreferred } from '../lib/feedback.js';
import {
  suggestNextProgression,
  parseRepRange,
  getSetTonnageKg,
} from '../data/analytics.js';
import { getExerciseById } from '../data/exercises.js';
import {
  formatElapsedClock,
  formatRest,
  formatWeightNumber,
  formatTonnageDisplay,
  isExerciseBodyweight,
} from '../data/formatters.js';
import {
  Surface,
  ListRow,
  SectionHeader,
  Button,
  EmptyState,
  useSkin,
} from '../ui/index.js';
import ExerciseCard from '../components/workout/ExerciseCard.jsx';
import ActiveThumbDeck from '../components/workout/ActiveThumbDeck.jsx';
import ExerciseActionsSheet from '../components/workout/ExerciseActionsSheet.jsx';
import FinishWorkoutSheet from '../components/workout/FinishWorkoutSheet.jsx';
import SessionQueueSheet from '../components/workout/SessionQueueSheet.jsx';
import ExercisePickerModal from '../components/ExercisePickerModal.jsx';
import SetOptionsSheet from '../components/SetOptionsSheet.jsx';

const PlateCalculatorSheet = lazy(() => import('../components/PlateCalculatorSheet.jsx'));

const REST_CHOICES = [60, 75, 90, 120, 150, 180];
const EMPTY_ARR = [];

/**
 * Isolated 1-second workout elapsed clock so WorkoutScreen & set rows
 * never re-render when the timer ticks. Tap clock to Pause/Resume.
 */
const ElapsedClock = memo(function ElapsedClock({
  sessionId,
  isPaused,
  pausedAtMs,
  onTogglePause,
}) {
  const [sec, setSec] = useState(() => store.getActiveElapsedSeconds());

  useEffect(() => {
    const tick = () => setSec(store.getActiveElapsedSeconds());
    tick();
    if (isPaused) return undefined;
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sessionId, isPaused, pausedAtMs]);

  return (
    <button
      type="button"
      onClick={onTogglePause}
      aria-label={isPaused ? 'Resume workout clock' : 'Pause workout clock'}
      className="inline-flex items-center gap-1.5 text-left ui-press shrink-0"
    >
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 ${isPaused ? 'bg-amber' : 'bg-green'}`}
        aria-hidden="true"
      />
      <span
        className={`font-clock text-caption font-semibold tracking-tight ${
          isPaused ? 'text-amber' : 'text-text-2'
        }`}
      >
        {formatElapsedClock(sec)}
      </span>
    </button>
  );
});

function formatLoadSummary(weightKg, reps, isBW, unit) {
  const wDisp = formatWeightNumber(weightKg, unit);
  const r = Number(reps) || 0;
  if (isBW) {
    return Number(weightKg) > 0 ? `BW +${wDisp} ${unit} × ${r}` : `BW × ${r}`;
  }
  return Number(weightKg) > 0 ? `${wDisp} ${unit} × ${r}` : `${r} reps`;
}

function resolveIncrementConfig(profile, unit) {
  const isLb = unit === 'lb';
  const configured = Number(isLb ? profile?.weightIncrementLb : profile?.weightIncrementKg)
    || Number(profile?.weightIncrement);
  const displayStep = configured > 0 ? configured : (isLb ? 5 : 2.5);
  const stepKg = isLb ? displayStep / 2.20462 : displayStep;
  return { displayStep, stepKg };
}

export default function WorkoutScreen({
  restCompleteBanner: externalRestCompleteBanner = false,
  onDismissRestBanner,
  openFinishSignal = 0,
  onConsumeFinishSignal,
  onInspectLift,
  onLeaveWorkout,
  onSaved,
  onDiscarded,
  onToast,
}) {
  if (import.meta.env.MODE === 'perf' && typeof window !== 'undefined') {
    const s = (window.__HAKI_PERF__ = window.__HAKI_PERF__ || {
      appRenders: 0,
      workoutRenders: 0,
      appBodyRenders: 0,
      workoutBodyRenders: 0,
    });
    s.workoutBodyRenders = (s.workoutBodyRenders || 0) + 1;
  }

  const { skin } = useSkin();
  const profile = store.activeProfile;
  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const isLb = unit === 'lb';
  const session = store.activeSession;
  const customExercises = profile.customExercises || EMPTY_ARR;

  // Controlled live keypad draft so edits display immediately and never lose numbers.
  const [keypadDraft, setKeypadDraft] = useState(null);
  const keypadDraftRef = useRef(null);
  const [selectedSet, setSelectedSet] = useState(null); // null | { exIdx, setIdx }
  const [collapsedMap, setCollapsedMap] = useState({});
  const [undoBanner, setUndoBanner] = useState(null);
  const [plateCalcWeightKg, setPlateCalcWeightKg] = useState(null);

  const [pickerState, setPickerState] = useState({ open: false, mode: 'add', exIndex: null, swapId: null });
  const [setOptionsMeta, setSetOptionsMeta] = useState(null);
  const [actionsExIdx, setActionsExIdx] = useState(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [dragReorder, setDragReorder] = useState(null); // null | { activeIdx, offsetY }

  const [showFinishSheet, setShowFinishSheet] = useState(false);
  const [finishDate, setFinishDate] = useState(getLocalDateKey());
  const [finishMinutes, setFinishMinutes] = useState('45');
  const [finishNotes, setFinishNotes] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const completeLockRef = useRef({ key: '', ts: 0 });
  const undoTimerRef = useRef(null);
  const advanceTimerRef = useRef(null);
  const mainScrollRef = useRef(null);
  const lastDragEndAtRef = useRef(0);
  const dragCleanupRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    timer: 0,
    activeIdx: -1,
    startX: 0,
    startY: 0,
    lastClientY: 0,
  });
  const reduceMotion = isReducedMotionPreferred();

  const updateDraft = useCallback((nextOrUpdater) => {
    setKeypadDraft((prev) => {
      const resolved = typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater;
      keypadDraftRef.current = resolved;
      return resolved;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      dragCleanupRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (!openFinishSignal || !store.activeSession) return;
    if (keypadDraftRef.current) {
      const d = keypadDraftRef.current;
      const n = parseFloat(d.weightStr);
      const wKg = Number.isFinite(n) && n >= 0 ? (isLb ? Math.round((n / 2.20462) * 100) / 100 : n) : 0;
      const r = Math.max(0, parseInt(d.repsStr, 10) || 0);
      store.updateActiveSession((sess) => {
        const st = sess.exercises[d.exIdx]?.sets?.[d.setIdx];
        if (st) {
          st.weightKg = wKg;
          st.reps = r;
        }
      });
      updateDraft(null);
    }
    const s = store.activeSession;
    setFinishDate(s.dateKey || getLocalDateKey());
    const mins = Math.max(1, Math.min(600, Math.round(store.getActiveElapsedSeconds() / 60) || 1));
    setFinishMinutes(String(mins));
    setFinishNotes(s.notes || '');
    setConfirmDiscard(false);
    setShowFinishSheet(true);
    onConsumeFinishSignal?.();
  }, [openFinishSignal, onConsumeFinishSignal, isLb, updateDraft]);

  // Keep the edited row visible without animated scroll fighting keypad input
  const targetExForScroll = keypadDraft?.exIdx ?? null;
  const targetSetForScroll = keypadDraft?.setIdx ?? null;
  useEffect(() => {
    if (targetExForScroll === null || targetSetForScroll === null) return undefined;
    const raf = requestAnimationFrame(() => {
      const rowEl = document.getElementById(`set-row-${targetExForScroll}-${targetSetForScroll}`);
      rowEl?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(raf);
  }, [targetExForScroll, targetSetForScroll]);

  const showSetUndo = (label, undoFn) => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoBanner({ label, undoFn });
    undoTimerRef.current = setTimeout(() => setUndoBanner(null), 4000);
  };

  const hintExercisesSig = (session?.exercises || [])
    .map((e) => `${e.exerciseId || e.id}|${e.repsTarget || ''}|${e.increment ?? ''}`)
    .join(',');
  const hintIncrement = resolveIncrementConfig(profile, unit);
  const progressionHintMap = useMemo(() => {
    const map = new Map();
    const todayKey = session?.dateKey || getLocalDateKey();
    (session?.exercises || []).forEach((ex, idx) => {
      const incDisp = !isLb && ex.increment != null && Number.isFinite(Number(ex.increment))
        ? Number(ex.increment)
        : hintIncrement.displayStep;
      const stepKg = isLb ? incDisp / 2.20462 : incDisp;
      const { repMin, repMax } = parseRepRange(ex.repsTarget || '8-12');
      map.set(idx, suggestNextProgression({
        exerciseId: ex.exerciseId || ex.id,
        workouts: profile.workouts || [],
        customExercises,
        todayKey,
        repMin,
        repMax,
        incrementKg: stepKg,
        unit,
      }));
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintExercisesSig, profile.workouts, unit, hintIncrement.displayStep, session?.dateKey]);

  const cardActionsRef = useRef({ completeSetAndAdvance: null, deleteSetWithUndo: null, addWorkingSet: null });

  const draftToKg = useCallback((str) => {
    const n = parseFloat(str);
    if (!Number.isFinite(n) || n < 0) return 0;
    return isLb ? Math.round((n / 2.20462) * 100) / 100 : n;
  }, [isLb]);

  const commitDraftToStore = useCallback((d) => {
    if (!d) return;
    const wKg = draftToKg(d.weightStr);
    const r = Math.max(0, parseInt(d.repsStr, 10) || 0);
    const curSet = store.activeSession?.exercises?.[d.exIdx]?.sets?.[d.setIdx];
    if (!curSet) return;
    if ((Number(curSet.weightKg) || 0) !== wKg || (Number(curSet.reps) || 0) !== r) {
      store.updateActiveSet(d.exIdx, d.setIdx, (st) => {
        st.weightKg = wKg;
        st.reps = r;
      });
    }
  }, [draftToKg]);

  const commitAndCloseKeypad = useCallback(() => {
    if (keypadDraftRef.current) {
      commitDraftToStore(keypadDraftRef.current);
      updateDraft(null);
    }
  }, [commitDraftToStore, updateDraft]);

  const handleSelectSet = useCallback((exIdx, setIdx) => {
    commitAndCloseKeypad();
    setSelectedSet({ exIdx, setIdx });
    store.updateActiveSession((s) => {
      if (s.activeExerciseIndex !== exIdx) s.activeExerciseIndex = exIdx;
    });
  }, [commitAndCloseKeypad]);

  const openKeypadCell = useCallback((exIdx, setIdx, field) => {
    feedback.select();
    const curDraft = keypadDraftRef.current;
    if (curDraft && (curDraft.exIdx !== exIdx || curDraft.setIdx !== setIdx)) {
      commitDraftToStore(curDraft);
    }
    if (curDraft && curDraft.exIdx === exIdx && curDraft.setIdx === setIdx) {
      updateDraft((prev) => (
        prev
          ? {
              ...prev,
              field,
              freshWeight: field === 'weight' ? true : prev.freshWeight,
              freshReps: field === 'reps' ? true : prev.freshReps,
            }
          : prev
      ));
      return;
    }
    const ex = store.activeSession?.exercises?.[exIdx];
    const st = ex?.sets?.[setIdx];
    if (!ex || !st) return;
    const custom = store.activeProfile.customExercises || [];
    const cat = getExerciseById(ex.exerciseId || ex.id, custom);
    const isBW = isExerciseBodyweight(ex, cat);
    const w = Number(st.weightKg) || 0;
    const r = Number(st.reps) || 0;
    updateDraft({
      exIdx,
      setIdx,
      field,
      weightStr: w > 0 ? String(formatWeightNumber(w, unit)) : (isBW ? '0' : ''),
      repsStr: r > 0 ? String(r) : '',
      freshWeight: true,
      freshReps: true,
    });
  }, [commitDraftToStore, unit, updateDraft]);

  const handleCardCompleteSet = useCallback(
    (eI, sI, force) => cardActionsRef.current.completeSetAndAdvance?.(eI, sI, null, null, force),
    []
  );
  const handleCardDeleteSet = useCallback(
    (eI, sI) => cardActionsRef.current.deleteSetWithUndo?.(eI, sI),
    []
  );
  const handleCardAddSet = useCallback(
    (eI) => cardActionsRef.current.addWorkingSet?.(eI),
    []
  );
  const handleCardStepWeight = useCallback((exIdx, setIdx, deltaKg) => {
    feedback.detent();
    store.updateActiveSet(exIdx, setIdx, (st) => {
      const cur = Number(st.weightKg) || 0;
      const next = Math.max(0, cur + deltaKg);
      st.weightKg = isLb
        ? Math.round(next * 2.20462 * 4) / 4 / 2.20462
        : Math.round(next * 100) / 100;
    });
  }, [isLb]);
  const handleCardStepReps = useCallback((exIdx, setIdx, delta) => {
    feedback.detent();
    store.updateActiveSet(exIdx, setIdx, (st) => {
      st.reps = Math.max(0, Math.round((Number(st.reps) || 0) + delta));
    });
  }, []);
  const handleCardCycleRir = useCallback((exIdx, setIdx) => {
    feedback.select();
    store.updateActiveSet(exIdx, setIdx, (st) => {
      if (st.setType === 'warmup') return;
      const curSelected = Boolean(st.effortSelected);
      const curVal = Number(st.rir) >= 3 ? 3 : Number(st.rir);
      if (!curSelected) {
        st.effortSelected = true;
        st.rir = 2;
      } else if (curVal === 2) {
        st.rir = 1;
      } else if (curVal === 1) {
        st.rir = 0;
      } else if (curVal === 0) {
        st.rir = 3;
      } else {
        st.effortSelected = false;
      }
    });
  }, []);

  const cycleExerciseRest = useCallback((exIdx) => {
    feedback.tap();
    commitAndCloseKeypad();
    const cur = store.activeSession?.exercises?.[exIdx]?.restSeconds || store.activeProfile.defaultRestSeconds || 90;
    const idx = REST_CHOICES.indexOf(cur);
    const next = REST_CHOICES[(idx >= 0 ? idx + 1 : 0) % REST_CHOICES.length];
    store.updateActiveExercise(exIdx, (ex) => {
      ex.restSeconds = next;
    });
    onToast?.(`Rest timer set to ${formatRest(next)}`);
  }, [commitAndCloseKeypad, onToast]);

  const handleToggleCollapse = useCallback((exIdx, collapsed) => {
    if (Date.now() - lastDragEndAtRef.current < 280) return;
    feedback.tap();
    const collapseKey = store.activeSession?.exercises?.[exIdx]?.id || exIdx;
    setCollapsedMap((prev) => ({ ...prev, [collapseKey]: collapsed }));
  }, []);

  const handleOpenActions = useCallback((exIdx) => {
    commitAndCloseKeypad();
    setActionsExIdx(exIdx);
  }, [commitAndCloseKeypad]);

  const handleOpenSetOptions = useCallback((exIdx, setIdx) => {
    commitAndCloseKeypad();
    setSetOptionsMeta({ exIdx, setIdx });
  }, [commitAndCloseKeypad]);

  const handleApplyHint = useCallback((exIdx, setIdx, hint) => {
    if (!hint) return;
    feedback.detent();
    store.updateActiveSet(exIdx, setIdx, (st) => {
      st.weightKg = hint.weightKg;
      st.reps = hint.reps;
    });
    const ex = store.activeSession?.exercises?.[exIdx];
    const cat = ex ? getExerciseById(ex.exerciseId || ex.id, store.activeProfile.customExercises || []) : null;
    const isBW = ex ? isExerciseBodyweight(ex, cat) : false;
    onToast?.(
      `Applied ${isBW && !(hint.weightKg > 0) ? 'BW' : formatWeightNumber(hint.weightKg, unit)} × ${hint.reps}`
    );
  }, [onToast, unit]);

  const handleDeleteBlocked = useCallback(() => {
    onToast?.('Exercise needs at least 1 set');
  }, [onToast]);

  const dispWeightStable = useCallback((kg) => {
    if (kg == null || kg === '') return '0';
    return formatWeightNumber(kg, unit);
  }, [unit]);

  const handleExerciseHeaderPointerDown = useCallback((exIdx, e, { immediate = false } = {}) => {
    const list = store.activeSession?.exercises;
    if (!Array.isArray(list) || list.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    dragCleanupRef.current?.();

    const ds = dragStateRef.current;
    ds.active = Boolean(immediate);
    ds.activeIdx = exIdx;
    ds.startX = e.clientX;
    ds.startY = e.clientY;
    ds.lastClientY = e.clientY;

    const scrollerEl = mainScrollRef.current;
    const prevScrollTouchAction = scrollerEl ? scrollerEl.style.touchAction : '';

    const beginActiveDrag = () => {
      ds.active = true;
      ds.startY = ds.lastClientY;
      if (scrollerEl) scrollerEl.style.touchAction = 'none';
      feedback.reorderGrab();
      commitAndCloseKeypad();
      setDragReorder({ activeIdx: ds.activeIdx, offsetY: 0 });
    };

    const cleanup = () => {
      if (ds.timer) {
        clearTimeout(ds.timer);
        ds.timer = 0;
      }
      if (scrollerEl) scrollerEl.style.touchAction = prevScrollTouchAction;
      window.removeEventListener('pointermove', onMove, { passive: false });
      window.removeEventListener('touchmove', onMove, { passive: false });
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      dragCleanupRef.current = null;
    };

    const onMove = (ev) => {
      const clientX = ev.touches?.[0]?.clientX ?? ev.clientX;
      const clientY = ev.touches?.[0]?.clientY ?? ev.clientY;
      if (!Number.isFinite(clientY)) return;

      if (!ds.active) {
        if (Math.hypot((Number.isFinite(clientX) ? clientX : ds.startX) - ds.startX, clientY - ds.startY) > 10) {
          cleanup();
        } else {
          ds.lastClientY = clientY;
        }
        return;
      }

      if (ev.cancelable) ev.preventDefault();
      ds.lastClientY = clientY;

      // Gentle auto-scroll near scroll viewport top/bottom edges
      const scroller = mainScrollRef.current;
      if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        if (clientY < sRect.top + 68) {
          scroller.scrollTop = Math.max(0, scroller.scrollTop - 10);
        } else if (clientY > sRect.bottom - 68) {
          scroller.scrollTop += 10;
        }
      }

      const curList = store.activeSession?.exercises || [];
      let curIdx = ds.activeIdx;
      const curEl = document.getElementById(`workout-ex-${curIdx}`);
      const curRect = curEl?.getBoundingClientRect();
      const curOffsetY = clientY - ds.startY;
      let didSwap = false;

      if (curIdx > 0 && curRect) {
        const prevEl = document.getElementById(`workout-ex-${curIdx - 1}`);
        const prevRect = prevEl?.getBoundingClientRect();
        if (prevRect && clientY < prevRect.top + prevRect.height * 0.55) {
          const curTop0 = curRect.top - curOffsetY;
          const swapped = curList.slice();
          [swapped[curIdx - 1], swapped[curIdx]] = [swapped[curIdx], swapped[curIdx - 1]];
          const activeId = swapped[curIdx - 1]?.id;
          store.updateActiveSession((s) => {
            s.exercises = swapped;
            if (activeId && s.exercises[s.activeExerciseIndex]?.id !== activeId) {
              const found = s.exercises.findIndex((item) => item.id === activeId);
              if (found >= 0) s.activeExerciseIndex = found;
            }
          });
          ds.startY -= (curTop0 - prevRect.top);
          curIdx -= 1;
          ds.activeIdx = curIdx;
          didSwap = true;
          feedback.reorderStep();
        }
      }

      if (!didSwap && curIdx < curList.length - 1 && curRect) {
        const nextEl = document.getElementById(`workout-ex-${curIdx + 1}`);
        const nextRect = nextEl?.getBoundingClientRect();
        if (nextRect && clientY > nextRect.top + nextRect.height * 0.45) {
          const curBottom0 = curRect.bottom - curOffsetY;
          const swapped = curList.slice();
          [swapped[curIdx], swapped[curIdx + 1]] = [swapped[curIdx + 1], swapped[curIdx]];
          const activeId = swapped[curIdx + 1]?.id;
          store.updateActiveSession((s) => {
            s.exercises = swapped;
            if (activeId && s.exercises[s.activeExerciseIndex]?.id !== activeId) {
              const found = s.exercises.findIndex((item) => item.id === activeId);
              if (found >= 0) s.activeExerciseIndex = found;
            }
          });
          ds.startY += (nextRect.bottom - curBottom0);
          curIdx += 1;
          ds.activeIdx = curIdx;
          feedback.reorderStep();
        }
      }

      setDragReorder({ activeIdx: ds.activeIdx, offsetY: clientY - ds.startY });
    };

    const onEnd = () => {
      const wasActive = ds.active;
      ds.active = false;
      cleanup();
      if (wasActive) {
        lastDragEndAtRef.current = Date.now();
        feedback.detent();
        setDragReorder(null);
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);

    if (immediate) {
      beginActiveDrag();
    } else {
      ds.timer = setTimeout(() => {
        ds.timer = 0;
        beginActiveDrag();
      }, 200);
    }
  }, [commitAndCloseKeypad]);

  // Idle / Launchpad State (when no active session is running)
  if (!session) {
    const todayKey = getLocalDateKey();
    const jsToday = new Date().getDay();
    const scheduled = store.getSplitDay(todayKey);
    const nextInRotation = scheduled.isRest ? store.getNextScheduledWorkout(todayKey) : null;
    const routines = (profile.routines || []).filter((r) => r.kind !== 'split');
    const primaryTarget = !scheduled.isRest ? scheduled : nextInRotation?.cfg || null;
    const primaryCount = primaryTarget?.exercises?.length || 0;

    return (
      <div className="px-screen pt-1 space-y-5">
        <Surface level={2} padding="md" className="haki-stagger-in space-y-4" style={{ '--stagger-i': 0 }}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-caption font-medium text-text-3">
              {scheduled.isRest
                ? (nextInRotation ? 'Recovery · Up next' : 'No active session')
                : "Today's session"}
            </span>
            {primaryCount > 0 && (
              <span className="font-clock text-caption font-medium text-text-3">
                {primaryCount} {primaryCount === 1 ? 'lift' : 'lifts'}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <h2 className="font-heading text-h1 font-medium text-text-1 leading-tight">
              {scheduled.isRest
                ? (nextInRotation ? nextInRotation.cfg.name : 'Recovery day')
                : scheduled.name}
            </h2>
            <p className="text-meta text-text-2 leading-snug">
              {primaryTarget
                ? (primaryTarget.exercises || []).slice(0, 3).map((e) => e.name).join(' · ') || 'Ready to train'
                : 'Start a freestyle session or pick a saved routine below.'}
            </p>
          </div>

          <div className="space-y-1.5 pt-1">
            {!scheduled.isRest ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Play size={15} strokeWidth={skin.iconStroke} fill="currentColor" />}
                onClick={() => store.startScheduledWorkout(todayKey)}
              >
                Start {scheduled.name}
              </Button>
            ) : nextInRotation ? (
              <Button
                variant="primary"
                size="lg"
                fullWidth
                icon={<Play size={15} strokeWidth={skin.iconStroke} fill="currentColor" />}
                onClick={() => store.startRoutine(nextInRotation.cfg, todayKey, Boolean(nextInRotation.cfg?.isRest))}
              >
                Start {nextInRotation.cfg.name}
              </Button>
            ) : null}
            <Button
              variant={!scheduled.isRest || nextInRotation ? 'ghost' : 'primary'}
              size={!scheduled.isRest || nextInRotation ? 'md' : 'lg'}
              fullWidth
              onClick={() => store.startFreestyleWorkout(todayKey)}
            >
              Start freestyle session
            </Button>
          </div>
        </Surface>

        <div className="space-y-2.5 haki-stagger-in" style={{ '--stagger-i': 1 }}>
          <SectionHeader title="This week's split" />
          <Surface level={1} padding="sm" className="grid grid-cols-7 gap-1">
            {WEEKDAY_LABELS.map((wd) => {
              const cfg = profile.split?.days?.[wd.day];
              const isTrain = Boolean(cfg && !cfg.isRest);
              const isToday = wd.day === jsToday;
              return (
                <div
                  key={wd.day}
                  className={`py-2.5 rounded-sm flex flex-col items-center justify-center gap-1.5 ${
                    isToday
                      ? 'bg-surface-2 border border-ember'
                      : 'border border-transparent'
                  }`}
                >
                  <span className={`font-clock text-caption font-medium ${isToday ? 'text-text-1' : 'text-text-3'}`}>
                    {wd.short}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-3 h-0.5 rounded-full ${
                      isTrain
                        ? (isToday ? 'bg-ember' : 'bg-text-2')
                        : 'bg-surface-3'
                    }`}
                  />
                </div>
              );
            })}
          </Surface>
        </div>

        {routines.length > 0 && (
          <div className="space-y-2.5 haki-stagger-in" style={{ '--stagger-i': 2 }}>
            <SectionHeader title="Quick launch" />
            <Surface level={1} divided padding="none" className="px-4">
              {routines.slice(0, 4).map((rtn) => (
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
                  onPress={() => store.startRoutine(rtn, todayKey, false)}
                />
              ))}
            </Surface>
          </div>
        )}
      </div>
    );
  }

  const exercises = session.exercises || [];
  const activeExIdx = Math.min(
    Math.max(0, session.activeExerciseIndex || 0),
    Math.max(0, exercises.length - 1)
  );

  let totalSets = 0;
  let completedSets = 0;
  let hardSetsCompleted = 0;
  let totalVolumeKg = 0;
  for (const ex of exercises) {
    for (const s of ex.sets || []) {
      totalSets++;
      if (s.isCompleted) {
        completedSets++;
        if (s.setType !== 'warmup') hardSetsCompleted++;
        totalVolumeKg += getSetTonnageKg(s, ex, customExercises);
      }
    }
  }
  const allWorkoutComplete = totalSets > 0 && completedSets === totalSets;
  const tonnageDisp = formatTonnageDisplay(totalVolumeKg, unit);
  const { displayStep: plateJump } = resolveIncrementConfig(profile, unit);

  const jumpToExercise = (idx) => {
    feedback.select();
    const clamped = Math.max(0, Math.min(idx, exercises.length - 1));
    store.updateActiveSession((s) => {
      s.activeExerciseIndex = clamped;
    });
    const el = document.getElementById(`workout-ex-${clamped}`);
    el?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const duplicateSetAt = (exIdx, setIdx) => {
    feedback.tap();
    store.updateActiveExercise(exIdx, (ex) => {
      const src = ex.sets?.[setIdx];
      if (!src) return;
      ex.sets.splice(setIdx + 1, 0, {
        ...JSON.parse(JSON.stringify(src)),
        id: uid('set'),
        isCompleted: false,
        livePR: false,
      });
      ex.sets = ex.sets.map((st, idx) => ({ ...st, setNumber: idx + 1 }));
    });
    onToast?.(`Duplicated set ${setIdx + 1}`);
  };

  const deleteSetWithUndo = (exIdx, setIdx) => {
    const sets = exercises[exIdx]?.sets || [];
    if (sets.length <= 1) {
      feedback.warning();
      onToast?.('Exercise needs at least 1 set');
      return;
    }
    const removedSet = JSON.parse(JSON.stringify(sets[setIdx] || null));
    if (!removedSet) return;
    if (keypadDraftRef.current && keypadDraftRef.current.exIdx === exIdx && keypadDraftRef.current.setIdx === setIdx) {
      updateDraft(null);
    }
    setSelectedSet(null);
    feedback.destructive();
    store.updateActiveExercise(exIdx, (ex) => {
      if (!ex.sets || ex.sets.length <= 1) return;
      ex.sets.splice(setIdx, 1);
      ex.sets = ex.sets.map((st, idx) => ({ ...st, setNumber: idx + 1 }));
    });
    showSetUndo(`removed set ${setIdx + 1}`, () => {
      store.updateActiveExercise(exIdx, (ex) => {
        if (!ex.sets) return;
        ex.sets.splice(setIdx, 0, removedSet);
        ex.sets = ex.sets.map((st, idx) => ({ ...st, setNumber: idx + 1 }));
      });
    });
  };

  const addWorkingSet = (exIdx) => {
    feedback.tap();
    commitAndCloseKeypad();
    setSelectedSet(null);
    store.updateActiveExercise(exIdx, (ex) => {
      const last = ex.sets[ex.sets.length - 1];
      ex.sets.push({
        id: uid('set'),
        setNumber: ex.sets.length + 1,
        setType: 'working',
        weightKg: last ? last.weightKg : 0,
        reps: last ? last.reps : parseRepRange(ex.repsTarget || '8-12').repMin,
        rir: last?.rir ?? 2,
        effortSelected: false,
        isCompleted: false,
      });
    });
  };

  const setDirectWeightKg = (exIdx, setIdx, weightKg) => {
    store.updateActiveSet(exIdx, setIdx, (st) => {
      st.weightKg = Math.max(0, weightKg);
    });
  };

  const setDirectReps = (exIdx, setIdx, reps) => {
    store.updateActiveSet(exIdx, setIdx, (st) => {
      st.reps = Math.max(0, Math.round(reps));
    });
  };

  const saveSetBoth = (exIdx, setIdx, weightKg, reps) => {
    store.updateActiveSet(exIdx, setIdx, (st) => {
      st.weightKg = weightKg;
      st.reps = reps;
    });
  };

  const toggleSetEffort = (exIdx, setIdx, optVal) => {
    feedback.select();
    store.updateActiveSet(exIdx, setIdx, (st) => {
      const currentlySelected = Boolean(st.effortSelected);
      const currentVal = Number(st.rir) >= 3 ? 3 : Number(st.rir);
      if (currentlySelected && currentVal === optVal) {
        st.effortSelected = false;
      } else {
        st.effortSelected = true;
        st.rir = optVal;
      }
    });
  };

  const completeSetAndAdvance = (
    exIdx,
    setIdx,
    overrideWeightKg = null,
    overrideReps = null,
    forceComplete = null,
    fromKeypad = false
  ) => {
    const now = Date.now();
    const lockKey = `${exIdx}:${setIdx}`;
    const isForcedSave = overrideWeightKg !== null || overrideReps !== null || forceComplete === true;
    if (!isForcedSave && completeLockRef.current.key === lockKey && now - completeLockRef.current.ts < 260) return;
    completeLockRef.current = { key: lockKey, ts: now };

    const ex = exercises[exIdx];
    const setRow = ex?.sets?.[setIdx];
    if (!ex || !setRow) return;

    const curDraft = keypadDraftRef.current;
    const hasDraftForThisSet = Boolean(
      overrideWeightKg === null &&
      overrideReps === null &&
      curDraft &&
      curDraft.exIdx === exIdx &&
      curDraft.setIdx === setIdx
    );

    const nextDone = forceComplete === true ? true : (isForcedSave ? true : !setRow.isCompleted);
    const finalW = overrideWeightKg !== null
      ? overrideWeightKg
      : (hasDraftForThisSet ? draftToKg(curDraft.weightStr) : setRow.weightKg);
    const finalR = overrideReps !== null
      ? overrideReps
      : (hasDraftForThisSet ? Math.max(0, parseInt(curDraft.repsStr, 10) || 0) : setRow.reps);
    const prevWasCompleted = Boolean(setRow.isCompleted);
    const prevLivePR = Boolean(setRow.livePR);
    const prevActiveExIndex = session.activeExerciseIndex ?? exIdx;

    const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const isBW = isExerciseBodyweight(ex, cat);

    if (nextDone && !isBW && !(Number(finalW) > 0)) {
      feedback.warning();
      onToast?.(`Enter load (${unit.toUpperCase()}) before logging set`);
      openKeypadCell(exIdx, setIdx, 'weight');
      return;
    }

    if (nextDone && (Number(finalR) || 0) <= 0) {
      feedback.warning();
      onToast?.('Enter reps greater than 0 before logging');
      openKeypadCell(exIdx, setIdx, 'reps');
      return;
    }

    if (fromKeypad || hasDraftForThisSet) {
      updateDraft(null);
    }

    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }

    const completedExKey = ex.id || exIdx;

    let livePrHit = false;
    if (nextDone && setRow.setType !== 'warmup') {
      const prCheck = store.checkSetLivePR(
        ex.exerciseId || ex.name,
        finalW,
        finalR,
        isBW
      );
      livePrHit = prCheck.isPR;
    }

    let supersetPartnerIdx = -1;
    let shouldStartRest = nextDone && profile.autoStartRest !== false;
    let autoNext = null;

    store.updateActiveExercise(exIdx, (targetEx, s) => {
      if (!targetEx?.sets?.[setIdx]) return;
      targetEx.sets[setIdx] = {
        ...targetEx.sets[setIdx],
        weightKg: finalW,
        reps: finalR,
        isCompleted: nextDone,
        livePR: livePrHit,
      };

      if (nextDone && targetEx.supersetGroup) {
        const peers = s.exercises
          .map((e, i) => ({ e, i }))
          .filter((item) => item.e.supersetGroup === targetEx.supersetGroup);
        const pos = peers.findIndex((p) => p.i === exIdx);
        if (peers.length > 1) {
          const nextPeer = peers[(pos + 1) % peers.length];
          const partnerHasRemaining = nextPeer.e.sets?.[setIdx] && !nextPeer.e.sets[setIdx].isCompleted;
          if (nextPeer.i !== exIdx && pos < peers.length - 1 && partnerHasRemaining) {
            supersetPartnerIdx = nextPeer.i;
            s.activeExerciseIndex = supersetPartnerIdx;
            shouldStartRest = false;
          }
        }
      }

      if (nextDone && supersetPartnerIdx < 0) {
        const sameSets = targetEx.sets || [];
        let nextSameIdx = sameSets.findIndex((st, idx) => idx > setIdx && !st.isCompleted);
        if (nextSameIdx < 0) {
          nextSameIdx = sameSets.findIndex((st) => !st.isCompleted);
        }
        if (nextSameIdx >= 0) {
          const nextSt = { ...sameSets[nextSameIdx] };
          if (!isBW && !(Number(nextSt.weightKg) > 0) && Number(finalW) > 0) {
            nextSt.weightKg = finalW;
          }
          if (!(Number(nextSt.reps) > 0) && Number(finalR) > 0) {
            nextSt.reps = finalR;
          }
          sameSets[nextSameIdx] = nextSt;
          s.activeExerciseIndex = exIdx;
          autoNext = { type: 'set', exIdx, setIdx: nextSameIdx };
        } else {
          const totalEx = s.exercises.length;
          let foundExIdx = -1;
          let foundSetIdx = -1;
          for (let offset = 1; offset < totalEx; offset++) {
            const candIdx = (exIdx + offset) % totalEx;
            const candSetIdx = (s.exercises[candIdx]?.sets || []).findIndex((st) => !st.isCompleted);
            if (candSetIdx >= 0) {
              foundExIdx = candIdx;
              foundSetIdx = candSetIdx;
              break;
            }
          }
          if (foundExIdx >= 0) {
            s.activeExerciseIndex = foundExIdx;
            autoNext = {
              type: 'exercise',
              exIdx: foundExIdx,
              setIdx: foundSetIdx,
              exName: s.exercises[foundExIdx].name,
            };
          } else {
            autoNext = { type: 'complete' };
          }
        }
      }
    });

    if (fromKeypad && nextDone) {
      updateDraft(null);
    }
    if (nextDone) {
      if (supersetPartnerIdx >= 0) {
        setSelectedSet({ exIdx: supersetPartnerIdx, setIdx });
        requestAnimationFrame(() => {
          document.getElementById(`workout-ex-${supersetPartnerIdx}`)?.scrollIntoView({
            block: 'nearest',
            behavior: reduceMotion ? 'auto' : 'smooth',
          });
        });
      } else if (autoNext?.type === 'set') {
        const { exIdx: nextExI, setIdx: nextSetI } = autoNext;
        setSelectedSet({ exIdx: nextExI, setIdx: nextSetI });
        requestAnimationFrame(() => {
          document.getElementById(`set-row-${nextExI}-${nextSetI}`)?.scrollIntoView({
            block: 'nearest',
            behavior: reduceMotion ? 'auto' : 'smooth',
          });
        });
      } else if (autoNext?.type === 'exercise') {
        const { exIdx: nextExI, setIdx: nextSetI } = autoNext;
        advanceTimerRef.current = setTimeout(() => {
          advanceTimerRef.current = null;
          setCollapsedMap((prev) => ({ ...prev, [completedExKey]: true }));
          setSelectedSet({ exIdx: nextExI, setIdx: nextSetI });
          requestAnimationFrame(() => {
            document.getElementById(`workout-ex-${nextExI}`)?.scrollIntoView({
              block: 'start',
              behavior: reduceMotion ? 'auto' : 'smooth',
            });
          });
        }, reduceMotion ? 40 : 240);
      } else {
        setSelectedSet(null);
        if (autoNext?.type === 'complete') {
          onToast?.('All sets complete · Tap Finish to save');
        }
      }
    }

    const revertCompletion = () => {
      feedback.undo();
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      if (shouldStartRest) restTimer.skip();
      setCollapsedMap((prev) => ({ ...prev, [completedExKey]: false }));
      store.updateActiveSet(exIdx, setIdx, (st, _ex, s) => {
        st.isCompleted = prevWasCompleted;
        st.livePR = prevLivePR;
        s.activeExerciseIndex = prevActiveExIndex;
      });
      setSelectedSet({ exIdx, setIdx });
      requestAnimationFrame(() => {
        document.getElementById(`set-row-${exIdx}-${setIdx}`)?.scrollIntoView({
          block: 'nearest',
          behavior: reduceMotion ? 'auto' : 'smooth',
        });
      });
      setUndoBanner(null);
    };

    if (!nextDone && prevWasCompleted) {
      feedback.undo();
      showSetUndo(`unchecked set ${setIdx + 1}`, () => {
        store.updateActiveSet(exIdx, setIdx, (st) => {
          st.isCompleted = true;
        });
      });
    } else if (nextDone) {
      if (livePrHit) feedback.pr();
      else if (autoNext?.type === 'complete') feedback.finish();
      else feedback.setComplete();
      const label = formatLoadSummary(finalW, finalR, isBW, unit);
      showSetUndo(label, revertCompletion);
      if (livePrHit) {
        onToast?.(`New PR · ${ex.name}`);
      }
    }

    if (shouldStartRest) {
      restTimer.start(ex.restSeconds || profile.defaultRestSeconds || 90, ex.name);
    } else if (supersetPartnerIdx >= 0) {
      onToast?.(`Superset · next: ${exercises[supersetPartnerIdx]?.name}`);
    }
  };

  cardActionsRef.current.completeSetAndAdvance = completeSetAndAdvance;
  cardActionsRef.current.deleteSetWithUndo = deleteSetWithUndo;
  cardActionsRef.current.addWorkingSet = addWorkingSet;

  const logAllSetsForExercise = (exIdx) => {
    const ex = exercises[exIdx];
    if (!ex) return;
    const prevSnapshot = JSON.parse(JSON.stringify(ex.sets || []));
    const cat = getExerciseById(ex.exerciseId || ex.id, customExercises);
    const isBW = isExerciseBodyweight(ex, cat);
    let anyPr = false;

    store.updateActiveSession((s) => {
      const targetEx = s.exercises[exIdx];
      targetEx.sets.forEach((st) => {
        if ((Number(st.reps) || 0) <= 0) st.reps = parseRepRange(ex.repsTarget || '8-12').repMin;
        if (!st.isCompleted && st.setType !== 'warmup') {
          const check = store.checkSetLivePR(targetEx.exerciseId || targetEx.name, st.weightKg, st.reps, isBW);
          if (check.isPR) {
            st.livePR = true;
            anyPr = true;
          }
        }
        st.isCompleted = true;
      });
      const totalEx = s.exercises.length;
      for (let offset = 1; offset < totalEx; offset++) {
        const candIdx = (exIdx + offset) % totalEx;
        if ((s.exercises[candIdx]?.sets || []).some((st) => !st.isCompleted)) {
          s.activeExerciseIndex = candIdx;
          break;
        }
      }
    });

    feedback.setComplete();
    showSetUndo(`all ${ex.sets.length} sets`, () => {
      restTimer.skip();
      store.updateActiveSession((s) => {
        if (s.exercises[exIdx]) s.exercises[exIdx].sets = prevSnapshot;
      });
    });
    if (anyPr) onToast?.(`New PR logged on ${ex.name}`);
    if (profile.autoStartRest !== false) {
      restTimer.start(ex.restSeconds || profile.defaultRestSeconds || 90, ex.name);
    }
  };

  const toggleSupersetWithNext = (exIdx) => {
    const ex = exercises[exIdx];
    if (!ex) return;
    feedback.tap();
    store.updateActiveSession((s) => {
      const cur = s.exercises[exIdx];
      if (cur.supersetGroup) {
        const g = cur.supersetGroup;
        s.exercises.forEach((item) => {
          if (item.supersetGroup === g) item.supersetGroup = null;
        });
      } else if (s.exercises[exIdx + 1]) {
        const used = new Set(s.exercises.map((e) => e.supersetGroup).filter(Boolean));
        const label = ['A', 'B', 'C', 'D'].find((ch) => !used.has(ch)) || 'A';
        cur.supersetGroup = label;
        s.exercises[exIdx + 1].supersetGroup = label;
      }
    });
  };

  const reorderExercises = (nextList) => {
    if (!Array.isArray(nextList) || nextList.length !== exercises.length) return;
    updateDraft(null);
    setSelectedSet(null);
    store.updateActiveSession((s) => {
      const activeId = s.exercises[activeExIdx]?.id;
      s.exercises = nextList;
      const nextIdx = s.exercises.findIndex((item) => item.id === activeId);
      if (nextIdx >= 0) s.activeExerciseIndex = nextIdx;
    });
  };

  const openFinish = () => {
    feedback.tap();
    commitAndCloseKeypad();
    setFinishDate(session.dateKey || getLocalDateKey());
    const mins = Math.max(1, Math.min(600, Math.round(store.getActiveElapsedSeconds() / 60) || 1));
    setFinishMinutes(String(mins));
    setFinishNotes(session.notes || '');
    setConfirmDiscard(false);
    setShowFinishSheet(true);
  };

  const snapDurationBy = (delta) => {
    feedback.detent();
    const cur = parseInt(finishMinutes, 10) || 0;
    const next = delta > 0
      ? (cur > 0 && cur % 5 === 0 ? cur + 5 : Math.max(5, Math.ceil(cur / 5) * 5))
      : (cur <= 5 ? 1 : cur % 5 === 0 ? cur - 5 : Math.floor(cur / 5) * 5);
    setFinishMinutes(String(Math.max(1, Math.min(600, next))));
  };

  const handleSaveWorkout = () => {
    try {
      restTimer.skip();
      const mins = Math.max(1, Math.min(600, parseInt(finishMinutes, 10) || 1));
      const saved = store.finishActiveWorkout({
        dateKey: finishDate || getLocalDateKey(),
        durationMinutes: mins,
        notes: finishNotes,
      });
      setShowFinishSheet(false);
      feedback.finish();
      onSaved?.(saved);
    } catch {
      setShowFinishSheet(false);
      onToast?.('Could not save workout');
    }
  };

  const handleDiscardWorkout = () => {
    if (!confirmDiscard) {
      feedback.warning();
      setConfirmDiscard(true);
      return;
    }
    feedback.destructive();
    restTimer.skip();
    store.discardActiveWorkout();
    setShowFinishSheet(false);
    onToast?.('Workout discarded');
    onDiscarded?.();
  };

  // Resolve props for ActiveThumbDeck when an inline cell is selected
  const deckEx = keypadDraft ? exercises[keypadDraft.exIdx] || null : null;
  const deckSet = deckEx && keypadDraft ? deckEx.sets?.[keypadDraft.setIdx] || null : null;
  const deckCat = deckEx ? getExerciseById(deckEx.exerciseId || deckEx.id, customExercises) : null;
  const deckIsBW = deckEx ? isExerciseBodyweight(deckEx, deckCat) : false;
  const deckIncrementDisp = deckEx && !isLb && deckEx.increment != null && Number.isFinite(Number(deckEx.increment))
    ? Number(deckEx.increment)
    : plateJump;
  const deckStepKg = isLb ? deckIncrementDisp / 2.20462 : deckIncrementDisp;
  const deckProgHint = keypadDraft ? (progressionHintMap.get(keypadDraft.exIdx) || null) : null;
  const deckPrevSample = deckEx && keypadDraft
    ? deckEx.previousSets?.[keypadDraft.setIdx] || deckEx.previousSets?.[0] || null
    : null;

  const progressRatio = totalSets > 0 ? Math.max(0, Math.min(1, completedSets / totalSets)) : 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-bg">
      {/* A. Spacious Logger Header */}
      <header
        data-testid="workout-logger-header"
        className="shrink-0 w-full bg-bg border-b border-line px-screen flex items-center justify-between gap-2 z-20"
        style={{
          minHeight: '72px',
          paddingTop: 'calc(var(--safe-top) + 12px)',
          paddingBottom: '12px',
        }}
      >
        <div className="flex items-center gap-1 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              feedback.tap();
              commitAndCloseKeypad();
              onLeaveWorkout?.();
            }}
            aria-label="Back"
            className="w-11 h-11 -ml-2.5 flex items-center justify-center rounded-full text-text-1 ui-press shrink-0"
          >
            <ArrowLeft size={20} strokeWidth={skin.iconStroke} />
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-h2 font-semibold text-text-1 leading-tight truncate /* slop-ok: single-line active workout header title */">
              {session.name || 'Workout'}
            </h1>
            <div className="flex items-center gap-2 mt-1 text-caption font-clock text-text-3">
              <ElapsedClock
                sessionId={session.id}
                isPaused={Boolean(session.isPaused)}
                pausedAtMs={session.pausedAtMs}
                onTogglePause={() => {
                  feedback.tap();
                  store.toggleActiveWorkoutPause();
                }}
              />
              <span>·</span>
              <span>
                {completedSets}/{totalSets} sets{totalVolumeKg > 0 ? ` · ${tonnageDisp.compact}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={openFinish}
            aria-label="Finish workout"
            className={`min-h-10 px-4 rounded-full text-caption font-bold inline-flex items-center gap-1.5 ui-press shrink-0 transition-colors duration-fast ${
              completedSets === 0
                ? 'bg-surface-2 border border-line text-text-2'
                : 'bg-primary text-primary-ink'
            }`}
          >
            {allWorkoutComplete && <Check size={13} strokeWidth={2.5} />}
            <span>Finish</span>
          </button>
        </div>
      </header>

      {/* Flush 2px Hardware Session Progress Hairline */}
      <div className="shrink-0 h-0.5 w-full bg-surface-2 overflow-hidden" aria-hidden="true">
        <div
          className={`h-full w-full origin-left will-change-transform transition-transform duration-base ${
            allWorkoutComplete ? 'bg-primary' : 'bg-ember'
          }`}
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      {/* B. Spacious Unified Canvas Logbook */}
      <main
        ref={mainScrollRef}
        onClick={() => {
          if (keypadDraftRef.current) commitAndCloseKeypad();
        }}
        className="scroll-area flex-1 min-h-0 px-screen pt-4 pb-28 space-y-4"
      >
        {exercises.length === 0 ? (
          <div className="py-12">
            <EmptyState
              icon={Dumbbell}
              title="Ready to log"
              body="Add your first movement to begin setting your working baseline."
              actionLabel="Add exercise"
              onAction={() => setPickerState({ open: true, mode: 'add', exIndex: null, swapId: null })}
            />
          </div>
        ) : (
          <>
            {exercises.map((ex, exIdx) => {
              const exCat = getExerciseById(ex.exerciseId || ex.id, customExercises);
              const exIsBW = isExerciseBodyweight(ex, exCat);
              const exSets = ex.sets || [];
              const firstIncompleteIdx = exSets.findIndex((s) => !s.isCompleted);
              const nextIdxForHint = firstIncompleteIdx >= 0 ? firstIncompleteIdx : 0;
              const nextSetForHint = exSets[nextIdxForHint] || null;
              const hint = progressionHintMap.get(exIdx) || null;
              const hasHint = Boolean(
                hint &&
                (exIsBW || Number(hint.weightKg) > 0) &&
                nextSetForHint &&
                !(
                  dispWeightStable(nextSetForHint.weightKg) === dispWeightStable(hint.weightKg) &&
                  Number(nextSetForHint.reps || 0) === Number(hint.reps || 0)
                )
              );
              const exKey = ex.id || exIdx;
              const isTargetedCard = keypadDraft?.exIdx === exIdx;
              const exIncDisp = !isLb && ex.increment != null && Number.isFinite(Number(ex.increment))
                ? Number(ex.increment)
                : plateJump;
              const exIncKg = isLb ? exIncDisp / 2.20462 : exIncDisp;

              return (
                <ExerciseCard
                  key={exKey}
                  ex={ex}
                  exIdx={exIdx}
                  unit={unit}
                  isBW={exIsBW}
                  isActive={exIdx === activeExIdx}
                  defaultRestSeconds={profile.defaultRestSeconds || 90}
                  hint={hint}
                  hasHint={hasHint}
                  firstIncompleteIdx={firstIncompleteIdx}
                  isCollapsed={Boolean(collapsedMap[exKey]) && !isTargetedCard}
                  canReorder={exercises.length > 1}
                  isDragActive={dragReorder?.activeIdx === exIdx}
                  dragOffsetY={dragReorder?.activeIdx === exIdx ? dragReorder.offsetY : 0}
                  selectedSetIdx={selectedSet?.exIdx === exIdx ? selectedSet.setIdx : null}
                  keypadDraft={isTargetedCard ? keypadDraft : null}
                  weightStepDisp={exIncDisp}
                  weightStepKg={exIncKg}
                  onHeaderPointerDown={handleExerciseHeaderPointerDown}
                  onSelectSet={handleSelectSet}
                  onToggleCollapse={handleToggleCollapse}
                  onOpenActions={handleOpenActions}
                  onCycleRest={cycleExerciseRest}
                  onApplyHint={handleApplyHint}
                  onOpenSetOptions={handleOpenSetOptions}
                  onOpenKeypadCell={openKeypadCell}
                  onQuickStepWeight={handleCardStepWeight}
                  onQuickStepReps={handleCardStepReps}
                  onCycleRir={handleCardCycleRir}
                  onCompleteSet={handleCardCompleteSet}
                  onSwipeDeleteSet={handleCardDeleteSet}
                  onDeleteBlocked={handleDeleteBlocked}
                  onAddSet={handleCardAddSet}
                  dispWeight={dispWeightStable}
                />
              );
            })}

            <div className="pt-1 pb-2">
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
                onClick={() => {
                  feedback.tap();
                  setPickerState({ open: true, mode: 'add', exIndex: null, swapId: null });
                }}
              >
                Add exercise
              </Button>
            </div>
          </>
        )}
      </main>

      {/* C. Controlled Live Keypad & Floating Status Pill */}
      <ActiveThumbDeck
        draft={keypadDraft}
        exercise={deckEx}
        targetSet={deckSet}
        isBodyweight={deckIsBW}
        unit={unit}
        weightIncrementDisp={deckIncrementDisp}
        weightIncrementKg={deckStepKg}
        previousSet={deckPrevSample}
        progressionHint={deckProgHint}
        undoBanner={undoBanner}
        restCompleteBanner={externalRestCompleteBanner}
        onDismissUndo={() => setUndoBanner(null)}
        onDismissRestBanner={onDismissRestBanner}
        onDraftChange={updateDraft}
        onCommitDraft={saveSetBoth}
        onCommitAndClose={commitAndCloseKeypad}
        onStepWeight={setDirectWeightKg}
        onStepReps={setDirectReps}
        onEffortChange={toggleSetEffort}
        onCompleteSet={(exI, setI, wKg, r) =>
          completeSetAndAdvance(exI, setI, wKg, r, true, true)
        }
        onToast={onToast}
      />

      {/* Sheets & Modals (Session Queue, Actions Overflow, Set Options, Finish, Plate Calculator, Picker) */}
      <SessionQueueSheet
        isOpen={queueOpen}
        onClose={() => setQueueOpen(false)}
        session={session}
        activeExIdx={activeExIdx}
        onUpdateSessionName={(val) => store.updateActiveSession((s) => { s.name = val; })}
        onUpdateSessionNotes={(val) => store.updateActiveSession((s) => { s.notes = val; })}
        onJumpToExercise={jumpToExercise}
        onReorderExercises={reorderExercises}
        onToggleSuperset={toggleSupersetWithNext}
        onAddExercise={() => setPickerState({ open: true, mode: 'add', exIndex: null, swapId: null })}
      />

      <ExerciseActionsSheet
        exIdx={actionsExIdx}
        exercise={actionsExIdx !== null ? exercises[actionsExIdx] || null : null}
        totalExercises={exercises.length}
        hasInspectLift={Boolean(onInspectLift)}
        onClose={() => setActionsExIdx(null)}
        onSwap={(idx, id) => {
          setActionsExIdx(null);
          setPickerState({ open: true, mode: 'swap', exIndex: idx, swapId: id });
        }}
        onLogAllSets={(idx) => {
          setActionsExIdx(null);
          logAllSetsForExercise(idx);
        }}
        onAddExercise={() => {
          setActionsExIdx(null);
          setPickerState({ open: true, mode: 'add', exIndex: null, swapId: null });
        }}
        onInspectLift={(target) => {
          setActionsExIdx(null);
          onInspectLift?.(target);
        }}
        onToggleSuperset={(idx) => {
          setActionsExIdx(null);
          toggleSupersetWithNext(idx);
        }}
        onOpenPlateCalc={(sampleW) => {
          setActionsExIdx(null);
          setPlateCalcWeightKg(sampleW);
        }}
        onOpenQueue={() => {
          setActionsExIdx(null);
          setQueueOpen(true);
        }}
        onMoveUp={(idx) => {
          setActionsExIdx(null);
          if (idx <= 0) return;
          const swapped = exercises.slice();
          [swapped[idx - 1], swapped[idx]] = [swapped[idx], swapped[idx - 1]];
          reorderExercises(swapped);
          feedback.reorderStep();
        }}
        onMoveDown={(idx) => {
          setActionsExIdx(null);
          if (idx >= exercises.length - 1) return;
          const swapped = exercises.slice();
          [swapped[idx], swapped[idx + 1]] = [swapped[idx + 1], swapped[idx]];
          reorderExercises(swapped);
          feedback.reorderStep();
        }}
        onRemoveExercise={(idx) => {
          setActionsExIdx(null);
          updateDraft(null);
          setSelectedSet(null);
          store.updateActiveSession((s) => {
            s.exercises.splice(idx, 1);
            if (s.activeExerciseIndex >= s.exercises.length) {
              s.activeExerciseIndex = Math.max(0, s.exercises.length - 1);
            }
          });
          onToast?.('Exercise removed');
        }}
      />

      <ExercisePickerModal
        isOpen={pickerState.open}
        mode={pickerState.mode}
        swapExerciseId={pickerState.swapId}
        preferredAlternateIds={pickerState.exIndex != null ? (exercises[pickerState.exIndex]?.alternates || EMPTY_ARR) : EMPTY_ARR}
        onClose={() => setPickerState({ open: false, mode: 'add', exIndex: null, swapId: null })}
        onSelect={(picked) => {
          feedback.tap();
          updateDraft(null);
          if (pickerState.mode === 'swap' && pickerState.exIndex != null) {
            store.swapSessionExercise(pickerState.exIndex, picked);
            onToast?.(`Swapped to ${picked.name}`);
          } else {
            let newIdx = exercises.length;
            store.updateActiveSession((s) => {
              const built = store._buildSessionExercise({
                exerciseId: picked.id,
                name: picked.name,
                muscle: picked.primaryMuscle,
                secondaryMuscle: picked.secondaryMuscle,
                equipment: picked.equipment,
                bilateralDumbbell: picked.bilateralDumbbell,
                bodyweight: picked.bodyweight,
                sets: picked.sets || 3,
                reps: picked.reps || '8-12',
                restSeconds: picked.rest || 90,
                cue: picked.cue || '',
              });
              s.exercises.push(built);
              newIdx = s.exercises.length - 1;
              s.activeExerciseIndex = newIdx;
            });
            setTimeout(() => {
              document
                .getElementById(`workout-ex-${newIdx}`)
                ?.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
            }, 80);
          }
        }}
      />

      <SetOptionsSheet
        isOpen={Boolean(setOptionsMeta)}
        onClose={() => setSetOptionsMeta(null)}
        exerciseName={setOptionsMeta ? exercises[setOptionsMeta.exIdx]?.name : ''}
        setIndex={setOptionsMeta?.setIdx || 0}
        set={setOptionsMeta ? exercises[setOptionsMeta.exIdx]?.sets?.[setOptionsMeta.setIdx] || {} : {}}
        canDelete={setOptionsMeta ? (exercises[setOptionsMeta.exIdx]?.sets?.length || 0) > 1 : false}
        onSetTypeChange={(nextType) => {
          if (!setOptionsMeta) return;
          store.updateActiveSession((s) => {
            s.exercises[setOptionsMeta.exIdx].sets[setOptionsMeta.setIdx].setType = nextType;
          });
        }}
        onNoteChange={(note) => {
          if (!setOptionsMeta) return;
          store.updateActiveSession((s) => {
            s.exercises[setOptionsMeta.exIdx].sets[setOptionsMeta.setIdx].note = note;
          });
        }}
        onInsertWarmupRamp={() => {
          if (!setOptionsMeta) return;
          updateDraft(null);
          store.updateActiveSession((s) => {
            const ex = s.exercises[setOptionsMeta.exIdx];
            const firstWorking = ex.sets.find((st) => st.setType !== 'warmup') || ex.sets[0];
            const topKg = Number(firstWorking?.weightKg) || 40;
            const roundLoad = (pct) => {
              const raw = topKg * pct;
              return isLb ? Math.round((raw * 2.20462) / 5) * 5 / 2.20462 : Math.round(raw / 2.5) * 2.5;
            };
            const ramp = [
              { id: uid('set'), setNumber: 1, setType: 'warmup', weightKg: roundLoad(0.5), reps: 8, rir: 3, effortSelected: false, isCompleted: false },
              { id: uid('set'), setNumber: 2, setType: 'warmup', weightKg: roundLoad(0.7), reps: 5, rir: 3, effortSelected: false, isCompleted: false },
              { id: uid('set'), setNumber: 3, setType: 'warmup', weightKg: roundLoad(0.9), reps: 2, rir: 3, effortSelected: false, isCompleted: false },
            ];
            ex.sets = [...ramp, ...ex.sets];
          });
          onToast?.('3-step warmup ramp added');
        }}
        onDuplicateSet={() => {
          if (!setOptionsMeta) return;
          duplicateSetAt(setOptionsMeta.exIdx, setOptionsMeta.setIdx);
        }}
        onResetSet={() => {
          if (!setOptionsMeta) return;
          const { exIdx: eI, setIdx: sI } = setOptionsMeta;
          store.updateActiveSession((s) => {
            const st = s.exercises[eI].sets[sI];
            st.isCompleted = false;
            st.livePR = false;
          });
          showSetUndo(`unchecked set ${sI + 1}`, () => {
            store.updateActiveSession((s) => {
              if (s.exercises[eI]?.sets?.[sI]) s.exercises[eI].sets[sI].isCompleted = true;
            });
          });
        }}
        onDeleteSet={() => {
          if (!setOptionsMeta) return;
          deleteSetWithUndo(setOptionsMeta.exIdx, setOptionsMeta.setIdx);
        }}
      />

      <FinishWorkoutSheet
        isOpen={showFinishSheet}
        onClose={() => setShowFinishSheet(false)}
        sessionName={session.name}
        completedSets={completedSets}
        totalSets={totalSets}
        hardSetsCompleted={hardSetsCompleted}
        totalVolumeKg={totalVolumeKg}
        volumeCompact={tonnageDisp.compact}
        finishDate={finishDate}
        onFinishDateChange={setFinishDate}
        finishMinutes={finishMinutes}
        onFinishMinutesChange={setFinishMinutes}
        onSnapDurationBy={snapDurationBy}
        finishNotes={finishNotes}
        onFinishNotesChange={setFinishNotes}
        confirmDiscard={confirmDiscard}
        onSaveWorkout={handleSaveWorkout}
        onDiscardWorkout={handleDiscardWorkout}
        onDiscardEmpty={() => {
          restTimer.skip();
          store.discardActiveWorkout();
          setShowFinishSheet(false);
          onToast?.('Empty workout discarded');
          onDiscarded?.();
        }}
      />

      {plateCalcWeightKg != null && (
        <Suspense fallback={null}>
          <PlateCalculatorSheet
            isOpen={plateCalcWeightKg != null}
            onClose={() => setPlateCalcWeightKg(null)}
            weightKg={plateCalcWeightKg}
            unit={unit}
          />
        </Suspense>
      )}
    </div>
  );
}
