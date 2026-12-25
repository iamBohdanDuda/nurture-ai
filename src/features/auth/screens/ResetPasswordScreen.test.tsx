import React from 'react';
import { router } from 'expo-router';
import { ResetPasswordScreen } from './ResetPasswordScreen';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/authService';
import { useAuthStore } from '@/stores/authStore';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../hooks/useAuth');
jest.mock('../services/authService', () => ({
  authService: { getSession: jest.fn(), signOut: jest.fn(), finishPasswordRecovery: jest.fn() },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const updatePassword = jest.fn();
const getSession = authService.getSession as jest.Mock;
const serviceSignOut = authService.signOut as jest.Mock;
const finishPasswordRecovery = authService.finishPasswordRecovery as jest.Mock;

const enterPasswords = async (screen: Awaited<ReturnType<typeof renderWithProviders>>, password = 'secret12', confirm = 'secret12') => {
  await fireEvent.changeText(screen.getByPlaceholderText('Min. 6 characters'), password);
  await fireEvent.changeText(screen.getByPlaceholderText('Re-enter password'), confirm);
};

describe('ResetPasswordScreen', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    updatePassword.mockReset().mockResolvedValue(undefined);
    getSession.mockReset().mockResolvedValue({ access_token: 'token' });
    serviceSignOut.mockReset().mockResolvedValue(undefined);
    finishPasswordRecovery.mockReset().mockResolvedValue(undefined);
    (useAuth as jest.Mock).mockReturnValue({
      updatePassword,
      loading: false,
      error: null,
      clearError: jest.fn(),
    });
  });

  it('offers a new reset link when the screen is opened without a recovery session', async () => {
    const screen = await renderWithProviders(<ResetPasswordScreen />);

    expect(await screen.findByRole('button', { name: 'Request New Reset Link' })).toBeTruthy();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('rejects a mismatched confirmation without contacting the identity service', async () => {
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await enterPasswords(screen, 'secret12', 'secret13');
    await fireEvent.press(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Passwords do not match')).toBeTruthy();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('rejects a password that is too short', async () => {
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await enterPasswords(screen, 'abc', 'abc');
    await fireEvent.press(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Password must be at least 6 characters')).toBeTruthy();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('updates the password, signs out every device and returns to sign in', async () => {
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await enterPasswords(screen);
    await fireEvent.press(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => expect(updatePassword).toHaveBeenCalledWith('secret12'));
    expect(serviceSignOut).toHaveBeenCalledWith('global');
    expect(useAuthStore.getState().isPasswordRecovery).toBe(false);
    expect(router.replace).toHaveBeenCalledWith('/(auth)/login');
  });

  it('explains the failure when the password cannot be updated', async () => {
    updatePassword.mockRejectedValue(new Error('Password is too weak'));
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await enterPasswords(screen);
    await fireEvent.press(screen.getByRole('button', { name: 'Update Password' }));

    expect(await screen.findByText('Password is too weak')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('reports an unverifiable reset link instead of asking for a new password', async () => {
    getSession.mockRejectedValue(new Error('offline'));
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);

    expect(
      await screen.findByText('Unable to verify this password reset link. Please request a new link.')
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Update Password' })).toBeNull();
  });

  it('clears the recovery session when the user leaves the screen', async () => {
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await fireEvent.press(screen.getByRole('button', { name: 'Back to sign in' }));

    await waitFor(() => expect(finishPasswordRecovery).toHaveBeenCalled());
    expect(useAuthStore.getState().isPasswordRecovery).toBe(false);
    expect(router.replace).toHaveBeenCalledWith('/(auth)/login');
  });

  it('still leaves the screen when the recovery session cannot be cleared', async () => {
    finishPasswordRecovery.mockRejectedValue(new Error('offline'));
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    await fireEvent.press(screen.getByRole('button', { name: 'Back to sign in' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/(auth)/login'));
    expect(useAuthStore.getState().isPasswordRecovery).toBe(false);
  });

  it('toggles password visibility independently for new and confirm password fields', async () => {
    useAuthStore.setState({ isPasswordRecovery: true, isPasswordRecoveryReady: true });
    const screen = await renderWithProviders(<ResetPasswordScreen />);
    await screen.findByRole('button', { name: 'Update Password' });

    expect(screen.getByPlaceholderText('Min. 6 characters').props.secureTextEntry).toBe(true);
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show new password' }));
    expect(screen.getByPlaceholderText('Min. 6 characters').props.secureTextEntry).toBe(false);
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(false);
  });
});
