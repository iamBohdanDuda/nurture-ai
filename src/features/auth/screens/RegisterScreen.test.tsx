import React from 'react';
import { RegisterScreen } from './RegisterScreen';
import { router } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { LEGAL_POLICY_VERSION } from '@/content/legalDocuments';
import { fireEvent, renderWithProviders, waitFor } from '../../../../test/testUtils';

jest.mock('../hooks/useAuth');
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));

const signUp = jest.fn();

async function enterValidCredentials(screen: Awaited<ReturnType<typeof renderWithProviders>>) {
  await fireEvent.changeText(screen.getByPlaceholderText('you@example.com'), 'parent@example.com');
  await fireEvent.changeText(screen.getByPlaceholderText('Min. 6 characters'), 'secret12');
  await fireEvent.changeText(screen.getByPlaceholderText('Re-enter password'), 'secret12');
}

describe('RegisterScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
    signUp.mockReset();
    signUp.mockResolvedValue({ user: { id: 'user-1' }, session: null });
    (useAuth as jest.Mock).mockReturnValue({
      signUp,
      loading: false,
      error: null,
      clearError: jest.fn(),
    });
  });

  it('reports field validation before contacting the identity service', async () => {
    const screen = await renderWithProviders(<RegisterScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Create Account' }));
    await waitFor(() => expect(screen.getByText('Please enter a valid email')).toBeTruthy());
    expect(signUp).not.toHaveBeenCalled();
  });

  it('requires age, legal, and health/AI consent even with valid credentials', async () => {
    const screen = await renderWithProviders(<RegisterScreen />);
    await enterValidCredentials(screen);
    await fireEvent.press(screen.getByRole('button', { name: 'Create Account' }));
    await waitFor(() => expect(screen.getByText(/Please confirm your age/)).toBeTruthy());
    expect(signUp).not.toHaveBeenCalled();
  });

  it('submits one auditable timestamp and the current policy version after all consents', async () => {
    const screen = await renderWithProviders(<RegisterScreen />);
    await enterValidCredentials(screen);
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    for (const checkbox of checkboxes) {
      await fireEvent.press(checkbox);
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(signUp).toHaveBeenCalledWith('parent@example.com', 'secret12', {
      accepted_terms_at: '2026-11-29T12:00:00.000Z',
      accepted_privacy_at: '2026-11-29T12:00:00.000Z',
      accepted_health_ai_consent_at: '2026-11-29T12:00:00.000Z',
      age_confirmed_at: '2026-11-29T12:00:00.000Z',
      legal_policy_version: LEGAL_POLICY_VERSION,
    });
    expect(await screen.findByText(/check your email to confirm/)).toBeTruthy();
  });

  it('names each consent box and ticks it from its text, but not from the links in the text', async () => {
    const screen = await renderWithProviders(<RegisterScreen />);
    const box = (name: RegExp) => screen.getByRole('checkbox', { name });

    await fireEvent.press(screen.getByText(/^I confirm that I am at least 18/));
    expect(box(/at least 18/).props.accessibilityState).toMatchObject({ checked: true });
    expect(box(/third-party AI providers/).props.accessibilityState).toMatchObject({ checked: false });

    await fireEvent.press(screen.getByText('Privacy Policy'));
    expect(router.push).toHaveBeenCalledWith('/(modals)/legal?doc=privacy');
    expect(box(/Terms of Service and Privacy Policy/).props.accessibilityState).toMatchObject({ checked: false });
  });

  it('toggles password visibility independently for password and confirm password', async () => {
    const screen = await renderWithProviders(<RegisterScreen />);
    expect(screen.getByPlaceholderText('Min. 6 characters').props.secureTextEntry).toBe(true);
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByPlaceholderText('Min. 6 characters').props.secureTextEntry).toBe(false);
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(screen.getByPlaceholderText('Re-enter password').props.secureTextEntry).toBe(false);
  });
});
