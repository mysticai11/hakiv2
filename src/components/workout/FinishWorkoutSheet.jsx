import React, { memo } from 'react';
import { AlertTriangle, Check, Trash2 } from 'lucide-react';
import { Button, Sheet, Surface, useSkin } from '../../ui/index.js';
import DateQuickPicker from '../DateQuickPicker.jsx';

const FinishWorkoutSheet = memo(function FinishWorkoutSheet({
  isOpen,
  onClose,
  sessionName,
  completedSets,
  totalSets,
  hardSetsCompleted,
  totalVolumeKg,
  volumeCompact,
  finishDate,
  onFinishDateChange,
  finishMinutes,
  onFinishMinutesChange,
  onSnapDurationBy,
  finishNotes,
  onFinishNotesChange,
  confirmDiscard,
  onSaveWorkout,
  onDiscardWorkout,
  onDiscardEmpty,
}) {
  const { skin } = useSkin();
  const isShortOrIncomplete =
    (parseInt(finishMinutes, 10) || 0) < 5 || (totalSets > 0 && completedSets / totalSets < 0.5);

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={completedSets === 0 ? 'Discard empty workout?' : 'Finish workout'}
      footer={
        completedSets === 0 ? (
          <div className="space-y-2.5">
            <Button
              variant="destructive"
              size="lg"
              fullWidth
              icon={<Trash2 size={16} strokeWidth={skin.iconStroke} />}
              onClick={onDiscardEmpty}
            >
              Discard empty workout
            </Button>
            <Button variant="secondary" fullWidth onClick={onClose}>
              Keep training
            </Button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              icon={<Check size={16} strokeWidth={2.4} />}
              onClick={onSaveWorkout}
            >
              Save workout
            </Button>
            <Button
              variant={confirmDiscard ? 'destructive' : 'ghost'}
              fullWidth
              onClick={onDiscardWorkout}
            >
              {confirmDiscard ? 'Tap again to confirm discard' : 'Discard workout'}
            </Button>
          </div>
        )
      }
    >
      {isOpen ? (completedSets === 0 ? (
        <p className="text-body text-text-2 leading-relaxed">
          No completed sets logged in <strong className="text-text-1 font-medium">{sessionName || 'this workout'}</strong> yet.
        </p>
      ) : (
        <div className="space-y-4">
          {isShortOrIncomplete && (
            <Surface level={2} padding="sm" className="flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber shrink-0 mt-0.5" />
              <div className="text-meta text-text-1 leading-snug">
                <strong className="font-semibold">Short session:</strong> {completedSets} of {totalSets} sets done
                {(parseInt(finishMinutes, 10) || 0) < 5 ? ' · under 5 min.' : '.'}
              </div>
            </Surface>
          )}

          <Surface level="well" padding="sm" className="grid grid-cols-3 divide-x divide-line text-center">
            <div>
              <span className="text-caption text-text-3 block">Duration</span>
              <span className="font-clock text-h3 font-semibold text-text-1">{finishMinutes || '1'}m</span>
            </div>
            <div>
              <span className="text-caption text-text-3 block">Working sets</span>
              <span className="font-clock text-h3 font-semibold text-text-1">{hardSetsCompleted}</span>
            </div>
            <div>
              <span className="text-caption text-text-3 block">Volume</span>
              <span className="font-clock text-h3 font-semibold text-text-1">
                {totalVolumeKg > 0 ? volumeCompact : 'BW'}
              </span>
            </div>
          </Surface>

          <div className="divide-y divide-line">
            <div className="py-3 flex items-center justify-between gap-2 flex-wrap">
              <span className="text-meta font-medium text-text-1">Workout date</span>
              <DateQuickPicker value={finishDate} onChange={onFinishDateChange} label="Workout date" />
            </div>

            <div className="py-3 flex items-center justify-between gap-3">
              <span className="text-meta font-medium text-text-1">Duration (min)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease duration to previous 5-minute step"
                  onClick={() => onSnapDurationBy(-5)}
                  className="w-12 h-12 rounded-md bg-surface-2 font-clock text-caption font-semibold text-text-1 ui-press"
                >
                  -5
                </button>
                <input
                  type="number"
                  min="1"
                  max="600"
                  inputMode="numeric"
                  aria-label="Session duration in minutes"
                  value={finishMinutes}
                  onChange={(e) => onFinishMinutesChange(e.target.value)}
                  onBlur={() => {
                    const n = parseInt(finishMinutes, 10);
                    onFinishMinutesChange(String(!n || n < 1 ? 1 : Math.min(600, n)));
                  }}
                  className="w-16 h-12 rounded-md bg-surface-2 text-center font-clock text-body font-semibold text-text-1"
                />
                <button
                  type="button"
                  aria-label="Increase duration to next 5-minute step"
                  onClick={() => onSnapDurationBy(5)}
                  className="w-12 h-12 rounded-md bg-surface-2 font-clock text-caption font-semibold text-text-1 ui-press"
                >
                  +5
                </button>
              </div>
            </div>

            <div className="pt-3">
              <label className="block text-meta font-medium text-text-1 mb-1.5">Notes</label>
              <textarea
                rows={2}
                value={finishNotes}
                onChange={(e) => onFinishNotesChange(e.target.value)}
                placeholder="Optional note..."
                className="w-full p-3 rounded-md bg-surface-2 text-meta text-text-1 placeholder:text-text-3 resize-none"
              />
            </div>
          </div>
        </div>
      )) : null}
    </Sheet>
  );
});

export default FinishWorkoutSheet;
