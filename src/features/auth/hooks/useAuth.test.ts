import React from 'react';
import { type Session } from '@supabase/supabase-js';
import { useAuth } from './useAuth';
import { authService } from '../services/authService';
import { useAuthStore } from '@/stores/authStore';
import { type User } from '@/types/database';
import { act, renderHook } from '../../../../test/testUtils';

jest.mock('../services/authService');
jest.mock('expo-linking', () => ({
  createURL: jest.fn((path: string) => `nurtureai://${path}`),
}));

const service = authService as jest.Mocked<typeof authService>;

const profile: User = {
  id: 'user-1', email: 'parent@example.com', first_name: 'Alex', pregnancy_start_date: '2026-01-01',
  dating_source: 'lmp', locked_due_date: null, ultrasound_date: null, ultrasound_ga_days: null,
  ob_lock_enabled: false, still_waiting_confirmed_at: null,
  baby_count: 1, baby_labels: ['Baby'], multiples_type: null, pregnancy_status: 'active',
  pregnancy_status_changed_at: null, size_display_mode: 'clinical', health_conditions: [],
  dietary_preferences: [], pre_pregnancy_weight_kg: null, height_cm: null,
  glucose_unit: 'mg/dL', glucose_targets: null,
  blood_type: null, emergency_contact: null, medical_notes: null, subscription_tier: 'free', accepted_terms_at: null,
  accepted_privacy_at: null, accepted_health_ai_consent_at: null, age_confirmed_at: null,
  legal_policy_version: null, created_at: '2026-01-01T00:00:00.000Z',
};

const session = { access_token: 'token', user: { id: 'user-1' } } as Session;

describe('useAuth', () => {
  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    service.signInWithEmail.mockReset();
    service.getUserProfile.mockReset();
    service.signUpWithEmail.mockReset();
    service.signOut.mockReset();
    service.deleteAccount.mockReset();
    service.resetPasswordForEmail.mockReset();
    service.updatePassword.mockReset();
  });

  it('stores the session and the profile after a successful sign-in', async () => {
    service.signInWithEmail.mockResolvedValue({ session, user: null } as never);
    service.getUserProfile.mockResolvedValue(profile);
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.signIn('parent@example.com', 'secret12'); });

    expect(service.signInWithEmail).toHaveBeenCalledWith('parent@example.com', 'secret12');
    expect(service.getUserProfile).toHaveBeenCalledWith('user-1');
    expect(useAuthStore.getState().session).toBe(session);
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(true);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('keeps the session and leaves onboarding incomplete when the profile lookup returns nothing', async () => {
    useAuthStore.setState({ hasCompletedOnboarding: true });
    service.signInWithEmail.mockResolvedValue({ session, user: null } as never);
    service.getUserProfile.mockResolvedValue(null);
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.signIn('parent@example.com', 'secret12'); });

    expect(useAuthStore.getState().session).toBe(session);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().hasCompletedOnboarding).toBe(false);
  });

  it('surfaces the sign-in error and leaves the store signed out', async () => {
    service.signInWithEmail.mockRejectedValue(new Error('Invalid login credentials'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.signIn('parent@example.com', 'wrong')).rejects.toThrow('Invalid login credentials');
    });

    expect(result.current.error).toBe('Invalid login credentials');
    expect(result.current.loading).toBe(false);
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('passes the consent timestamps to sign-up and stores the session', async () => {
    service.signUpWithEmail.mockResolvedValue({ session, user: null } as never);
    const consent = {
      accepted_terms_at: '2026-11-29T12:00:00.000Z',
      accepted_privacy_at: '2026-11-29T12:00:00.000Z',
      accepted_health_ai_consent_at: '2026-11-29T12:00:00.000Z',
      age_confirmed_at: '2026-11-29T12:00:00.000Z',
      legal_policy_version: '2026-11-01',
    };
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.signUp('parent@example.com', 'secret12', consent); });

    expect(service.signUpWithEmail).toHaveBeenCalledWith('parent@example.com', 'secret12', consent);
    expect(useAuthStore.getState().session).toBe(session);
  });

  it('explains a Supabase e-mail rate limit instead of showing the raw error', async () => {
    service.signUpWithEmail.mockRejectedValue(new Error('Email rate limit exceeded'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.signUp('parent@example.com', 'secret12')).rejects.toThrow();
    });

    expect(result.current.error).toMatch(/rate limit/i);
  });

  it('clears the local identity only after the server sign-out succeeds', async () => {
    useAuthStore.setState({ user: profile, session, isAuthenticated: true });
    service.signOut.mockResolvedValue(undefined);
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.signOut(); });

    expect(service.signOut).toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().session).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('keeps the local identity when the server sign-out fails', async () => {
    useAuthStore.setState({ user: profile, session, isAuthenticated: true });
    service.signOut.mockRejectedValue(new Error('Network request failed'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.signOut(); });

    expect(result.current.error).toBe('Network request failed');
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('deletes the account server-side and only then wipes the local identity', async () => {
    useAuthStore.setState({ user: profile, session, isAuthenticated: true });
    service.deleteAccount.mockResolvedValue(undefined);
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.deleteAccount(); });

    expect(service.deleteAccount).toHaveBeenCalled();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('reports a failed account deletion and keeps the local identity', async () => {
    useAuthStore.setState({ user: profile, session, isAuthenticated: true });
    service.deleteAccount.mockRejectedValue(new Error('Could not delete account'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.deleteAccount()).rejects.toThrow('Could not delete account');
    });

    expect(result.current.error).toBe('Could not delete account');
    expect(useAuthStore.getState().user).toEqual(profile);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('asks for a reset e-mail with the in-app reset link', async () => {
    service.resetPasswordForEmail.mockResolvedValue({} as never);
    const { result } = await renderHook(() => useAuth());

    await act(async () => { await result.current.requestPasswordReset('parent@example.com'); });

    expect(service.resetPasswordForEmail).toHaveBeenCalledWith('parent@example.com', 'nurtureai:///reset-password');
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('explains a reset-e-mail rate limit instead of showing the raw error', async () => {
    service.resetPasswordForEmail.mockRejectedValue(new Error('Too many reset emails have been requested.'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.requestPasswordReset('parent@example.com')).rejects.toThrow();
    });

    expect(result.current.error).toMatch(/too many reset emails/i);
  });

  it('explains a network failure while sending the reset e-mail', async () => {
    service.resetPasswordForEmail.mockRejectedValue(new Error('Network request failed'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.requestPasswordReset('parent@example.com')).rejects.toThrow();
    });

    expect(result.current.error).toMatch(/network request failed/i);
  });

  it('updates the password and explains a rejected attempt', async () => {
    service.updatePassword.mockRejectedValue(new Error('Too many attempts. Please wait before trying again.'));
    const { result } = await renderHook(() => useAuth());

    await act(async () => {
      await expect(result.current.updatePassword('secret12')).rejects.toThrow();
    });

    expect(service.updatePassword).toHaveBeenCalledWith('secret12');
    expect(result.current.error).toMatch(/too many attempts/i);
  });

  it('clears the error on request', async () => {
    service.updatePassword.mockRejectedValue(new Error('boom'));
    const { result } = await renderHook(() => useAuth());
    await act(async () => {
      await expect(result.current.updatePassword('secret12')).rejects.toThrow();
    });
    expect(result.current.error).not.toBeNull();

    await act(async () => { result.current.clearError(); });

    expect(result.current.error).toBeNull();
  });
});
