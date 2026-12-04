import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_CREDENTIALS_KEY = 'nurtureai.biometric.credentials';
const BIOMETRIC_DISMISSED_KEY = 'nurtureai.biometric.prompt_dismissed';

export type BiometricKind = 'face' | 'fingerprint' | 'biometrics';

export interface BiometricStatus {
  supported: boolean;
  enrolled: boolean;
  available: boolean;
  label: string;
  kind: BiometricKind;
}

export interface StoredBiometricCredentials {
  email: string;
  password: string;
  userId: string;
}

export type BiometricEnableResult =
  | { status: 'enabled' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

export type BiometricAuthenticateResult =
  | { status: 'success'; credentials: StoredBiometricCredentials }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function resolveKindAndLabel(types: LocalAuthentication.AuthenticationType[]): {
  kind: BiometricKind;
  label: string;
} {
  const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);

  if (Platform.OS === 'ios') {
    if (hasFace) return { kind: 'face', label: 'Face ID' };
    if (hasFingerprint) return { kind: 'fingerprint', label: 'Touch ID' };
    return { kind: 'biometrics', label: 'Biometrics' };
  }

  if (hasFingerprint && !hasFace) return { kind: 'fingerprint', label: 'Fingerprint' };
  if (hasFace && !hasFingerprint) return { kind: 'face', label: 'Face Unlock' };
  return { kind: 'biometrics', label: 'Biometrics' };
}

function isCancellationError(error?: string): boolean {
  return (
    error === 'user_cancel' ||
    error === 'system_cancel' ||
    error === 'app_cancel' ||
    error === 'user_fallback'
  );
}

function formatFailureMessage(error: string | undefined, label: string): string {
  if (error === 'lockout') {
    return `${label} is temporarily locked after too many attempts. Please sign in with your password.`;
  }
  if (error === 'not_enrolled') {
    return `${label} is not set up on this device. Please configure it in device settings.`;
  }
  if (error === 'passcode_not_set') {
    return `Please set up a device passcode before using ${label}.`;
  }
  return `${label} verification failed. Please try again or sign in with your password.`;
}

