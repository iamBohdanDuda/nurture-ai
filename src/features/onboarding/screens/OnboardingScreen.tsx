import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  Alert,
  FlatList,
  type LayoutChangeEvent,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeInRight } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/layout/Screen';
import { Box, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CalendarPicker } from '@/components/ui/CalendarPicker';
import { Touchable } from '@/components/primitives/Touchable';
import { GradientButton } from '@/components/ui/GradientComponents';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useAuthStore } from '@/stores/authStore';
import { authService } from '@/features/auth/services/authService';
import { DIETARY_PREFERENCES, HEALTH_CONDITIONS } from '@/utils/pregnancy';
import { type Theme, GRADIENTS } from '@/theme/theme';
import {
  BowlFoodIcon,
  CalendarIcon,
  CheckIcon,
  FirstAidIcon,
  FlowerLotusIcon,
  HeartIcon,
  IdentificationCardIcon,
} from 'phosphor-react-native';

const DIET_COLORS = [
  { bg: '#F0FFF4', border: '#9AE6B4' }, // mint
  { bg: '#FFF5F7', border: '#FBB6CE' }, // pink
  { bg: '#FAF5FF', border: '#D6BCFA' }, // lavender
  { bg: '#E0F7FA', border: '#80DEEA' }, // teal
  { bg: '#FFF8E1', border: '#FFD54F' }, // gold
  { bg: '#FFF0ED', border: '#FFC4B4' }, // coral
  { bg: '#FFECD2', border: '#FFD8A8' }, // peach
  { bg: '#EBF8FF', border: '#90CDF4' }, // sky
  { bg: '#F0FFF4', border: '#68D391' }, // green
];

const HEALTH_COLORS = [
  { bg: '#FFF5F7', border: '#FBB6CE' },
  { bg: '#FFF8E1', border: '#FFD54F' },
  { bg: '#EBF8FF', border: '#90CDF4' },
  { bg: '#FAF5FF', border: '#D6BCFA' },
  { bg: '#FFECD2', border: '#FFD8A8' },
  { bg: '#E0F7FA', border: '#80DEEA' },
  { bg: '#F0FFF4', border: '#9AE6B4' },
];

