import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrototypeGallery } from '../../app/dev/PrototypeGallery';
import { ThemeProvider } from '../../src/theme';

describe('Phase 2 Gate G2 PrototypeGallery', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders Warm Obsidian Dark and Museum Paper Light and toggles Front/Back smoothly', async () => {
    await render(
      <ThemeProvider>
        <PrototypeGallery unit="kg" />
      </ThemeProvider>
    );

    expect(screen.getByText('Full Body A')).toBeTruthy();
    expect(screen.getByText('OBSIDIAN')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('anatomy-side-back'));
    expect(screen.getByText('Lats & Upper Back')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('theme-wipe-toggle'));
    expect(screen.getByText('PAPER')).toBeTruthy();
  });

  it('executes effortless step increment, 1-tap Log Set auto-advance, inline Rest Timer, and Undo', async () => {
    await render(
      <ThemeProvider mode="light">
        <PrototypeGallery unit="kg" />
      </ThemeProvider>
    );

    await fireEvent.press(screen.getByTestId('gallery-tab-log'));
    expect(screen.getByText('Incline Barbell Bench Press')).toBeTruthy();
    expect(screen.getByTestId('weight-input').props.value).toBe('62.5');

    await fireEvent.press(screen.getByTestId('weight-step-plus'));
    expect(screen.getByTestId('weight-input').props.value).toBe('65');

    await fireEvent.press(screen.getByTestId('log-active-set-btn'));
    // Set 2 logged -> auto-advances cleanly to Set 3 and starts 120s Rest Timer
    expect(screen.getByTestId('logger-set-pill-2').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('rest-timer-readout').props.children).toBe('02:00');

    // Undo restores Set 2 focus cleanly
    await fireEvent.press(screen.getByTestId('undo-log-btn'));
    expect(screen.getByTestId('logger-set-pill-1').props.accessibilityState.selected).toBe(true);
  });
});
