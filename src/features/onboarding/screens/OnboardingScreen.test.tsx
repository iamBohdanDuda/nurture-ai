import React from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import { OnboardingScreen } from './OnboardingScreen';
import { authService } from '@/features/auth/services/authService';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useAuthStore } from '@/stores/authStore';
import { type User } from '@/types/database';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('@/features/auth/services/authService', () => ({
  authService: { createUserProfile: jest.fn(), initUserMemory: jest.fn() },
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const createUserProfile = authService.createUserProfile as jest.Mock;
const initUserMemory = authService.initUserMemory as jest.Mock;

const profile = { id: 'user-1', email: 'parent@example.com', first_name: 'Alex' } as User;

const consentMetadata = {
  accepted_terms_at: '2026-11-29T12:00:00.000Z',
  accepted_privacy_at: '2026-11-29T12:00:00.000Z',
  accepted_health_ai_consent_at: '2026-11-29T12:00:00.000Z',
  age_confirmed_at: '2026-11-29T12:00:00.000Z',
  legal_policy_version: '2026-11-01',
};

describe('OnboardingScreen', () => {
  beforeEach(() => {
    useOnboardingStore.setState(useOnboardingStore.getInitialState(), true);
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useOnboardingStore.setState({
      currentStep: 4,
      data: {
        firstName: 'Alex',
        pregnancyStartDate: new Date(2026, 6, 5),
        dueDate: null,
        dietaryPreferences: [],
        healthConditions: [],
        bloodType: 'O+',
        emergencyContact: '+1 555 019 2831',
      },
    });
    useAuthStore.setState({
      session: {
        access_token: 'token',
        user: { id: 'user-1', email: 'parent@example.com', user_metadata: consentMetadata },
      } as never,
    });
    createUserProfile.mockReset();
    initUserMemory.mockReset();
    createUserProfile.mockResolvedValue(profile);
    initUserMemory.mockResolvedValue(undefined);
  });

  it('creates the profile with the consent timestamps and opens the app', async () => {
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile).toHaveBeenCalledWith({
      id: 'user-1',
      email: 'parent@example.com',
      first_name: 'Alex',
      pregnancy_start_date: '2026-07-05',
      blood_type: 'O+',
      emergency_contact: '+1 555 019 2831',
      accepted_terms_at: consentMetadata.accepted_terms_at,
      accepted_privacy_at: consentMetadata.accepted_privacy_at,
      accepted_health_ai_consent_at: consentMetadata.accepted_health_ai_consent_at,
      age_confirmed_at: consentMetadata.age_confirmed_at,
      legal_policy_version: consentMetadata.legal_policy_version,
    });
    expect(initUserMemory).toHaveBeenCalledWith('user-1');
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/home');
  });

  it('leaves the consent fields empty when the session has no consent metadata', async () => {
    useAuthStore.setState({
      session: { access_token: 'token', user: { id: 'user-1', email: 'parent@example.com', user_metadata: {} } } as never,
    });
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(createUserProfile).toHaveBeenCalled());
    expect(createUserProfile.mock.calls[0][0]).toMatchObject({
      accepted_terms_at: null,
      accepted_privacy_at: null,
      accepted_health_ai_consent_at: null,
      age_confirmed_at: null,
      legal_policy_version: null,
    });
  });

  it('explains the failure and keeps the user in onboarding when the profile cannot be saved', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    createUserProfile.mockRejectedValue(new Error('offline'));
    const screen = await renderWithProviders(<OnboardingScreen />);

    await fireEvent.press(screen.getByText("Let's Go!"));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not finish setup', 'offline'));
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(false);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
