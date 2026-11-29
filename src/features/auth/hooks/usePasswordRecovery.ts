import { useEffect, useRef } from 'react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { authService } from '@/features/auth/services/authService';
import { useAuthStore } from '@/stores/authStore';

function hasRecoveryCredentials(url: string | null) {
  if (!url) return false;

  try {
    const { queryParams, hostname, path } = Linking.parse(url);
    const route = [hostname, path].filter(Boolean).join('/');
    const isRecoveryRoute = route.split('/').includes('reset-password');
    if (!isRecoveryRoute) return false;

    const fragment = new URLSearchParams(url.split('#')[1] ?? '');
    const hasParam = (key: string) => Boolean(queryParams?.[key] || fragment.get(key));

    return Boolean(
      queryParams?.code ||
      queryParams?.error ||
      fragment.get('error') ||
      (queryParams?.token_hash && queryParams?.type === 'recovery') ||
      (fragment.get('token_hash') && fragment.get('type') === 'recovery') ||
      (hasParam('access_token') && hasParam('refresh_token'))
    );
  } catch {
    return false;
  }
}

function recoveryErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  if (/expired|invalid|not found|otp/i.test(message)) {
    return 'This password reset link is invalid or has expired. Please request a new link.';
  }
  return message || 'Unable to verify this password reset link. Please request a new link.';
}

/** Handles cold-start and foreground recovery links; all other deep links stay with Expo Router. */
export function usePasswordRecovery() {
  const handledUrls = useRef(new Set<string>());

  useEffect(() => {
    let mounted = true;

    const handleUrl = async (url: string) => {
      if (!hasRecoveryCredentials(url) || handledUrls.current.has(url)) return;
      handledUrls.current.add(url);

      const { setPasswordRecovery, setPasswordRecoveryReady, setRecoveryError } = useAuthStore.getState();
      setPasswordRecovery(true);
      router.replace('/(auth)/reset-password');

      try {
        await authService.completeRecoveryFromUrl(url);
        if (mounted) setPasswordRecoveryReady(true);
      } catch (error) {
        if (mounted) setRecoveryError(recoveryErrorMessage(error));
        else handledUrls.current.delete(url);
      }
    };

    const initialUrl = Linking.getLinkingURL();
    if (hasRecoveryCredentials(initialUrl)) {
      useAuthStore.getState().setPasswordRecovery(true);
    }

    Linking.getInitialURL()
      .then((url) => {
        if (mounted && url) return handleUrl(url ?? initialUrl);
        if (mounted && initialUrl) return handleUrl(initialUrl);
      })
      .catch(() => {
        // A later foreground URL event can still provide the recovery credentials.
      });

    const subscription = Linking.addEventListener('url', ({ url }) => {
      void handleUrl(url);
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
}
