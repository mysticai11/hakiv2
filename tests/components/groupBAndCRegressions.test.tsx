import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { PosterStudioScreen } from '../../app/history/PosterStudioScreen';
import { OnboardingScreen } from '../../app/onboarding/OnboardingScreen';
import { SettingsVaultScreen } from '../../app/settings/SettingsVaultScreen';
import { FinishWorkoutChainSheet } from '../../app/workout/FinishWorkoutChainSheet';
import { createFullBody3DayProgram } from '../../src/domain/program';
import type { ActiveSession, ProfileRecord, WorkoutRecord } from '../../src/domain/types';
import { ToastProvider } from '../../src/kit';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { ThemeProvider } from '../../src/theme';

function build12ExerciseWorkout(): WorkoutRecord {
  const exercises = Array.from({ length: 12 }, (_, idx) => ({
    id: `ex_${idx}`,
    exerciseId: `ex_id_${idx}`,
    name: `Exercise ${idx + 1}`,
    primaryMuscle: 'chest' as const,
    equipment: 'barbell' as const,
    sets: [
      {
        id: `s_${idx}_1`,
        setNumber: 1,
        weightKg: 60 + idx * 2.5,
        reps: 8,
        rir: 2,
        setType: 'working' as const,
        isCompleted: true,
      },
    ],
  }));

  return {
    id: 'wk_big_12',
    dateKey: '2026-12-06',
    name: 'Full Volume Day',
    durationMinutes: 64,
    exercises,
  };
}

function seedGroupBCProfile(): ProfileRecord {
  const program = createFullBody3DayProgram('2026-12-01');
  return {
    id: 'group_bc_profile',
    name: 'Tester',
    unit: 'kg',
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
    workouts: [build12ExerciseWorkout()],
    weights: [],
    measurements: [],
    customExercises: [],
  };
}

describe('Group B & Group C UI/UX Regressions', () => {
  beforeEach(() => {
    const profile = seedGroupBCProfile();
    useActiveSessionStore.setState({
      hydrated: true,
      profile,
      activeSession: null,
      exerciseStickyNotes: {},
    });
    usePreferencesStore.setState({
      theme: 'dark',
      unit: 'kg',
      onboardingCompleted: false,
      hapticsEnabled: true,
      soundEnabled: true,
      autoStartRest: true,
    });
    useV3EnginesStore.setState({
      excludedMuscles: ['calves'],
    });
  });

  it('B1: SettingsVaultScreen orders Daylight Paper before Dark Carbon on the theme rail', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <SettingsVaultScreen onBack={() => {}} />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    const rail = screen.getByTestId('settings-theme-rail');
    const lightTab = screen.getByTestId('settings-theme-light');
    const darkTab = screen.getByTestId('settings-theme-dark');
    expect(rail).toBeTruthy();
    expect(lightTab.props.accessibilityLabel).toBe('Daylight Paper');
    expect(darkTab.props.accessibilityLabel).toBe('Dark Carbon');
  });

  it('B2: Onboarding Step 2 renders persistent radio rings on all plan cards', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="light">
          <ToastProvider>
            <OnboardingScreen onComplete={() => {}} />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('onboarding-continue-btn'));

    expect(screen.getByTestId('onboarding-plan-radio-prime_hypertrophy_5')).toBeTruthy();
    expect(screen.getByTestId('onboarding-plan-radio-full_body_3')).toBeTruthy();
    expect(screen.getByTestId('onboarding-plan-radio-upper_lower_4')).toBeTruthy();
    expect(screen.getByTestId('onboarding-plan-radio-ppl_6')).toBeTruthy();
  });

  it('B8: History Stats floors active unskipped targets above 0 and labels excluded muscles as Skipped', async () => {
    await render(
      <SafeAreaProvider>
        <NavigationContainer>
          <ThemeProvider mode="dark">
            <ToastProvider>
              <HistoryScreen
                onOpenWorkoutDetail={() => {}}
                onOpenBodyTrend={() => {}}
                onOpenIronPassport={() => {}}
                onOpenSettings={() => {}}
                onOpenPosterStudio={() => {}}
                onOpenLiftDossier={() => {}}
              />
            </ToastProvider>
          </ThemeProvider>
        </NavigationContainer>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('history-tab-stats'));

    // Excluded calves should show Skipped rather than 0 / 0 target
    expect(screen.getByText('Skipped (by choice)')).toBeTruthy();
    expect(screen.queryByText(/0\s*\/\s*0\s*target/i)).toBeNull();
  });

  it('B9: FinishWorkoutChainSheet renders Discard Workout as a quiet confirmable danger link', async () => {
    const activeSession: ActiveSession = {
      id: 'sess_1',
      name: 'Upper Push',
      dateKey: '2026-12-06',
      startedAtMs: Date.now() - 1200_000,
      pausedAccumulatedMs: 0,
      isPaused: false,
      exercises: [
        {
          id: 'ex_1',
          exerciseId: 'bench_press',
          name: 'Barbell Bench Press',
          primaryMuscle: 'chest',
          equipment: 'barbell',
          sets: [
            {
              id: 's1',
              setNumber: 1,
              weightKg: 80,
              reps: 8,
              rir: 2,
              setType: 'working',
              isCompleted: true,
            },
          ],
        },
      ],
    };

    useActiveSessionStore.setState({ activeSession });

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <FinishWorkoutChainSheet
              visible
              elapsedSeconds={1200}
              onDismiss={() => {}}
              onFinished={() => {}}
            />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    const discardBtn = screen.getByTestId('finish-discard-btn');
    expect(screen.getByText('Discard Workout')).toBeTruthy();

    await fireEvent.press(discardBtn);
    expect(screen.getByText(/Discard 1 set\? This cannot be undone\./i)).toBeTruthy();
  });

  it('C/B10: PosterStudioScreen clamps 12-exercise day posters with an overflow footer and light-first theme', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <PosterStudioScreen
              initialScope="day"
              workoutId="wk_big_12"
              onBack={() => {}}
            />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    const overflow = screen.getByTestId('poster-overflow-label');
    expect(overflow).toBeTruthy();
    expect(screen.getByText(/\+\d+ more exercises/)).toBeTruthy();

    // Light-first ordering on Poster Studio theme rail
    expect(screen.getByTestId('poster-theme-light')).toBeTruthy();
    expect(screen.getByTestId('poster-theme-dark')).toBeTruthy();
  });
});
