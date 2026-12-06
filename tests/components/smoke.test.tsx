import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { ThemeProvider } from '../../src/theme/ThemeProvider';
import { Button } from '../../src/ui/primitives/Button';
import { SegmentedControl } from '../../src/ui/primitives/SegmentedControl';

describe('Sprint 0.4 — RN Component Test Harness Smoke', () => {
  it('renders Button inside ThemeProvider and invokes onPress', async () => {
    const onPress = jest.fn();
    const { getByRole, getByText } = await render(
      <ThemeProvider mode="dark">
        <Button label="Start Workout" tier="primary" onPress={onPress} />
      </ThemeProvider>
    );

    expect(getByText('Start Workout')).toBeTruthy();
    await fireEvent.press(getByRole('button', { name: 'Start Workout' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('switches tabs in SegmentedControl cleanly', async () => {
    const onChange = jest.fn();
    const { getByRole } = await render(
      <ThemeProvider mode="light">
        <SegmentedControl
          accessibilityLabel="Unit preference"
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'lb', label: 'lb' },
          ]}
          value="kg"
          onChange={onChange}
        />
      </ThemeProvider>
    );

    await fireEvent.press(getByRole('tab', { name: 'lb' }));
    expect(onChange).toHaveBeenCalledWith('lb');
  });
});
