import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { EXERCISE_CATALOG } from '../../src/domain/exercises/catalog';
import { createFullBody3DayProgram } from '../../src/domain/program';
import type { ActiveSession, ExerciseDefinition, UserProfile } from '../../src/domain/types';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useReadinessStore } from '../../src/state/readinessStore';
import { ThemeProvider } from '../../src/theme/ThemeProvider';
import { ExercisePickerSheet } from '../../src/ui/workout/ExercisePickerSheet';
import { PlateCalculatorSheet } from '../../src/ui/workout/PlateCalculatorSheet';
import { WorkoutLoggerScreen } from '../../app/workout/[id]';

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function makeBenchSession(): ActiveSession {
  return {
    id: 'sess_comp_1',
    profileId: 'default',
    name: 'Upper Bench',
    dateKey: '2026-12-06',
    startedAtMs: 1_765_000_000_000,
    isPaused: false,
    pausedAtMs: null,
    accumulatedPausedMs: 0,
    exercises: [
      {
        id: 'ex_bench_1',
        exerciseId: 'bench',
        name: 'Flat Barbell Bench Press',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        targetSets: 3,
        targetReps: '6-10',
        restSeconds: 150,
        incrementKg: 2.5,
        sets: [
          {
            id: 'set_1',
            setNumber: 1,
            weightKg: 100,
            reps: 0,
            setType: 'working',
            isCompleted: false,
          },
        ],
      },
      {
        id: 'ex_row_2',
        exerciseId: 'barbell_row',
        name: 'Bent-Over Barbell Row',
        primaryMuscle: 'back',
        equipment: 'barbell',
        targetSets: 3,
        targetReps: '8-10',
        restSeconds: 120,
        incrementKg: 2.5,
        sets: [
          {
            id: 'set_r1',
            setNumber: 1,
            weightKg: 80,
            reps: 8,
            setType: 'working',
            isCompleted: false,
          },
        ],
      },
    ],
  };
}

function makeProfile(): UserProfile {
  return {
    id: 'default',
    name: 'Lifter',
    unit: 'kg',
    defaultRestSeconds: 90,
    autoStartRest: true,
    hapticsEnabled: false,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    hasCompletedSetup: true,
    hasDismissedEffortTip: true,
    lastBackupAt: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: 'fullbody-3day-v1',
    program: createFullBody3DayProgram('2026-12-01'),
    split: null,
    weightGoal: null,
    muscleTargets: {},
    customExercises: [],
    workouts: [],
    weights: [],
    measurements: [],
  };
}

