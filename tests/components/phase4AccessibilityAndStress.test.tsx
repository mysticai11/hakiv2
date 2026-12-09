import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Reanimated from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { HistoryScreen } from '../../app/history/HistoryScreen';
import { IronPassportScreen } from '../../app/history/IronPassportScreen';
import { PosterStudioScreen } from '../../app/history/PosterStudioScreen';
import { PlanCalibrationSheet } from '../../app/programs/PlanCalibrationSheet';
import { SplitSimulatorScreen } from '../../app/programs/SplitSimulatorScreen';
import { SettingsVaultScreen } from '../../app/settings/SettingsVaultScreen';
import { TrainScreen } from '../../app/train/TrainScreen';
import { ActiveWorkoutScreen } from '../../app/workout/ActiveWorkoutScreen';
import { FinishWorkoutChainSheet } from '../../app/workout/FinishWorkoutChainSheet';
import { PreWorkoutPreviewSheet } from '../../app/workout/PreWorkoutPreviewSheet';
import type { VaultRepository } from '../../src/data/vaultRepository';
import { passport } from '../../src/domain';
import {
  addDaysToDateKey,
  buildExerciseSummaryIndex,
  computePeriodAnalytics,
  computePeriodConsistencyAndDailyBars,
} from '../../src/domain/analytics';
import { createFullBody3DayProgram, getLocalDateKey } from '../../src/domain/program';
import { selectTodayDashboardModel } from '../../src/domain/selectors/today';
import type { WorkoutRecord } from '../../src/domain/types';
import { ArchivalPixelSeal, EarnedVfxBurst, ToastProvider } from '../../src/kit';
import { AppNavigator } from '../../src/navigation/AppNavigator';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { useV3EnginesStore } from '../../src/state/v3EnginesStore';
import { ThemeProvider } from '../../src/theme';

function makeStressProfile(workoutCount = 4) {
  const program = createFullBody3DayProgram('2026-12-01');
  const workouts: WorkoutRecord[] = Array.from({ length: workoutCount }, (_, idx) => ({
    id: `wk_stress_${idx}`,
    profileId: 'default',
    dateKey: addDaysToDateKey('2026-12-06', -idx),
    name: idx % 2 === 0 ? 'Upper Strength' : 'Lower Power',
    durationMinutes: 45,
    exercises: [
      {
        id: `ex_${idx}_1`,
        exerciseId: 'bench',
        name: 'Flat Barbell Bench Press',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        sets: [
          {
            id: `s_${idx}_1`,
            setNumber: 1,
            weightKg: 80 + (idx % 4) * 2.5,
            reps: 8,
            rir: 2,
            setType: 'working',
            isCompleted: true,
            isPR: idx === workoutCount - 1,
          },
        ],
      },
    ],
  }));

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
    createdAt: '2024-01-01T00:00:00.000Z',
    schemaVersion: 3,
    activeProgramId: program.id,
    program,
    split: null,
    weightGoal: null,
    muscleTargets: program.targets,
    workouts,
    weights: [{ id: 'wt_1', dateKey: '2026-12-06', weightKg: 78 }],
    measurements: [],
    customExercises: [],
  };
}

