import React, { useEffect, useRef, useState, memo } from 'react';
import { Check, Delete, RotateCcw, X } from 'lucide-react';
import { restTimer } from '../../data/restTimer.js';
import { formatRest, formatWeightNumber } from '../../data/formatters.js';
import { backStack } from '../../data/backStack.js';
import { feedback, isReducedMotionPreferred } from '../../lib/feedback.js';
import { useSkin } from '../../ui/index.js';

/**
 * Isolated floating rest timer / 4s undo pill rendered only when active.
 * Subscribes directly to restTimer so 500ms ticks never re-render WorkoutScreen.
 */
const FloatingStatusPill = memo(function FloatingStatusPill({
  undoBanner,
  restCompleteBanner,
  onDismissRestBanner,
  onDismissUndo,
}) {
  const { skin } = useSkin();
  const [timerState, setTimerState] = useState(() => restTimer.getState());
  const reduceMotion = isReducedMotionPreferred();

  useEffect(() => {
    return restTimer.subscribe(setTimerState);
  }, []);

  if (undoBanner) {
    const scaleX = timerState?.isActive
      ? Math.max(0, Math.min(1, (timerState.progressPct || 0) / 100))
      : 0;
    return (
      <div
        className="shrink-0 w-full bg-bg"
        style={{
          paddingLeft: 'var(--gutter)',
          paddingRight: 'var(--gutter)',
          paddingBottom: 'var(--gutter)',
        }}
      >
        <div
          role="status"
          style={{ borderRadius: 'var(--panel-r)' }}
          className="w-full bg-surface-1 border border-line-strong shadow-dock px-4 relative overflow-hidden"
        >
          {timerState?.isActive && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 right-0 h-0.5 bg-ember origin-left will-change-transform"
              style={{
                transform: `scaleX(${scaleX})`,
                transition: reduceMotion ? 'none' : 'transform var(--dur-slow) linear',
              }}
            />
          )}
          <div className="min-h-12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
              <span className="font-clock text-meta font-medium text-text-1 truncate /* slop-ok: bounded single-line gym HUD banner */">
                Logged {undoBanner.label}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                feedback.undo();
                undoBanner.undoFn?.();
                onDismissUndo?.();
              }}
              className="min-h-11 px-2.5 -mr-1.5 text-meta font-bold text-text-1 inline-flex items-center gap-1.5 ui-press shrink-0"
            >
              <RotateCcw size={13} strokeWidth={skin.iconStroke} />
              <span>Undo</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (restCompleteBanner && !timerState?.isActive) {
    return (
      <div
        className="shrink-0 w-full bg-bg"
        style={{
          paddingLeft: 'var(--gutter)',
          paddingRight: 'var(--gutter)',
          paddingBottom: 'var(--gutter)',
        }}
      >
        <div
          role="status"
          style={{ borderRadius: 'var(--panel-r)' }}
          className="w-full bg-surface-1 border border-line-strong shadow-dock px-4"
        >
          <div className="min-h-12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-meta font-semibold text-text-1">
              <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
              <span>Rest complete</span>
            </div>
            <button
              type="button"
              onClick={() => onDismissRestBanner?.()}
              className="min-h-11 px-2.5 -mr-1.5 text-meta font-semibold text-text-1 ui-press"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (timerState?.isActive) {
    const scaleX = Math.max(0, Math.min(1, (timerState.progressPct || 0) / 100));
    return (
      <div
        className="shrink-0 w-full bg-bg"
        style={{
          paddingLeft: 'var(--gutter)',
          paddingRight: 'var(--gutter)',
          paddingBottom: 'var(--gutter)',
        }}
      >
        <div
          aria-label="Rest timer"
          style={{ borderRadius: 'var(--panel-r)' }}
          className="w-full bg-surface-1 border border-line-strong shadow-dock px-4 relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-0.5 bg-ember origin-left will-change-transform"
            style={{
              transform: `scaleX(${scaleX})`,
              transition: reduceMotion ? 'none' : 'transform var(--dur-slow) linear',
            }}
          />
          <div className="min-h-12 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-meta text-text-2">Rest</span>
              <span className="font-clock text-body font-bold text-text-1">
                {formatRest(timerState.remainingSeconds)}
              </span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0 -mr-1.5">
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  restTimer.adjust(-15);
                }}
                className="min-w-11 min-h-11 px-2 font-clock text-caption font-semibold text-text-2 ui-press"
              >
                -15
              </button>
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  restTimer.adjust(15);
                }}
                className="min-w-11 min-h-11 px-2 font-clock text-caption font-semibold text-text-2 ui-press"
              >
                +15
              </button>
              <button
                type="button"
                onClick={() => {
                  feedback.tap();
                  restTimer.skip();
                }}
                className="min-w-11 min-h-11 px-2.5 text-caption font-bold text-text-1 ui-press"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
});

