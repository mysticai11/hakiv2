import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { BlankSlateRoot } from '../../app/BlankSlateRoot';

describe('Clean-Slate Root Shell', () => {
  it('renders cleanly in dark mode without legacy UI structure', async () => {
    await render(<BlankSlateRoot mode="dark" vaultStatus="ready" errorMessage={null} />);
    expect(screen.getByText('HAKI')).toBeTruthy();
    expect(screen.getByText('Clean slate — old UI removed. Offline vault core ready.')).toBeTruthy();
  });

  it('surfaces vault initialization errors clearly', async () => {
    await render(<BlankSlateRoot mode="light" vaultStatus="error" errorMessage="Disk read failed" />);
    expect(screen.getByText('Disk read failed')).toBeTruthy();
  });
});
