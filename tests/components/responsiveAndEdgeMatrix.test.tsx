import React from 'react';
import { Dimensions } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { OnboardingScreen } from '../../app/onboarding/OnboardingScreen';
import { ProgramsScreen } from '../../app/programs/ProgramsScreen';
import { SettingsVaultScreen } from '../../app/settings/SettingsVaultScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import { createFullBody3DayProgram } from '../../src/domain/program';
import {
  EffortlessLoggerStage,
  ToastProvider,
  shouldAcceptAnatomyTap,
  type LoggerExerciseDraft,
} from '../../src/kit';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { ThemeProvider } from '../../src/theme';

function seedProfile() {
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
    workouts: [],
    weights: [],
    measurements: [],
    customExercises: [],
  };
}

describe('UI/UX Fix List, Ghost-Touch Gate & Responsive Matrix', () => {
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
    useActiveSessionStore.getState().bindRepository(null);
    useActiveSessionStore.setState({
      profile: seedProfile(),
      activeSession: null,
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
      lastDeletedSet: null,
      lastLoggedSetCursor: null,
      lastCompletedSummary: null,
    });
    useV3EnginesStore.getState().reset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('T14: shouldAcceptAnatomyTap blocks <6dp drift violation and post-drag cooldown ghost touches', () => {
    expect(
      shouldAcceptAnatomyTap({
        start: { x: 100, y: 200 },
        end: { x: 102, y: 202 },
        justDragged: false,
        lastDragEndAtMs: 1000,
        nowMs: 1300,
      })
    ).toBe(true);

    // Drag displacement >= 6dp rejects tap inspect cleanly
    expect(
      shouldAcceptAnatomyTap({
        start: { x: 100, y: 200 },
        end: { x: 109, y: 201 },
        justDragged: false,
        lastDragEndAtMs: 1000,
        nowMs: 1300,
      })
    ).toBe(false);

    // Post-drag cooldown < 220ms rejects trailing release ghost touch
    expect(
      shouldAcceptAnatomyTap({
        start: { x: 100, y: 200 },
        end: { x: 100, y: 200 },
        justDragged: false,
        lastDragEndAtMs: 1150,
        nowMs: 1300,
      })
    ).toBe(false);
  });

  it('B6 + T1 + T2: weighted empty lift blocks Log Set until load entered, debounces rapid double-tap, and uses 5s Toast Undo', async () => {
    const onLog = jest.fn();
    const onUndo = jest.fn();
    const weightedEmpty: LoggerExerciseDraft = {
      id: 'ex1',
      exerciseId: 'bench',
      name: 'Flat Barbell Bench Press',
      muscleGroup: 'chest',
      bodyweight: false,
      lastWeightKg: null,
      lastReps: 8,
      targetWeightKg: null,
      targetReps: 8,
      defaultRestSec: 90,
      sets: [
        { id: 's1', weightKg: null, reps: 8, rir: 2, setType: 'working', isCompleted: false },
        { id: 's2', weightKg: null, reps: 8, rir: 2, setType: 'working', isCompleted: false },
      ],
    };

    const { rerender } = await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <EffortlessLoggerStage
              sessionTitle="Push"
              unit="kg"
              exercises={[weightedEmpty]}
              activeExerciseIndex={0}
              activeSetIndex={0}
              restRemainingSec={0}
              restTotalSec={90}
              canUndoLastLog={false}
              onSelectSet={() => {}}
              onAddSet={() => {}}
              onChangeWeightKg={() => {}}
              onChangeReps={() => {}}
              onChangeRir={() => {}}
              onLogActiveSet={onLog}
              onUndoLastLog={onUndo}
              onAddRestSeconds={() => {}}
              onSkipRest={() => {}}
            />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // Weighted lift never defaults to BW & cannot log blank weight
    expect(screen.getByTestId('weight-input').props.placeholder).toBe('—');
    expect(screen.getByTestId('log-active-set-btn').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    expect(onLog).toHaveBeenCalledTimes(0);

    // Fill weight -> enabled, logs once per 600ms window, double-tap blocked, Toast Undo fires
    const loadedEx: LoggerExerciseDraft = {
      ...weightedEmpty,
      sets: [
        { ...weightedEmpty.sets[0]!, weightKg: 80 },
        { ...weightedEmpty.sets[1]!, weightKg: 80 },
      ],
    };
    await rerender(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <EffortlessLoggerStage
              sessionTitle="Push"
              unit="kg"
              exercises={[loadedEx]}
              activeExerciseIndex={0}
              activeSetIndex={0}
              restRemainingSec={0}
              restTotalSec={90}
              canUndoLastLog
              onSelectSet={() => {}}
              onAddSet={() => {}}
              onChangeWeightKg={() => {}}
              onChangeReps={() => {}}
              onChangeRir={() => {}}
              onLogActiveSet={onLog}
              onUndoLastLog={onUndo}
              onAddRestSeconds={() => {}}
              onSkipRest={() => {}}
            />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    expect(onLog).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('undo-log-btn')).toBeNull();
    expect(screen.getByTestId('global-toast-action-btn')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('global-toast-action-btn'));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('B12 + B16 + T12 + B8: Onboarding uses Build my plan, Train uses Body weight without Energy toggle, Programs counts non-rest days', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <OnboardingScreen onComplete={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await fireEvent.press(screen.getByTestId('onboarding-continue-btn'));
    expect(screen.getByText('Build my plan')).toBeTruthy();

    await render(
      <SafeAreaProvider>
        <NavigationContainer>
          <ThemeProvider mode="dark">
            <ToastProvider>
              <TrainScreen
                onStartWorkout={() => {}}
                onOpenSettings={() => {}}
                onOpenFreshGuide={() => {}}
              />
              <ProgramsScreen
                onOpenSplitSimulator={() => {}}
                onOpenMesocyclePlanner={() => {}}
                onOpenExerciseLibrary={() => {}}
              />
            </ToastProvider>
          </ThemeProvider>
        </NavigationContainer>
      </SafeAreaProvider>
    );

    expect(screen.queryByTestId('train-readiness-cycle-btn')).toBeNull();
    expect(screen.getByText('Body weight')).toBeTruthy();
    expect(screen.getByText('3 planned workouts per cycle')).toBeTruthy();
  });

  it.each([
    { label: '320dp narrow + 130% fontScale + dark', width: 320, height: 640, fontScale: 1.3, theme: 'dark' as const },
    { label: '390dp standard + 200% fontScale + light', width: 390, height: 844, fontScale: 2.0, theme: 'light' as const },
  ])('Matrix viewport ($label) renders core screens cleanly without throwing', async ({ width, height, fontScale, theme }) => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({
      width,
      height,
      scale: 2,
      fontScale,
    });

    await act(async () => {
      await render(
        <SafeAreaProvider>
          <NavigationContainer>
            <ThemeProvider mode={theme}>
              <ToastProvider>
                <TrainScreen
                  onStartWorkout={() => {}}
                  onOpenSettings={() => {}}
                  onOpenFreshGuide={() => {}}
                />
                <HistoryScreen
                  onOpenWorkoutDetail={() => {}}
                  onOpenBodyTrend={() => {}}
                  onOpenIronPassport={() => {}}
                  onOpenSettings={() => {}}
                />
                <SettingsVaultScreen onBack={() => {}} onOpenDevGallery={() => {}} />
              </ToastProvider>
            </ThemeProvider>
          </NavigationContainer>
        </SafeAreaProvider>
      );
    });

    expect(screen.getByTestId('train-start-workout-btn')).toBeTruthy();
    expect(screen.getByTestId('history-mode-track')).toBeTruthy();
    expect(screen.getByTestId('vault-passphrase-hint')).toBeTruthy();
  });
});
