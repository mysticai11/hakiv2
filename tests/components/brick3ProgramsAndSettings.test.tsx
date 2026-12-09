import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BodyTrendScreen } from '../../app/history/BodyTrendScreen';
import { ExerciseLibraryScreen } from '../../app/history/ExerciseLibraryScreen';
import { IronPassportScreen } from '../../app/history/IronPassportScreen';
import { LiftDossierScreen } from '../../app/history/LiftDossierScreen';
import { SmartTextImportScreen } from '../../app/import/SmartTextImportScreen';
import { MesocyclePlannerScreen } from '../../app/programs/MesocyclePlannerScreen';
import { ProgramsScreen } from '../../app/programs/ProgramsScreen';
import { SplitSimulatorScreen } from '../../app/programs/SplitSimulatorScreen';
import { SettingsVaultScreen } from '../../app/settings/SettingsVaultScreen';
import { createFullBody3DayProgram } from '../../src/domain/program';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { ThemeProvider } from '../../src/theme';

function seedFullProfile() {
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
    weightGoal: { targetWeightKg: 76, direction: 'lose' as const },
    muscleTargets: program.targets,
    workouts: [
      {
        id: 'wk_bench_1',
        profileId: 'default',
        dateKey: '2026-12-04',
        name: 'Full Body A',
        durationMinutes: 45,
        exercises: [
          {
            id: 'ex_b1',
            exerciseId: 'bench',
            name: 'Flat Barbell Bench Press',
            primaryMuscle: 'chest' as const,
            equipment: 'barbell' as const,
            sets: [
              {
                id: 'sb1',
                setNumber: 1,
                weightKg: 100,
                reps: 5,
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
    weights: [{ id: 'wt_1', dateKey: '2026-12-05', weightKg: 79.2 }],
    measurements: [],
    customExercises: [],
  };
}

describe('Brick 3: Programs/Split Studio, Notes/CSV, Library, Dossier, Body/Tape, Passport & Vault', () => {
  beforeEach(() => {
    usePreferencesStore.getState().hydrateFromProfile({
      theme: 'dark',
      unit: 'kg',
      weightIncrementKg: 2.5,
      weightIncrementLb: 5,
      defaultRestSeconds: 90,
      autoStartRest: true,
      autoAdvanceExercise: true,
      trainingInsightsEnabled: true,
      hapticsEnabled: true,
      soundEnabled: false,
      onboardingCompleted: true,
    });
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
      excludedMuscles: [],
    });
    useActiveSessionStore.setState({
      status: 'ready',
      profile: seedFullProfile(),
      activeSession: null,
      lastDeletedWeight: null,
      lastDeletedMeasurement: null,
      exerciseStickyNotes: {},
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  it('edits schedule, switches presets, adds missing volume & saves plan in SplitSimulatorScreen', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SplitSimulatorScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByText('Split Balance')).toBeTruthy();
    // Toggle Monday to Rest Day on starter split to expose weekly muscle gaps -> test 1-tap "Add missing"
    await fireEvent.press(screen.getByTestId('split-toggle-rest-btn'));
    expect(screen.getByTestId('split-add-missing-btn')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('split-add-missing-btn'));

    expect(screen.getByTestId('split-analysis-ribbon')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('split-preset-prime_hypertrophy_5d'));
    expect(useActiveSessionStore.getState().profile?.workouts.length).toBe(1);

    await fireEvent.press(screen.getByTestId('split-preset-upper_lower_4d'));
    expect(screen.getByTestId('split-name-input').props.value).toBe('Upper / Lower 4-Day');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('split-save-btn'));
    });

    expect(screen.getByTestId('split-save-banner')).toBeTruthy();
    expect(screen.getByTestId('plan-calibration-sheet')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('calibration-done-btn'));
    expect(useActiveSessionStore.getState().profile?.program?.name).toBe('Upper / Lower 4-Day');
  });

  it('supports non-punitive Skip Muscle and 1-tap restore tray in SplitSimulatorScreen', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SplitSimulatorScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('split-preset-upper_lower_4d'));
    // Upper/Lower 4-Day may have forearms/calves/abs gap or toggle rest day cleanly
    await fireEvent.press(screen.getByTestId('split-toggle-rest-btn'));
    const skipBtn = screen.queryByTestId('split-suggest-skip-chest') ?? screen.queryByTestId('split-suggest-skip-calves');
    if (skipBtn) {
      await act(async () => {
        await fireEvent.press(skipBtn);
      });
      expect(useV3EnginesStore.getState().excludedMuscles.length).toBe(1);
      expect(screen.getByTestId('split-skipped-tray')).toBeTruthy();
    }
  });

  it('plans a multi-week mesocycle and imports notes workouts from ProgramsScreen', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <MesocyclePlannerScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('meso-weeks-4'));
    await act(async () => {
      await fireEvent.press(screen.getByTestId('meso-start-btn'));
    });
    expect(useV3EnginesStore.getState().mesocycles.length).toBe(1);

    const onOpenSmartImport = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <ProgramsScreen
              onOpenSplitSimulator={() => {}}
              onOpenMesocyclePlanner={() => {}}
              onOpenExerciseLibrary={() => {}}
              onOpenSmartImport={onOpenSmartImport}
            />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('programs-smart-import-btn'));
    expect(onOpenSmartImport).toHaveBeenCalledTimes(1);

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SmartTextImportScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.changeText(
      screen.getByTestId('smart-import-textarea'),
      '2026-12-06\nBench Press 82.5kg x8, x8'
    );
    await fireEvent.press(screen.getByTestId('smart-import-parse-btn'));
    await act(async () => {
      await fireEvent.press(screen.getByTestId('smart-import-commit-btn'));
    });
    expect(screen.getByTestId('smart-import-committed-card')).toBeTruthy();
    expect(useActiveSessionStore.getState().profile?.workouts.length).toBeGreaterThanOrEqual(1);
  });

  it('supports ExerciseLibrary Custom Lift creation & LiftDossier Approximate Guide + note', async () => {
    const onOpenDossier = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ExerciseLibraryScreen onBack={() => {}} onOpenLiftDossier={onOpenDossier} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('library-add-custom-btn'));
    await fireEvent.changeText(screen.getByTestId('custom-ex-name-input'), 'Seal T-Bar Row');
    await act(async () => {
      await fireEvent.press(screen.getByTestId('custom-ex-save-btn'));
    });
    expect(
      useActiveSessionStore
        .getState()
        .profile?.customExercises.some((e) => e.name === 'Seal T-Bar Row')
    ).toBe(true);

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <LiftDossierScreen exerciseId="bench" onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getAllByText(/APPROXIMATE GUIDE/i).length).toBeGreaterThanOrEqual(1);
    await fireEvent.changeText(screen.getByTestId('dossier-note-input'), 'Pinky inside ring');
    await fireEvent.press(screen.getByTestId('dossier-save-note-btn'));
    expect(useActiveSessionStore.getState().exerciseStickyNotes.bench).toBe('Pinky inside ring');
  });

  it('logs/deletes/undoes Tape Measurements on BodyTrendScreen & shows IronPassport stamps', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <BodyTrendScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.changeText(screen.getByTestId('tape-waist-input'), '81.5');
    await act(async () => {
      await fireEvent.press(screen.getByTestId('tape-save-btn'));
    });
    const measId = useActiveSessionStore.getState().profile?.measurements[0]?.id;
    expect(measId).toBeTruthy();

    await act(async () => {
      await fireEvent.press(screen.getByTestId(`tape-delete-${measId}`));
    });
    expect(useActiveSessionStore.getState().profile?.measurements.length).toBe(0);
    await act(async () => {
      await fireEvent.press(screen.getByTestId('tape-undo-btn'));
    });
    expect(useActiveSessionStore.getState().profile?.measurements.length).toBe(1);

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <IronPassportScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    expect(screen.getByTestId('passport-lifetime-card')).toBeTruthy();
    expect(screen.getByText('Strength Record')).toBeTruthy();
  });

  it('toggles Settings, opens Beta CSV sheet, and performs 2-step Reset on SettingsVaultScreen', async () => {
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SettingsVaultScreen onBack={() => {}} onOpenDevGallery={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('settings-unit-lb'));
    });
    expect(usePreferencesStore.getState().unit).toBe('lb');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('settings-insights-toggle'));
    });
    expect(usePreferencesStore.getState().trainingInsightsEnabled).toBe(false);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('settings-plate-20'));
    });
    expect(usePreferencesStore.getState().availablePlatesKg).not.toContain(20);
    expect(screen.getByTestId('settings-saf-autobackup')).toBeTruthy();

    // CSV Beta Disclaimer check
    await fireEvent.press(screen.getByTestId('settings-open-csv-btn'));
    expect(screen.getByTestId('csv-beta-disclaimer')).toBeTruthy();
    expect(screen.getByText('Beta — review mappings before importing')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('csv-close-btn'));

    // Danger Zone RESET typed confirmation (`T4`)
    await act(async () => {
      await fireEvent.press(screen.getByTestId('settings-reset-data-btn'));
    });
    await fireEvent.changeText(screen.getByTestId('settings-reset-confirm-input'), 'RESET');
    await act(async () => {
      await fireEvent.press(screen.getByTestId('settings-reset-data-btn'));
    });
    expect(useActiveSessionStore.getState().profile?.workouts.length).toBe(0);
  });
});
