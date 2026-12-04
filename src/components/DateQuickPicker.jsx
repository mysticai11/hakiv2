import React from 'react';
import { Calendar } from 'lucide-react';
import { getLocalDateKey } from '../data/store.js';

function getPreviousDateKey(dateKey) {
  const [y, m, d] = String(dateKey || '').split('-').map(Number);
  if (!y || !m || !d) return getLocalDateKey();
  const prev = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
  return `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}-${String(prev.getUTCDate()).padStart(2, '0')}`;
}

export default function DateQuickPicker({ value, onChange, maxDate = getLocalDateKey(), label = 'Date' }) {
  const todayKey = getLocalDateKey();
  const yesterdayKey = getPreviousDateKey(todayKey);

  const isToday = value === todayKey;
  const isYesterday = value === yesterdayKey;

  return (
    <div className="flex items-center flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onChange?.(todayKey)}
        className={`h-11 px-3.5 rounded-full text-caption font-semibold border transition-colors ui-press ${
          isToday
            ? 'bg-primary border-primary text-primary-ink'
            : 'bg-surface-2 border-line text-text-2'
        }`}
      >
        Today
      </button>
      <button
        type="button"
        onClick={() => onChange?.(yesterdayKey)}
        className={`h-11 px-3.5 rounded-full text-caption font-semibold border transition-colors ui-press ${
          isYesterday
            ? 'bg-primary border-primary text-primary-ink'
            : 'bg-surface-2 border-line text-text-2'
        }`}
      >
        Yesterday
      </button>
      <label
        className={`relative h-11 px-3.5 rounded-full text-caption font-clock font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ui-press ${
          !isToday && !isYesterday
            ? 'bg-primary border-primary text-primary-ink'
            : 'bg-surface-2 border-line text-text-2'
        }`}
      >
        <Calendar size={13} />
        <span>{!isToday && !isYesterday ? value.slice(5) : 'Pick'}</span>
        <input
          type="date"
          value={value}
          max={maxDate}
          onChange={(e) => { if (e.target.value) onChange?.(e.target.value); }}
          aria-label={label}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
        />
      </label>
    </div>
  );
}
