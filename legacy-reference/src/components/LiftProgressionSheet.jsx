import React, { useMemo } from 'react';
import TrendChart from './TrendChart.jsx';
import { getExerciseHistorySeries, computeExercisePRRecords } from '../data/analytics.js';
import { formatChartDate, formatTonnageDisplay, formatWeightNumber } from '../data/formatters.js';
import { Sheet, Surface, SectionHeader, ChartFrame, ListRow } from '../ui/index.js';

export default function LiftProgressionSheet({
  lift,
  workouts = [],
  customExercises = [],
  unit = 'kg',
  onClose,
}) {
  const toDisp = (kg) => formatWeightNumber(kg, unit);

  const liftSeries = useMemo(() => {
    if (!lift) return [];
    return getExerciseHistorySeries(workouts, lift.key || lift.name, customExercises);
  }, [lift, workouts, customExercises]);

  const liftPRRecords = useMemo(() => {
    if (!lift) return null;
    return computeExercisePRRecords(workouts, lift.key || lift.name, customExercises);
  }, [lift, workouts, customExercises]);

  const hasWeighted = liftSeries.some((r) => r.bestE1rm > 0);

  // Aggregate by dateKey (daily max) & sort ascending so bodyweight/zero-weight sets never cause a cliff
  const chartPoints = useMemo(() => {
    const byDate = new Map();
    for (const r of liftSeries) {
      if (!r.dateKey) continue;
      if (hasWeighted && !(r.bestE1rm > 0)) continue;
      const val = hasWeighted ? Number(formatWeightNumber(r.bestE1rm, unit)) : (Number(r.topReps) || 0);
      if (!Number.isFinite(val)) continue;
      const prev = byDate.get(r.dateKey);
      if (prev === undefined || val > prev) {
        byDate.set(r.dateKey, val);
      }
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, value]) => ({ dateKey, value }));
  }, [liftSeries, hasWeighted, unit]);

  const rmSummary = liftPRRecords
    ? [
        liftPRRecords.best5RM ? `5×${toDisp(liftPRRecords.best5RM.weightKg)}` : null,
        liftPRRecords.best8RM ? `8×${toDisp(liftPRRecords.best8RM.weightKg)}` : null,
      ]
        .filter(Boolean)
        .join(' · ') || '—'
    : '—';

  return (
    <Sheet
      isOpen={Boolean(lift)}
      onClose={onClose}
      title={lift?.name || 'Lift progression'}
    >
      {lift && (
        <div className="space-y-4">
          {liftPRRecords && (
            <Surface level={2} padding="none" className="grid grid-cols-2 overflow-hidden">
              <div className="p-3.5 border-r border-b border-line space-y-1">
                <span className="text-caption font-medium text-text-3 block">
                  Est. 1RM
                </span>
                <span className="text-h3 font-clock font-semibold text-text-1 block">
                  {liftPRRecords.bestE1rm ? `${toDisp(liftPRRecords.bestE1rm.e1rm)} ${unit}` : '—'}
                </span>
              </div>
              <div className="p-3.5 border-b border-line space-y-1">
                <span className="text-caption font-medium text-text-3 block">
                  {liftPRRecords.heaviest ? 'Heaviest' : 'Best BW reps'}
                </span>
                <span className="text-h3 font-clock font-semibold text-text-1 block">
                  {liftPRRecords.heaviest
                    ? `${toDisp(liftPRRecords.heaviest.weightKg)} ${unit} × ${liftPRRecords.heaviest.reps}`
                    : liftPRRecords.bestRepsBW
                      ? `${liftPRRecords.bestRepsBW.reps} reps`
                      : '—'}
                </span>
              </div>
              <div className="p-3.5 border-r border-line space-y-1">
                <span className="text-caption font-medium text-text-3 block">
                  5RM / 8RM
                </span>
                <span className="text-meta font-clock font-semibold text-text-1 block">
                  {rmSummary}
                </span>
              </div>
              <div className="p-3.5 space-y-1">
                <span className="text-caption font-medium text-text-3 block">
                  Best session vol
                </span>
                <span className="text-meta font-clock font-semibold text-text-1 block">
                  {liftPRRecords.bestSessionVolume
                    ? formatTonnageDisplay(liftPRRecords.bestSessionVolume.volumeKg, unit).compact
                    : '—'}
                </span>
              </div>
            </Surface>
          )}

          <ChartFrame
            title={`Progression (${hasWeighted ? `Est 1RM ${unit}` : 'Top reps'})`}
          >
            <TrendChart
              points={chartPoints}
              unitLabel={hasWeighted ? unit : 'reps'}
            />
          </ChartFrame>

          <div className="space-y-2">
            <SectionHeader title={`Logged sessions (${liftSeries.length})`} />
            {liftSeries.length === 0 ? (
              <Surface level={1} padding="md" className="text-center text-meta text-text-2">
                No completed sets logged for this exercise yet.
              </Surface>
            ) : (
              <Surface level={1} divided padding="none" className="px-4 overflow-hidden">
                {liftSeries.map((row, idx) => (
                  <ListRow
                    key={idx}
                    title={formatChartDate(row.dateKey)}
                    subtitle={`${row.workoutName || 'Workout'} · ${row.sets?.length || 0} sets`}
                    value={
                      <span className="text-right block">
                        <span className="font-clock font-semibold text-text-1 block">
                          {row.topWeightKg > 0
                            ? `${toDisp(row.topWeightKg)} ${unit} × ${row.topReps}`
                            : `${row.topReps} reps`}
                        </span>
                        {row.volumeKg > 0 && (
                          <span className="font-clock text-caption text-text-3 block">
                            {formatTonnageDisplay(row.volumeKg, unit).compact}
                          </span>
                        )}
                      </span>
                    }
                  />
                ))}
              </Surface>
            )}
          </div>
        </div>
      )}
    </Sheet>
  );
}
