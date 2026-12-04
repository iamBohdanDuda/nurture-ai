import React from 'react';
import { Alert } from 'react-native';
import { LoginScreen } from './LoginScreen';
import { useAuth } from '../hooks/useAuth';
import { biometricAuthService } from '../services/biometricAuthService';
import { router } from 'expo-router';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../hooks/useAuth');
jest.mock('../services/biometricAuthService', () => ({
  biometricAuthService: {
    getBiometricStatus: jest.fn(),
    hasStoredCredentials: jest.fn(),
    syncCredentialsIfEnabled: jest.fn(),
    isPromptDismissed: jest.fn(),
    enableBiometrics: jest.fn(),
    dismissPrompt: jest.fn(),
    authenticateAndGetCredentials: jest.fn(),
    clearCredentials: jest.fn(),
  },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const signIn = jest.fn();
const clearError = jest.fn();
const biometrics = biometricAuthService as jest.Mocked<typeof biometricAuthService>;

describe('LoginScreen', () => {
  beforeEach(() => {
    signIn.mockReset();
    signIn.mockResolvedValue(undefined);
    clearError.mockReset();
    (useAuth as jest.Mock).mockReturnValue({
      signIn,
      loading: false,
      error: null,
      clearError,
    });
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: false,
      enrolled: false,
      available: false,
      label: 'Biometrics',
      kind: 'biometrics',
    });
    biometrics.hasStoredCredentials.mockResolvedValue(false);
    biometrics.syncCredentialsIfEnabled.mockResolvedValue(false);
    biometrics.isPromptDismissed.mockResolvedValue(false);
    biometrics.enableBiometrics.mockResolvedValue({ status: 'enabled' });
    biometrics.dismissPrompt.mockResolvedValue(undefined);
    biometrics.clearCredentials.mockResolvedValue(undefined);
  });

  it('rejects an invalid email before contacting the identity service', async () => {
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'not-an-email');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'secret12');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByText('Please enter a valid email')).toBeTruthy();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('signs in and opens the home tab', async () => {
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'secret12');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => expect(signIn).toHaveBeenCalledWith('parent@example.com', 'secret12'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('shows the failure and stays on the screen when the sign-in is rejected', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      signIn,
      loading: false,
      error: 'Invalid login credentials',
      clearError: jest.fn(),
    });
    signIn.mockRejectedValue(new Error('Invalid login credentials'));
    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'wrongpass');

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    expect(signIn).toHaveBeenCalledWith('parent@example.com', 'wrongpass');
    expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('toggles password visibility when the eye button is pressed', async () => {
    const screen = await renderWithProviders(<LoginScreen />);
    expect(screen.getByPlaceholderText('••••••••').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByPlaceholderText('••••••••').props.secureTextEntry).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByPlaceholderText('••••••••').props.secureTextEntry).toBe(true);
  });

  it('signs in with Face ID when biometrics are available and credentials are stored', async () => {
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Face ID',
      kind: 'face',
    });
    biometrics.hasStoredCredentials.mockResolvedValue(true);
    biometrics.authenticateAndGetCredentials.mockResolvedValue({
      status: 'success',
      credentials: { email: 'parent@example.com', password: 'secret12', userId: 'user-1' },
    });

    const screen = await renderWithProviders(<LoginScreen />);
    const biometricButton = await screen.findByRole('button', { name: 'Sign in with Face ID' });
    await fireEvent.press(biometricButton);

    await waitFor(() => expect(signIn).toHaveBeenCalledWith('parent@example.com', 'secret12'));
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('stays on login silently when biometric verification is cancelled', async () => {
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Touch ID',
      kind: 'fingerprint',
    });
    biometrics.hasStoredCredentials.mockResolvedValue(true);
    biometrics.authenticateAndGetCredentials.mockResolvedValue({ status: 'cancelled' });

    const screen = await renderWithProviders(<LoginScreen />);
    const biometricButton = await screen.findByRole('button', { name: 'Sign in with Touch ID' });
    await fireEvent.press(biometricButton);

    await waitFor(() => expect(biometrics.authenticateAndGetCredentials).toHaveBeenCalled());
    expect(signIn).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('clears stale credentials when biometric sign-in fails due to invalid credentials', async () => {
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Face ID',
      kind: 'face',
    });
    biometrics.hasStoredCredentials.mockResolvedValue(true);
    biometrics.authenticateAndGetCredentials.mockResolvedValue({
      status: 'success',
      credentials: { email: 'parent@example.com', password: 'oldpassword', userId: 'user-1' },
    });
    signIn.mockRejectedValue(new Error('Invalid login credentials'));

    const screen = await renderWithProviders(<LoginScreen />);
    const biometricButton = await screen.findByRole('button', { name: 'Sign in with Face ID' });
    await fireEvent.press(biometricButton);

    expect(
      await screen.findByText(/saved sign-in credentials are no longer valid/i)
    ).toBeTruthy();
    expect(biometrics.clearCredentials).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Sign in with Face ID' })).toBeNull();
  });

  it('offers to enable biometrics after password sign-in and stores preference on Enable or Not Now', async () => {
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Face ID',
      kind: 'face',
    });

    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const enableBtn = buttons?.find((b) => b.text === 'Enable');
      enableBtn?.onPress?.();
    });

    const screen = await renderWithProviders(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() =>
      expect(biometrics.enableBiometrics).toHaveBeenCalledWith(
        'parent@example.com',
        'secret12',
        'parent@example.com'
      )
    );
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');

    alertSpy.mockImplementation((_title, _msg, buttons) => {
      const notNowBtn = buttons?.find((b) => b.text === 'Not Now');
      notNowBtn?.onPress?.();
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Sign In' }));
    await waitFor(() => expect(biometrics.dismissPrompt).toHaveBeenCalledWith('parent@example.com'));
  });
});
