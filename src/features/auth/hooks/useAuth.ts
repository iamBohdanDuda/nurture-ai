import { useCallback, useState } from 'react';
import { useAuthStore } from '@/stores/authStore';
import * as Linking from 'expo-linking';
import { authService } from '../services/authService';

export function useAuth() {
  const {
    user,
    isAuthenticated,
    setUser,
    setSession,
    setOnboardingComplete,
    setLoading,
    signOut: clearStore,
  } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLocalLoading] = useState(false);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      setLocalLoading(true);
      setError(null);
      const data = await authService.signInWithEmail(email, password);
      if (data.session) {
        setSession(data.session);
        const profile = await authService.getUserProfile(data.session.user.id);
        if (profile) {
          setUser(profile);
          setOnboardingComplete(true);
        } else {
          setOnboardingComplete(false);
        }
      }
    } catch (err: any) {
      setError(err.message ?? 'Sign in failed');
      throw err;
    } finally {
      setLocalLoading(false);
    }
  }, [setOnboardingComplete, setSession, setUser]);

  const signUp = useCallback(async (
    email: string,
    password: string,
    consentMetadata?: {
      accepted_terms_at: string;
      accepted_privacy_at: string;
      accepted_health_ai_consent_at: string;
      age_confirmed_at: string;
      legal_policy_version: string;
    }
  ) => {
    try {
      setLocalLoading(true);
      setError(null);
      const data = await authService.signUpWithEmail(email, password, consentMetadata);
      if (data.session) {
        setSession(data.session);
        setOnboardingComplete(false);
      }
      return data;
    } catch (err: any) {
      let message = err.message ?? 'Sign up failed';
      if (err.message?.toLowerCase().includes('rate limit')) {
        message = 'Email rate limit exceeded. Supabase limits sign-up emails (3-4 per hour on free tier). Please wait a few minutes before trying again or sign in if you already created an account.';
      } else if (err.message === 'Network request failed') {
        message = 'Network request failed. Please check your internet connection and Supabase configuration.';
      }
      setError(message);
      throw err;
    } finally {
      setLocalLoading(false);
    }
  }, [setOnboardingComplete, setSession]);

  const requestPasswordReset = useCallback(async (email: string) => {
    try {
      setLocalLoading(true);
      setError(null);
      await authService.resetPasswordForEmail(email, Linking.createURL('/reset-password'));
    } catch (err: any) {
      let message = err.message ?? 'Unable to send password reset email';
      if (err.message?.toLowerCase().includes('rate limit') || err.status === 429) {
        message = 'Too many reset emails have been requested. Please wait before trying again.';
      } else if (err.message === 'Network request failed') {
        message = 'Network request failed. Please check your internet connection and try again.';
      }
      setError(message);
      throw err;
    } finally {
      setLocalLoading(false);
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    try {
      setLocalLoading(true);
      setError(null);
      return await authService.updatePassword(newPassword);
    } catch (err: any) {
      let message = err.message ?? 'Unable to update password';
      if (err.message?.toLowerCase().includes('rate limit') || err.status === 429) {
        message = 'Too many attempts. Please wait before trying again.';
      } else if (err.message === 'Network request failed') {
        message = 'Network request failed. Please check your internet connection and try again.';
      }
      setError(message);
      throw err;
    } finally {
      setLocalLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await authService.signOut();
    } catch (err: any) {
      setError(err.message ?? 'Sign out failed');
    } finally {
      clearStore();
    }
  }, [clearStore]);

  const deleteAccount = useCallback(async () => {
    try {
      setLocalLoading(true);
      await authService.deleteAccount();
      clearStore();
    } catch (err: any) {
      setError(err.message ?? 'Delete account failed');
      throw err;
    } finally {
      setLocalLoading(false);
    }
  }, [clearStore]);

  return {
    user,
    isAuthenticated,
    error,
    loading,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    signOut,
    deleteAccount,
    clearError: () => setError(null),
  };
}
