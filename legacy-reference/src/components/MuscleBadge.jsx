import React from 'react';
import { MUSCLE_META } from '../data/exercises.js';

export default function MuscleBadge({ muscle = 'other', compact = false }) {
  const meta = MUSCLE_META[muscle] || MUSCLE_META.other;
  if (compact) {
    return (
      <span className="inline-flex items-center text-caption font-medium text-text-2">
        <span>{meta.label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-1 rounded-sm bg-surface-2 border border-line text-caption font-semibold text-text-2">
      <span>{meta.label}</span>
    </span>
  );
}
