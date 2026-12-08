import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TrainScreen } from '../../app/train/TrainScreen';
import { ActiveWorkoutScreen } from '../../app/workout/ActiveWorkoutScreen';
import { createFullBody3DayProgram, getLocalDateKey } from '../../src/domain/program';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { ToastProvider } from '../../src/kit';
import { ThemeProvider } from '../../src/theme';

function seedReadyProfile() {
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
        id: 'w-prev',
        profileId: 'default',
        dateKey: '2026-12-05',
        name: 'Full Body A',
        durationMinutes: 42,
        exercises: [
          {
            id: 'ex-1',
            exerciseId: 'barbell_bench_press',
            name: 'Barbell Bench Press',
            primaryMuscle: 'chest' as const,
            equipment: 'barbell' as const,
            sets: [
              { id: 's-1', setNumber: 1, weightKg: 80, reps: 8, setType: 'working' as const, isCompleted: true },
              { id: 's-2', setNumber: 2, weightKg: 80, reps: 8, setType: 'working' as const, isCompleted: true },
            ],
          },
        ],
      },
    ],
    weights: [{ id: 'wt-1', dateKey: '2026-12-06', weightKg: 78.4 }],
    measurements: [],
    customExercises: [],
  };
}

describe('Brick 1: Today telemetry, Weigh-In, Quick Fresh, LiftMenu & FinishWorkoutChain', () => {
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
      onboardingCompleted: true,
      trainingInsightsEnabled: true,
    });
    useReadinessStore.getState().hydrateMode('steady');
    useV3EnginesStore.setState({
      hydrated: true,
      strategyAssignments: {},
      scheduleOverrides: [],
      resolvedMisses: [],
      rollingCycle: null,
      mesocycles: [],
      chapters: [],
      csvSavedMappings: {},
      athleteSex: 'unspecified',
      notesDateOrder: 'dmy',
    });
    useActiveSessionStore.setState({
      status: 'ready',
      errorMessage: null,
      profile: seedReadyProfile(),
      activeSession: null,
      lastDeletedSet: null,
      lastCompletedSummary: null,
      exerciseStickyNotes: {},
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders 1-line telemetry strip, Weigh-In sheet stepper, and Quick Fresh builder on TrainScreen', async () => {
    const onStartWorkout = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <TrainScreen
              onStartWorkout={onStartWorkout}
              onOpenSettings={() => {}}
              onOpenFreshGuide={() => {}}
              onOpenLiftDossier={() => {}}
            />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByTestId('train-telemetry-strip')).toBeTruthy();
    expect(screen.getByTestId('train-weigh-in-btn')).toBeTruthy();

    // Open Weigh-In Sheet & step body weight up
    await fireEvent.press(screen.getByTestId('train-weigh-in-btn'));
    expect(screen.getByTestId('weigh-in-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('weigh-in-plus'));
    await fireEvent.press(screen.getByTestId('weigh-in-save-btn'));
    expect(useActiveSessionStore.getState().profile?.weights.length).toBeGreaterThanOrEqual(2);

    // Open Quick Fresh Workout sheet & build fresh workout
    await fireEvent.press(screen.getByTestId('train-quick-fresh-btn'));
    expect(screen.getByTestId('train-fresh-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('fresh-start-btn'));
    expect(useActiveSessionStore.getState().activeSession).not.toBeNull();
    expect(onStartWorkout).toHaveBeenCalledTimes(1);
  });

  it('opens LiftMenuSheet (Plates calculator + Queue) and finishes via FinishWorkoutChainSheet', async () => {
    const profile = seedReadyProfile();
    await act(async () => {
      await useActiveSessionStore.getState().startProgramDaySession(
        profile.program.days[0]!,
        getLocalDateKey(Date.now()),
        Date.now()
      );
    });

    const onMinimize = jest.fn();
    const onWorkoutFinished = jest.fn();

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <ActiveWorkoutScreen
              onMinimize={onMinimize}
              onWorkoutFinished={onWorkoutFinished}
              onOpenLiftDossier={() => {}}
              onShareDayPoster={() => {}}
            />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // Weighted bench with no prior load starts blank (`B6`) -> step weight before logging (`T1` Toast Undo)
    expect(screen.getByTestId('log-active-set-btn').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('weight-step-plus'));
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    expect(screen.queryByTestId('undo-log-btn')).toBeNull();
    expect(screen.getByTestId('global-toast-action-btn')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('workout-pause-toggle-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.isPaused).toBe(true);
    await act(async () => {
      await fireEvent.press(screen.getByTestId('workout-pause-toggle-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.isPaused).toBe(false);

    // Open Lift Menu -> Actions (Set Type & Duplicate Set) -> Plates tab
    await fireEvent.press(screen.getByTestId('logger-lift-menu-btn'));
    expect(screen.getByTestId('lift-menu-sheet')).toBeTruthy();
    expect(screen.getByTestId('lift-set-type-track')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('set-type-drop'));
    });
    await fireEvent.press(screen.getByTestId('lift-tab-plates'));
    expect(screen.getByTestId('plates-calc-summary')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('lift-menu-done-btn'));

    // Open FinishWorkoutChainSheet -> Save Workout -> Post-save Celebration -> Done
    await fireEvent.press(screen.getByTestId('workout-finish-btn'));
    expect(screen.getByTestId('finish-workout-chain-sheet')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('finish-confirm-save-btn'));
    });

    expect(useActiveSessionStore.getState().activeSession).toBeNull();
    expect(screen.getByText('SESSION RECORDED')).toBeTruthy();
    expect(screen.getByText('Workout archived to vault')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('finish-done-btn'));
    expect(onWorkoutFinished).toHaveBeenCalledTimes(1);
  });
});
