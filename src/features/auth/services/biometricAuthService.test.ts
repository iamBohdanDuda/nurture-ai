import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { biometricAuthService } from './biometricAuthService';

const hasHardwareAsync = LocalAuthentication.hasHardwareAsync as jest.Mock;
const isEnrolledAsync = LocalAuthentication.isEnrolledAsync as jest.Mock;
const supportedAuthenticationTypesAsync = LocalAuthentication.supportedAuthenticationTypesAsync as jest.Mock;
const authenticateAsync = LocalAuthentication.authenticateAsync as jest.Mock;
const setItemAsync = SecureStore.setItemAsync as jest.Mock;

describe('biometricAuthService', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    hasHardwareAsync.mockResolvedValue(true);
    isEnrolledAsync.mockResolvedValue(true);
    supportedAuthenticationTypesAsync.mockResolvedValue([
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
    ]);
    authenticateAsync.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  });

  it('reports Face ID on iOS when facial recognition is enrolled', async () => {
    await expect(biometricAuthService.getBiometricStatus()).resolves.toEqual({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Face ID',
      kind: 'face',
    });
  });

  it('reports Touch ID on iOS and Fingerprint on Android', async () => {
    supportedAuthenticationTypesAsync.mockResolvedValue([
      LocalAuthentication.AuthenticationType.FINGERPRINT,
    ]);
    await expect(biometricAuthService.getBiometricStatus()).resolves.toMatchObject({
      available: true,
      label: 'Touch ID',
      kind: 'fingerprint',
    });

    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    await expect(biometricAuthService.getBiometricStatus()).resolves.toMatchObject({
      available: true,
      label: 'Fingerprint',
      kind: 'fingerprint',
    });
  });

  it('reports unavailable on web or when hardware/enrollment is missing', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    await expect(biometricAuthService.getBiometricStatus()).resolves.toMatchObject({
      available: false,
      supported: false,
    });

    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    hasHardwareAsync.mockResolvedValue(false);
    await expect(biometricAuthService.getBiometricStatus()).resolves.toMatchObject({
      available: false,
      supported: false,
    });

    hasHardwareAsync.mockResolvedValue(true);
    isEnrolledAsync.mockResolvedValue(false);
    await expect(biometricAuthService.getBiometricStatus()).resolves.toMatchObject({
      available: false,
      supported: true,
      enrolled: false,
    });
  });

  it('enables biometrics after verification and stores device-only credentials', async () => {
    const result = await biometricAuthService.enableBiometrics(
      'Parent@Example.com',
      'secret12',
      'user-1'
    );

    expect(result).toEqual({ status: 'enabled' });
    expect(setItemAsync).toHaveBeenCalledWith(
      'nurtureai.biometric.credentials',
      JSON.stringify({ email: 'parent@example.com', password: 'secret12', userId: 'user-1' }),
      { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
    );
    await expect(biometricAuthService.hasStoredCredentials('parent@example.com')).resolves.toBe(true);
    await expect(biometricAuthService.hasStoredCredentials('other@example.com')).resolves.toBe(false);
  });

  it('returns cancelled or failed without storing credentials when enable prompt fails', async () => {
    authenticateAsync.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
    await expect(
      biometricAuthService.enableBiometrics('parent@example.com', 'secret12', 'user-1')
    ).resolves.toEqual({ status: 'cancelled' });

    authenticateAsync.mockResolvedValueOnce({ success: false, error: 'lockout' });
    await expect(
      biometricAuthService.enableBiometrics('parent@example.com', 'secret12', 'user-1')
    ).resolves.toEqual({
      status: 'failed',
      message: expect.stringMatching(/temporarily locked/i),
    });

    await expect(biometricAuthService.hasStoredCredentials()).resolves.toBe(false);
  });

  it('authenticates and returns saved credentials, handling cancel and lockout', async () => {
    await biometricAuthService.enableBiometrics('parent@example.com', 'secret12', 'user-1');

    await expect(biometricAuthService.authenticateAndGetCredentials()).resolves.toEqual({
      status: 'success',
      credentials: { email: 'parent@example.com', password: 'secret12', userId: 'user-1' },
    });

    authenticateAsync.mockResolvedValueOnce({ success: false, error: 'system_cancel' });
    await expect(biometricAuthService.authenticateAndGetCredentials()).resolves.toEqual({
      status: 'cancelled',
    });

    authenticateAsync.mockResolvedValueOnce({ success: false, error: 'lockout' });
    await expect(biometricAuthService.authenticateAndGetCredentials()).resolves.toEqual({
      status: 'failed',
      message: expect.stringMatching(/temporarily locked/i),
    });
  });

  it('updates saved password on matching account sign-in and clears on different account sign-in', async () => {
    await biometricAuthService.enableBiometrics('parent@example.com', 'oldpass1', 'user-1');

    await expect(
      biometricAuthService.syncCredentialsIfEnabled('PARENT@example.com', 'newpass2', 'user-1')
    ).resolves.toBe(true);
    await expect(biometricAuthService.authenticateAndGetCredentials()).resolves.toMatchObject({
      status: 'success',
      credentials: { email: 'parent@example.com', password: 'newpass2', userId: 'user-1' },
    });

    await expect(
      biometricAuthService.syncCredentialsIfEnabled('other@example.com', 'secret99', 'user-2')
    ).resolves.toBe(false);
    await expect(biometricAuthService.hasStoredCredentials()).resolves.toBe(false);
  });

  it('tracks prompt dismissal per email and clears dismissal when enabled', async () => {
    await expect(biometricAuthService.isPromptDismissed('parent@example.com')).resolves.toBe(false);
    await biometricAuthService.dismissPrompt('Parent@Example.com');
    await expect(biometricAuthService.isPromptDismissed('parent@example.com')).resolves.toBe(true);

    await biometricAuthService.enableBiometrics('parent@example.com', 'secret12', 'user-1');
    await expect(biometricAuthService.isPromptDismissed('parent@example.com')).resolves.toBe(false);
  });
});
