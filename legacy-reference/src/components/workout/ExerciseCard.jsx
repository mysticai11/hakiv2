import React, { memo } from 'react';
import {
  Check,
  Plus,
  MoreHorizontal,
  Timer,
  ChevronDown,
  ChevronUp,
  GripVertical,
} from 'lucide-react';
import { MUSCLE_META } from '../../data/exercises.js';
import { formatRest } from '../../data/formatters.js';
import { feedback } from '../../lib/feedback.js';
import { Surface, useSkin } from '../../ui/index.js';
import SwipeableSetRow from '../SwipeableSetRow.jsx';

function setBadgeLabel(setRow, idx) {
  if (setRow.setType === 'warmup') return 'W';
  if (setRow.setType === 'dropset') return 'D';
  if (setRow.setType === 'failure') return 'F';
  return String(idx + 1);
}

function setNumeralTone(setRow, isDone, isFocusedRow) {
  if (isDone) return 'text-text-3';
  if (setRow.setType === 'warmup') return 'text-amber';
  if (setRow.setType === 'dropset') return 'text-ember';
  if (setRow.setType === 'failure') return 'text-red';
  if (isFocusedRow) return 'text-text-1';
  return 'text-text-3';
}

function formatRirShort(rirVal) {
  const n = Number(rirVal);
  if (n === 0) return '0';
  if (n >= 3) return '3+';
  return String(n);
}

/**
 * Borderless canvas-native Exercise section with aligned telemetry table
 * and column-locked micro-steppers on any focused set (including completed sets).
 */
