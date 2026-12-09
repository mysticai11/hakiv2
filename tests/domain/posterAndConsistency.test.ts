import { describe, expect, it } from 'vitest';
import {
  buildWorkoutPosterModel,
  computeStorySelfieCardLayout,
  POSTER_CANVAS,
} from '../../src/domain/posters';
import { buildConsistencyGridModel } from '../../src/domain/selectors/consistency';
import type { WorkoutExercise, WorkoutRecord } from '../../src/domain/types';

function makeLift(index: number, name?: string): WorkoutExercise {
  return {
    id: `ex-${index}`,
    exerciseId: `ex-id-${index}`,
    name: name ?? `Exercise ${index} Barbell Press`,
    primaryMuscle: 'chest',
    equipment: 'barbell',
    sets: [
      {
        id: `s-${index}-1`,
        setNumber: 1,
        weightKg: 82.5,
        reps: 8,
        setType: 'working',
        isCompleted: true,
      },
      {
        id: `s-${index}-2`,
        setNumber: 2,
        weightKg: 82.5,
        reps: 8,
        setType: 'working',
        isCompleted: true,
      },
      {
        id: `s-${index}-3`,
        setNumber: 3,
        weightKg: 82.5,
        reps: 8,
        setType: 'working',
        isCompleted: true,
      },
    ],
  };
}

function makeWorkout(params: {
  id: string;
  dateKey: string;
  name?: string;
  liftCount?: number;
}): WorkoutRecord {
  const count = params.liftCount ?? 3;
  return {
    id: params.id,
    dateKey: params.dateKey,
    name: params.name ?? 'Upper Hypertrophy A',
    durationMinutes: 42,
    exercises: Array.from({ length: count }, (_, idx) => makeLift(idx + 1)),
  };
}

describe('9:16 Selfie Poster dynamic card layout math', () => {
  it('keeps cardTop >= 0 and cardTop + cardHeight <= 1920 - 48 for 1, 3, 6, 7, and 8-lift sessions (all up to 7 visible)', () => {
    const w1 = makeWorkout({ id: 'w1', dateKey: '2026-12-06', name: 'Bench Focus', liftCount: 1 });
    const w3 = makeWorkout({
      id: 'w3',
      dateKey: '2026-12-06',
      name: 'Upper Body Push & Pull Hypertrophy Block',
      liftCount: 3,
    });
    const w6 = makeWorkout({
      id: 'w6',
      dateKey: '2026-12-06',
      name: 'Full Body Heavy Compound & Accessory Day',
      liftCount: 6,
    });
    const w7 = makeWorkout({
      id: 'w7',
      dateKey: '2026-12-06',
      name: 'Seven-Lift Push Pull Legs Hybrid Session',
      liftCount: 7,
    });
    const w8 = makeWorkout({
      id: 'w8',
      dateKey: '2026-12-06',
      name: 'Eight-Lift Marathon Session',
      liftCount: 8,
    });

    const m1 = buildWorkoutPosterModel({ workout: w1, unit: 'kg', aspect: '9:16', frameMode: 'full' });
    const m3 = buildWorkoutPosterModel({ workout: w3, unit: 'kg', aspect: '9:16', frameMode: 'full' });
    const m6 = buildWorkoutPosterModel({ workout: w6, unit: 'kg', aspect: '9:16', frameMode: 'full' });
    const m7 = buildWorkoutPosterModel({ workout: w7, unit: 'kg', aspect: '9:16', frameMode: 'full' });
    const m8 = buildWorkoutPosterModel({ workout: w8, unit: 'kg', aspect: '9:16', frameMode: 'full' });

    const l1 = computeStorySelfieCardLayout({
      title: m1.title,
      visibleLiftsCount: m1.rows.length,
      overflowCount: m1.overflowCount,
    });
    const l3 = computeStorySelfieCardLayout({
      title: m3.title,
      visibleLiftsCount: m3.rows.length,
      overflowCount: m3.overflowCount,
    });
    const l6 = computeStorySelfieCardLayout({
      title: m6.title,
      visibleLiftsCount: m6.rows.length,
      overflowCount: m6.overflowCount,
    });
    const l7 = computeStorySelfieCardLayout({
      title: m7.title,
      visibleLiftsCount: m7.rows.length,
      overflowCount: m7.overflowCount,
    });
    const l8 = computeStorySelfieCardLayout({
      title: m8.title,
      visibleLiftsCount: m8.rows.length,
      overflowCount: m8.overflowCount,
    });

    for (const layout of [l1, l3, l6, l7, l8]) {
      expect(layout.cardLeft).toBe(56);
      expect(layout.cardWidth).toBe(POSTER_CANVAS['9:16'].width - 112);
      expect(layout.innerContentWidth).toBe(layout.cardWidth - 88);
      expect(layout.cardTop).toBeGreaterThanOrEqual(0);
      expect(layout.cardTop + layout.cardHeight).toBeLessThanOrEqual(1920 - 48);
      expect(layout.footerY).toBeLessThan(layout.cardBottom);
    }

    expect(l3.isCompactList).toBe(false);
    expect(l3.rowHeight).toBe(68);
    expect(l3.liftMetricOffsetY).toBe(30);

    // 6 & 7 lifts show ALL exercises with zero "+N more" truncation
    expect(m6.rows).toHaveLength(6);
    expect(m6.overflowCount).toBe(0);
    expect(l6.hasOverflow).toBe(false);
    expect(l6.isCompactList).toBe(true);

    expect(m7.rows).toHaveLength(7);
    expect(m7.overflowCount).toBe(0);
    expect(l7.hasOverflow).toBe(false);
    expect(l7.isCompactList).toBe(true);
    expect(l7.cardHeight).toBeLessThanOrEqual(700);

    // Overflow begins only at 8+ exercises
    expect(m8.rows).toHaveLength(7);
    expect(m8.overflowCount).toBe(1);
    expect(l8.hasOverflow).toBe(true);
    expect(l8.cardHeight).toBeLessThanOrEqual(700);
  });
});

