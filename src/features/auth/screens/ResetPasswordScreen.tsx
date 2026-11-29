import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { ArrowLeftIcon, LockIcon } from 'phosphor-react-native';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touchable } from '@/components/primitives/Touchable';
import { Box, Text } from '@/theme/restyleComponents';
import { type Theme } from '@/theme/theme';
import { resetPasswordSchema } from '@/utils/validation';
import { useAuthStore } from '@/stores/authStore';
import { authService } from '../services/authService';
import { useAuth } from '../hooks/useAuth';

export function ResetPasswordScreen() {
  const theme = useTheme<Theme>();
  const { updatePassword, loading, error, clearError } = useAuth();
  const isPasswordRecovery = useAuthStore((state) => state.isPasswordRecovery);
  const isPasswordRecoveryReady = useAuthStore((state) => state.isPasswordRecoveryReady);
  const recoveryError = useAuthStore((state) => state.recoveryError);
  const setPasswordRecovery = useAuthStore((state) => state.setPasswordRecovery);
  const clearStore = useAuthStore((state) => state.signOut);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPasswordRecovery) {
      setHasRecoverySession(false);
      setCheckingSession(false);
      return;
    }

    if (recoveryError) {
      setHasRecoverySession(false);
      setCheckingSession(false);
      return;
    }

    if (!isPasswordRecoveryReady) {
      setHasRecoverySession(false);
      setCheckingSession(true);
      return;
    }

    let mounted = true;
    setCheckingSession(true);
    setLocalError(null);
    authService.getSession()
      .then((session) => {
        if (mounted) setHasRecoverySession(Boolean(session));
      })
      .catch(() => {
        if (mounted) setLocalError('Unable to verify this password reset link. Please request a new link.');
      })
      .finally(() => {
        if (mounted) setCheckingSession(false);
      });

    return () => {
      mounted = false;
    };
  }, [isPasswordRecovery, isPasswordRecoveryReady, recoveryError]);

  const handleLeaveRecovery = async (destination: '/(auth)/login' | '/(auth)/forgot-password') => {
    setPasswordRecovery(false);
    try {
      if (isPasswordRecovery) await authService.finishPasswordRecovery();
    } catch {
      // Clear the local store even if the device session cannot be removed.
    }
    clearStore();
    router.replace(destination);
  };

  const handleBackToLogin = () => handleLeaveRecovery('/(auth)/login');

  const handleUpdatePassword = async () => {
    clearError();
    setLocalError(null);
    setFieldErrors({});

    const result = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        errors[String(issue.path[0])] = issue.message;
      });
      setFieldErrors(errors);
      return;
    }

    if (!hasRecoverySession) {
      setLocalError('This password reset link is invalid or has expired. Please request a new link.');
      return;
    }

    let passwordUpdated = false;
    try {
      await updatePassword(result.data.password);
      passwordUpdated = true;
      try {
        await authService.signOut();
      } catch {
        await authService.finishPasswordRecovery();
      }
      clearStore();
      setPasswordRecovery(false);
      router.replace('/(auth)/login');
    } catch (caughtError) {
      if (passwordUpdated) {
        setLocalError('Your password was updated, but the recovery session could not be cleared. Please return to sign in.');
      } else {
        setLocalError(caughtError instanceof Error ? caughtError.message : 'Unable to update password.');
      }
    }
  };

  const displayError = localError ?? recoveryError ?? error;
  const invalidLink = !isPasswordRecovery || Boolean(recoveryError) || (!checkingSession && !hasRecoverySession);


  return (
    <Screen scrollable safeTop hasTabBar={false} backgroundColor="mainBackground">
      <Box flex={1} justifyContent="center" paddingHorizontal="m">
        <Touchable
          onPress={handleBackToLogin}
          accessibilityRole="button"
          accessibilityLabel="Back to sign in"
          style={{ alignSelf: 'flex-start', marginBottom: 24 }}
        >
          <ArrowLeftIcon size={24} color={theme.colors.textPrimary} />
        </Touchable>

        <Box marginBottom="xl">
          <Text variant="h1" marginBottom="s">Reset Password</Text>
          <Text variant="bodySmall">Enter a new password for your account.</Text>
        </Box>

        {displayError && (
          <Box backgroundColor="error" borderRadius="m" padding="m" marginBottom="m">
            <Text variant="bodySmall" color="textInverse">{displayError}</Text>
          </Box>
        )}

        {invalidLink && !checkingSession ? (
          <Button
            title="Request New Reset Link"
            onPress={() => handleLeaveRecovery('/(auth)/forgot-password')}
            variant="primary"
            size="lg"
          />
        ) : (
          <>
            <Input
              label="New Password"
              placeholder="Min. 6 characters"
              value={password}
              onChangeText={setPassword}
              error={fieldErrors.password}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              editable={!checkingSession && !loading}
              leftIcon={<LockIcon size={20} color={theme.colors.textMuted} />}
            />
            <Input
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              error={fieldErrors.confirmPassword}
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              editable={!checkingSession && !loading}
              leftIcon={<LockIcon size={20} color={theme.colors.textMuted} />}
            />
            <Button
              title={checkingSession ? 'Verifying Reset Link...' : 'Update Password'}
              onPress={handleUpdatePassword}
              loading={loading}
              disabled={checkingSession || !hasRecoverySession}
              variant="primary"
              size="lg"
            />
          </>
        )}

        <Box alignItems="center" marginTop="l">
          <Touchable onPress={handleBackToLogin} accessibilityRole="link">
            <Text variant="bodySmall" color="primary" fontFamily="Inter_600SemiBold">
              Back to Sign In
            </Text>
          </Touchable>
        </Box>
      </Box>
    </Screen>
  );
}
