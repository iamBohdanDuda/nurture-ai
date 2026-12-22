import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuth } from '../hooks/useAuth';
import { useAuthStore } from '@/stores/authStore';
import { biometricAuthService, type BiometricStatus } from '../services/biometricAuthService';
import { loginSchema } from '@/utils/validation';
import { router } from 'expo-router';
import { EnvelopeIcon, FingerprintIcon, LockIcon, ScanSmileyIcon } from 'phosphor-react-native';
import { useTheme } from '@shopify/restyle';
import { type Theme } from '@/theme/theme';

function promptBiometricOptIn(label: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      `Enable ${label}?`,
      `Use ${label} to sign in faster next time. Your credentials stay encrypted on this device.`,
      [
        { text: 'Not Now', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Enable', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

export function LoginScreen() {
  const theme = useTheme<Theme>();
  const { signIn, loading, error, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus | null>(null);
  const [hasSavedCredentials, setHasSavedCredentials] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      biometricAuthService.getBiometricStatus(),
      biometricAuthService.hasStoredCredentials(),
    ])
      .then(([status, stored]) => {
        if (!active) return;
        setBiometricStatus(status);
        setHasSavedCredentials(stored);
      })
      .catch(() => {
        // Biometrics remain hidden if availability check fails.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async () => {
    clearError();
    setLocalError(null);
    setFieldErrors({});

    const result = loginSchema.safeParse({ email, password });
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as string;
        errors[field] = issue.message;
      });
      setFieldErrors(errors);
      return;
    }

    try {
      await signIn(email, password);
      const userId =
        useAuthStore.getState().session?.user?.id ??
        useAuthStore.getState().user?.id ??
        email.trim().toLowerCase();

      try {
        const synced = await biometricAuthService.syncCredentialsIfEnabled(email, password, userId);
        if (!synced) {
          const status = biometricStatus ?? (await biometricAuthService.getBiometricStatus());
          if (status.available && !(await biometricAuthService.isPromptDismissed(email))) {
            const shouldEnable = await promptBiometricOptIn(status.label);
            if (shouldEnable) {
              await biometricAuthService.enableBiometrics(email, password, userId);
            } else {
              await biometricAuthService.dismissPrompt(email);
            }
          }
        }
      } catch {
        // Biometric setup is optional and must not block sign-in.
      }

      router.replace('/(tabs)/home');
    } catch {
      // Error is set in the hook
    }
  };

  const handleBiometricLogin = async () => {
    clearError();
    setLocalError(null);
    setFieldErrors({});

    try {
      setBiometricLoading(true);
      const authResult = await biometricAuthService.authenticateAndGetCredentials();
      if (authResult.status === 'cancelled') return;
      if (authResult.status === 'failed') {
        setLocalError(authResult.message);
        return;
      }

      try {
        await signIn(authResult.credentials.email, authResult.credentials.password);
        router.replace('/(tabs)/home');
      } catch (err: any) {
        const message = err?.message ?? '';
        if (/invalid login credentials|invalid_credentials/i.test(message)) {
          await biometricAuthService.clearCredentials().catch(() => {});
          setHasSavedCredentials(false);
          clearError();
          setLocalError(
            'Your saved sign-in credentials are no longer valid. Please sign in with your password.'
          );
        }
      }
    } finally {
      setBiometricLoading(false);
    }
  };

  const displayError = localError ?? error;

  return (
    <Screen scrollable safeTop backgroundColor="mainBackground">
      <Box flex={1} justifyContent="center" paddingHorizontal="m">
        {/* Header */}
        <Box alignItems="center" marginBottom="2xl">
          <Text variant="h1" color="primary" marginBottom="xs">
            NurtureAI
          </Text>
          <Text variant="bodySmall" textAlign="center">
            Your AI-powered pregnancy companion
          </Text>
        </Box>

        {/* Error banner */}
        {displayError && (
          <Box
            backgroundColor="error"
            borderRadius="m"
            padding="m"
            marginBottom="m"
          >
            <Text variant="bodySmall" color="textInverse">
              {displayError}
            </Text>
          </Box>
        )}

        {/* Form */}
        <Input
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          leftIcon={
            <EnvelopeIcon size={20} color={theme.colors.textMuted} />
          }
        />

        <Input
          label="Password"
          placeholder="••••••••"
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          leftIcon={
            <LockIcon size={20} color={theme.colors.textMuted} />
          }
        />

        <Touchable
          onPress={() => router.push('/(auth)/forgot-password')}
          accessibilityRole="link"
          accessibilityLabel="Forgot password?"
          style={{ alignSelf: 'flex-end', marginBottom: 16 }}
        >
          <Text variant="bodySmall" color="primary" fontFamily="Inter_600SemiBold">
            Forgot Password?
          </Text>
        </Touchable>

        <Button
          title="Sign In"
          onPress={handleLogin}
          loading={loading}
          disabled={biometricLoading}
          variant="primary"
          size="lg"
        />

        {biometricStatus?.available && hasSavedCredentials && (
          <Box marginTop="m">
            <Button
              title={`Sign in with ${biometricStatus.label}`}
              onPress={handleBiometricLogin}
              loading={biometricLoading}
              disabled={loading}
              variant="outline"
              size="lg"
              icon={
                biometricStatus.kind === 'face' ? (
                  <ScanSmileyIcon size={20} color={theme.colors.primary} />
                ) : (
                  <FingerprintIcon size={20} color={theme.colors.primary} />
                )
              }
            />
          </Box>
        )}

        {/* Register link */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          marginTop="l"
        >
          <Text variant="bodySmall">Don't have an account? </Text>
          <Touchable onPress={() => router.push('/(auth)/register')}>
            <Text variant="bodySmall" color="primary" fontFamily="Inter_600SemiBold">
              Sign Up
            </Text>
          </Touchable>
        </Box>

        {/* Legal Links */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          flexWrap="wrap"
          gap="s"
          marginTop="xl"
        >
          <Touchable onPress={() => router.push('/(modals)/legal?doc=terms')}>
            <Text variant="caption" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              Terms of Service
            </Text>
          </Touchable>
          <Text variant="caption" color="textMuted">•</Text>
          <Touchable onPress={() => router.push('/(modals)/legal?doc=privacy')}>
            <Text variant="caption" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              Privacy Policy
            </Text>
          </Touchable>
          <Text variant="caption" color="textMuted">•</Text>
          <Touchable onPress={() => router.push('/(modals)/legal?doc=disclaimer')}>
            <Text variant="caption" color="textMuted" style={{ textDecorationLine: 'underline' }}>
              Medical Disclaimer
            </Text>
          </Touchable>
        </Box>
      </Box>
    </Screen>
  );
}
