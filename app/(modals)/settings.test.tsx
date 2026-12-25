import React from 'react';
import { Alert, Share } from 'react-native';
import { router } from 'expo-router';
import RevenueCatUI from 'react-native-purchases-ui';
import SettingsScreen from './settings';
import { supabase } from '@/config/supabase';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { biometricAuthService } from '@/features/auth/services/biometricAuthService';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { fireEvent, renderWithProviders, waitFor } from '../../test/testUtils';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock('@/config/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/features/auth/hooks/useAuth');
jest.mock('@/features/auth/services/authService', () => ({
  authService: {
    signInWithEmail: jest.fn(),
    updateUserProfile: jest.fn(),
  },
}));
jest.mock('@/features/auth/services/biometricAuthService', () => ({
  biometricAuthService: {
    getBiometricStatus: jest.fn(),
    hasStoredCredentials: jest.fn(),
    enableBiometrics: jest.fn(),
    clearCredentials: jest.fn(),
  },
}));

const biometrics = biometricAuthService as jest.Mocked<typeof biometricAuthService>;
const mockAuthService = authService as jest.Mocked<typeof authService>;

const testUser = {
  id: 'user-1',
  email: 'parent@example.com',
  first_name: 'Alex',
  pregnancy_start_date: '2026-01-01',
  dating_source: 'lmp' as const,
  locked_due_date: null,
  ultrasound_date: null,
  ultrasound_ga_days: null,
  ob_lock_enabled: false,
  still_waiting_confirmed_at: null,
  baby_count: 1,
  baby_labels: ['Baby'],
  multiples_type: null,
  pregnancy_status: 'active' as const,
  pregnancy_status_changed_at: null,
  size_display_mode: 'clinical' as const,
  health_conditions: [] as string[],
  dietary_preferences: [] as string[],
  pre_pregnancy_weight_kg: null,
  height_cm: null,
  glucose_unit: 'mg/dL' as const,
  glucose_targets: null,
  blood_type: null,
  emergency_contact: null,
  medical_notes: null,
  subscription_tier: 'free' as const,
  accepted_terms_at: null,
  accepted_privacy_at: null,
  accepted_health_ai_consent_at: null,
  age_confirmed_at: null,
  legal_policy_version: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

const EXPORT_DATA: Record<string, unknown> = {
  users: testUser,
  user_memory: { markdown_summary: 'Stored memory' },
  chats: [{ id: 'chat-1' }],
  chat_history: [],
  hydration_logs: [],
  symptom_logs: [],
  meal_logs: [],
  vitamin_logs: [],
  weight_logs: [],
  kick_logs: [],
  glucose_logs: [],
  blood_pressure_logs: [],
  archived_pregnancies: [],
  reminders: [{ id: 'rem-1', title: 'Prenatal' }],
  notification_preferences: { daily_water_goal_ml: 2500 },
  habit_proposals: [{ id: 'prop-1', title: 'Hydration nudge' }],
  health_log_proposals: [{ id: 'hlp-1', kind: 'glucose' }],
  ai_response_reports: [{ id: 'report-1', content: 'Reported reply' }],
};

function tableQuery(table: string) {
  const result = { data: EXPORT_DATA[table] ?? null, error: null };
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    range: () => query,
    maybeSingle: async () => result,
    then: (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return query;
}

describe('SettingsScreen biometric security toggle', () => {
  beforeEach(() => {
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: testUser, isAuthenticated: true });
    (useAuth as jest.Mock).mockReturnValue({
      signOut: jest.fn(),
      deleteAccount: jest.fn(),
    });
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: true,
      enrolled: true,
      available: true,
      label: 'Face ID',
      kind: 'face',
    });
    biometrics.hasStoredCredentials.mockResolvedValue(false);
    biometrics.enableBiometrics.mockResolvedValue({ status: 'enabled' });
    biometrics.clearCredentials.mockResolvedValue(undefined);
    mockAuthService.signInWithEmail.mockResolvedValue({} as never);
  });

  it('disables the biometric switch when hardware or enrollment is unavailable', async () => {
    biometrics.getBiometricStatus.mockResolvedValue({
      supported: false,
      enrolled: false,
      available: false,
      label: 'Biometrics',
      kind: 'biometrics',
    });

    const screen = await renderWithProviders(<SettingsScreen />);
    const toggle = await screen.findByLabelText('Sign in with Biometrics');
    expect(toggle.props.disabled).toBe(true);
    expect(screen.getByText(/Set up Face ID or Touch ID in your device settings/i)).toBeTruthy();
  });

  it('requires password confirmation before enabling biometrics and rejects wrong password', async () => {
    mockAuthService.signInWithEmail.mockRejectedValueOnce(new Error('Invalid login credentials'));

    const screen = await renderWithProviders(<SettingsScreen />);
    const toggle = await screen.findByLabelText('Sign in with Face ID');
    expect(toggle.props.value).toBe(false);

    await fireEvent(toggle, 'valueChange', true);
    const passwordInput = await screen.findByPlaceholderText('Enter your password');
    expect(passwordInput.props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(screen.getByPlaceholderText('Enter your password').props.secureTextEntry).toBe(false);

    await fireEvent.changeText(passwordInput, 'wrongpass');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify & Enable' }));

    expect(await screen.findByText('Invalid login credentials')).toBeTruthy();
    expect(biometrics.enableBiometrics).not.toHaveBeenCalled();

    mockAuthService.signInWithEmail.mockResolvedValueOnce({} as never);
    await fireEvent.changeText(screen.getByPlaceholderText('Enter your password'), 'secret12');
    await fireEvent.press(screen.getByRole('button', { name: 'Verify & Enable' }));

    await waitFor(() =>
      expect(biometrics.enableBiometrics).toHaveBeenCalledWith(
        'parent@example.com',
        'secret12',
        'user-1'
      )
    );
    expect(screen.getByLabelText('Sign in with Face ID').props.value).toBe(true);
  });

  it('clears stored credentials when toggled off', async () => {
    biometrics.hasStoredCredentials.mockResolvedValue(true);

    const screen = await renderWithProviders(<SettingsScreen />);
    const toggle = await screen.findByLabelText('Sign in with Face ID');
    await waitFor(() => expect(toggle.props.value).toBe(true));

    await fireEvent(toggle, 'valueChange', false);

    await waitFor(() => expect(biometrics.clearCredentials).toHaveBeenCalled());
    expect(screen.getByLabelText('Sign in with Face ID').props.value).toBe(false);
  });

  it('switches the weight unit between kg and lbs', async () => {
    const screen = await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Pounds' }));
    expect(useTrackingStore.getState().weightUnit).toBe('lbs');

    await fireEvent.press(screen.getByRole('button', { name: 'Kilograms' }));
    expect(useTrackingStore.getState().weightUnit).toBe('kg');
  });

  it('exports reminders, notification preferences and habit proposals', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    (supabase.from as jest.Mock).mockImplementation((table: string) => tableQuery(table));

    const screen = await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Export My Data (JSON)' }));

    await waitFor(() => expect(share).toHaveBeenCalled());
    const message = share.mock.calls[0][0].message;
    expect(message).toBeTruthy();
    const payload = JSON.parse(message as string);

    expect(payload.reminders).toEqual([{ id: 'rem-1', title: 'Prenatal' }]);
    expect(payload.notification_preferences).toEqual({ daily_water_goal_ml: 2500 });
    expect(payload.habit_proposals).toEqual([{ id: 'prop-1', title: 'Hydration nudge' }]);
    expect(payload.health_log_proposals).toEqual([{ id: 'hlp-1', kind: 'glucose' }]);
    expect(payload.ai_response_reports).toEqual([{ id: 'report-1', content: 'Reported reply' }]);
  });

  it('displays OB-Lock ultrasound details and saves updated dating preferences', async () => {
    const lockedUser = {
      ...testUser,
      dating_source: 'ultrasound' as const,
      locked_due_date: '2026-09-11',
      ultrasound_date: '2026-03-01',
      ultrasound_ga_days: 86,
      ob_lock_enabled: true,
    };
    useAuthStore.setState({ user: lockedUser, isAuthenticated: true });
    mockAuthService.updateUserProfile.mockResolvedValueOnce(lockedUser);

    const screen = await renderWithProviders(<SettingsScreen />);
    expect(screen.getByText('OB-Locked (Ultrasound)')).toBeTruthy();
    expect(screen.getByText('Mar 1, 2026 at 12+2')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Update Due Date / OB-Lock' }));
    expect(await screen.findByText('Due Date & OB-Lock')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(mockAuthService.updateUserProfile).toHaveBeenCalledWith('user-1', {
        pregnancy_start_date: '2025-12-05',
        dating_source: 'ultrasound',
        locked_due_date: '2026-09-11',
        ultrasound_date: '2026-03-01',
        ultrasound_ga_days: 86,
        ob_lock_enabled: true,
      })
    );
  });
});

