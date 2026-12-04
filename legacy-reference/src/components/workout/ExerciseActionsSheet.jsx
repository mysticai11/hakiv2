import React, { memo } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  Check,
  Link2,
  ListOrdered,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { ListRow, Sheet } from '../../ui/index.js';

const ExerciseActionsSheet = memo(function ExerciseActionsSheet({
  exIdx,
  exercise,
  totalExercises,
  hasInspectLift = false,
  onClose,
  onSwap,
  onLogAllSets,
  onAddExercise,
  onInspectLift,
  onToggleSuperset,
  onOpenPlateCalc,
  onOpenQueue,
  onMoveUp,
  onMoveDown,
  onRemoveExercise,
}) {
  const isOpen = exIdx !== null && Boolean(exercise);
  const allExDone = exercise ? (exercise.sets || []).length > 0 && exercise.sets.every((s) => s.isCompleted) : false;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={exercise?.name || 'Exercise actions'}
    >
      {isOpen && exercise ? (
        <div className="space-y-4">
          {/* Quick-action 2-column row */}
          <div className={`grid gap-2.5 ${allExDone ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={() => onSwap?.(exIdx, exercise.exerciseId)}
              className="min-h-12 px-3.5 rounded-md bg-surface-2 border border-line text-meta font-medium text-text-1 inline-flex items-center justify-center gap-2 ui-press"
            >
              <ArrowLeftRight size={16} strokeWidth={1.5} className="text-text-2 shrink-0" />
              <span>{exercise.alternates?.length ? 'Swap / Alt' : 'Swap lift'}</span>
            </button>
            {!allExDone && (
              <button
                type="button"
                onClick={() => onLogAllSets?.(exIdx)}
                className="min-h-12 px-3.5 rounded-md bg-surface-2 border border-line text-meta font-medium text-text-1 inline-flex items-center justify-center gap-2 ui-press"
              >
                <Check size={16} strokeWidth={1.5} className="text-ember shrink-0" />
                <span>Log all {exercise.sets?.length || 0} sets</span>
              </button>
            )}
          </div>

          {/* Secondary compact options */}
          <div className="divide-y divide-line border-t border-line">
            <ListRow
              leading={<Plus size={17} strokeWidth={1.5} />}
              title="Add exercise"
              onPress={onAddExercise}
            />
            {hasInspectLift && (
              <ListRow
                leading={<TrendingUp size={17} strokeWidth={1.5} />}
                title="View history & PRs"
                onPress={() => onInspectLift?.({ key: exercise.exerciseId || exercise.id || exercise.name, name: exercise.name })}
              />
            )}
            {(exercise.supersetGroup || exIdx < totalExercises - 1) && (
              <ListRow
                leading={<Link2 size={17} strokeWidth={1.5} />}
                title={exercise.supersetGroup ? `Unlink superset ${exercise.supersetGroup}` : 'Pair superset with next lift'}
                onPress={() => onToggleSuperset?.(exIdx)}
              />
            )}
            {String(exercise.equipment || '').toLowerCase() === 'barbell' && (
              <ListRow
                leading={<Calculator size={17} strokeWidth={1.5} />}
                title="Barbell plate breakdown"
                onPress={() => onOpenPlateCalc?.(Number(exercise.sets?.[0]?.weightKg) || 60)}
              />
            )}
            <ListRow
              leading={<ListOrdered size={17} strokeWidth={1.5} />}
              title="Session queue & notes"
              onPress={onOpenQueue}
            />
            {exIdx > 0 && (
              <ListRow
                leading={<ArrowUp size={17} strokeWidth={1.5} />}
                title="Move up in session"
                onPress={() => onMoveUp?.(exIdx)}
              />
            )}
            {exIdx < totalExercises - 1 && (
              <ListRow
                leading={<ArrowDown size={17} strokeWidth={1.5} />}
                title="Move down in session"
                onPress={() => onMoveDown?.(exIdx)}
              />
            )}
          </div>

          <div className="pt-1 border-t border-line">
            <ListRow
              destructive
              leading={<Trash2 size={17} strokeWidth={1.5} />}
              title="Remove exercise"
              onPress={() => onRemoveExercise?.(exIdx)}
            />
          </div>
        </div>
      ) : null}
    </Sheet>
  );
});

export default ExerciseActionsSheet;
