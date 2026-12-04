import React, { memo } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { Check, GripVertical, Link2, Plus, StickyNote } from 'lucide-react';
import { feedback } from '../../lib/feedback.js';
import { Sheet, Surface, Button, useSkin } from '../../ui/index.js';

function QueueDragItem({ ex, idx, isSel, hasNext, onJump, onToggleSuperset }) {
  const { skin } = useSkin();
  const dragControls = useDragControls();
  const sets = ex.sets || [];
  const done = sets.filter((s) => s.isCompleted).length;
  const isComplete = sets.length > 0 && done === sets.length;

  return (
    <Reorder.Item
      value={ex}
      dragListener={false}
      dragControls={dragControls}
      className={`p-2 flex items-center gap-1 ${isSel ? 'bg-surface-1' : 'bg-surface-2'}`}
    >
      <button
        type="button"
        aria-label={`Drag to reorder ${ex.name}`}
        onPointerDown={(e) => {
          feedback.reorderGrab();
          dragControls.start(e);
        }}
        className="w-12 h-12 rounded-md flex items-center justify-center text-text-3 touch-none cursor-grab active:cursor-grabbing shrink-0"
      >
        <GripVertical size={17} strokeWidth={skin.iconStroke} />
      </button>

      <button
        type="button"
        onClick={onJump}
        className="flex-1 min-w-0 min-h-12 px-1.5 flex items-center gap-2.5 text-left rounded-md"
      >
        <span
          className={`w-6 h-6 rounded-full font-clock text-caption font-semibold flex items-center justify-center shrink-0 ${
            isComplete
              ? 'bg-green text-green-ink'
              : isSel
                ? 'bg-primary text-primary-ink'
                : 'bg-surface-3 text-text-2'
          }`}
        >
          {isComplete ? <Check size={13} strokeWidth={2.6} /> : String(idx + 1)}
        </span>
        <div className="min-w-0 flex-1">
          <div className={`text-meta leading-snug break-words text-text-1 ${isSel ? 'font-semibold' : 'font-medium'}`}>
            {ex.name}
          </div>
          <div className="flex items-center flex-wrap gap-2 text-caption font-tabular text-text-2">
            <span>{done}/{sets.length} sets</span>
            {ex.supersetGroup && (
              <span className="inline-flex items-center gap-1 text-text-1 font-semibold">
                · <Link2 size={11} strokeWidth={skin.iconStroke} /> Superset {ex.supersetGroup}
              </span>
            )}
          </div>
        </div>
      </button>

      {(ex.supersetGroup || hasNext) && (
        <button
          type="button"
          aria-label={ex.supersetGroup ? `Unlink superset ${ex.supersetGroup}` : 'Superset with next exercise'}
          onClick={onToggleSuperset}
          className={`w-12 h-12 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
            ex.supersetGroup
              ? 'bg-primary border-primary text-primary-ink'
              : 'bg-surface-1 border-line text-text-2'
          }`}
        >
          <Link2 size={16} strokeWidth={skin.iconStroke} />
        </button>
      )}
    </Reorder.Item>
  );
}

const SessionQueueSheet = memo(function SessionQueueSheet({
  isOpen,
  onClose,
  session,
  activeExIdx,
  onUpdateSessionName,
  onUpdateSessionNotes,
  onJumpToExercise,
  onReorderExercises,
  onToggleSuperset,
  onAddExercise,
}) {
  const { skin } = useSkin();
  if (!session) return null;
  const exercises = session.exercises || [];

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={`Session queue (${exercises.length})`}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          icon={<Plus size={16} strokeWidth={skin.iconStroke} />}
          onClick={() => {
            onClose?.();
            onAddExercise?.();
          }}
        >
          Add exercise
        </Button>
      }
    >
      {isOpen ? (
      <div className="space-y-4">
        <div>
          <label className="block text-caption font-medium text-text-2 mb-1.5">Workout name</label>
          <input
            type="text"
            value={session.name || ''}
            onChange={(e) => onUpdateSessionName?.(e.target.value)}
            placeholder="Workout title..."
            className="w-full h-12 px-3.5 rounded-md bg-surface-2 border border-line text-meta font-semibold text-text-1 placeholder:text-text-3"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-caption font-medium text-text-2">
            Exercise order
          </span>

          <Surface level={2} padding="none" className="overflow-hidden">
            <Reorder.Group
              axis="y"
              values={exercises}
              onReorder={(nextOrder) => onReorderExercises?.(nextOrder)}
              className="divide-y divide-line"
            >
              {exercises.map((ex, idx) => (
                <QueueDragItem
                  key={ex.id}
                  ex={ex}
                  idx={idx}
                  isSel={idx === activeExIdx}
                  hasNext={idx < exercises.length - 1}
                  onJump={() => {
                    feedback.select();
                    onJumpToExercise?.(idx);
                    onClose?.();
                  }}
                  onToggleSuperset={() => onToggleSuperset?.(idx)}
                />
              ))}
            </Reorder.Group>
          </Surface>
        </div>

        <Surface level={2} padding="sm" className="flex items-start gap-2.5">
          <StickyNote size={16} strokeWidth={skin.iconStroke} className="text-text-3 mt-1 shrink-0" />
          <textarea
            rows={2}
            value={session.notes || ''}
            onChange={(e) => onUpdateSessionNotes?.(e.target.value)}
            placeholder="Session note..."
            className="w-full bg-transparent text-meta text-text-1 placeholder:text-text-3 resize-none outline-none"
          />
        </Surface>
      </div>
      ) : null}
    </Sheet>
  );
});

export default SessionQueueSheet;
