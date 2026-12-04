import React, { memo, useState } from 'react';
import {
  ANATOMY_VIEWBOX,
  FRONT_BODY_SHELL,
  BACK_BODY_SHELL,
  FRONT_DETAIL_PATHS,
  BACK_DETAIL_PATHS,
  FRONT_MUSCLE_PATHS,
  BACK_MUSCLE_PATHS,
} from '../data/anatomyPaths.js';

const StaticShellLayer = memo(function StaticShellLayer({ shellPaths, prefix }) {
  return shellPaths.map((d, i) => (
    <path
      key={`${prefix}-shell-${i}`}
      d={d}
      fill="var(--surface-2)"
      stroke="var(--hairline-strong)"
      strokeWidth="1.0"
      strokeLinejoin="round"
    />
  ));
});

const StaticDetailLayer = memo(function StaticDetailLayer({ detailPaths, prefix }) {
  return detailPaths.map((d, i) => (
    <path
      key={`${prefix}-det-${i}`}
      d={d}
      fill="none"
      stroke="var(--hairline-strong)"
      strokeWidth="0.6"
      strokeLinecap="round"
      opacity="0.48"
      pointerEvents="none"
    />
  ));
});

const MUSCLE_PILLS = [
  { id: 'chest', label: 'Chest' },
  { id: 'back', label: 'Back' },
  { id: 'shoulders', label: 'Shoulders' },
  { id: 'quads', label: 'Quads' },
  { id: 'hamstrings', label: 'Hamstrings' },
  { id: 'glutes', label: 'Glutes' },
  { id: 'biceps', label: 'Biceps' },
  { id: 'triceps', label: 'Triceps' },
  { id: 'calves', label: 'Calves' },
  { id: 'core', label: 'Core' },
];

const RED_RAMP = ['var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)', 'var(--heat-4)'];

/**
 * Anatomical Anterior & Posterior Muscle Map
 * Monochrome neutral when idle; 4-stop single-hue red ramp normalized across active muscles.
 */
function BodyHeatmapSvg({
  muscleBreakdown = [],
  selectedMuscleId: controlledMuscleId = undefined,
  onSelectMuscle = null,
}) {
  const [internalMuscleId, setInternalMuscleId] = useState('chest');
  const selectedMuscleId = controlledMuscleId !== undefined ? controlledMuscleId : internalMuscleId;

  const byId = new Map(muscleBreakdown.map(m => [m.id, m]));
  const maxSets = Math.max(1, ...muscleBreakdown.map(m => Number(m?.sets) || 0));
  const selected = selectedMuscleId ? (byId.get(selectedMuscleId) || { id: selectedMuscleId, label: selectedMuscleId, sets: 0, target: 8, pct: 0 }) : null;

  const fillFor = (muscleId) => {
    const row = byId.get(muscleId);
    const sets = Number(row?.sets) || 0;
    if (!row || sets <= 0) return 'var(--surface-3)';
    const rel = sets / maxSets;
    if (rel >= 0.78) return RED_RAMP[3];
    if (rel >= 0.45) return RED_RAMP[2];
    if (rel >= 0.20) return RED_RAMP[1];
    return RED_RAMP[0];
  };

  const fillOpacityFor = (muscleId) => {
    const row = byId.get(muscleId);
    if (!row || row.sets <= 0) return 0.44;
    return 0.96;
  };

  const strokeFor = (muscleId) =>
    selectedMuscleId === muscleId ? 'var(--primary)' : 'rgba(255,255,255,0.08)';

  const strokeWFor = (muscleId) =>
    selectedMuscleId === muscleId ? 1.8 : 0.65;

  const handleTap = (muscleId) => {
    if (onSelectMuscle) onSelectMuscle(muscleId);
    else setInternalMuscleId(muscleId);
  };

  const renderFigure = (label, shellPaths, detailPaths, musclePaths, prefix) => (
    <div className="text-center space-y-1.5 w-full flex flex-col items-center">
      <span className="text-caption font-clock font-medium text-[var(--text-tertiary)]">
        {label}
      </span>
      <svg viewBox={`0 0 ${ANATOMY_VIEWBOX.w} ${ANATOMY_VIEWBOX.h}`} className="w-36 sm:w-40 h-auto">
        <StaticShellLayer shellPaths={shellPaths} prefix={prefix} />
        {musclePaths.map((part, i) => {
          const isActivePart = (Number(byId.get(part.id)?.sets) || 0) > 0;
          return (
            <path
              key={`${prefix}-${part.id}-${i}`}
              d={part.d}
              fill={fillFor(part.id)}
              fillOpacity={fillOpacityFor(part.id)}
              stroke={strokeFor(part.id)}
              strokeWidth={strokeWFor(part.id)}
              strokeLinejoin="round"
              className={`${isActivePart ? 'haki-muscle-fill ' : ''}cursor-pointer transition-[fill,fill-opacity,stroke] duration-fast`}
              onClick={() => handleTap(part.id)}
            />
          );
        })}
        <StaticDetailLayer detailPaths={detailPaths} prefix={prefix} />
      </svg>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 items-center justify-items-center pt-2 pb-1 px-1">
        {renderFigure('Front', FRONT_BODY_SHELL, FRONT_DETAIL_PATHS, FRONT_MUSCLE_PATHS, 'fm')}
        {renderFigure('Back', BACK_BODY_SHELL, BACK_DETAIL_PATHS, BACK_MUSCLE_PATHS, 'bm')}
      </div>

      {/* 4-stop Single-Hue Red Intensity Legend */}
      <div className="flex items-center justify-center gap-2 text-caption font-medium text-[var(--text-tertiary)]">
        <span>Low</span>
        <div className="flex items-center gap-1.5" aria-label="4-step training intensity scale from low to high">
          {RED_RAMP.map(color => (
            <span
              key={color}
              className="w-5 h-2 rounded-full"
              style={{ backgroundColor: color }}
            />
          ))}
        </div>
        <span>High</span>
      </div>

      {/* Scrollable Muscle Group Selector Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 haki-mask-right pr-8">
        {MUSCLE_PILLS.map(m => {
          const isSel = selectedMuscleId === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => handleTap(m.id)}
              className={`min-h-12 px-4 rounded-full text-caption font-semibold shrink-0 transition-colors ${
                isSel
                  ? 'bg-[var(--primary)] text-[var(--primary-ink)]'
                  : 'bg-[var(--surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Selected Muscle Summary Strip */}
      {selected && (
        <div className="px-4 py-2.5 rounded-md bg-[var(--surface-2)] flex items-center justify-between text-meta">
          <span className="font-semibold text-[var(--text-primary)] capitalize">{selected.label || selected.id}</span>
          <span className="font-clock font-semibold text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">{selected.sets}</strong> / {selected.target} sets · {selected.rawPct ?? selected.pct}%
          </span>
        </div>
      )}
    </div>
  );
}

export default memo(BodyHeatmapSvg);
