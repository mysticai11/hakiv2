import React, { useState } from 'react';
import { Sheet, SegmentedControl, Surface, ListRow, Button } from '../ui/index.js';

const SET_TYPES = [
  { id: 'working', label: 'Working' },
  { id: 'warmup', label: 'Warmup' },
  { id: 'dropset', label: 'Drop' },
  { id: 'failure', label: 'Failure' },
];

export default function SetOptionsSheet({
  isOpen,
  onClose,
  exerciseName = 'Exercise',
  setIndex = 0,
  set = {},
  canDelete = true,
  onSetTypeChange,
  onNoteChange,
  onInsertWarmupRamp,
  onDuplicateSet,
  onResetSet,
  onDeleteSet,
}) {
  const currentType = set.setType || 'working';
  const [noteText, setNoteText] = useState(set.note || '');
  const syncKey = isOpen ? `${set?.id || ''}:${setIndex}:${set.note || ''}` : null;
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);

  if (syncKey !== null && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setNoteText(set.note || '');
  } else if (syncKey === null && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={`${exerciseName} · Set ${setIndex + 1}`}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          onClick={() => {
            if (noteText !== (set.note || '')) onNoteChange?.(noteText);
            onClose();
          }}
        >
          Done
        </Button>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="block text-caption font-medium text-text-2 mb-2">Set type</span>
          <SegmentedControl
            options={SET_TYPES}
            value={currentType}
            onChange={(next) => {
              onSetTypeChange?.(next);
            }}
          />
        </div>

        <div>
          <label className="block text-caption font-medium text-text-2 mb-1.5">Set note</label>
          <input
            type="text"
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onBlur={() => onNoteChange?.(noteText)}
            placeholder="Optional set note..."
            className="w-full h-12 px-3.5 rounded-md ui-well border border-line text-meta text-text-1 placeholder:text-text-3"
          />
        </div>

        <Surface level={1} divided padding="none" className="overflow-hidden">
          {onInsertWarmupRamp && (
            <ListRow
              title="Insert 3-step warmup ramp"
              value="50% · 70% · 90%"
              onPress={() => {
                onInsertWarmupRamp();
                onClose();
              }}
            />
          )}
          {onDuplicateSet && (
            <ListRow
              title="Duplicate set"
              value="Copy load & reps"
              onPress={() => {
                onDuplicateSet();
                onClose();
              }}
            />
          )}
          {onResetSet && (
            <ListRow
              title="Reset completion"
              value="Clear"
              onPress={() => {
                onResetSet();
                onClose();
              }}
            />
          )}
          {canDelete && onDeleteSet && (
            <ListRow
              destructive
              title={`Delete set ${setIndex + 1}`}
              value="Remove"
              onPress={() => {
                onDeleteSet();
                onClose();
              }}
            />
          )}
        </Surface>
      </div>
    </Sheet>
  );
}