describe('Phase 4: Reduce Motion, Stepper Coalescing, 30k-Set Scale & Dual Theme', () => {
  beforeEach(() => {
    jest.useFakeTimers();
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
    useV3EnginesStore.getState().reset();
    useActiveSessionStore.setState({
      status: 'ready',
      profile: makeStressProfile(4),
      activeSession: null,
      lastDeletedSet: null,
      lastLoggedSetCursor: null,
      lastCompletedSummary: null,
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  afterEach(() => {
    useActiveSessionStore.getState().bindRepository(null as unknown as VaultRepository);
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('degrades cleanly with zero crashes when useReducedMotion() returns true', async () => {
    jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);

    const profile = makeStressProfile(4);
    await act(async () => {
      await useActiveSessionStore.getState().startProgramDaySession(
        profile.program.days[0]!,
        getLocalDateKey(Date.now()),
        Date.now()
      );
    });

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="light">
          <NavigationContainer>
            <TrainScreen
              onStartWorkout={() => {}}
              onOpenSettings={() => {}}
              onOpenLiftDossier={() => {}}
            />
            <ActiveWorkoutScreen onMinimize={() => {}} onWorkoutFinished={() => {}} />
            <HistoryScreen
              onOpenWorkoutDetail={() => {}}
              onOpenBodyTrend={() => {}}
              onOpenIronPassport={() => {}}
              onOpenSettings={() => {}}
            />
            <PosterStudioScreen initialScope="day" onBack={() => {}} />
            <SplitSimulatorScreen onBack={() => {}} />
            <PlanCalibrationSheet
              visible
              planName="5-Day Prime Hypertrophy"
              trainingDays={5}
              totalWeeklySets={82}
              pushPullRatio={1.08}
              activeBalancedCount={9}
              activeTotalCount={10}
              skippedMusclesCount={0}
              onDismiss={() => {}}
            />
            <IronPassportScreen onBack={() => {}} />
            <EarnedVfxBurst tier={2} triggerCount={1} />
            <ArchivalPixelSeal seal="vault" size={32} label="VERIFIED" />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    expect(screen.getByTestId('train-start-workout-btn')).toBeTruthy();
    expect(screen.getByTestId('log-active-set-btn')).toBeTruthy();
    expect(screen.getByTestId('poster-preview-stage')).toBeTruthy();
    expect(screen.getByText('Targets calibrated and active.')).toBeTruthy();
    expect(screen.getByText('VERIFIED')).toBeTruthy();
  });

  it('coalesces rapid stepper bursts cleanly and flushes exact final state', async () => {
    const profile = makeStressProfile(2);
    await act(async () => {
      await useActiveSessionStore.getState().startProgramDaySession(
        profile.program.days[0]!,
        getLocalDateKey(Date.now()),
        Date.now()
      );
    });

    await act(async () => {
      for (let i = 1; i <= 25; i++) {
        void useActiveSessionStore.getState().updateSetValues(0, 0, {
          weightKg: 60 + i * 2.5,
          reps: 8,
        });
      }
      await useActiveSessionStore.getState().flushPendingSessionWrites();
    });

    const finalSet = useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0];
    expect(finalSet?.weightKg).toBe(122.5);
    expect(finalSet?.reps).toBe(8);
  });

  it('computes Today/History/Passport selectors cleanly across 1,500 workouts / 30,000 sets with zero NaN', () => {
    const baseProfile = makeStressProfile(0);
    const largeWorkouts: WorkoutRecord[] = Array.from({ length: 1500 }, (_, wIdx) => ({
      id: `wk_big_${wIdx}`,
      profileId: 'default',
      dateKey: addDaysToDateKey('2026-12-06', -(wIdx % 1200)),
      name: wIdx % 2 === 0 ? 'Upper' : 'Lower',
      durationMinutes: 45,
      exercises: [0, 1, 2, 3].map((eIdx) => ({
        id: `eb_${wIdx}_${eIdx}`,
        exerciseId: eIdx === 0 ? 'bench' : eIdx === 1 ? 'back_squat' : eIdx === 2 ? 'rdl' : 'ohp',
        name: eIdx === 0 ? 'Bench' : eIdx === 1 ? 'Squat' : eIdx === 2 ? 'RDL' : 'OHP',
        primaryMuscle: eIdx === 0 ? 'chest' : eIdx === 1 ? 'quads' : eIdx === 2 ? 'hamstrings' : 'shoulders',
        equipment: 'barbell',
        sets: [0, 1, 2, 3, 4].map((sIdx) => ({
          id: `sb_${wIdx}_${eIdx}_${sIdx}`,
          setNumber: sIdx + 1,
          weightKg: 80 + sIdx * 2.5,
          reps: 5 + (sIdx % 3),
          rir: 2,
          setType: 'working' as const,
          isCompleted: true,
        })),
      })),
    }));

    const heavyProfile = { ...baseProfile, workouts: largeWorkouts };
    const t0 = performance.now();
    const todayModel = selectTodayDashboardModel({
      profile: heavyProfile,
      activeSession: null,
      todayKey: '2026-12-06',
      nowMs: 1_765_020_000_000,
    });
    const summaryIdx = buildExerciseSummaryIndex(largeWorkouts);
    const period = computePeriodAnalytics(largeWorkouts, 30, '2026-12-06');
    const consistency = computePeriodConsistencyAndDailyBars(largeWorkouts, 30, '2026-12-06', 4);
    const pass = passport.computePassport({ workouts: largeWorkouts });
    const elapsedMs = performance.now() - t0;

    expect(Number.isFinite(todayModel.readinessPct)).toBe(true);
    expect(Number.isNaN(todayModel.sevenDayTonnage.rawRounded)).toBe(false);
    expect(summaryIdx.size).toBe(4);
    expect(period.workingSets).toBeGreaterThan(0);
    expect(consistency.consistencyPct).toBeGreaterThan(0);
    expect(consistency.dailyBars).toHaveLength(30);
    expect(pass.lifetime.sets).toBe(30000);
    expect(elapsedMs).toBeLessThan(1000);
  });

  it('eliminates dead-ends from Empty Session -> Add Lift -> Log -> Undo -> Pause/Resume -> Finish', async () => {
    const onStartWorkout = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <TrainScreen
              onStartWorkout={onStartWorkout}
              onOpenSettings={() => {}}
            />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('train-empty-workout-btn'));
    });
    expect(onStartWorkout).toHaveBeenCalledTimes(1);
    expect(useActiveSessionStore.getState().activeSession?.exercises.length).toBe(0);

    const onWorkoutFinished = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ToastProvider>
            <ActiveWorkoutScreen onMinimize={() => {}} onWorkoutFinished={onWorkoutFinished} />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    // 0-exercise dead-end eliminated -> + Add First Exercise
    await fireEvent.press(screen.getByTestId('logger-add-first-exercise-btn'));
    expect(screen.getByTestId('workout-add-first-sheet')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('workout-first-lift-search'), 'Flat Barbell Bench');
    await act(async () => {
      await fireEvent.press(screen.getByTestId('workout-pick-first-bench'));
    });
    expect(useActiveSessionStore.getState().activeSession?.exercises.length).toBe(1);

    // Log set -> 1-tap Toast Undo -> Re-log -> Pause/Resume -> Finish
    await act(async () => {
      await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0]?.isCompleted).toBe(true);
    await act(async () => {
      await fireEvent.press(screen.getByTestId('global-toast-action-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0]?.isCompleted).toBe(false);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    });
    await act(async () => {
      await fireEvent.press(screen.getByTestId('workout-pause-toggle-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.isPaused).toBe(true);
    await act(async () => {
      await fireEvent.press(screen.getByTestId('workout-pause-toggle-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession?.isPaused).toBe(false);

    await fireEvent.press(screen.getByTestId('workout-finish-btn'));
    await act(async () => {
      await fireEvent.press(screen.getByTestId('finish-confirm-save-btn'));
    });
    expect(useActiveSessionStore.getState().activeSession).toBeNull();
    expect(useActiveSessionStore.getState().profile?.workouts.length).toBe(5);
  });

  it('honors excludedMuscles non-punitively across Split Balance and History Stats', async () => {
    await act(async () => {
      await useV3EnginesStore.getState().toggleExcludedMuscle('calves');
    });

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <HistoryScreen
              onOpenWorkoutDetail={() => {}}
              onOpenBodyTrend={() => {}}
              onOpenIronPassport={() => {}}
              onOpenSettings={() => {}}
            />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('history-tab-stats'));
    expect(screen.getByText('Skipped (by choice)')).toBeTruthy();

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SplitSimulatorScreen onBack={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    expect(screen.getByTestId('split-skipped-tray')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('split-restore-muscle-calves'));
    });
    expect(useV3EnginesStore.getState().excludedMuscles).toEqual([]);
  });

  it('gates Backup Restore behind Dry-Run confirmation (Cancel aborts, Confirm commits)', async () => {
    const commitMock = jest.fn(async () => undefined);
    const previewMock = jest.fn(async () => ({
      plan: { mode: 'merge' as const, incomingBundle: null } as unknown as Awaited<
        ReturnType<VaultRepository['previewRestore']>
      >['plan'],
      summary: {
        mode: 'merge' as const,
        schemaVersion: 4,
        sourceApp: 'HAKI v2',
        exportedAt: '2026-12-06T10:00:00.000Z',
        profilesCount: 1,
        workoutsAdded: 2,
        workoutsUpdated: 0,
        workoutsSkipped: 4,
        setsAdded: 14,
        weighInsAdded: 1,
        measurementsAdded: 0,
        customExercisesAdded: 0,
        existingWorkoutsCount: 4,
        willOverwriteExisting: false,
      },
    }));

    const fakeRepo = {
      previewRestore: previewMock,
      commitRestore: commitMock,
      setSetting: jest.fn(async () => undefined),
      getActiveProfile: jest.fn(async () => makeStressProfile(4)),
      getActiveSession: jest.fn(async () => null),
      getSetting: jest.fn(async () => null),
      exportVaultBundle: jest.fn(async () => ({})),
    } as unknown as VaultRepository;
    useActiveSessionStore.getState().bindRepository(fakeRepo);

    jest.spyOn(DocumentPicker, 'getDocumentAsync').mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///mock-backup.json', name: 'mock.json', size: 120, mimeType: 'application/json' }],
    });
    jest.spyOn(FileSystem, 'readAsStringAsync').mockResolvedValue('{"app":"haki"}');

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <SettingsVaultScreen onBack={() => {}} onOpenDevGallery={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await act(async () => {
      await fireEvent.press(screen.getByTestId('vault-restore-file-btn'));
    });
    expect(screen.getByTestId('restore-dryrun-sheet')).toBeTruthy();
    expect(commitMock).toHaveBeenCalledTimes(0);

    await fireEvent.press(screen.getByTestId('restore-dryrun-cancel-btn'));
    expect(commitMock).toHaveBeenCalledTimes(0);

    await act(async () => {
      await fireEvent.press(screen.getByTestId('vault-restore-file-btn'));
    });
    expect(screen.getByTestId('restore-dryrun-sheet')).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId('restore-dryrun-confirm-btn'));
    });
    expect(commitMock).toHaveBeenCalledTimes(1);
  });

  it('boots full AppNavigator cleanly in both Carbon Dark and Cotton Paper light modes', async () => {
    for (const mode of ['dark', 'light'] as const) {
      usePreferencesStore.getState().setTheme(mode);
      await render(
        <SafeAreaProvider>
          <ThemeProvider mode={mode}>
            <AppNavigator />
          </ThemeProvider>
        </SafeAreaProvider>
      );
      expect(screen.getByTestId('train-start-workout-btn')).toBeTruthy();
    }
  });

  it('flushes uncommitted logger weight/reps inputs when pressing Log Set immediately', async () => {
    const profile = makeStressProfile(2);
    useActiveSessionStore.setState({
      status: 'ready',
      profile,
      activeSession: null,
      lastDeletedSet: null,
      lastLoggedSetCursor: null,
    });
    await useActiveSessionStore
      .getState()
      .startProgramDaySession(profile.program.days[0]!, '2026-12-07', Date.now(), false);

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <ActiveWorkoutScreen onMinimize={() => {}} onWorkoutFinished={() => {}} />
        </ThemeProvider>
      </SafeAreaProvider>
    );

    const weightInput = screen.getByTestId('weight-input');
    const repsInput = screen.getByTestId('reps-input');
    await fireEvent(weightInput, 'focus');
    await fireEvent.changeText(weightInput, '85');
    await fireEvent(repsInput, 'focus');
    await fireEvent.changeText(repsInput, '11');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    });

    const logged = useActiveSessionStore.getState().activeSession?.exercises[0]?.sets[0];
    expect(logged?.isCompleted).toBe(true);
    expect(logged?.weightKg).toBe(85);
    expect(logged?.reps).toBe(11);
  });

  it('blocks 0-set Finish save, adjusts duration, and matches bilateral dumbbell tonnage', async () => {
    const profile = makeStressProfile(1);
    const nowMs = Date.now();
    useActiveSessionStore.setState({
      status: 'ready',
      profile,
      activeSession: {
        id: 'wk_db_edge',
        profileId: profile.id,
        name: 'DB Edge Test',
        dateKey: '2026-12-07',
        programId: null,
        programDayId: null,
        isExtra: false,
        startedAtMs: nowMs - 20 * 60_000,
        isPaused: false,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        exercises: [
          {
            id: 'ex_db',
            exerciseId: 'flat_db_press',
            name: 'Flat Dumbbell Press',
            primaryMuscle: 'chest',
            equipment: 'dumbbell',
            sets: [
              {
                id: 's_db_1',
                setNumber: 1,
                weightKg: 20,
                reps: 10,
                rir: 2,
                setType: 'working',
                isCompleted: false,
                isPR: false,
                loadMode: 'per_side',
              },
            ],
          },
        ],
      },
      lastCompletedSummary: null,
    });

    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <FinishWorkoutChainSheet
            visible
            elapsedSeconds={1200}
            onDismiss={() => {}}
            onCompletedDone={() => {}}
            onShareDayPoster={() => {}}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await act(async () => {});

    expect(screen.getByTestId('finish-empty-warning')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('finish-confirm-save-btn'));
    expect(useActiveSessionStore.getState().activeSession).not.toBeNull();

    // Mark the bilateral dumbbell set completed (2 x 20 kg x 10 = 400 kg)
    await act(async () => {
      await useActiveSessionStore.getState().logSet({
        exerciseIndex: 0,
        setIndex: 0,
        weightKg: 20,
        reps: 10,
        rir: 2,
        autoStartRest: false,
      });
    });

    await fireEvent.press(screen.getByTestId('finish-duration-plus-btn'));
    expect(screen.getByTestId('finish-duration-value').props.children).toBe('25\u00A0min');

    await act(async () => {
      await fireEvent.press(screen.getByTestId('finish-confirm-save-btn'));
    });

    const saved = useActiveSessionStore.getState().lastCompletedSummary?.workout;
    expect(saved?.durationMinutes).toBe(25);
    expect(screen.getByText('400\u00A0kg')).toBeTruthy();
  });

  it('starts empty fallback from Train when no program days exist and launches PreWorkoutPreviewSheet cleanly', async () => {
    const emptyProgProfile = {
      ...makeStressProfile(1),
      program: {
        ...makeStressProfile(1).program,
        days: [],
      },
    };
    useActiveSessionStore.setState({
      status: 'ready',
      profile: emptyProgProfile,
      activeSession: null,
    });

    const onStartSpy = jest.fn();
    const firstRender = await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <NavigationContainer>
            <TrainScreen onStartWorkout={onStartSpy} onOpenSettings={() => {}} />
          </NavigationContainer>
        </ThemeProvider>
      </SafeAreaProvider>
    );

    await fireEvent.press(screen.getByTestId('train-start-workout-btn'));
    expect(useActiveSessionStore.getState().activeSession).not.toBeNull();
    expect(onStartSpy).toHaveBeenCalledTimes(1);
    await firstRender.unmount();

    // PreWorkoutPreviewSheet renders planned lifts and launches session on Begin Workout
    const fullProfile = makeStressProfile(1);
    useActiveSessionStore.setState({
      status: 'ready',
      profile: fullProfile,
      activeSession: null,
    });
    const onStartedPreview = jest.fn();
    await render(
      <SafeAreaProvider>
        <ThemeProvider mode="dark">
          <PreWorkoutPreviewSheet
            visible
            day={fullProfile.program.days[0]!}
            dateKey={getLocalDateKey(Date.now())}
            onDismiss={() => {}}
            onBeganWorkout={onStartedPreview}
          />
        </ThemeProvider>
      </SafeAreaProvider>
    );
    await act(async () => {});
    await fireEvent.press(screen.getByTestId('preview-begin-workout-btn'));
    expect(onStartedPreview).toHaveBeenCalledTimes(1);
    expect(useActiveSessionStore.getState().activeSession).not.toBeNull();
  });
});
