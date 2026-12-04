import React, { useState } from 'react';
import { Award, BookmarkPlus, Share2, TrendingUp, CheckCircle2 } from 'lucide-react';
import { Sheet, Surface, Button, useSkin } from '../ui/index.js';
import RollingNumber from './RollingNumber.jsx';
import { store } from '../data/store.js';
import { compareWorkoutToPrevious } from '../data/analytics.js';
import { formatTonnageDisplay, formatWeightNumber, isExerciseBodyweight } from '../data/formatters.js';
import { getExerciseById } from '../data/exercises.js';
import { feedback } from '../lib/feedback.js';

export default function WorkoutSummaryModal({ isOpen, onClose, workout, onShare, onToast }) {
  const { skin } = useSkin();
  const [savedRoutine, setSavedRoutine] = useState(false);

  if (!workout) return null;

  const profile = store.activeProfile;
  const unit = profile.unit === 'lb' ? 'lb' : 'kg';
  const custom = profile.customExercises || [];
  const cmp = compareWorkoutToPrevious(workout, profile.workouts || [], custom);

  const tonnageDisp = formatTonnageDisplay(cmp?.volumeKg || 0, unit);
  const deltaDisp = cmp?.volumeDeltaKg != null
    ? (unit === 'lb' ? Math.round(cmp.volumeDeltaKg * 2.20462) : cmp.volumeDeltaKg)
    : null;

  const prHighlights = [];
  for (const ex of workout.exercises || []) {
    const catEx = getExerciseById(ex.exerciseId || ex.id, custom);
    const isBW = isExerciseBodyweight(ex, catEx);
    for (const s of ex.sets || []) {
      if (s.isPR) {
        prHighlights.push({
          name: ex.name,
          weightKg: s.weightKg,
          reps: s.reps,
          isBW,
        });
      }
    }
  }

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Session Complete"
      footer={
        <div className="flex gap-2.5">
          {onShare && (cmp?.workingSets || 0) > 0 && (
            <Button
              variant="secondary"
              size="lg"
              icon={<Share2 size={15} strokeWidth={skin.iconStroke} />}
              onClick={() => {
                feedback.tap();
                onShare(workout);
              }}
            >
              Share Graphic
            </Button>
          )}
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            onClick={() => {
              feedback.tap();
              onClose?.();
            }}
          >
            Done
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Surface level={2} padding="md" className="space-y-3.5">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-caption font-medium text-text-2">
              <CheckCircle2 size={14} strokeWidth={skin.iconStroke} className="text-green" />
              <span>Logged to history · {workout.dateKey}</span>
            </span>
            <div className="font-heading text-h2 font-medium text-text-1 leading-snug break-words">
              {workout.name}
            </div>
          </div>

          <div className="flex items-baseline justify-between gap-x-3 gap-y-1 flex-wrap pt-0.5">
            <span className="haki-hero-numeral text-text-1 whitespace-nowrap">
              {(cmp?.volumeKg || 0) > 0 ? <RollingNumber value={tonnageDisp.compact} /> : `${cmp?.workingSets || 0} sets`}
            </span>
            <span className="text-caption font-clock text-text-3">
              {workout.durationMinutes || 45}m · {cmp?.workingSets || 0} working sets
            </span>
          </div>

          <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 text-center">
            <div>
              <span className="text-caption text-text-3 block">Duration</span>
              <span className="font-clock text-body font-semibold text-text-1">
                {workout.durationMinutes || 45}m
              </span>
            </div>
            <div>
              <span className="text-caption text-text-3 block">Working sets</span>
              <span className="font-clock text-body font-semibold text-text-1">
                <RollingNumber value={cmp?.workingSets || 0} />
              </span>
            </div>
            <div>
              <span className="text-caption text-text-3 block">PRs</span>
              <span className={`font-clock text-body font-semibold ${prHighlights.length > 0 ? 'text-ember' : 'text-text-1'}`}>
                {prHighlights.length}
              </span>
            </div>
          </div>
        </Surface>

        {cmp?.prevDateKey && (
          <Surface level={1} padding="sm" className="px-4 py-3 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp size={15} strokeWidth={skin.iconStroke} className="text-text-2 shrink-0" />
              <span className="text-meta text-text-2">vs previous ({cmp.prevDateKey})</span>
            </div>
            <span className="font-clock text-meta font-semibold text-text-1 shrink-0">
              {deltaDisp >= 0 ? '+' : ''}{deltaDisp.toLocaleString()} {unit}
              {cmp.volumeDeltaPct != null ? ` (${cmp.volumeDeltaPct >= 0 ? '+' : ''}${cmp.volumeDeltaPct}%)` : ''}
            </span>
          </Surface>
        )}

        {prHighlights.length > 0 && (
          <div className="space-y-2">
            <span className="text-meta font-semibold text-text-1 flex items-center gap-1.5">
              <Award size={14} strokeWidth={skin.iconStroke} className="text-ember" />
              <span>Personal records ({prHighlights.length})</span>
            </span>
            <Surface level={1} padding="none" className="divide-y divide-line overflow-hidden">
              {prHighlights.slice(0, 5).map((pr, i) => (
                <div key={i} className="px-4 py-3 flex items-center justify-between gap-2 text-meta">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-ember shrink-0" aria-hidden="true" />
                    <span className="font-medium text-text-1 break-words">{pr.name}</span>
                  </div>
                  <span className="font-clock font-semibold text-text-1 shrink-0">
                    {pr.isBW
                      ? (pr.weightKg > 0 ? `BW+${formatWeightNumber(pr.weightKg, unit)} ${unit} × ${pr.reps}` : `${pr.reps} BW reps`)
                      : `${formatWeightNumber(pr.weightKg, unit)} ${unit} × ${pr.reps}`}
                  </span>
                </div>
              ))}
            </Surface>
          </div>
        )}

        {workout.notes && (
          <Surface level={1} padding="sm" className="px-4 py-3 space-y-1">
            <span className="text-caption font-medium text-text-3 block">Session note</span>
            <p className="text-meta text-text-1">{workout.notes}</p>
          </Surface>
        )}

        {(workout.exercises || []).length > 0 && (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            disabled={savedRoutine}
            icon={<BookmarkPlus size={16} strokeWidth={skin.iconStroke} />}
            onClick={() => {
              store.saveAsRoutine(workout);
              setSavedRoutine(true);
              feedback.success();
              onToast?.(`Saved "${workout.name}" to Routines`);
            }}
          >
            {savedRoutine ? 'Saved to routines' : 'Save as routine'}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