export function OnboardingScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const fallbackPageWidth = Math.max(windowWidth - insets.left - insets.right, 0);
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const pageWidth = measuredWidth !== null && measuredWidth > 0 ? measuredWidth : fallbackPageWidth;
  const flatListRef = useRef<FlatList>(null);
  const { currentStep, totalSteps, data, updateData, nextStep, prevStep, complete } =
    useOnboardingStore();
  const { setUser, setOnboardingComplete } = useAuthStore();
  const currentStepRef = useRef(currentStep);
  currentStepRef.current = currentStep;

  useEffect(() => {
    if (pageWidth > 0) {
      flatListRef.current?.scrollToOffset({
        offset: currentStepRef.current * pageWidth,
        animated: false,
      });
    }
  }, [pageWidth]);

  const handlePagesLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && nextWidth !== measuredWidth) {
      setMeasuredWidth(nextWidth);
    }
  };

  const goToStep = (index: number) => {
    flatListRef.current?.scrollToIndex({ index, animated: true });
  };

  const handleNext = () => {
    if (currentStep < totalSteps - 1) {
      nextStep();
      goToStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      prevStep();
      goToStep(currentStep - 1);
    }
  };

  const handleComplete = async () => {
    try {
      const session = useAuthStore.getState().session;
      if (!session?.user) return;

      const startDate = data.pregnancyStartDate ?? new Date();
      const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
      const profile = await authService.createUserProfile({
        id: session.user.id,
        email: session.user.email ?? '',
        first_name: data.firstName,
        pregnancy_start_date: format(startDate, 'yyyy-MM-dd'),
        blood_type: data.bloodType || null,
        emergency_contact: data.emergencyContact || null,
        accepted_terms_at: typeof meta.accepted_terms_at === 'string' ? meta.accepted_terms_at : null,
        accepted_privacy_at: typeof meta.accepted_privacy_at === 'string' ? meta.accepted_privacy_at : null,
        accepted_health_ai_consent_at: typeof meta.accepted_health_ai_consent_at === 'string' ? meta.accepted_health_ai_consent_at : null,
        age_confirmed_at: typeof meta.age_confirmed_at === 'string' ? meta.age_confirmed_at : null,
        legal_policy_version: typeof meta.legal_policy_version === 'string' ? meta.legal_policy_version : null,
      });

      await authService.initUserMemory(session.user.id);
      setUser(profile);
      setOnboardingComplete(true);
      complete();
      router.replace('/(tabs)/home');
    } catch (err: any) {
      console.warn('Onboarding completion failed:', err);
      Alert.alert('Could not finish setup', err?.message ?? 'Please check your connection and try again.');
    }
  };

  const steps = [
    // Step 1: Welcome + Name
    <Box key="name" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        {/* Botanical illustration placeholder */}
        <Box alignItems="center" marginBottom="l">
          <Box
            width={140}
            height={140}
            borderRadius="full"
            alignItems="center"
            justifyContent="center"
            style={{ overflow: 'hidden' }}
          >
            <LinearGradient
              colors={GRADIENTS.headerSubtle}
              style={{
                width: 140,
                height: 140,
                borderRadius: 70,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FlowerLotusIcon size={64} color={theme.colors.primary} weight="fill" />
            </LinearGradient>
          </Box>
        </Box>

        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="s">
          <Text variant="h1" color="primary" textAlign="center" style={{ flexShrink: 1 }}>
            Welcome!
          </Text>
          <HeartIcon size={24} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="body" textAlign="center" marginBottom="xl" color="textSecondary">
          Let's personalize your journey. What should we call you?
        </Text>
        <Input
          label="Your Name"
          placeholder="e.g. Sarah"
          value={data.firstName}
          onChangeText={(text) => updateData({ firstName: text })}
          autoFocus
        />
      </Animated.View>
    </Box>,

    // Step 2: Pregnancy Start Date
    <Box key="date" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="xs">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            When did your pregnancy begin?
          </Text>
          <CalendarIcon size={20} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="m" color="textSecondary">
          Select date on the calendar below. We'll calculate your due date.
        </Text>
        <CalendarPicker
          selectedDate={data.pregnancyStartDate}
          onSelectDate={(date) => updateData({ pregnancyStartDate: date })}
        />
      </Animated.View>
    </Box>,

    // Step 3: Dietary Preferences (multi-hue chips)
    <Box key="diet" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="s">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            Dietary Preferences
          </Text>
          <BowlFoodIcon size={20} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="l" color="textSecondary">
          Select all that apply. This helps our AI give better nutrition advice.
        </Text>
        <Box flexDirection="row" flexWrap="wrap" gap="s">
          {DIETARY_PREFERENCES.map((pref, index) => {
            const selected = data.dietaryPreferences.includes(pref);
            const colorPair = DIET_COLORS[index % DIET_COLORS.length];
            return (
              <Touchable
                key={pref}
                onPress={() => {
                  const updated = selected
                    ? data.dietaryPreferences.filter((p) => p !== pref)
                    : [...data.dietaryPreferences, pref];
                  updateData({ dietaryPreferences: updated });
                }}
              >
                <Box
                  borderRadius="full"
                  paddingHorizontal="m"
                  paddingVertical="s"
                  borderWidth={selected ? 2 : 1}
                  style={{
                    backgroundColor: selected ? colorPair.border : colorPair.bg,
                    borderColor: colorPair.border,
                  }}
                >
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    {selected && <CheckIcon size={14} color="#FFFFFF" weight="bold" />}
                    <Text
                      variant="bodySmall"
                      fontFamily={selected ? 'Inter_600SemiBold' : 'Inter_400Regular'}
                      style={{
                        color: selected ? '#FFFFFF' : theme.colors.textPrimary,
                      }}
                    >
                      {pref}
                    </Text>
                  </Box>
                </Box>
              </Touchable>
            );
          })}
        </Box>
      </Animated.View>
    </Box>,

    // Step 4: Health Conditions (multi-hue chips)
    <Box key="health" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="s">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            Any Health Conditions?
          </Text>
          <FirstAidIcon size={20} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="l" color="textSecondary">
          This helps us provide safer recommendations.
        </Text>
        <Box flexDirection="row" flexWrap="wrap" gap="s">
          {HEALTH_CONDITIONS.map((condition, index) => {
            const selected = data.healthConditions.includes(condition);
            const colorPair = HEALTH_COLORS[index % HEALTH_COLORS.length];
            return (
              <Touchable
                key={condition}
                onPress={() => {
                  const updated = selected
                    ? data.healthConditions.filter((c) => c !== condition)
                    : [...data.healthConditions, condition];
                  updateData({ healthConditions: updated });
                }}
              >
                <Box
                  borderRadius="full"
                  paddingHorizontal="m"
                  paddingVertical="s"
                  borderWidth={selected ? 2 : 1}
                  style={{
                    backgroundColor: selected ? colorPair.border : colorPair.bg,
                    borderColor: colorPair.border,
                  }}
                >
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    {selected && <CheckIcon size={14} color="#FFFFFF" weight="bold" />}
                    <Text
                      variant="bodySmall"
                      fontFamily={selected ? 'Inter_600SemiBold' : 'Inter_400Regular'}
                      style={{
                        color: selected ? '#FFFFFF' : theme.colors.textPrimary,
                      }}
                    >
                      {condition}
                    </Text>
                  </Box>
                </Box>
              </Touchable>
            );
          })}
        </Box>
      </Animated.View>
    </Box>,

    // Step 5: Emergency & Health Pass Info
    <Box key="health_card" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="s">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            Pregnancy Card Info
          </Text>
          <IdentificationCardIcon size={20} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="m" color="textSecondary">
          Optional emergency details for your digital health pass.
        </Text>

        <Text variant="label" marginBottom="xs" color="textSecondary">
          Blood Type
        </Text>
        <Box flexDirection="row" flexWrap="wrap" gap="s" marginBottom="m">
          {['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-'].map((bt) => {
            const isSelected = data.bloodType === bt;
            return (
              <Touchable key={bt} onPress={() => updateData({ bloodType: bt })}>
                <Box
                  width={56}
                  height={48}
                  borderRadius="m"
                  alignItems="center"
                  justifyContent="center"
                  borderWidth={isSelected ? 2 : 1}
                  style={{
                    backgroundColor: isSelected ? theme.colors.primary : theme.colors.inputBackground,
                    borderColor: isSelected ? theme.colors.primary : theme.colors.border,
                  }}
                >
                  <Text
                    variant="label"
                    fontFamily="Inter_600SemiBold"
                    color={isSelected ? 'textInverse' : 'textPrimary'}
                  >
                    {bt}
                  </Text>
                </Box>
              </Touchable>
            );
          })}
        </Box>

        <Input
          label="Emergency Contact Phone"
          placeholder="e.g. +1 (555) 019-2831"
          value={data.emergencyContact ?? ''}
          onChangeText={(text) => updateData({ emergencyContact: text })}
          keyboardType="phone-pad"
        />

        <Touchable onPress={handleComplete} style={{ marginTop: 12, alignItems: 'center' }}>
          <Text variant="caption" color="textMuted">
            Skip this step
          </Text>
        </Touchable>
      </Animated.View>
    </Box>,
  ];

  const isLastStep = currentStep === totalSteps - 1;
  const canProceed =
    (currentStep === 0 && data.firstName.length > 0) ||
    (currentStep === 1 && data.pregnancyStartDate !== null) ||
    currentStep >= 2;

  return (
    <Screen scrollable={false} padded={false} safeBottom={false} hasTabBar={false} backgroundColor="mainBackground">
      {/* Animated Progress Dots */}
      <Box
        flexDirection="row"
        justifyContent="center"
        paddingTop="l"
        paddingBottom="s"
        gap="s"
      >
        {Array.from({ length: totalSteps }).map((_, i) => (
          <Box
            key={i}
            height={6}
            borderRadius="full"
            style={{
              width: i === currentStep ? 28 : 8,
              overflow: 'hidden',
            }}
          >
            {i === currentStep ? (
              <LinearGradient
                colors={GRADIENTS.primary}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1, borderRadius: 9999 }}
              />
            ) : (
              <Box
                flex={1}
                borderRadius="full"
                backgroundColor={i < currentStep ? 'primaryLight' : 'border'}
              />
            )}
          </Box>
        ))}
      </Box>

      {/* Steps List */}
      <Box flex={1} testID="onboarding-pages-container" onLayout={handlePagesLayout}>
        <FlatList
          ref={flatListRef}
          data={steps}
          extraData={pageWidth}
          getItemLayout={(_, index) => ({
            length: pageWidth,
            offset: pageWidth * index,
            index,
          })}
          renderItem={({ item }) => (
            <ScrollView
              style={{ width: pageWidth }}
              contentContainerStyle={{
                flexGrow: 1,
                alignItems: 'stretch',
                justifyContent: 'center',
                paddingVertical: 16,
              }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {item}
            </ScrollView>
          )}
          horizontal
          pagingEnabled
          scrollEnabled={false}
          // Default 'never' swallows the first tap while a step's text input has focus,
          // so "Skip this step" only worked on a second tap.
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, index) => index.toString()}
        />
      </Box>

      {/* Navigation buttons */}
      <Box
        paddingHorizontal="m"
        paddingTop="s"
        backgroundColor="mainBackground"
        style={{ paddingBottom: Math.max(insets.bottom + 8, 16) }}
        flexDirection="row"
        gap="m"
      >
        {currentStep > 0 && (
          <Box flex={1} style={{ minWidth: 0 }}>
            <Button title="Back" onPress={handleBack} variant="ghost" size="lg" />
          </Box>
        )}
        <Box flex={1} style={{ minWidth: 0 }}>
          <Touchable
            onPress={isLastStep ? handleComplete : handleNext}
            disabled={!canProceed}
            activeScale={0.97}
            width="100%"
            style={{ width: '100%' }}
          >
            <Box
              width="100%"
              style={{ overflow: 'hidden', borderRadius: 16, opacity: canProceed ? 1 : 0.5 }}
            >
              <GradientButton preset="primary" height={56} borderRadius={16}>
                <Text variant="button" color="textInverse" numberOfLines={1}>
                  {isLastStep ? "Let's Go!" : 'Continue'}
                </Text>
              </GradientButton>
            </Box>
          </Touchable>
        </Box>
      </Box>
    </Screen>
  );
}
