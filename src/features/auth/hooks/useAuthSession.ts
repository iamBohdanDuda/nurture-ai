import { useEffect } from 'react';
import { supabase } from '@/config/supabase';
import { useAuthStore } from '@/stores/authStore';
import { authService } from '../services/authService';

function leaveAccount() {
  useAuthStore.getState().signOut();
  authService.clearLocalData().catch((error) => console.warn('[Auth] could not clear local data', error));
}

/** Returns to sign-in when the saved session is gone, e.g. after a password change on another device. */
export function useAuthSession() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  useEffect(() => {
    if (!isAuthenticated) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // Only this event means the session ended. INITIAL_SESSION also arrives empty when the phone is offline.
      if (event === 'SIGNED_OUT') leaveAccount();
    });
    // The session may have ended before the listener existed. Offline this throws, and the user stays signed in.
    authService
      .getSession()
      .then((session) => {
        if (!session) leaveAccount();
      })
      .catch(() => {});
    return () => data.subscription.unsubscribe();
  }, [isAuthenticated]);
}
