import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BlankSlateRoot } from '../../app/BlankSlateRoot';

describe('Calm Vault Bootstrap & Error Recovery Shell', () => {
  it('renders calm HAKI boot state without developer placeholder copy', async () => {
    await render(<BlankSlateRoot mode="dark" vaultStatus="loading" errorMessage={null} />);
    expect(screen.getByText('HAKI')).toBeTruthy();
    expect(screen.getByText('Opening your offline training log…')).toBeTruthy();
  });

  it('surfaces vault initialization errors with an explicit Retry action', async () => {
    const onRetry = jest.fn();
    await render(
      <BlankSlateRoot
        mode="light"
        vaultStatus="error"
        errorMessage="Disk read failed"
        onRetry={onRetry}
      />
    );
    expect(screen.getByText('Disk read failed')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('vault-retry-btn'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
