import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { supabase, invokeFunction } from '@/config/supabase';
import { cancelAllScheduledNotifications } from '@/config/notifications';
import { type User } from '@/types/database';
import { queryClient } from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useChatStore } from '@/stores/chatStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { biometricAuthService } from './biometricAuthService';

export const authService = {
  async signInWithEmail(email: string, password: string) {
    console.log(`[DB: authService] SIGN IN with email: ${email}`);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  },

  async signUpWithEmail(
    email: string,
    password: string,
    consentMetadata?: {
      accepted_terms_at: string;
      accepted_privacy_at: string;
      accepted_health_ai_consent_at: string;
      age_confirmed_at: string;
      legal_policy_version: string;
    }
  ) {
    console.log(`[DB: authService] SIGN UP with email: ${email}`);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: consentMetadata ? { data: consentMetadata } : undefined,
    });
    if (error) throw error;
    return data;
  },

  async resetPasswordForEmail(email: string, redirectTo: string) {
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
    return data;
  },

  async updatePassword(newPassword: string) {
    const { data, error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    await biometricAuthService.clearCredentials().catch(() => {});
    return data;
  },

  /** Finishes recovery with a local-only sign-out, which also works without a network connection. */
  async finishPasswordRecovery() {
    await this.signOut();
  },

  /** Exchanges the supported Supabase recovery callback credentials for a session. */
  async completeRecoveryFromUrl(url: string) {
    const { queryParams } = Linking.parse(url);
    const hash = url.split('#')[1] ?? '';
    const fragmentParams = new URLSearchParams(hash);
    const getParam = (key: string) => {
      const queryValue = queryParams?.[key];
      return Array.isArray(queryValue) ? queryValue[0] : queryValue ?? fragmentParams.get(key) ?? undefined;
    };

    const code = getParam('code');
    const callbackError = getParam('error_description') ?? getParam('error');
    if (callbackError) throw new Error(callbackError);

    const tokenHash = getParam('token_hash');
    const type = getParam('type');
    const accessToken = getParam('access_token');
    const refreshToken = getParam('refresh_token');

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      return data;
    }

    if (tokenHash && type === 'recovery') {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
      if (error) throw error;
      return data;
    }

    if (accessToken && refreshToken) {
      const { data, error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) throw error;
      return data;
    }

    throw new Error('This password reset link is invalid or incomplete. Please request a new link.');
  },

  /** Signs out this device, with or without a connection. `global` also ends the sessions on other devices. */
  async signOut(scope: 'local' | 'global' = 'local') {
    console.log(`[DB: authService] SIGN OUT (${scope})`);
    const { error } = await supabase.auth.signOut({ scope });
    // A `local` error only means the server could not be told: the session is already gone from this
    // phone, so the health data has to go too. A failed `global` sign-out has changed nothing.
    if (error && scope === 'global') throw error;
    await this.clearLocalData();
  },

  /** Wipes this device's cached chats, memory and health data so the next account can't see them. */
  async clearLocalData() {
    await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
    await cancelAllScheduledNotifications().catch((error) =>
      console.warn('Could not cancel scheduled notifications', error)
    );
    queryClient.clear();
    useChatStore.setState(useChatStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    useOnboardingStore.setState(useOnboardingStore.getInitialState(), true);
    useNotificationPreferencesStore.setState(useNotificationPreferencesStore.getInitialState(), true);
  },

  async getSession() {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async getUserProfile(userId: string): Promise<User | null> {
    console.log(`[DB: authService] SELECT from users (user: ${userId})`);
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    if (error && error.code !== 'PGRST116') throw error;
    return data;
  },

  /** Picks up profile changes made on another device, such as a pregnancy paused after a loss. */
  async refreshProfile(userId: string): Promise<void> {
    const before = useAuthStore.getState().user;
    const profile = await this.getUserProfile(userId);
    // Edited here or signed out while loading: this copy is already out of date.
    if (!profile || useAuthStore.getState().user !== before) return;
    if (JSON.stringify(profile) !== JSON.stringify(before)) useAuthStore.getState().setUser(profile);
  },

  async createUserProfile(profile: {
    id: string;
    email: string;
    first_name: string;
    pregnancy_start_date: string;
    dating_source?: 'lmp' | 'ultrasound' | 'doctor_edd';
    locked_due_date?: string | null;
    ultrasound_date?: string | null;
    ultrasound_ga_days?: number | null;
    ob_lock_enabled?: boolean;
    still_waiting_confirmed_at?: string | null;
    baby_count?: number;
    baby_labels?: string[];
    multiples_type?: 'dcda' | 'mcda' | 'mcma' | 'triplets_unspecified' | 'unknown' | null;
    pregnancy_status?: 'active' | 'paused_loss' | 'completed';
    size_display_mode?: 'clinical' | 'comparison';
    health_conditions?: string[];
    dietary_preferences?: string[];
    pre_pregnancy_weight_kg?: number | null;
    height_cm?: number | null;
    glucose_unit?: 'mg/dL' | 'mmol/L';
    blood_type?: string | null;
    emergency_contact?: string | null;
    medical_notes?: string | null;
    accepted_terms_at?: string | null;
    accepted_privacy_at?: string | null;
    accepted_health_ai_consent_at?: string | null;
    age_confirmed_at?: string | null;
    legal_policy_version?: string | null;
  }) {
    const { data, error } = await supabase
      .from('users')
      .insert(profile)
      .select()
      .single();
    // A killed earlier attempt already created the row. Update it instead: upsert would need
    // UPDATE on id/email, which clients don't have (20260807000002_lock_users_billing_columns).
    if (error?.code === '23505') {
      const { id } = profile;
      const fields = {
        first_name: profile.first_name,
        pregnancy_start_date: profile.pregnancy_start_date,
        dating_source: profile.dating_source,
        locked_due_date: profile.locked_due_date,
        ultrasound_date: profile.ultrasound_date,
        ultrasound_ga_days: profile.ultrasound_ga_days,
        ob_lock_enabled: profile.ob_lock_enabled,
        still_waiting_confirmed_at: profile.still_waiting_confirmed_at,
        baby_count: profile.baby_count,
        baby_labels: profile.baby_labels,
        multiples_type: profile.multiples_type,
        pregnancy_status: profile.pregnancy_status,
        size_display_mode: profile.size_display_mode,
        health_conditions: profile.health_conditions,
        dietary_preferences: profile.dietary_preferences,
        pre_pregnancy_weight_kg: profile.pre_pregnancy_weight_kg,
        height_cm: profile.height_cm,
        glucose_unit: profile.glucose_unit,
        blood_type: profile.blood_type,
        emergency_contact: profile.emergency_contact,
        medical_notes: profile.medical_notes,
      };
      return this.updateUserProfile(id, fields);
    }
    if (error) throw error;
    return data;
  },

  async updateUserProfile(userId: string, updates: Partial<User>) {
    console.log(`[DB: authService] UPDATE users (user: ${userId})`);
    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async initUserMemory(userId: string, initialSummary?: string) {
    console.log(`[DB: authService] INSERT into user_memory (user: ${userId})`);
    const { error } = await supabase
      .from('user_memory')
      .upsert({
        user_id: userId,
        markdown_summary: initialSummary?.trim() || 'No history yet.',
      });
    if (error) throw error;
  },

  /**
   * Deletes the auth user and all their data server-side (delete-account Edge Function),
   * then clears this device. Throws if the server delete fails, so the user isn't told it worked.
   */
  async deleteAccount() {
    console.log('[DB: authService] DELETE account');
    await invokeFunction('delete-account', {});
    await supabase.auth.signOut({ scope: 'local' });
    await this.clearLocalData();
    await biometricAuthService.clearCredentials().catch(() => {});
  },
};
