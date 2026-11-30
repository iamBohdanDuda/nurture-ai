import React from 'react';
import { ForgotPasswordScreen } from './ForgotPasswordScreen';
import { useAuth } from '../hooks/useAuth';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../hooks/useAuth');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const requestPasswordReset = jest.fn();

describe('ForgotPasswordScreen', () => {
  beforeEach(() => {
    requestPasswordReset.mockReset();
    requestPasswordReset.mockResolvedValue(undefined);
    (useAuth as jest.Mock).mockReturnValue({
      requestPasswordReset,
      loading: false,
      error: null,
      clearError: jest.fn(),
    });
  });

  it('rejects an invalid email without sending anything', async () => {
    const screen = await renderWithProviders(<ForgotPasswordScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'not-an-email');

    await fireEvent.press(screen.getByRole('button', { name: 'Send Reset Link' }));

    expect(await screen.findByText('Please enter a valid email')).toBeTruthy();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('sends the link and confirms without revealing whether the account exists', async () => {
    const screen = await renderWithProviders(<ForgotPasswordScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');

    await fireEvent.press(screen.getByRole('button', { name: 'Send Reset Link' }));

    await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledWith('parent@example.com'));
    expect(await screen.findByText('Check Your Email')).toBeTruthy();
    expect(screen.getByText(/If an account exists for that email/)).toBeTruthy();
  });

  it('shows the failure when the reset request is rejected', async () => {
    requestPasswordReset.mockRejectedValue(new Error('Too many reset emails have been requested.'));
    (useAuth as jest.Mock).mockReturnValue({
      requestPasswordReset,
      loading: false,
      error: 'Too many reset emails have been requested.',
      clearError: jest.fn(),
    });
    const screen = await renderWithProviders(<ForgotPasswordScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');

    await fireEvent.press(screen.getByRole('button', { name: 'Send Reset Link' }));

    expect(await screen.findByText('Too many reset emails have been requested.')).toBeTruthy();
    expect(screen.queryByText('Check Your Email')).toBeNull();
  });
});
