/**
 * Frontend View-Model & Presentation Formatters (Zero Schema Mutation)
 */

export function formatWeightNumber(kg, unit = 'kg') {
  const n = Number(kg) || 0;
  const val = unit === 'lb' ? n * 2.20462 : n;
  return String(Math.round(val * 10) / 10);
}

export function formatTonnageDisplay(kg, unit = 'kg') {
  const n = Number(kg) || 0;
  if (unit === 'lb') {
    const lb = Math.round(n * 2.20462);
    return { value: lb.toLocaleString(), unit: 'lb', compact: `${lb.toLocaleString()} lb` };
  }
  const rounded = Math.round(n);
  return { value: rounded.toLocaleString(), unit: 'kg', compact: `${rounded.toLocaleString()} kg` };
}

export function isExerciseBodyweight(ex, catEx = null) {
  return Boolean(ex?.bodyweight || catEx?.bodyweight || ex?.equipment === 'bodyweight' || catEx?.equipment === 'bodyweight');
}

export function formatSetPill(setRow, isBW = false, unit = 'kg') {
  const wKg = Number(setRow?.weightKg) || 0;
  const reps = Number(setRow?.reps) || 0;
  if (isBW || wKg <= 0 && (setRow?.equipment === 'bodyweight' || isBW)) {
    if (wKg > 0) {
      return `BW+${formatWeightNumber(wKg, unit)}×${reps}`;
    }
    return `BW×${reps}`;
  }
  if (wKg <= 0) return `${reps}r`;
  return `${formatWeightNumber(wKg, unit)}×${reps}`;
}

export function formatPrevSet(prevSet, isBW = false, unit = 'kg') {
  if (!prevSet) return '—';
  const wKg = Number(prevSet.weightKg) || 0;
  const reps = Number(prevSet.reps) || 0;
  if (isBW) {
    return wKg > 0 ? `+${formatWeightNumber(wKg, unit)}×${reps}` : `BW×${reps}`;
  }
  return wKg > 0 ? `${formatWeightNumber(wKg, unit)}×${reps}` : `BW×${reps}`;
}

export function formatDateShort(dateKey) {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatChartDate(dateKey) {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatRest(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatDuration(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export function getHardSetsCount(workout) {
  return (workout?.exercises || []).reduce(
    (acc, ex) => acc + (ex.sets || []).filter(s => s.isCompleted !== false && s.setType !== 'warmup').length,
    0
  );
}

export function formatMuscleList(muscles = []) {
  const map = {
    chest: 'Chest',
    back: 'Back',
    shoulders: 'Shoulders',
    quads: 'Quads',
    hamstrings: 'Hamstrings',
    glutes: 'Glutes',
    biceps: 'Biceps',
    triceps: 'Triceps',
    calves: 'Calves',
    core: 'Core',
  };
  return muscles.map(m => map[m] || m).filter(Boolean);
}

export function formatElapsedClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
