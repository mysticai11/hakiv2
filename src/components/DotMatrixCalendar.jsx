import React, { useState, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { getLocalDateKey } from '../data/store.js';

const ROW_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function formatCellDate(dateKey) {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * 8-Week x 7-Day Architectural Matrix
 * Interactive tactile LED surface with pointer scrubbing and day-level workout inspection.
 */
export default function DotMatrixCalendar({ workouts = [], onInspectDay = null }) {
  const [selectedKey, setSelectedKey] = useState(null);
  const gridRef = useRef(null);
  const lastHapticKeyRef = useRef(null);

  const countsByDay = new Map();
  const namesByDay = new Map();
  for (const w of workouts) {
    if (!w?.dateKey) continue;
    const hasCompleted = (w.exercises || []).some(ex =>
      (ex.sets || []).some(s => s.isCompleted !== false)
    );
    if (!hasCompleted) continue;
    countsByDay.set(w.dateKey, (countsByDay.get(w.dateKey) || 0) + 1);
    if (!namesByDay.has(w.dateKey) && w.name) {
      namesByDay.set(w.dateKey, w.name);
    }
  }

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const jsDay = now.getDay();
  const mondayOffset = jsDay === 0 ? -6 : 1 - jsDay;
  const currentMonday = new Date(now);
  currentMonday.setDate(now.getDate() + mondayOffset);

  const weeks = [];
  let prevMonth = '';
  for (let wIdx = 7; wIdx >= 0; wIdx--) {
    const startOfWeek = new Date(currentMonday);
    startOfWeek.setDate(currentMonday.getDate() - wIdx * 7);
    const monthShort = startOfWeek.toLocaleDateString('en-US', { month: 'short' });
    const monthLabel = monthShort !== prevMonth ? monthShort : '';
    prevMonth = monthShort;

    const days = [];
    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const d = new Date(startOfWeek);
      d.setDate(startOfWeek.getDate() + dIdx);
      const dk = getLocalDateKey(d);
      days.push({
        dateKey: dk,
        count: countsByDay.get(dk) || 0,
        workoutName: namesByDay.get(dk) || null,
        isToday: dk === todayKey,
        isFuture: dk > todayKey,
      });
    }
    weeks.push({ monthLabel, days });
  }

  const flatDayMap = new Map();
  for (const w of weeks) {
    for (const d of w.days) flatDayMap.set(d.dateKey, d);
  }
  const activeDay = selectedKey ? flatDayMap.get(selectedKey) : null;

  const pickCellFromPointer = (clientX, clientY, allowToggle = false) => {
    const el = gridRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const col = Math.max(0, Math.min(7, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.max(0, Math.min(6, Math.floor(((clientY - rect.top) / rect.height) * 7)));
    const cell = weeks[col]?.days?.[row];
    if (!cell || cell.isFuture) return;
    if (allowToggle && selectedKey === cell.dateKey) {
      setSelectedKey(null);
      lastHapticKeyRef.current = null;
      return;
    }
    if (lastHapticKeyRef.current !== cell.dateKey) {
      lastHapticKeyRef.current = cell.dateKey;
    }
    setSelectedKey(cell.dateKey);
  };

  return (
    <div className="space-y-2">
      <div className="space-y-1.5" role="region" aria-label="8-week training matrix">
        {/* Clean Month Markers */}
        <div className="flex items-center gap-3">
          <span className="w-4 shrink-0" aria-hidden="true" />
          <div className="flex-1 grid grid-cols-8 gap-1.5 text-caption font-semibold text-text-3">
            {weeks.map((week, idx) => (
              <span key={idx} className="overflow-hidden text-center">
                {week.monthLabel}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-stretch gap-2.5">
          {/* Weekday Row Legend */}
          <div className="flex flex-col justify-between py-0.5 shrink-0">
            {ROW_DAYS.map((label, idx) => (
              <span key={idx} className="w-4 text-caption font-clock font-semibold leading-none text-text-3 h-4 flex items-center justify-center">
                {label}
              </span>
            ))}
          </div>

          {/* 8 Columns x 7 Proportional Hardware LED Cells (Touch-Scrubbable) */}
          <div
            ref={gridRef}
            data-no-tab-swipe="true"
            onPointerDown={(e) => {
              if (e.button && e.button !== 0) return;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              pickCellFromPointer(e.clientX, e.clientY, true);
            }}
            onPointerMove={(e) => {
              if (e.buttons !== 1 && e.pointerType === 'mouse') return;
              if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                pickCellFromPointer(e.clientX, e.clientY, false);
              }
            }}
            className="flex-1 grid grid-cols-8 gap-2 touch-none cursor-pointer select-none py-0.5"
          >
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col justify-between items-center gap-1.5 pointer-events-none">
                {week.days.map((day) => {
                  const isSel = selectedKey === day.dateKey;
                  const bg = day.count >= 2
                    ? 'var(--primary)'
                    : day.count > 0
                      ? 'var(--text-secondary)'
                      : day.isFuture
                        ? 'var(--surface-2)'
                        : 'var(--surface-2)';
                  return (
                    <span
                      key={day.dateKey}
                      title={`${day.dateKey}: ${day.count} workout${day.count === 1 ? '' : 's'}`}
                      className={`w-4 h-4 rounded-sm block transition-transform duration-fast ${isSel ? 'scale-125' : ''}`}
                      style={{
                        backgroundColor: bg,
                        opacity: day.isFuture && day.count === 0 ? 0.35 : day.count === 1 ? 0.78 : day.count >= 2 ? 1 : 0.72,
                        outline: isSel
                          ? '2px solid var(--primary)'
                          : day.isToday
                            ? '1.5px solid var(--hairline-strong)'
                            : undefined,
                        outlineOffset: isSel || day.isToday ? '1.5px' : undefined,
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {activeDay && (
        <div className="flex items-center justify-between flex-wrap gap-2 pt-1 text-caption">
          <div className="min-w-0 flex items-center flex-wrap gap-2 text-text-2">
            <span
              className="w-2 h-2 rounded-sm shrink-0"
              style={{ backgroundColor: activeDay.count > 0 ? 'var(--primary)' : 'var(--surface-3)' }}
            />
            <span className="font-semibold text-[var(--text-primary)]">
              {formatCellDate(activeDay.dateKey)}
            </span>
            <span className="break-words font-tabular">
              {activeDay.count > 0
                ? (activeDay.workoutName ? `· ${activeDay.workoutName}` : `· ${activeDay.count} session${activeDay.count === 1 ? '' : 's'}`)
                : '· Rest day'}
            </span>
          </div>
          {onInspectDay && (
            <button
              type="button"
              onClick={() => {
                onInspectDay(activeDay.dateKey);
              }}
              className="h-12 -my-3 px-3 rounded-full text-caption font-semibold text-text-1 inline-flex items-center gap-0.5 shrink-0"
            >
              <span>{activeDay.count > 0 ? 'Open' : 'Calendar'}</span>
              <ChevronRight size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
