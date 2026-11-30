import React from 'react';
import { Redirect } from 'expo-router';
import Index from './index';
import { useAuthStore } from '@/stores/authStore';
import { renderWithProviders } from '../test/testUtils';

jest.mock('expo-router', () => ({ Redirect: jest.fn(() => null) }));

const redirect = Redirect as unknown as jest.Mock;

function setNavigationState(state: {
  authenticated?: boolean;
  onboarded?: boolean;
  recovery?: boolean;
}) {
  useAuthStore.setState({
    isAuthenticated: state.authenticated ?? false,
    hasCompletedOnboarding: state.onboarded ?? false,
    isPasswordRecovery: state.recovery ?? false,
  });
}

describe('root navigation guards', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    redirect.mockClear();
  });

  it.each([
    [{ recovery: true, authenticated: true, onboarded: true }, '/(auth)/reset-password'],
    [{ authenticated: false, onboarded: true }, '/(auth)/login'],
    [{ authenticated: true, onboarded: false }, '/(auth)/onboarding'],
    [{ authenticated: true, onboarded: true }, '/(tabs)/home'],
  ])('redirects state %o to %s', async (state, destination) => {
    setNavigationState(state);
    await renderWithProviders(<Index />);
    expect(redirect.mock.calls.at(-1)?.[0]).toEqual({ href: destination });
  });

  it('prioritizes recovery over every authenticated destination', async () => {
    setNavigationState({ recovery: true, authenticated: false, onboarded: false });
    await renderWithProviders(<Index />);
    expect(redirect.mock.calls.at(-1)?.[0].href).toBe('/(auth)/reset-password');
  });
});
