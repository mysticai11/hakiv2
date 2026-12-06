import { describe, expect, it } from 'vitest';
import { selectSessionVolumeTrend } from '../../src/domain/selectors/history';
import type { WorkoutRecord } from '../../src/domain/types';

describe('History selectors', () => {
  it('returns a plottable point for each of two completed sessions in the selected window', () => {
    const workouts: WorkoutRecord[] = [
      {
        id: 'outside',
        name: 'Old session',
        dateKey: '2026-03-01',
        durationMinutes: 45,
        exercises: [{
          id: 'old-exercise',
          exerciseId: 'bench_press',
          name: 'Bench Press',
          sets: [{
            id: 'old-set',
            setNumber: 1,
            setType: 'working',
            weightKg: 80,
            reps: 8,
            isCompleted: true,
          }],
        }],
      },
      ...(['2026-04-04', '2026-04-12'] as const).map((dateKey, index) => ({
        id: `session-${index}`,
        name: `Session ${index}`,
        dateKey,
        durationMinutes: 45,
        exercises: [{
          id: `exercise-${index}`,
          exerciseId: 'bench_press',
          name: 'Bench Press',
          sets: [{
            id: `set-${index}`,
            setNumber: 1,
            setType: 'working' as const,
            weightKg: 80 + index * 5,
            reps: 8,
            isCompleted: true,
          }],
        }],
      })),
    ];

    const points = selectSessionVolumeTrend(workouts, 30, '2026-04-12');

    expect(points).toHaveLength(2);
    expect(points.map((point) => point.id)).toEqual(['session-0', 'session-1']);
    expect(points.every((point) => point.value > 0)).toBe(true);
  });
});
