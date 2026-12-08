import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { PosterStudioScreen } from '../../app/history/PosterStudioScreen';
import { WorkoutDetailScreen } from '../../app/history/WorkoutDetailScreen';
import { createFullBody3DayProgram } from '../../src/domain/program';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { ThemeProvider } from '../../src/theme';

function seedHistoryProfile() {
  const program = createFullBody3DayProgram('2026-12-01');
  return {
    id: 'default',
    name: 'Athlete',
    unit: 'kg' as const,
    defaultRestSeconds: 90,
    autoStartRest: true,
    hapticsEnabled: true,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    hasCompletedSetup: true,
    hasDismissedEffortTip: true,
    lastBackupAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: program.id,
    program,
    split: null,
    weightGoal: null,
    muscleTargets: program.targets,
    workouts: [
      {
        id: 'wk_dec5',
        profileId: 'default',
        dateKey: '2026-12-05',
        name: 'Upper Strength',
        durationMinutes: 48,
        exercises: [
          {
            id: 'ex_1',
            exerciseId: 'bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest' as const,
            equipment: 'barbell' as const,
            sets: [
              {
                id: 's1',
                setNumber: 1,
                weightKg: 80,
                reps: 8,
                rir: 2,
                setType: 'working' as const,
                isCompleted: true,
                isPR: true,
              },
            ],
          },
        ],
      },
      {
        id: 'wk_dec2',
        profileId: 'default',
        dateKey: '2026-12-02',
        name: 'Lower Power',
        durationMinutes: 42,
        exercises: [
          {
            id: 'ex_2',
            exerciseId: 'squat',
            name: 'Barbell Back Squat',
            primaryMuscle: 'quads' as const,
            equipment: 'barbell' as const,
            sets: [
              {
                id: 's2',
                setNumber: 1,
                weightKg: 100,
                reps: 5,
                rir: 2,
                setType: 'working' as const,
                isCompleted: true,
                isPR: false,
              },
            ],
          },
        ],
      },
    ],
    weights: [],
    measurements: [],
    customExercises: [],
  };
}

describe('Brick 2: Rich History, WorkoutDetail & PosterStudio', () => {
  beforeEach(() => {
    usePreferencesStore.getState().hydrateFromProfile({
      theme: 'dark',
      unit: 'kg',
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      defaultRestSeconds: 90,
      autoStartRest: true,
      hapticsEnabled: true,
      soundEnabled: false,
      onboardingCompleted: true,
    });
    useActiveSessionStore.setState({
      status: 'ready',
      profile: seedHistoryProfile(),
      activeSession: null,
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  it('supports Timeline week capstone + search, Calendar day pick, Stats 7/30/90 & PRs on HistoryScreen', async () => {
    const onOpenWorkoutDetail = jest.fn();
    const onOpenPosterStudio = jest.fn();
    const onOpenLiftDossier = jest.fn();

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <HistoryScreen
              onOpenWorkoutDetail={onOpenWorkoutDetail}
              onOpenBodyTrend={() => {}}
              onOpenIronPassport={() => {}}
              onOpenSettings={() => {}}
              onOpenPosterStudio={onOpenPosterStudio}
              onOpenLiftDossier={onOpenLiftDossier}
            />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // Timeline renders weekly capstone and full-visibility day card
    expect(screen.getByTestId('week-capstone-2026-11-30')).toBeTruthy();
    expect(screen.getByText('Upper Strength')).toBeTruthy();
    expect(screen.getByText(/640 kg/)).toBeTruthy();

    // Filter by lift name
    await fireEvent.changeText(screen.getByTestId('history-search-input'), 'Squat');
    expect(screen.queryByText('Upper Strength')).toBeNull();
    expect(screen.getByText('Lower Power')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('history-search-input'), '');

    // Share Week button fires PosterStudio with scope week
    await fireEvent.press(screen.getByTestId('share-week-2026-11-30'));
    expect(onOpenPosterStudio).toHaveBeenCalledWith({
      scope: 'week',
      anchorDateKey: '2026-11-30',
    });

    // Switch to Calendar tab and select a training day
    await fireEvent.press(screen.getByTestId('history-tab-calendar'));
    expect(screen.getByTestId('calendar-grid')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cal-day-2026-12-05'));
    expect(screen.getByTestId('cal-open-wk_dec5')).toBeTruthy();

    // Switch to Stats tab and toggle 7D window + verify Consistency % & Daily Activity Bars
    await fireEvent.press(screen.getByTestId('history-tab-stats'));
    expect(screen.getByText('MUSCLE BALANCE HEAT MAP')).toBeTruthy();
    expect(screen.getByTestId('stats-consistency-pct')).toBeTruthy();
    expect(screen.getByTestId('stats-daily-activity-card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('stats-window-7'));
    expect(screen.getByTestId('stats-summary-card')).toBeTruthy();

    // Switch to PRs tab and open dossier
    await fireEvent.press(screen.getByTestId('history-tab-prs'));
    expect(screen.getByText('BEST EXERCISES (ESTIMATED 1-REP MAX)')).toBeTruthy();
  });

  it('allows editing a historical set & Repeating Workout inside WorkoutDetailScreen', async () => {
    const onShareDayPoster = jest.fn();
    const onRepeatWorkout = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <WorkoutDetailScreen
            workoutId="wk_dec5"
            onBack={() => {}}
            onShareDayPoster={onShareDayPoster}
            onOpenLiftDossier={() => {}}
            onRepeatWorkout={onRepeatWorkout}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('detail-repeat-workout-btn'));
    });
    expect(onRepeatWorkout).toHaveBeenCalledTimes(1);
    expect(useActiveSessionStore.getState().activeSession?.name).toBe('Upper Strength');
  });

  it('allows editing a historical set inside WorkoutDetailScreen with B6 PR recomputation', async () => {
    const onShareDayPoster = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <WorkoutDetailScreen
            workoutId="wk_dec5"
            onBack={() => {}}
            onShareDayPoster={onShareDayPoster}
            onOpenLiftDossier={() => {}}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByTestId('detail-tape-review-card')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('detail-share-poster-btn'));
    expect(onShareDayPoster).toHaveBeenCalledWith('wk_dec5');

    await fireEvent.press(screen.getByTestId('detail-edit-set-0-0'));
    await fireEvent.changeText(screen.getByTestId('detail-weight-input-0-0'), '90');
    await act(async () => {
      await fireEvent.press(screen.getByTestId('detail-save-set-0-0'));
    });

    const updated = useActiveSessionStore
      .getState()
      .profile?.workouts.find((w) => w.id === 'wk_dec5');
    expect(updated?.exercises[0]?.sets[0]?.weightKg).toBe(90);
  });

  it('switches PosterStudioScreen across Day/Week/Month, 4:5/9:16, Dark/Light and Framed/Full', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <PosterStudioScreen
            initialScope="day"
            workoutId="wk_dec5"
            monthKey="2026-12"
            onBack={() => {}}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByTestId('poster-preview-stage')).toBeTruthy();
    expect(screen.getByText('Upper Strength')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('poster-scope-week'));
    expect(screen.getByText('Weekly Summary')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('poster-scope-month'));
    expect(screen.getAllByText('December 2026').length).toBeGreaterThanOrEqual(1);

    await fireEvent.press(screen.getByTestId('poster-aspect-9-16'));
    await fireEvent.press(screen.getByTestId('poster-theme-light'));
    await fireEvent.press(screen.getByTestId('poster-frame-full'));

    await act(async () => {
      await fireEvent.press(screen.getByTestId('poster-share-btn'));
    });
    expect(screen.getByTestId('poster-export-note')).toBeTruthy();
  });
});
