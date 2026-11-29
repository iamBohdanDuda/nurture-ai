import React, { useState } from 'react';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { ArrowLeftIcon, EnvelopeIcon, PaperPlaneTiltIcon } from 'phosphor-react-native';
import { Screen } from '@/components/layout/Screen';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touchable } from '@/components/primitives/Touchable';
import { Box, Text } from '@/theme/restyleComponents';
import { type Theme } from '@/theme/theme';
import { forgotPasswordSchema } from '@/utils/validation';
import { useAuth } from '../hooks/useAuth';

export function ForgotPasswordScreen() {
  const theme = useTheme<Theme>();
  const { requestPasswordReset, loading, error, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string>();
  const [emailSent, setEmailSent] = useState(false);

  const handleSendResetLink = async () => {
    clearError();
    setFieldError(undefined);

    const result = forgotPasswordSchema.safeParse({ email });
    if (!result.success) {
      setFieldError(result.error.issues[0]?.message);
      return;
    }

    try {
      await requestPasswordReset(result.data.email);
      setEmailSent(true);
    } catch {
      // Error is set in the hook.
    }
  };

  return (
    <Screen scrollable safeTop hasTabBar={false} backgroundColor="mainBackground">
      <Box flex={1} justifyContent="center" paddingHorizontal="m">
        <Touchable
          onPress={() => router.replace('/(auth)/login')}
          accessibilityRole="button"
          accessibilityLabel="Back to sign in"
          style={{ alignSelf: 'flex-start', marginBottom: 24 }}
        >
          <ArrowLeftIcon size={24} color={theme.colors.textPrimary} />
        </Touchable>

        <Box marginBottom="xl">
          <Text variant="h1" marginBottom="s">
            {emailSent ? 'Check Your Email' : 'Forgot Password?'}
          </Text>
          <Text variant="bodySmall">
            {emailSent
              ? 'If an account exists for that email, we sent a password reset link. Please check your inbox and spam folder.'
              : 'Enter your email address and we will send you a link to reset your password.'}
          </Text>
        </Box>

        {error && !emailSent && (
          <Box backgroundColor="error" borderRadius="m" padding="m" marginBottom="m">
            <Text variant="bodySmall" color="textInverse">{error}</Text>
          </Box>
        )}

        {emailSent ? (
          <Box alignItems="center">
            <PaperPlaneTiltIcon size={48} color={theme.colors.primary} style={{ marginBottom: 24 }} />
            <Button
              title="Back to Sign In"
              onPress={() => router.replace('/(auth)/login')}
              variant="primary"
              size="lg"
            />
          </Box>
        ) : (
          <>
            <Input
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={setEmail}
              error={fieldError}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              leftIcon={<EnvelopeIcon size={20} color={theme.colors.textMuted} />}
            />
            <Button
              title="Send Reset Link"
              onPress={handleSendResetLink}
              loading={loading}
              variant="primary"
              size="lg"
            />
          </>
        )}
      </Box>
    </Screen>
  );
}