describe('SettingsScreen pregnancy changes', () => {
  const pausedUser = { ...testUser, pregnancy_status: 'paused_loss' as const, baby_count: 2, baby_labels: ['Mia', 'Leo'] };
  const archive = { id: 'arch-1', label: 'Pregnancy (Jan 2026)', status: 'paused_loss', pregnancy_start_date: '2026-01-01', ended_at: '2026-03-01T00:00:00.000Z' };
  const calls: string[] = [];

  beforeEach(() => {
    calls.length = 0;
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({ user: pausedUser, isAuthenticated: true });
    (useAuth as jest.Mock).mockReturnValue({ signOut: jest.fn(), deleteAccount: jest.fn() });
    biometrics.getBiometricStatus.mockResolvedValue({ supported: false, enrolled: false, available: false, label: 'Biometrics', kind: 'biometrics' });
    biometrics.hasStoredCredentials.mockResolvedValue(false);
    jest.spyOn(trackingService, 'listArchivedPregnancies').mockResolvedValue([archive] as never);
    jest.spyOn(trackingService, 'buildPregnancySnapshot').mockResolvedValue({ kick_logs: [] });
    jest.spyOn(trackingService, 'updateArchivedSnapshot').mockImplementation(async () => {
      calls.push('archive');
      return archive as never;
    });
    jest.spyOn(trackingService, 'deleteActivePregnancyLogs').mockImplementation(async () => {
      calls.push('delete');
    });
    mockAuthService.updateUserProfile.mockReset();
    mockAuthService.updateUserProfile.mockImplementation(async () => {
      calls.push('profile');
      return testUser as never;
    });
  });
  afterEach(() => jest.restoreAllMocks());

  async function startFresh() {
    const screen = await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start a New Journey' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Ultrasound dating method' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start Fresh' }));
    return screen;
  }

  it('refreshes the saved copy, updates the profile, and deletes the old logs last', async () => {
    await startFresh();

    await waitFor(() => expect(calls).toEqual(['archive', 'profile', 'delete']));
    expect(mockAuthService.updateUserProfile).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        pregnancy_status: 'active',
        dating_source: 'ultrasound',
        baby_count: 1,
        baby_labels: ['Baby'],
        multiples_type: null,
      })
    );
  });

  it('deletes nothing when the saved copy cannot be refreshed', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    jest.spyOn(trackingService, 'buildPregnancySnapshot').mockRejectedValue(new Error('offline'));

    await startFresh();

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not start new journey', 'offline'));
    expect(calls).toEqual([]);
  });

  it('keeps the typed baby names when the same number of babies is tapped again', async () => {
    useAuthStore.setState({ user: { ...pausedUser, pregnancy_status: 'active' } });
    const screen = await renderWithProviders(<SettingsScreen />);
    await fireEvent.press(screen.getByText('Twins'));
    expect(mockAuthService.updateUserProfile).not.toHaveBeenCalled();
  });

  it('shows no week, due date or baby settings after a loss', async () => {
    const screen = await renderWithProviders(<SettingsScreen />);
    expect(screen.queryByText('Pregnancy Details')).toBeNull();
    expect(screen.queryByText(/Due Date/)).toBeNull();
    expect(screen.queryByText('Twins')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start a New Journey' })).toBeTruthy();
  });

  it('opens subscription management for Pro members, not the sales page', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    const open = RevenueCatUI.presentCustomerCenter as jest.Mock;
    open.mockRejectedValueOnce(new Error('not configured'));
    useSubscriptionStore.setState({ tier: 'premium', isPremium: true });
    const screen = await renderWithProviders(<SettingsScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Manage Subscription' }));

    expect(open).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalledWith('/(modals)/paywall');
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not open your subscription', expect.any(String)));
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
  });

  it('saves the baseline weight in the chosen unit and never clears it on a typo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    useTrackingStore.setState({ weightUnit: 'lbs' });
    const screen = await renderWithProviders(<SettingsScreen />);
    const weight = screen.getAllByPlaceholderText('Optional')[0];

    await fireEvent.changeText(weight, '6');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Baseline' }));
    expect(alert).toHaveBeenCalledWith('Check your measurements', expect.stringContaining('lbs'));
    expect(mockAuthService.updateUserProfile).not.toHaveBeenCalled();

    await fireEvent.changeText(weight, '143,3');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Baseline' }));
    await waitFor(() =>
      expect(mockAuthService.updateUserProfile).toHaveBeenCalledWith('user-1', { pre_pregnancy_weight_kg: 65, height_cm: null })
    );
  });
});