async function readCredentials(): Promise<StoredBiometricCredentials | null> {
  if (Platform.OS === 'web') return null;
  const raw = await SecureStore.getItemAsync(BIOMETRIC_CREDENTIALS_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<StoredBiometricCredentials>;
    if (
      typeof parsed.email === 'string' &&
      parsed.email.length > 0 &&
      typeof parsed.password === 'string' &&
      parsed.password.length > 0 &&
      typeof parsed.userId === 'string' &&
      parsed.userId.length > 0
    ) {
      return {
        email: parsed.email,
        password: parsed.password,
        userId: parsed.userId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function writeCredentials(credentials: StoredBiometricCredentials): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(
    BIOMETRIC_CREDENTIALS_KEY,
    JSON.stringify(credentials),
    SECURE_STORE_OPTIONS
  );
}

async function readDismissedEmails(): Promise<string[]> {
  if (Platform.OS === 'web') return [];
  const raw = await SecureStore.getItemAsync(BIOMETRIC_DISMISSED_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export const biometricAuthService = {
  /** Checks device biometric hardware, enrollment, and the platform-appropriate display label. */
  async getBiometricStatus(): Promise<BiometricStatus> {
    if (Platform.OS === 'web') {
      return {
        supported: false,
        enrolled: false,
        available: false,
        label: 'Biometrics',
        kind: 'biometrics',
      };
    }

    const supported = await LocalAuthentication.hasHardwareAsync();
    if (!supported) {
      return {
        supported: false,
        enrolled: false,
        available: false,
        label: 'Biometrics',
        kind: 'biometrics',
      };
    }

    const [enrolled, types] = await Promise.all([
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const { kind, label } = resolveKindAndLabel(types);

    return {
      supported,
      enrolled,
      available: supported && enrolled,
      label,
      kind,
    };
  },

  /** Returns whether device-local biometric credentials exist (optionally scoped to an email). */
  async hasStoredCredentials(email?: string): Promise<boolean> {
    const credentials = await readCredentials();
    if (!credentials) return false;
    if (!email) return true;
    return normalizeEmail(credentials.email) === normalizeEmail(email);
  },

  /** Prompts OS biometric verification and saves credentials in device-only SecureStore. */
  async enableBiometrics(
    email: string,
    password: string,
    userId: string
  ): Promise<BiometricEnableResult> {
    const status = await this.getBiometricStatus();
    if (!status.available) {
      return {
        status: 'failed',
        message: `${status.label} is not available or not set up on this device.`,
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: `Confirm ${status.label} for NurtureAI`,
      cancelLabel: 'Cancel',
      fallbackLabel: 'Use Passcode',
      disableDeviceFallback: false,
    });

    if (!result.success) {
      if (isCancellationError(result.error)) {
        return { status: 'cancelled' };
      }
      return {
        status: 'failed',
        message: formatFailureMessage(result.error, status.label),
      };
    }

    const normalized = normalizeEmail(email);
    await writeCredentials({ email: normalized, password, userId });

    const dismissed = await readDismissedEmails();
    if (dismissed.includes(normalized)) {
      await SecureStore.setItemAsync(
        BIOMETRIC_DISMISSED_KEY,
        JSON.stringify(dismissed.filter((item) => item !== normalized)),
        SECURE_STORE_OPTIONS
      );
    }

    return { status: 'enabled' };
  },

  /** Verifies biometrics and returns the saved credentials for sign-in. */
  async authenticateAndGetCredentials(): Promise<BiometricAuthenticateResult> {
    const credentials = await readCredentials();
    if (!credentials) {
      return {
        status: 'failed',
        message: 'Biometric sign-in is not enabled on this device.',
      };
    }

    const status = await this.getBiometricStatus();
    if (!status.available) {
      return {
        status: 'failed',
        message: `${status.label} is not available on this device. Please sign in with your password.`,
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: `Sign in to NurtureAI with ${status.label}`,
      cancelLabel: 'Use Password',
      fallbackLabel: 'Use Passcode',
      disableDeviceFallback: false,
    });

    if (!result.success) {
      if (isCancellationError(result.error)) {
        return { status: 'cancelled' };
      }
      return {
        status: 'failed',
        message: formatFailureMessage(result.error, status.label),
      };
    }

    return { status: 'success', credentials };
  },

  /**
   * Keeps stored biometric credentials aligned after a password sign-in:
   * clears another user's saved credentials, or updates the current user's password if changed.
   */
  async syncCredentialsIfEnabled(
    email: string,
    password: string,
    userId: string
  ): Promise<boolean> {
    const existing = await readCredentials();
    if (!existing) return false;

    const normalized = normalizeEmail(email);
    if (normalizeEmail(existing.email) !== normalized) {
      await this.clearCredentials();
      return false;
    }

    if (existing.password !== password || existing.userId !== userId) {
      await writeCredentials({ email: normalized, password, userId });
    }
    return true;
  },

  async clearCredentials(): Promise<void> {
    if (Platform.OS === 'web') return;
    await SecureStore.deleteItemAsync(BIOMETRIC_CREDENTIALS_KEY);
  },

  async isPromptDismissed(email: string): Promise<boolean> {
    const normalized = normalizeEmail(email);
    const dismissed = await readDismissedEmails();
    return dismissed.includes(normalized);
  },

  async dismissPrompt(email: string): Promise<void> {
    if (Platform.OS === 'web') return;
    const normalized = normalizeEmail(email);
    const dismissed = await readDismissedEmails();
    if (dismissed.includes(normalized)) return;
    const next = [...dismissed, normalized].slice(-10);
    await SecureStore.setItemAsync(
      BIOMETRIC_DISMISSED_KEY,
      JSON.stringify(next),
      SECURE_STORE_OPTIONS
    );
  },
};
