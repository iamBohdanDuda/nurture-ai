import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Session } from '@supabase/supabase-js';
import { STORAGE_KEYS } from '@/core/constants';
import { type User } from '@/types/database';
import { useAuthStore } from './authStore';

const user: User = {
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

async function flushPersistence() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('authStore', () => {
  beforeEach(async () => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    await AsyncStorage.clear();
  });

  it('derives authentication from user and session updates', () => {
    useAuthStore.getState().setUser(user);
    expect(useAuthStore.getState()).toMatchObject({ user, isAuthenticated: true });
    useAuthStore.getState().setSession(null);
    expect(useAuthStore.getState()).toMatchObject({ user, session: null, isAuthenticated: false });
    const session = { access_token: 'secret-token', user: { id: user.id } } as Session;
    useAuthStore.getState().setSession(session);
    expect(useAuthStore.getState()).toMatchObject({ session, isAuthenticated: true });
  });

  it('updates loading, onboarding, avatar, and recovery state independently', () => {
    const actions = useAuthStore.getState();
    actions.setLoading(false);
    actions.setOnboardingComplete(true);
    actions.setAvatarUri('file://avatar.jpg');
    actions.setPasswordRecovery(true);
    actions.setPasswordRecoveryReady(true);
    actions.setRecoveryError('Expired link');
    expect(useAuthStore.getState()).toMatchObject({
      isLoading: false, hasCompletedOnboarding: true, avatarUri: 'file://avatar.jpg',
      isPasswordRecovery: true, isPasswordRecoveryReady: true, recoveryError: 'Expired link',
    });
    actions.setPasswordRecovery(false);
    expect(useAuthStore.getState()).toMatchObject({
      isPasswordRecovery: false, isPasswordRecoveryReady: false, recoveryError: null,
    });
  });

  it('clears identity, onboarding, avatar, and recovery state on sign-out', () => {
    useAuthStore.setState({
      user, session: { access_token: 'secret-token' } as Session, isAuthenticated: true,
      hasCompletedOnboarding: true, avatarUri: 'file://private.jpg', isPasswordRecovery: true,
      isPasswordRecoveryReady: true, recoveryError: 'private error',
    });
    useAuthStore.getState().signOut();
    expect(useAuthStore.getState()).toMatchObject({
      user: null, session: null, isAuthenticated: false, hasCompletedOnboarding: false,
      avatarUri: null, isPasswordRecovery: false, isPasswordRecoveryReady: false, recoveryError: null,
    });
  });

  it('persists safe preferences but never the auth session or recovery state', async () => {
    useAuthStore.setState({
      user, hasCompletedOnboarding: true, avatarUri: 'file://avatar.jpg',
      recoveryError: 'sensitive recovery detail',
    });
    useAuthStore.getState().setSession({ access_token: 'secret-token' } as Session);
    useAuthStore.getState().setPasswordRecovery(true);
    await flushPersistence();
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.AUTH);
    expect(raw).not.toBeNull();
    expect(raw).not.toContain('secret-token');
    expect(raw).not.toContain('sensitive recovery detail');
    // The session itself lives in SecureStore, so only the local signed-in flag is cached here.
    expect(JSON.parse(raw!).state).toEqual({
      user, isAuthenticated: true, hasCompletedOnboarding: true, avatarUri: 'file://avatar.jpg',
    });
  });

  it('marks onboarding complete on rehydration when a persisted user profile exists', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.AUTH,
      JSON.stringify({
        state: { user, isAuthenticated: true, hasCompletedOnboarding: false, avatarUri: null },
        version: 0,
      })
    );

    await useAuthStore.persist.rehydrate();

    expect(useAuthStore.getState()).toMatchObject({
      user,
      isAuthenticated: true,
      hasCompletedOnboarding: true,
    });
  });
});