describe('Day-1 progressive consistency grid builder', () => {
  it('starts a brand-new user with 2 sessions on Day 1 on the current week with <= 7 elapsed days and never divides by 16 weeks', () => {
    const todayKey = '2026-12-06'; // Sunday
    const workouts = [
      makeWorkout({ id: 's1', dateKey: todayKey }),
      makeWorkout({ id: 's2', dateKey: todayKey }),
    ];

    const grid = buildConsistencyGridModel({
      workouts,
      todayKey,
      installedOrCreatedAt: '2026-12-06',
    });

    expect(grid.journeyStartDate).toBe('2026-12-06');
    expect(grid.gridStartDate).toBe('2026-11-30'); // Monday of current ISO week
    expect(grid.windowWeeks).toBe(4);
    expect(grid.weeks).toHaveLength(4);
    expect(grid.cells).toHaveLength(28);
    expect(grid.elapsedDays).toBe(1);
    expect(grid.elapsedDays).toBeLessThanOrEqual(7);
    expect(grid.totalSessionsInWindow).toBe(2);
    expect(grid.averageSessionsPerWeek).toBe(2);
    expect(grid.subtitle).toBe('2\u00A0sessions · Day 1');
    expect(grid.subtitle).not.toContain('112');
    expect(grid.subtitle).not.toContain('0.1/wk');

    // No past "missed" days before Day 1
    const missedCells = grid.cells.filter((c) => c.state === 'missed');
    expect(missedCells).toHaveLength(0);

    // Pre-journey days earlier in Week 1 are marked pre_journey, upcoming 3 weeks are future
    const preJourney = grid.cells.filter((c) => c.state === 'pre_journey');
    expect(preJourney).toHaveLength(6);
    const futureCells = grid.cells.filter((c) => c.state === 'future');
    expect(futureCells).toHaveLength(21);

    const todayCell = grid.cells.find((c) => c.dateKey === todayKey);
    expect(todayCell?.isToday).toBe(true);
    expect(todayCell?.state).toBe('logged');
    expect(todayCell?.count).toBe(2);
  });

  it('shows Week 1 copy for days 2-6 and honest weekly rate over actual weeks from day 7 onward', () => {
    const week1Grid = buildConsistencyGridModel({
      workouts: [
        makeWorkout({ id: 'w1', dateKey: '2026-12-03' }),
        makeWorkout({ id: 'w2', dateKey: '2026-12-05' }),
      ],
      todayKey: '2026-12-06',
      installedOrCreatedAt: '2026-12-03',
    });
    expect(week1Grid.elapsedDays).toBe(4);
    expect(week1Grid.subtitle).toBe('2\u00A0sessions · Week 1');

    const twoWeekWorkouts = [
      '2026-11-23',
      '2026-11-25',
      '2026-11-27',
      '2026-11-28',
      '2026-11-30',
      '2026-12-02',
      '2026-12-04',
      '2026-12-06',
    ].map((dateKey, idx) => makeWorkout({ id: `tw-${idx}`, dateKey }));

    const twoWeekGrid = buildConsistencyGridModel({
      workouts: twoWeekWorkouts,
      todayKey: '2026-12-06',
      installedOrCreatedAt: '2026-11-23',
    });
    expect(twoWeekGrid.elapsedDays).toBe(14);
    expect(twoWeekGrid.windowWeeks).toBe(4);
    expect(twoWeekGrid.averageSessionsPerWeek).toBe(4);
    expect(twoWeekGrid.subtitle).toBe('8\u00A0sessions · 4.0/wk · Since Nov\u00A023');
  });

  it('grows week-by-week after Week 4 and caps at a rolling 16-week window', () => {
    const week6Grid = buildConsistencyGridModel({
      workouts: [makeWorkout({ id: 'old', dateKey: '2026-11-02' })],
      todayKey: '2026-12-08',
      installedOrCreatedAt: '2026-11-02',
    });
    expect(week6Grid.windowWeeks).toBe(6);
    expect(week6Grid.weeks[0]?.label).toBe('Wk 1');
    expect(week6Grid.weeks[5]?.label).toBe('Wk 6');

    const veteranGrid = buildConsistencyGridModel({
      workouts: [makeWorkout({ id: 'ancient', dateKey: '2026-01-05' })],
      todayKey: '2026-12-06',
      installedOrCreatedAt: '2026-01-05',
    });
    expect(veteranGrid.windowWeeks).toBe(16);
    expect(veteranGrid.cells).toHaveLength(112);
    expect(veteranGrid.subtitle).toContain('Last 16 wks');
  });
});
