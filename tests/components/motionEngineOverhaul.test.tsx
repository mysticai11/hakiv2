import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { IronPassportScreen } from '../../app/history/IronPassportScreen';
import { MesocyclePlannerScreen } from '../../app/programs/MesocyclePlannerScreen';
import { createFullBody3DayProgram } from '../../src/domain/program';
import { TactileButton, ToastProvider, WeightConeChart } from '../../src/kit';
import {
  AnimatedProgressBar,
  AnimatedProgressRing,
  ExpandableSection,
  MotionInput,
  Press,
  SkeletonCard,
  spring,
} from '../../src/motion';
import { useActiveSessionStore } from '../../src/state/activeSessionStore';
import { usePreferencesStore } from '../../src/state/preferencesStore';
import { ThemeProvider } from '../../src/theme';

function wrapProviders(children: React.ReactNode): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider mode="dark">
        <ToastProvider>{children}</ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Motion Engineering & Interaction Overhaul', () => {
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
      profile: {
        id: 'default',
        name: 'Athlete',
        tagline: 'Consistent Strength',
        unit: 'kg',
        defaultRestSeconds: 90,
        autoStartRest: true,
        hapticsEnabled: true,
        soundEnabled: false,
        weightIncrementKg: 2.5,
        weightIncrementLb: 5,
        activeProgramId: 'full_body_3',
        hasCompletedSetup: true,
        hasDismissedEffortTip: true,
        lastBackupAt: null,
        createdAt: '2026-12-01T10:00:00Z',
        schemaVersion: 3,
        program: createFullBody3DayProgram('2026-12-01'),
        split: null,
        weightGoal: null,
        muscleTargets: {},
        customExercises: [],
        workouts: [],
        weights: [],
        measurements: [],
      },
      activeSession: null,
      focusedExerciseIndex: 0,
      focusedSetIndex: 0,
    });
  });

  it('enforces critically-damped springs across all motion engine presets (zeta >= 0.90)', () => {
    const entries = Object.entries(spring) as [string, { stiffness: number; damping: number; mass: number }][];
    expect(entries.length).toBeGreaterThanOrEqual(8);
    for (const [, cfg] of entries) {
      const zeta = cfg.damping / (2 * Math.sqrt(cfg.stiffness * cfg.mass));
      expect(zeta).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('guards Press against rapid accidental double-taps when debounceMs is configured', async () => {
    const onPress = jest.fn();
    await render(
      wrapProviders(
        <Press testID="debounced-press" debounceMs={400} onPress={onPress}>
          <Text>Confirm</Text>
        </Press>
      )
    );

    const btn = screen.getByTestId('debounced-press');
    await fireEvent.press(btn);
    await fireEvent.press(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('renders TactileButton loading busy state and completed confirmation indicator', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(
      wrapProviders(
        <TactileButton
          testID="action-cta"
          label="Save Plan"
          loading
          onPress={onPress}
        />
      )
    );

    const btn = screen.getByTestId('action-cta');
    expect(btn.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();

    await rerender(
      wrapProviders(
        <TactileButton
          testID="action-cta"
          label="Saved"
          completed
          onPress={onPress}
        />
      )
    );
    expect(screen.getByText('✓ Saved')).toBeTruthy();
  });

  it('renders MotionInput focus-ready field, updates text, and exposes validation alerts', async () => {
    const onChangeText = jest.fn();
    await render(
      wrapProviders(
        <MotionInput
          testID="motion-field"
          label="BLOCK NAME"
          value="Spring Block"
          errorText="Name is required"
          onChangeText={onChangeText}
        />
      )
    );

    const input = screen.getByTestId('motion-field');
    await fireEvent.changeText(input, 'Summer Block');
    expect(onChangeText).toHaveBeenCalledWith('Summer Block');
    expect(screen.getByText('Name is required')).toBeTruthy();
  });

  it('renders AnimatedProgressBar, AnimatedProgressRing, ExpandableSection, and SkeletonCard cleanly', async () => {
    await render(
      wrapProviders(
        <>
          <AnimatedProgressBar testID="prog-bar" progress={1.4} tone="sage" />
          <AnimatedProgressRing progress={0.65} size={24} />
          <ExpandableSection expanded>
            <Text testID="expanded-body">Revealed details</Text>
          </ExpandableSection>
          <SkeletonCard testID="skel-card" lines={2} />
        </>
      )
    );

    expect(screen.getByTestId('prog-bar')).toBeTruthy();
    expect(screen.getByTestId('expanded-body')).toBeTruthy();
    expect(screen.getByTestId('skel-card').props.accessibilityRole).toBe('progressbar');
  });

  it('renders WeightConeChart interactive trend card with >= 3 samples', async () => {
    await render(
      wrapProviders(
        <WeightConeChart
          headline="Smoothed weight trend"
          unitLabel="kg"
          goalValue={75}
          goalLabel="Goal: 75 kg"
          accessibilitySummary="Steady downward trend"
          samples={[
            { label: 'Dec 1', rawValue: 78.2, trendValue: 78.0, coneLow: 77.6, coneHigh: 78.4, displayTrend: '78' },
            { label: 'Dec 4', rawValue: 77.8, trendValue: 77.7, coneLow: 77.2, coneHigh: 78.2, displayTrend: '77.7' },
            { label: 'Dec 8', rawValue: 77.1, trendValue: 77.4, coneLow: 76.8, coneHigh: 78.0, displayTrend: '77.4' },
          ]}
        />
      )
    );

    expect(screen.getByText('Smoothed weight trend')).toBeTruthy();
    expect(screen.getByText('77.4 kg')).toBeTruthy();
  });

  it('reveals milestone criteria via ExpandableSection in IronPassportScreen and builds schedules in MesocyclePlannerScreen', async () => {
    await render(wrapProviders(<IronPassportScreen onBack={jest.fn()} />));
    expect(screen.getByTestId('passport-lifetime-card')).toBeTruthy();

    await render(wrapProviders(<MesocyclePlannerScreen onBack={jest.fn()} />));
    expect(screen.getByText(/SCHEDULE PREVIEW/i)).toBeTruthy();
    expect(screen.getByTestId('meso-deload-toggle')).toBeTruthy();
    expect(screen.getByTestId('meso-start-btn')).toBeTruthy();
  });
});
