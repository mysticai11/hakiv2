import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createFullBody3DayProgram } from '../../src/domain/program';
import { AppNavigator } from '../../src/navigation/AppNavigator';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { ThemeProvider } from '../../src/theme';

function makeReadyProfile(hasCompletedSetup: boolean) {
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
    hasCompletedSetup,
    hasDismissedEffortTip: true,
    lastBackupAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: program.id,
    program,
    split: null,
    weightGoal: null,
    muscleTargets: program.targets,
    workouts: [],
    weights: [],
    measurements: [],
    customExercises: [],
  };
}

describe('Phase 3A Navigation Shell & Onboarding Calibration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    usePreferencesStore.getState().hydrateFromProfile({
      theme: 'dark',
      unit: 'kg',
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      defaultRestSeconds: 90,
      autoStartRest: true,
      hapticsEnabled: true,
      soundEnabled: false,
      onboardingCompleted: false,
    });
    useReadinessStore.getState().hydrateMode('steady');
    useActiveSessionStore.setState({
      status: 'ready',
      errorMessage: null,
      profile: makeReadyProfile(false),
      activeSession: null,
      lastDeletedSet: null,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('guides new users through 3-step Calibration Onboarding into Train Atlas', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <AppNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByText(/Set up your/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('onboarding-unit-lb'));
    expect(usePreferencesStore.getState().unit).toBe('lb');

    await fireEvent.press(screen.getByTestId('onboarding-continue-btn'));
    expect(screen.getByText('Choose a weekly plan.')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('onboarding-plan-upper_lower_4'));
    await fireEvent.press(screen.getByTestId('onboarding-finish-btn'));
    expect(screen.getByText('Building your plan')).toBeTruthy();

    await act(async () => {
      jest.runAllTimers();
      await Promise.resolve();
    });

    expect(usePreferencesStore.getState().onboardingCompleted).toBe(true);
    expect(screen.getByTestId('train-start-workout-btn')).toBeTruthy();
  });

  it('navigates across 3 quiet tabs and launches + minimizes focused ActiveWorkoutModal', async () => {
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
      profile: makeReadyProfile(true),
      activeSession: null,
    });

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <AppNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByTestId('anatomy-rotate-btn')).toBeTruthy();
    expect(screen.getByText('FRONT   DRAG 3D')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('anatomy-rotate-btn'));
    expect(screen.getByText('BACK   DRAG 3D')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('train-readiness-cycle-btn'));
    expect(screen.getByText('Energy: Push today')).toBeTruthy();

    // Launch ActiveWorkoutModal from Train Atlas
    await fireEvent.press(screen.getByTestId('train-start-workout-btn'));
    expect(screen.getByTestId('workout-minimize-btn')).toBeTruthy();
    expect(screen.getByTestId('log-active-set-btn')).toBeTruthy();

    // Minimize cleanly returns to tabs with live Resume Workout strip visible
    await fireEvent.press(screen.getByTestId('workout-minimize-btn'));
    expect(screen.getByTestId('resume-workout-strip')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('main-tab-programs'));
    expect(screen.getByTestId('programs-open-split-btn')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('main-tab-history'));
    expect(screen.getByTestId('history-body-trend-btn')).toBeTruthy();
  });
});