const ExerciseCard = memo(function ExerciseCard({
  ex,
  exIdx,
  unit,
  isBW,
  isActive,
  defaultRestSeconds,
  hint,
  hasHint,
  firstIncompleteIdx,
  selectedSetIdx = null,
  isCollapsed,
  canReorder = true,
  isDragActive = false,
  dragOffsetY = 0,
  keypadDraft, // null | { exIdx, setIdx, field, weightStr, repsStr }
  weightStepDisp = 2.5,
  weightStepKg = 2.5,
  onHeaderPointerDown,
  onToggleCollapse,
  onOpenActions,
  onCycleRest,
  onApplyHint,
  onOpenSetOptions,
  onOpenKeypadCell,
  onSelectSet,
  onQuickStepWeight,
  onQuickStepReps,
  onCycleRir,
  onCompleteSet,
  onSwipeDeleteSet,
  onDeleteBlocked,
  onAddSet,
  dispWeight,
}) {
  const { skin } = useSkin();
  const exSets = ex.sets || [];
  const exDoneCount = exSets.filter((s) => s.isCompleted).length;
  const allExDone = exSets.length > 0 && exDoneCount === exSets.length;
  const muscleLabel = (MUSCLE_META[ex.primaryMuscle] || MUSCLE_META.other).label;

  const dragStyle = isDragActive
    ? {
        boxShadow: 'var(--shadow-sheet)',
        borderColor: 'var(--ember)',
        transform: `translate3d(0, ${dragOffsetY.toFixed(1)}px, 0) scale(1.015)`,
        zIndex: 30,
        position: 'relative',
        touchAction: 'none',
      }
    : undefined;

  if (isCollapsed) {
    return (
      <Surface
        id={`workout-ex-${exIdx}`}
        level={isDragActive ? 2 : 1}
        padding="none"
        style={dragStyle}
        className="overflow-hidden"
      >
        <div
          onPointerDown={(e) => {
            if (e.target.closest('[data-drag-grip="true"]')) return;
            onHeaderPointerDown?.(exIdx, e, { immediate: false });
          }}
          className="w-full min-h-14 px-4 py-3 flex items-center justify-between gap-2 select-none"
        >
          {canReorder && (
            <span
              role="button"
              tabIndex={-1}
              data-drag-grip="true"
              aria-label={`Drag to reorder ${ex.name}`}
              onPointerDown={(e) => {
                e.stopPropagation();
                onHeaderPointerDown?.(exIdx, e, { immediate: true });
              }}
              className="w-7 h-10 -ml-2 flex items-center justify-center text-text-3 hover:text-text-1 touch-none cursor-grab active:cursor-grabbing shrink-0 select-none"
            >
              <GripVertical size={16} strokeWidth={skin.iconStroke} />
            </span>
          )}
          <button
            type="button"
            aria-expanded={false}
            aria-label={`Expand completed exercise ${ex.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse(exIdx, false);
            }}
            className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left ui-press"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <span className="w-6 h-6 rounded-full bg-surface-2 border border-line text-text-1 flex items-center justify-center shrink-0">
                <Check size={13} strokeWidth={2.4} />
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-heading text-body font-medium text-text-1 break-words block leading-snug">
                  {ex.name}
                </span>
                <span className="font-clock text-caption text-text-3 block">
                  {exSets.length} {exSets.length === 1 ? 'set' : 'sets'} logged
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {exSets.some((s) => s.livePR) && (
                <span className="font-clock text-caption font-semibold text-ember">
                  PR
                </span>
              )}
              <ChevronDown size={16} strokeWidth={skin.iconStroke} className="text-text-3" />
            </div>
          </button>
        </div>
      </Surface>
    );
  }

  return (
    <section
      id={`workout-ex-${exIdx}`}
      style={dragStyle}
      className={`p-4 transition-colors duration-base ${
        isDragActive || isActive ? 'ui-surface-2' : 'ui-surface-1'
      }`}
    >
      {/* Clean Exercise Header (grip drags immediately; header press-and-hold 200ms reorders) */}
      <div
        onPointerDown={(e) => {
          if (e.target.closest('button') || e.target.closest('[data-drag-grip="true"]')) return;
          onHeaderPointerDown?.(exIdx, e, { immediate: false });
        }}
        className="space-y-1.5 select-none"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-1 min-w-0 flex-1">
            {canReorder && (
              <span
                role="button"
                tabIndex={-1}
                data-drag-grip="true"
                aria-label={`Drag to reorder ${ex.name}`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onHeaderPointerDown?.(exIdx, e, { immediate: true });
                }}
                className="w-7 h-8 -ml-2 flex items-center justify-center text-text-3 hover:text-text-1 touch-none cursor-grab active:cursor-grabbing shrink-0 select-none"
              >
                <GripVertical size={16} strokeWidth={skin.iconStroke} />
              </span>
            )}
            <h2 className="font-heading text-h2 font-medium text-text-1 leading-tight break-words min-w-0 flex-1 pt-0.5">
              {ex.name}
            </h2>
          </div>

          <div className="flex items-center -mr-2 -mt-1 shrink-0">
            {allExDone && (
              <button
                type="button"
                aria-expanded={true}
                aria-label={`Collapse ${ex.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  feedback.tap();
                  onToggleCollapse(exIdx, true);
                }}
                className="w-10 h-10 flex items-center justify-center text-text-3 ui-press"
              >
                <ChevronUp size={16} strokeWidth={1.5} />
              </button>
            )}
            <button
              type="button"
              aria-label={`Exercise actions for ${ex.name}`}
              onClick={(e) => {
                e.stopPropagation();
                feedback.tap();
                onOpenActions(exIdx);
              }}
              className="w-10 h-10 flex items-center justify-center text-text-2 ui-press"
            >
              <MoreHorizontal size={18} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-caption text-text-3">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span>
              {muscleLabel}
              {ex.repsTarget ? ` · ${ex.repsTarget} reps` : ''}
            </span>
            {ex.supersetGroup && (
              <span className="font-clock text-ember font-medium shrink-0">
                Superset {ex.supersetGroup}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCycleRest(exIdx);
            }}
            aria-label={`Rest timer for ${ex.name} (${formatRest(ex.restSeconds || defaultRestSeconds)})`}
            className="inline-flex items-center gap-1 font-clock text-caption text-text-3 hover:text-text-1 shrink-0 ui-press"
          >
            <Timer size={12} strokeWidth={1.5} />
            <span>{formatRest(ex.restSeconds || defaultRestSeconds)}</span>
          </button>
        </div>

        {isActive && hasHint && firstIncompleteIdx >= 0 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onApplyHint(exIdx, firstIncompleteIdx, hint);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-1 border border-ember-border font-clock text-caption font-medium text-ember ui-press"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
              <span>Apply target: {exIsBWLabel(isBW, hint.weightKg, dispWeight)}{isBW && !(Number(hint.weightKg) > 0) ? '' : ` ${unit}`} × {hint.reps}</span>
            </button>
          </div>
        )}
      </div>

      {/* Column Headers */}
      <div className="mt-3.5 pb-1.5 border-b border-line flex items-center gap-2 font-clock text-caption text-text-3">
        <span className="w-8 text-left shrink-0">Set</span>
        <span className="flex-1 min-w-0 text-left">Prev</span>
        <span className="w-20 text-center shrink-0">{isBW ? 'Add' : unit}</span>
        <span className="w-16 text-center shrink-0">Reps</span>
        <span className="w-11 text-center shrink-0">Done</span>
      </div>

      {/* Set Rows */}
      <div className="divide-y divide-line">
        {exSets.map((setRow, setIdx) => {
          const isDone = Boolean(setRow.isCompleted);
          const isTargetedRow = Boolean(keypadDraft && keypadDraft.exIdx === exIdx && keypadDraft.setIdx === setIdx);
          const isEditingW = isTargetedRow && keypadDraft.field === 'weight';
          const isEditingR = isTargetedRow && keypadDraft.field === 'reps';

          const isFocusedRow = selectedSetIdx !== null
            ? setIdx === selectedSetIdx
            : Boolean(isActive && setIdx === firstIncompleteIdx && !isDone);
          const showQuickAdjust = Boolean(isFocusedRow);

          const rowPrev = ex.previousSets?.[setIdx] || null;
          const hasRowPrev = Boolean(rowPrev && (isBW || Number(rowPrev.weightKg) > 0));
          const weightKgVal = Number(setRow.weightKg) || 0;

          let wLabel;
          if (isTargetedRow) {
            if (isBW) {
              const draftNum = parseFloat(keypadDraft.weightStr);
              wLabel = Number.isFinite(draftNum) && draftNum > 0 ? `+${keypadDraft.weightStr}` : 'BW';
            } else {
              wLabel = keypadDraft.weightStr || '0';
            }
          } else {
            wLabel = isBW
              ? (weightKgVal > 0 ? `+${dispWeight(weightKgVal)}` : 'BW')
              : (weightKgVal > 0 ? dispWeight(weightKgVal) : '—');
          }

          const rLabel = isTargetedRow
            ? (keypadDraft.repsStr || '0')
            : (setRow.reps != null && Number(setRow.reps) > 0 ? String(setRow.reps) : '0');

          return (
            <div
              key={setRow.id || setIdx}
              className={
                isFocusedRow
                  ? `${isActive ? 'bg-surface-1' : 'bg-surface-2'} -mx-2.5 px-2.5 rounded-md my-1 border border-line transition-colors duration-base`
                  : 'transition-colors duration-base'
              }
            >
              <SwipeableSetRow
                isCompleted={isDone}
                canDelete={exSets.length > 1}
                onSwipeComplete={() => onCompleteSet(exIdx, setIdx, true)}
                onSwipeDelete={() => onSwipeDeleteSet(exIdx, setIdx)}
                onDeleteBlocked={onDeleteBlocked}
              >
                <div
                  id={`set-row-${exIdx}-${setIdx}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectSet?.(exIdx, setIdx);
                  }}
                  className={`py-2 flex items-center gap-2 cursor-pointer transition-opacity duration-tap ${
                    isDone && !isFocusedRow ? 'opacity-65' : ''
                  }`}
                >
                  {/* 1. Set Numeral + 6px focus indicator dot */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      feedback.tap();
                      onOpenSetOptions(exIdx, setIdx);
                    }}
                    aria-label={`${ex.name} Set ${setIdx + 1} options`}
                    className={`w-8 h-10 font-clock text-meta font-medium flex items-center gap-1.5 justify-start shrink-0 ui-press ${setNumeralTone(
                      setRow,
                      isDone,
                      isFocusedRow
                    )}`}
                  >
                    {isFocusedRow && (
                      <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
                    )}
                    <span>{setBadgeLabel(setRow, setIdx)}</span>
                  </button>

                  {/* 2. Previous + inline RIR / PR tags */}
                  <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="font-clock text-caption text-text-3 break-all">
                      {hasRowPrev
                        ? `${isBW && !(Number(rowPrev.weightKg) > 0) ? 'BW' : dispWeight(rowPrev.weightKg)}×${rowPrev.reps}`
                        : '—'}
                    </span>
                    {setRow.effortSelected && setRow.setType !== 'warmup' && (
                      <span className="font-clock text-caption font-medium text-text-2 shrink-0">
                        RIR {formatRirShort(setRow.rir)}
                      </span>
                    )}
                    {(setRow.livePR || setRow.isPR) && (
                      <span
                        key={`pr-${setRow.id || setIdx}-${isDone}`}
                        className="haki-pr-pulse font-clock text-caption font-medium text-ember shrink-0"
                      >
                        PR
                      </span>
                    )}
                  </div>

                  {/* 3. Weight Cell (boxed only when focused or editing) */}
                  <button
                    type="button"
                    aria-label={`Edit weight for set ${setIdx + 1} of ${ex.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenKeypadCell(exIdx, setIdx, 'weight');
                    }}
                    className={`w-20 h-11 px-2 rounded-md border flex items-center justify-center font-clock text-body font-medium shrink-0 ui-press transition-colors duration-tap ${
                      isEditingW
                        ? 'bg-surface-2 border-ember text-text-1'
                        : isFocusedRow
                          ? 'bg-surface-2 border-line-strong text-text-1'
                          : isDone
                            ? 'bg-transparent border-transparent text-text-2'
                            : 'bg-transparent border-transparent text-text-1'
                    }`}
                  >
                    {wLabel}
                  </button>

                  {/* 4. Reps Cell (boxed only when focused or editing) */}
                  <button
                    type="button"
                    aria-label={`Edit reps for set ${setIdx + 1} of ${ex.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenKeypadCell(exIdx, setIdx, 'reps');
                    }}
                    className={`w-16 h-11 px-2 rounded-md border flex items-center justify-center font-clock text-body font-medium shrink-0 ui-press transition-colors duration-tap ${
                      isEditingR
                        ? 'bg-surface-2 border-ember text-text-1'
                        : isFocusedRow
                          ? 'bg-surface-2 border-line-strong text-text-1'
                          : isDone
                            ? 'bg-transparent border-transparent text-text-2'
                            : 'bg-transparent border-transparent text-text-1'
                    }`}
                  >
                    {rLabel}
                  </button>

                  {/* 5. Circular Checkmark with 180ms stroke draw */}
                  <button
                    type="button"
                    aria-label={
                      isDone
                        ? `Uncheck set ${setIdx + 1} of ${ex.name}`
                        : `Complete set ${setIdx + 1} of ${ex.name}`
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      onCompleteSet(exIdx, setIdx, null);
                    }}
                    className="w-11 h-11 flex items-center justify-center shrink-0 ui-press"
                  >
                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors duration-base ${
                        isDone
                          ? 'bg-primary text-primary-ink'
                          : isFocusedRow
                            ? 'bg-ember-soft border border-ember text-ember'
                            : 'border border-line-strong text-text-3'
                      }`}
                    >
                      {isDone ? (
                        <svg key={`chk-${setRow.id || setIdx}`} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path
                            className="haki-check-stroke"
                            d="M5 12.5l4.5 4.5L19 7.5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : (
                        <Check size={16} strokeWidth={1.5} />
                      )}
                    </span>
                  </button>
                </div>
              </SwipeableSetRow>

              {/* Column-Aligned Micro-Steppers */}
              {showQuickAdjust && (
                <div className="pb-2.5 pt-1 flex items-center gap-2">
                  <div className="flex-1 min-w-0 flex items-center">
                    {setRow.setType !== 'warmup' && (
                    <button
                      type="button"
                      aria-label={`Cycle RIR for set ${setIdx + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleRir?.(exIdx, setIdx);
                      }}
                      className={`touch-48 min-h-8 px-2.5 rounded-full font-clock text-caption font-semibold ui-press ${
                        setRow.effortSelected
                          ? 'bg-surface-2 border border-ember-border text-text-1'
                          : 'bg-surface-2 text-text-3'
                      }`}
                    >
                      {setRow.effortSelected ? `RIR ${formatRirShort(setRow.rir)}` : 'RIR —'}
                    </button>
                    )}
                  </div>

                  {/* Under KG */}
                  <div className="h-10 w-20 shrink-0 rounded-full bg-surface-2 border border-line grid grid-cols-2 divide-x divide-line overflow-visible">
                    <button
                      type="button"
                      aria-label={`Decrease weight for set ${setIdx + 1} by ${weightStepDisp}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickStepWeight?.(exIdx, setIdx, -weightStepKg);
                      }}
                      className="touch-y-48 flex items-center justify-center font-clock text-meta font-semibold text-text-2 hover:text-text-1 ui-press"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={`Increase weight for set ${setIdx + 1} by ${weightStepDisp}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickStepWeight?.(exIdx, setIdx, weightStepKg);
                      }}
                      className="touch-y-48 flex items-center justify-center font-clock text-meta font-semibold text-text-2 hover:text-text-1 ui-press"
                    >
                      +
                    </button>
                  </div>

                  {/* Under REPS */}
                  <div className="h-10 w-16 shrink-0 rounded-full bg-surface-2 border border-line grid grid-cols-2 divide-x divide-line overflow-visible">
                    <button
                      type="button"
                      aria-label={`Decrease reps for set ${setIdx + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickStepReps?.(exIdx, setIdx, -1);
                      }}
                      className="touch-y-48 flex items-center justify-center font-clock text-meta font-semibold text-text-2 hover:text-text-1 ui-press"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      aria-label={`Increase reps for set ${setIdx + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickStepReps?.(exIdx, setIdx, 1);
                      }}
                      className="touch-y-48 flex items-center justify-center font-clock text-meta font-semibold text-text-2 hover:text-text-1 ui-press"
                    >
                      +
                    </button>
                  </div>

                  {/* Spacer under Check */}
                  <span className="w-11 shrink-0" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quiet Borderless Footer */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onAddSet(exIdx);
        }}
        className="w-full min-h-10 mt-1 text-caption font-semibold text-text-3 hover:text-text-1 inline-flex items-center justify-center gap-1.5 ui-press"
      >
        <Plus size={14} strokeWidth={skin.iconStroke} />
        <span>Add set</span>
      </button>
    </section>
  );
});

function exIsBWLabel(isBW, weightKg, dispWeight) {
  return isBW && !(Number(weightKg) > 0) ? 'BW' : dispWeight(weightKg);
}

export default ExerciseCard;
