import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Touchable } from '@/components/primitives/Touchable';
import { useAuth } from '../hooks/useAuth';
import { registerSchema } from '@/utils/validation';
import { router } from 'expo-router';
import { CheckIcon, EnvelopeIcon, LockIcon } from 'phosphor-react-native';
import { useTheme } from '@shopify/restyle';
import { type Theme } from '@/theme/theme';
import { LEGAL_POLICY_VERSION } from '@/content/legalDocuments';

function ConsentCheckbox({
  label,
  checked,
  onToggle,
  children,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme<Theme>();
  return (
    <Box flexDirection="row" alignItems="flex-start" gap="s">
      <Touchable
        onPress={onToggle}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
      >
        <Box
          width={22}
          height={22}
          borderRadius="s"
          borderWidth={1.5}
          borderColor={checked ? 'primary' : 'border'}
          backgroundColor={checked ? 'primary' : 'surfaceElevated'}
          alignItems="center"
          justifyContent="center"
          marginTop="xs"
        >
          {checked && <CheckIcon size={14} color={theme.colors.textInverse} weight="bold" />}
        </Box>
      </Touchable>
      {/* Not one accessible element, so a screen reader can still reach the links in the text. */}
      <Pressable onPress={onToggle} accessible={false} style={{ flex: 1 }}>
        {children}
      </Pressable>
    </Box>
  );
}

export function RegisterScreen() {
  const theme = useTheme<Theme>();
  const { signUp, loading, error, clearError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [healthAiConsent, setHealthAiConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleRegister = async () => {
    clearError();
    setInfoMessage(null);
    setFieldErrors({});
    setConsentError(null);

    const result = registerSchema.safeParse({ email, password, confirmPassword });
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as string;
        errors[field] = issue.message;
      });
      setFieldErrors(errors);
      return;
    }

    if (!ageConfirmed || !termsAccepted || !healthAiConsent) {
      setConsentError(
        'Please confirm your age, accept the Terms & Privacy Policy, and provide explicit consent for health & AI processing to continue.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    try {
      const data = await signUp(email, password, {
        accepted_terms_at: nowIso,
        accepted_privacy_at: nowIso,
        accepted_health_ai_consent_at: nowIso,
        age_confirmed_at: nowIso,
        legal_policy_version: LEGAL_POLICY_VERSION,
      });
      if (data?.session) {
        router.replace('/(auth)/onboarding');
      } else if (data?.user) {
        setInfoMessage('Account created successfully! Please check your email to confirm your account before signing in.');
      }
    } catch {
      // Error is set in the hook
    }
  };

  return (
    <Screen scrollable safeTop backgroundColor="mainBackground">
      <Box flex={1} justifyContent="center" paddingHorizontal="m">
        {/* Header */}
        <Box alignItems="center" marginBottom="2xl">
          <Text variant="h1" color="primary" marginBottom="xs">
            Create Account
          </Text>
          <Text variant="bodySmall" textAlign="center">
            Start your pregnancy journey with AI guidance
          </Text>
        </Box>

        {/* Info / Success banner */}
        {infoMessage && (
          <Box backgroundColor="success" borderRadius="m" padding="m" marginBottom="m">
            <Text variant="bodySmall" color="textInverse">
              {infoMessage}
            </Text>
          </Box>
        )}

        {/* Error banner */}
        {error && (
          <Box backgroundColor="error" borderRadius="m" padding="m" marginBottom="m">
            <Text variant="bodySmall" color="textInverse">
              {error}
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
          placeholder="Min. 6 characters"
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
          secureTextEntry
          leftIcon={
            <LockIcon size={20} color={theme.colors.textMuted} />
          }
        />

        <Input
          label="Confirm Password"
          placeholder="Re-enter password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          error={fieldErrors.confirmPassword}
          secureTextEntry
          leftIcon={
            <LockIcon size={20} color={theme.colors.textMuted} />
          }
        />

        {/* Age Gate & Explicit Consents */}
        <Box
          backgroundColor="surfaceElevated"
          borderRadius="l"
          padding="m"
          borderWidth={1}
          borderColor={consentError ? 'error' : 'border'}
          gap="m"
          marginBottom="m"
        >
          <ConsentCheckbox
            label="I confirm that I am at least 18 years old, or the age of majority in my jurisdiction"
            checked={ageConfirmed}
            onToggle={() => setAgeConfirmed((v) => !v)}
          >
            <Text variant="caption" color="textSecondary">
              I confirm that I am at least 18 years old (or the age of majority in my jurisdiction).
            </Text>
          </ConsentCheckbox>

          <ConsentCheckbox
            label="I agree to the Terms of Service and Privacy Policy"
            checked={termsAccepted}
            onToggle={() => setTermsAccepted((v) => !v)}
          >
            <Text variant="caption" color="textSecondary">
              I agree to the{' '}
              <Text
                variant="caption"
                color="primary"
                weight="semibold"
                style={{ textDecorationLine: 'underline' }}
                onPress={() => router.push('/(modals)/legal?doc=terms')}
              >
                Terms of Service
              </Text>{' '}
              and{' '}
              <Text
                variant="caption"
                color="primary"
                weight="semibold"
                style={{ textDecorationLine: 'underline' }}
                onPress={() => router.push('/(modals)/legal?doc=privacy')}
              >
                Privacy Policy
              </Text>
              .
            </Text>
          </ConsentCheckbox>

          <ConsentCheckbox
            // The whole sentence: consent must not be given on a shortened version of it.
            label="I explicitly consent to NurtureAI processing my pregnancy and wellness data and sending chat and meal-photo inputs to third-party AI providers, Google Gemini and Groq, for informational guidance, and I acknowledge the Medical and AI Disclaimer"
            checked={healthAiConsent}
            onToggle={() => setHealthAiConsent((v) => !v)}
          >
            <Text variant="caption" color="textSecondary">
              I explicitly consent to NurtureAI processing my pregnancy & wellness data and sending chat and meal-photo inputs to third-party AI providers (Google Gemini / Groq) for informational guidance, and I acknowledge the{' '}
              <Text
                variant="caption"
                color="primary"
                weight="semibold"
                style={{ textDecorationLine: 'underline' }}
                onPress={() => router.push('/(modals)/legal?doc=disclaimer')}
              >
                Medical & AI Disclaimer
              </Text>
              .
            </Text>
          </ConsentCheckbox>

          {consentError && (
            <Text variant="caption" color="error">
              {consentError}
            </Text>
          )}
        </Box>

        <Button
          title="Create Account"
          onPress={handleRegister}
          loading={loading}
          variant="primary"
          size="lg"
        />

        {/* Back to login */}
        <Box
          flexDirection="row"
          justifyContent="center"
          alignItems="center"
          marginTop="l"
        >
          <Text variant="bodySmall">Already have an account? </Text>
          <Touchable onPress={() => router.back()}>
            <Text variant="bodySmall" color="primary" weight="semibold">
              Sign In
            </Text>
          </Touchable>
        </Box>
      </Box>
    </Screen>
  );
}