const RIR_OPTIONS = [
  { val: 0, label: '0', hint: 'Failure' },
  { val: 1, label: '1', hint: '1 left' },
  { val: 2, label: '2', hint: '2 left' },
  { val: 3, label: '3+', hint: '3+ left' },
];

const RirStrip = memo(function RirStrip({ setRow, exIdx, setIdx, onEffortChange }) {
  if (!setRow || setRow.setType === 'warmup' || !onEffortChange) return null;
  const selected = Boolean(setRow.effortSelected);
  const currentVal = Number(setRow.rir) >= 3 ? 3 : Number(setRow.rir);

  return (
    <div className="px-screen py-1.5 border-b border-line flex items-center justify-between gap-2">
      <span className="font-clock text-caption uppercase tracking-wider font-semibold text-text-3 shrink-0">
        RIR
      </span>
      <div
        className="inline-flex p-0.5 rounded-full bg-surface-well border border-line gap-0.5"
        role="group"
        aria-label="Reps in reserve (RIR)"
      >
        {RIR_OPTIONS.map((opt) => {
          const isSelected = selected && currentVal === opt.val;
          return (
            <button
              key={opt.val}
              type="button"
              aria-pressed={isSelected}
              aria-label={`Set RIR to ${opt.label} (${opt.hint})`}
              onClick={() => onEffortChange(exIdx, setIdx, opt.val)}
              className={`min-h-8 px-3 rounded-full font-clock text-caption font-bold inline-flex items-center transition-colors duration-tap ui-press ${
                isSelected
                  ? 'bg-primary text-primary-ink'
                  : 'text-text-2'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});

/**
 * Controlled On-Demand Logger Keypad & Floating Status Pill:
 * - Zero ghost typing: edits update parent live draft synchronously on every keystroke.
 * - Zero redundant resting dock: renders only when editing a set or showing rest/undo.
 */
export default function ActiveThumbDeck({
  draft, // null | { exIdx, setIdx, field, weightStr, repsStr, freshWeight, freshReps }
  exercise,
  targetSet,
  isBodyweight,
  unit,
  weightIncrementDisp,
  weightIncrementKg,
  previousSet,
  progressionHint,
  undoBanner,
  restCompleteBanner,
  onDismissUndo,
  onDismissRestBanner,
  onDraftChange,
  onCommitDraft,
  onCommitAndClose,
  onStepWeight,
  onStepReps,
  onEffortChange,
  onCompleteSet,
  onToast,
}) {
  const { skin } = useSkin();
  const backspaceHoldRef = useRef(null);
  const backspaceClearedRef = useRef(false);

  const isKeypadOpen = Boolean(draft && exercise && targetSet);
  const targetExIdx = draft?.exIdx ?? 0;
  const targetSetIdx = draft?.setIdx ?? 0;
  const activeField = draft?.field === 'reps' ? 'reps' : 'weight';
  const weightStr = draft?.weightStr ?? '';
  const repsStr = draft?.repsStr ?? '';

  // Register open keypad on LIFO hardware Back stack so Back commits & closes keypad
  useEffect(() => {
    if (!isKeypadOpen) return undefined;
    backStack.push('workout_inline_keypad', () => onCommitAndClose?.());
    const onKey = (e) => {
      if (e.key === 'Escape' && backStack.isTop('workout_inline_keypad')) {
        e.preventDefault();
        onCommitAndClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      backStack.remove('workout_inline_keypad');
      window.removeEventListener('keydown', onKey);
    };
  }, [isKeypadOpen, onCommitAndClose]);

  useEffect(() => {
    return () => {
      if (backspaceHoldRef.current) clearTimeout(backspaceHoldRef.current);
    };
  }, []);

  if (!isKeypadOpen) {
    return (
      <FloatingStatusPill
        undoBanner={undoBanner}
        restCompleteBanner={restCompleteBanner}
        onDismissRestBanner={onDismissRestBanner}
        onDismissUndo={onDismissUndo}
      />
    );
  }

  const isCompleted = Boolean(targetSet.isCompleted);

  const toKgFromStr = (str) => {
    const n = parseFloat(str);
    if (!Number.isFinite(n) || n < 0) return 0;
    return unit === 'lb' ? Math.round((n / 2.20462) * 100) / 100 : n;
  };

  const getDraftValues = () => ({
    wKg: toKgFromStr(weightStr),
    r: Math.max(0, parseInt(repsStr, 10) || 0),
  });

  const handleKeyPress = (k) => {
    feedback.tap();
    onDraftChange?.((prev) => {
      if (!prev) return prev;
      const isW = prev.field !== 'reps';
      const cur = isW ? prev.weightStr : prev.repsStr;
      const isFresh = isW ? prev.freshWeight : prev.freshReps;

      let nextStr = cur;
      if (k === '.') {
        if (!isW) return prev;
        if (isFresh) {
          nextStr = '0.';
        } else if (!cur.includes('.')) {
          nextStr = cur ? `${cur}.` : '0.';
        } else {
          return prev;
        }
      } else if (isFresh || cur === '0') {
        nextStr = k;
      } else if (cur.length < 6) {
        nextStr = `${cur}${k}`;
      } else {
        return prev;
      }

      return isW
        ? { ...prev, weightStr: nextStr, freshWeight: false }
        : { ...prev, repsStr: nextStr, freshReps: false };
    });
  };

  const handleBackspaceDown = (e) => {
    if (e.button && e.button !== 0) return;
    backspaceClearedRef.current = false;
    if (backspaceHoldRef.current) clearTimeout(backspaceHoldRef.current);
    backspaceHoldRef.current = setTimeout(() => {
      backspaceClearedRef.current = true;
      feedback.detent();
      onDraftChange?.((prev) => {
        if (!prev) return prev;
        return prev.field !== 'reps'
          ? { ...prev, weightStr: '', freshWeight: true }
          : { ...prev, repsStr: '', freshReps: true };
      });
    }, 420);
  };

  const handleBackspaceUp = () => {
    if (backspaceHoldRef.current) {
      clearTimeout(backspaceHoldRef.current);
      backspaceHoldRef.current = null;
    }
    if (!backspaceClearedRef.current) {
      feedback.tap();
      onDraftChange?.((prev) => {
        if (!prev) return prev;
        return prev.field !== 'reps'
          ? { ...prev, weightStr: prev.weightStr.slice(0, -1), freshWeight: false }
          : { ...prev, repsStr: prev.repsStr.slice(0, -1), freshReps: false };
      });
    }
  };

  const handleQuickStepWeight = (dir) => {
    feedback.detent();
    const curKg = toKgFromStr(weightStr);
    const nextKg = Math.max(0, curKg + dir * weightIncrementKg);
    const roundedKg = unit === 'lb'
      ? Math.round(nextKg * 2.20462 * 4) / 4 / 2.20462
      : Math.round(nextKg * 100) / 100;
    const nextStr = String(formatWeightNumber(roundedKg, unit));
    onDraftChange?.((prev) => (prev ? { ...prev, weightStr: nextStr, freshWeight: true } : prev));
    onStepWeight?.(targetExIdx, targetSetIdx, roundedKg);
  };

  const handleQuickStepReps = (dir) => {
    feedback.detent();
    const curR = parseInt(repsStr, 10) || 0;
    const nextR = Math.max(0, curR + dir);
    const nextStr = String(nextR);
    onDraftChange?.((prev) => (prev ? { ...prev, repsStr: nextStr, freshReps: true } : prev));
    onStepReps?.(targetExIdx, targetSetIdx, nextR);
  };

  const hasPrevData = previousSet && (isBodyweight || Number(previousSet.weightKg) > 0);
  const hasHintData = Boolean(
    progressionHint &&
    (isBodyweight || Number(progressionHint.weightKg) > 0) &&
    !(
      String(formatWeightNumber(progressionHint.weightKg, unit)) === weightStr &&
      String(progressionHint.reps) === repsStr
    )
  );

  const stepDispLabel = activeField === 'weight'
    ? (weightIncrementDisp || (unit === 'lb' ? 5 : 2.5))
    : 1;
  const stepActive = (dir) => {
    if (activeField === 'weight') handleQuickStepWeight(dir);
    else handleQuickStepReps(dir);
  };

  const switchField = (nextField) => {
    feedback.select();
    const { wKg, r } = getDraftValues();
    onCommitDraft?.(targetExIdx, targetSetIdx, wKg, r);
    onDraftChange?.((prev) => (
      prev
        ? {
            ...prev,
            field: nextField,
            freshWeight: nextField === 'weight' ? true : prev.freshWeight,
            freshReps: nextField === 'reps' ? true : prev.freshReps,
          }
        : prev
    ));
  };

  return (
    <div
      className="shrink-0 w-full bg-bg"
      style={{
        paddingLeft: 'var(--gutter)',
        paddingRight: 'var(--gutter)',
        paddingBottom: 'var(--gutter)',
      }}
    >
      <section
        aria-label="Set input keypad"
        className="w-full bg-deck-bg border border-line-strong shadow-dock overflow-hidden pb-2"
        style={{ borderRadius: 'var(--panel-r)' }}
      >
      {/* Top Segmented Field Bar + Done */}
      <div className="px-screen py-2 border-b border-line flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="inline-flex p-0.5 rounded-lg bg-surface-well border border-line gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => switchField('weight')}
              className={`min-h-9 px-3 rounded-md border font-clock text-caption font-bold inline-flex items-center transition-colors duration-tap ui-press ${
                activeField === 'weight'
                  ? 'bg-surface-2 border-ember-border text-text-1'
                  : 'border-transparent text-text-3'
              }`}
            >
              {isBodyweight
                ? ((parseFloat(weightStr) || 0) > 0 ? `+${weightStr} ${unit}` : 'BW')
                : `${weightStr || '0'} ${unit}`}
            </button>

            <button
              type="button"
              onClick={() => switchField('reps')}
              className={`min-h-9 px-3 rounded-md border font-clock text-caption font-bold inline-flex items-center transition-colors duration-tap ui-press ${
                activeField === 'reps'
                  ? 'bg-surface-2 border-ember-border text-text-1'
                  : 'border-transparent text-text-3'
              }`}
            >
              {repsStr || '0'} Reps
            </button>
          </div>

          {hasHintData && (
            <button
              type="button"
              onClick={() => {
                feedback.detent();
                const wStr = String(formatWeightNumber(progressionHint.weightKg, unit));
                const rStr = String(progressionHint.reps);
                onDraftChange?.((prev) => (
                  prev
                    ? { ...prev, weightStr: wStr, repsStr: rStr, freshWeight: true, freshReps: true }
                    : prev
                ));
                onCommitDraft?.(targetExIdx, targetSetIdx, progressionHint.weightKg, progressionHint.reps);
              }}
              className="min-h-9 px-2 rounded-full font-clock text-caption font-semibold text-ember truncate ui-press /* slop-ok: compact numeric target shortcut */"
            >
              {hasPrevData ? 'Target' : 'Apply'} {formatWeightNumber(progressionHint.weightKg, unit)}×{progressionHint.reps}
            </button>
          )}
        </div>

        <button
          type="button"
          aria-label="Close keypad"
          onClick={() => {
            feedback.tap();
            onCommitAndClose?.();
          }}
          className="min-h-10 px-2.5 -mr-2 text-meta font-semibold text-text-1 inline-flex items-center gap-1 ui-press shrink-0"
        >
          <span>Done</span>
          <X size={15} strokeWidth={skin.iconStroke} />
        </button>
      </div>

      <RirStrip
        setRow={targetSet}
        exIdx={targetExIdx}
        setIdx={targetSetIdx}
        onEffortChange={onEffortChange}
      />

      {/* Spacious 4x4 Hardware Keypad with 2-col Primary Log Action */}
      <div className="px-screen pt-2 pb-0.5 grid grid-cols-4 gap-1.5">
        {['1', '2', '3'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => handleKeyPress(k)}
            className="h-11 rounded-md ui-keycap font-clock text-h3 font-bold text-text-1 flex items-center justify-center ui-press"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-label={`Decrease active value by ${stepDispLabel}`}
          onClick={() => stepActive(-1)}
          className="h-11 rounded-md bg-surface-2 border border-line font-clock text-meta font-semibold text-text-1 flex items-center justify-center ui-press"
        >
          -{stepDispLabel}
        </button>

        {['4', '5', '6'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => handleKeyPress(k)}
            className="h-11 rounded-md ui-keycap font-clock text-h3 font-bold text-text-1 flex items-center justify-center ui-press"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-label={`Increase active value by ${stepDispLabel}`}
          onClick={() => stepActive(1)}
          className="h-11 rounded-md bg-surface-2 border border-line font-clock text-meta font-semibold text-text-1 flex items-center justify-center ui-press"
        >
          +{stepDispLabel}
        </button>

        {['7', '8', '9'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => handleKeyPress(k)}
            className="h-11 rounded-md ui-keycap font-clock text-h3 font-bold text-text-1 flex items-center justify-center ui-press"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-label="Backspace (hold to clear)"
          onPointerDown={handleBackspaceDown}
          onPointerUp={handleBackspaceUp}
          onPointerLeave={() => {
            if (backspaceHoldRef.current) {
              clearTimeout(backspaceHoldRef.current);
              backspaceHoldRef.current = null;
            }
          }}
          className="h-11 rounded-md ui-keycap text-text-1 flex items-center justify-center ui-press"
        >
          <Delete size={17} strokeWidth={skin.iconStroke} />
        </button>

        <button
          type="button"
          disabled={activeField === 'reps'}
          onClick={() => handleKeyPress('.')}
          className={`h-11 rounded-md ui-keycap font-clock text-h3 font-bold text-text-1 flex items-center justify-center ui-press ${
            activeField === 'reps' ? 'opacity-25 cursor-not-allowed' : ''
          }`}
        >
          .
        </button>
        <button
          type="button"
          onClick={() => handleKeyPress('0')}
          className="h-11 rounded-md ui-keycap font-clock text-h3 font-bold text-text-1 flex items-center justify-center ui-press"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => {
            const { wKg, r } = getDraftValues();
            if (!isBodyweight && !(wKg > 0)) {
              feedback.warning();
              switchField('weight');
              onToast?.(`Enter load (${unit.toUpperCase()}) before logging set`);
              return;
            }
            if (r <= 0) {
              feedback.warning();
              switchField('reps');
              onToast?.('Enter reps greater than 0');
              return;
            }
            onCompleteSet?.(targetExIdx, targetSetIdx, wKg, r);
          }}
          className="col-span-2 h-11 rounded-md bg-ember text-ember-ink text-meta font-bold inline-flex items-center justify-center gap-1.5 ui-press"
        >
          <Check size={15} strokeWidth={2.5} />
          <span>{isCompleted ? 'Save' : `Log set ${targetSetIdx + 1}`}</span>
        </button>
      </div>
      </section>
    </div>
  );
}
