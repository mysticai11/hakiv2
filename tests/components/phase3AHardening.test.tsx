import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import {
  ArchivalPixelSeal,
  EarnedVfxBurst,
  EditorialSheet,
  SlidingTrackSelector,
} from '../../src/kit';
import { createFullBody3DayProgram, getLocalDateKey } from '../../src/domain/program';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { ThemeProvider } from '../../src/theme';

function makeCompletedProfile() {
  return {
    id: 'default',
    name: 'Athlete',
    tagline: 'Consistent Strength',
    unit: 'kg' as const,
    defaultRestSeconds: 90,
    autoStartRest: true,
    hapticsEnabled: true,
    soundEnabled: false,
    weightIncrementKg: 2.5,
    weightIncrementLb: 5,
    activeProgramId: 'full_body_3',
    hasCompletedSetup: true,
    createdAt: '2026-12-01T10:00:00Z',
    lastBackupAt: null,
    customExercises: [],
    program: createFullBody3DayProgram('2026-12-01'),
    workouts: [
      {
        id: 'wk_test_1',
        profileId: 'default',
        dateKey: getLocalDateKey(Date.now()),
        name: 'Upper Strength',
        durationMinutes: 46,
        startedAtMs: Date.now() - 3_600_000,
        finishedAtMs: Date.now() - 900_000,
        totalVolumeKg: 3200,
        prCount: 1,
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
    ],
    weights: [],
    measurements: [],
  };
}

describe('Brick 0 Phase 3A Hardening & New Primitives', () => {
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
      profile: makeCompletedProfile(),
      activeSession: null,
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  it('renders non-empty History workout tonnage cleanly (never [object Object])', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <HistoryScreen
            onOpenWorkoutDetail={jest.fn()}
            onOpenBodyTrend={jest.fn()}
            onOpenIronPassport={jest.fn()}
            onOpenSettings={jest.fn()}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByText('Upper Strength')).toBeTruthy();
    expect(screen.queryByText(/\[object Object\]/)).toBeNull();
    expect(screen.getByText(/640\s*kg/)).toBeTruthy();
  });

  it('syncs selected anatomy telemetry region when rotating Train figure to back', async () => {
    await render(
      <SafeAreaProvider>
        <NavigationContainer>
          <ThemeProvider mode="dark">
            <TrainScreen
              onStartWorkout={jest.fn()}
              onOpenSettings={jest.fn()}
            />
          </ThemeProvider>
        </NavigationContainer>
      </SafeAreaProvider>
    );

    expect(screen.getByText('1\u00A0set')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('anatomy-rotate-btn'));
    expect(screen.getByText('0\u00A0sets')).toBeTruthy();
    expect(screen.getByText('BACK   DRAG 3D')).toBeTruthy();
  });

  it('drives SlidingTrackSelector, EditorialSheet, and ArchivalPixelSeal + EarnedVfxBurst', async () => {
    const onChange = jest.fn();
    const onDismiss = jest.fn();
    await render(
      <ThemeProvider mode="light">
        <SlidingTrackSelector
          testID="test-track"
          selectedValue="1"
          onChange={onChange}
          options={[
            { value: '0', label: '0', testID: 'opt-0' },
            { value: '1', label: '1', testID: 'opt-1' },
            { value: '2', label: '2', testID: 'opt-2' },
          ]}
        />
        <ArchivalPixelSeal testID="test-seal" seal="pr" label="New PR" />
        <EarnedVfxBurst testID="test-vfx" tier={2} triggerCount={0} />
        <EditorialSheet sheetId="test-sheet" visible onDismiss={onDismiss} testID="test-sheet-body">
          <></>
        </EditorialSheet>
      </ThemeProvider>
    );

    await fireEvent.press(screen.getByTestId('opt-2'));
    expect(onChange).toHaveBeenCalledWith('2');
    expect(screen.getByTestId('test-seal')).toBeTruthy();
    expect(screen.getByText('New PR')).toBeTruthy();
    expect(screen.getByTestId('test-sheet-body')).toBeTruthy();
  });
});