describe('Sprint 2 — Plate Calculator, Exercise Picker & Logger Components', () => {
  beforeEach(() => {
    usePreferencesStore.setState({
      unit: 'kg',
      barWeightKg: 20,
      availablePlatesKg: [20, 10, 5, 2.5, 1.25],
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      defaultRestSeconds: 90,
      autoStartRest: true,
      autoAdvanceExercise: true,
      hapticsEnabled: false,
      soundEnabled: false,
    });
    useReadinessStore.setState({ mode: 'steady' });
    useActiveSessionStore.setState({
      status: 'ready',
      errorMessage: null,
      profile: makeProfile(),
      activeSession: makeBenchSession(),
      restTimer: {
        endsAtMs: null,
        totalSeconds: 90,
        startedAtMs: null,
        exerciseName: null,
        acknowledged: true,
      },
      lastDeletedSet: null,
      lastDeletedWeight: null,
      lastDeletedMeasurement: null,
      lastCompletedSummary: null,
      exerciseStickyNotes: {},
    });
  });

  it('renders [Core5] PlateCalculatorSheet for 100 kg barbell target and empty bar', async () => {
    const onClose = jest.fn();
    const { getByText, rerender } = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider mode="dark">
          <PlateCalculatorSheet
            visible
            exerciseName="Flat Barbell Bench Press"
            targetWeightKg={100}
            unit="kg"
            onClose={onClose}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(getByText('Barbell Plate Loading')).toBeTruthy();
    expect(getByText('100 kg')).toBeTruthy();
    expect(getByText('40 kg/side')).toBeTruthy();

    await rerender(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider mode="dark">
          <PlateCalculatorSheet
            visible
            exerciseName="Flat Barbell Bench Press"
            targetWeightKg={20}
            unit="kg"
            onClose={onClose}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(getByText('Empty bar')).toBeTruthy();
  });

  it('renders searchable ExercisePickerSheet beyond 24 movements with custom & recent lifts', async () => {
    const customLift: ExerciseDefinition = {
      id: 'custom_landmine_press',
      name: 'Landmine Single-Arm Press',
      primaryMuscle: 'shoulders',
      movementPattern: 'push_vertical',
      equipment: 'barbell',
      swapGroup: 'overhead_press',
      sets: 3,
      reps: '8-12',
      rest: 90,
      cue: 'Ribs down',
      isCustom: true,
    };
    const onSelect = jest.fn();
    const onClose = jest.fn();

    const { getByText, getByLabelText, getByRole } = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider mode="dark">
          <ExercisePickerSheet
            visible
            customExercises={[customLift]}
            recentExerciseIds={['bench']}
            onSelect={onSelect}
            onClose={onClose}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(getByText('RECENT LIFTS')).toBeTruthy();
    expect(getByText(`${EXERCISE_CATALOG.length + 1} MOVEMENTS`)).toBeTruthy();

    const searchInput = getByLabelText('Filter exercises');
    await fireEvent.changeText(searchInput, 'Landmine');
    expect(getByText('1 MOVEMENT')).toBeTruthy();

    await fireEvent.press(getByRole('button', { name: 'Pick Landmine Single-Arm Press' }));
    expect(onSelect).toHaveBeenCalledWith('custom_landmine_press');
  });

  it('renders WorkoutLoggerScreen with BASELINE chip, inline -/+ steppers (zero Plates), Reorder sheet, >= 44 dp targets, and LOG validation banner', async () => {
    const navigation = {
      goBack: jest.fn(),
      navigate: jest.fn(),
      reset: jest.fn(),
    } as unknown as Parameters<typeof WorkoutLoggerScreen>[0]['navigation'];
    const route = {
      key: 'WorkoutLogger-1',
      name: 'WorkoutLogger',
      params: { id: 'sess_comp_1' },
    } as unknown as Parameters<typeof WorkoutLoggerScreen>[0]['route'];

    const { getAllByText, getByText, getByRole, getByLabelText, queryByRole } = await render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ThemeProvider mode="dark">
          <WorkoutLoggerScreen navigation={navigation} route={route} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // D2: First-ever lifts render Baseline chip cleanly
    expect(getAllByText('Baseline').length).toBeGreaterThanOrEqual(1);

    // Touch target checks: Back & Log set 1 enforce >= 44 dp geometry
    const backBtn = getByRole('button', { name: 'Back' });
    const backStyle = StyleSheet.flatten(backBtn.props.style);
    expect(backStyle.width).toBeGreaterThanOrEqual(44);
    expect(backStyle.height).toBeGreaterThanOrEqual(44);

    const logBtn = getByLabelText('Log set 1');
    const logStyle = StyleSheet.flatten(logBtn.props.style);
    expect(logStyle.width).toBeGreaterThanOrEqual(48);
    expect(logStyle.height).toBeGreaterThanOrEqual(48);

    // Inline - / + steppers are immediately accessible directly inside set rows
    expect(getByRole('button', { name: 'Decrease load for set 1' })).toBeTruthy();
    expect(getByRole('button', { name: 'Increase load for set 1' })).toBeTruthy();
    expect(getByRole('button', { name: 'Decrease reps for set 1' })).toBeTruthy();
    expect(getByRole('button', { name: 'Increase reps for set 1' })).toBeTruthy();

    // Plates calculator feature is removed from the logger
    expect(queryByRole('button', { name: /Calculate plates/i })).toBeNull();

    // Invalid LOG press surfaces clear validation banner instead of failing silently
    await fireEvent.press(logBtn);
    expect(getByText('Enter reps (> 0) before logging this set')).toBeTruthy();

    // Sprint 2.5: Reorder opens Reorder exercises sheet instead of Swap at index 0
    await fireEvent.press(getByRole('button', { name: 'Reorder exercises' }));
    expect(getByText('Reorder exercises')).toBeTruthy();
    expect(getByRole('button', { name: 'Move Flat Barbell Bench Press down' })).toBeTruthy();
  });

  it('opens CompactLoggerKeypad on value tap, edits set cleanly, and allows cancelling auto-advance via Stay', async () => {
    jest.useFakeTimers();
    try {
      const navigation = {
        goBack: jest.fn(),
        navigate: jest.fn(),
        reset: jest.fn(),
      } as unknown as Parameters<typeof WorkoutLoggerScreen>[0]['navigation'];
      const route = {
        key: 'WorkoutLogger-2',
        name: 'WorkoutLogger',
        params: { id: 'sess_comp_1' },
      } as unknown as Parameters<typeof WorkoutLoggerScreen>[0]['route'];

      const { getByLabelText, getByRole, getByText, queryByRole } = await render(
        <SafeAreaProvider initialMetrics={SAFE_METRICS}>
          <ThemeProvider mode="dark">
            <WorkoutLoggerScreen navigation={navigation} route={route} />
          </ThemeProvider>
        </SafeAreaProvider>
      );

      // Tap load value cell -> opens compact keypad
      await fireEvent.press(getByRole('button', { name: 'Load in kg for set 1' }));
      expect(getByRole('button', { name: 'Digit 8' })).toBeTruthy();
      expect(getByRole('button', { name: 'Close keypad' })).toBeTruthy();

      await fireEvent.press(getByRole('button', { name: 'Digit 8' }));
      await fireEvent.press(getByRole('button', { name: 'Digit 5' }));
      expect(getByText('85')).toBeTruthy();

      // Next advances keypad cleanly from Load -> Reps
      await fireEvent.press(getByRole('button', { name: 'Next input' }));
      await fireEvent.press(getByRole('button', { name: 'Digit 6' }));
      await fireEvent.press(getByRole('button', { name: 'Close keypad' }));
      expect(queryByRole('button', { name: 'Close keypad' })).toBeNull();

      // Log final set of Exercise 1 -> shows smooth cancellable Next banner
      await fireEvent.press(getByLabelText('Log set 1'));
      expect(getByText('All sets logged · Next: Bent-Over Barbell Row')).toBeTruthy();
      await fireEvent.press(getByRole('button', { name: 'Stay on current exercise' }));

      await act(async () => {
        jest.advanceTimersByTime(2200);
      });
      // Exercise 1 remains expanded after tapping Stay
      expect(getByRole('button', { name: 'Add set to Flat Barbell Bench Press' })).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
