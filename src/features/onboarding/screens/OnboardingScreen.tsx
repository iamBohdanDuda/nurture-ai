import React, { useEffect, useRef, useState } from 'react';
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
import {
  DatingMethodSelector,
  buildDatingPayload,
} from '@/components/pregnancy/DatingMethodSelector';
import { Touchable } from '@/components/primitives/Touchable';
import { GradientButton } from '@/components/ui/GradientComponents';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useAuthStore } from '@/stores/authStore';
import { authService } from '@/features/auth/services/authService';
import {
  DIETARY_PREFERENCES,
  HEALTH_CONDITIONS,
  hasGdmCondition,
  hasHypertensionCondition,
} from '@/utils/pregnancy';
import { defaultBabyLabels, resolveBabyLabels } from '@/utils/date';
import { type MultiplesType } from '@/types/database';
import { type Theme, GRADIENTS } from '@/theme/theme';
import {
  BabyIcon,
  BowlFoodIcon,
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

  const datingPayload = buildDatingPayload({
    datingSource: data.datingSource ?? 'lmp',
    obLockEnabled: Boolean(data.obLockEnabled),
    pregnancyStartDate: data.pregnancyStartDate,
    dueDate: data.dueDate,
    ultrasoundDate: data.ultrasoundDate ?? null,
    ultrasoundGaWeeks: data.ultrasoundGaWeeks ?? 8,
    ultrasoundGaDays: data.ultrasoundGaDays ?? 0,
  });

  const [prePregWeightInput, setPrePregWeightInput] = useState(
    data.prePregnancyWeightKg ? String(data.prePregnancyWeightKg) : ''
  );
  const [heightInput, setHeightInput] = useState(data.heightCm ? String(data.heightCm) : '');

  const buildInitialMemory = (
    babyCount: 1 | 2 | 3,
    babyLabels: string[],
    multiplesType: MultiplesType | null,
    conditions: string[],
    diet: string[]
  ): string => {
    const sections: string[] = [];
    if (babyCount > 1) {
      const typeNote = multiplesType && multiplesType !== 'unknown' ? ` (${multiplesType.toUpperCase()})` : '';
      sections.push(`## Profile\n- Carrying ${babyCount} babies${typeNote}: ${babyLabels.join(', ')}.`);
    }
    const cleanConditions = conditions.filter((c) => c !== 'None of the above');
    if (cleanConditions.length) {
      sections.push(`## Medical & Safety\n${cleanConditions.map((c) => `- ${c}`).join('\n')}`);
    }
    if (diet.length) {
      sections.push(`## Preferences & Lifestyle\n- Dietary preferences: ${diet.join(', ')}.`);
    }
    return sections.length ? sections.join('\n\n') : 'No history yet.';
  };

  const handleComplete = async () => {
    try {
      const session = useAuthStore.getState().session;
      if (!session?.user) return;

      const resolvedDating = datingPayload ?? {
        pregnancy_start_date: new Date().toISOString().slice(0, 10),
        dating_source: 'lmp' as const,
        locked_due_date: null,
        ultrasound_date: null,
        ultrasound_ga_days: null,
        ob_lock_enabled: false,
      };
      const babyCount = data.babyCount ?? 1;
      const babyLabels = resolveBabyLabels(babyCount, data.babyLabels);
      const multiplesType = babyCount > 1 ? data.multiplesType ?? 'unknown' : null;
      const healthConditions = data.healthConditions.filter((c) => c !== 'None of the above');
      const dietaryPreferences = data.dietaryPreferences;
      const parsedWeight = parseFloat(prePregWeightInput);
      const prePregnancyWeightKg =
        Number.isFinite(parsedWeight) && parsedWeight >= 25 && parsedWeight <= 350 ? parsedWeight : data.prePregnancyWeightKg ?? null;
      const parsedHeight = parseFloat(heightInput);
      const heightCm =
        Number.isFinite(parsedHeight) && parsedHeight >= 100 && parsedHeight <= 230 ? parsedHeight : data.heightCm ?? null;

      const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
      const profile = await authService.createUserProfile({
        id: session.user.id,
        email: session.user.email ?? '',
        first_name: data.firstName,
        pregnancy_start_date: resolvedDating.pregnancy_start_date,
        dating_source: resolvedDating.dating_source,
        locked_due_date: resolvedDating.locked_due_date,
        ultrasound_date: resolvedDating.ultrasound_date,
        ultrasound_ga_days: resolvedDating.ultrasound_ga_days,
        ob_lock_enabled: resolvedDating.ob_lock_enabled,
        baby_count: babyCount,
        baby_labels: babyLabels,
        multiples_type: multiplesType,
        pregnancy_status: 'active',
        size_display_mode: 'clinical',
        health_conditions: healthConditions,
        dietary_preferences: dietaryPreferences,
        pre_pregnancy_weight_kg: prePregnancyWeightKg,
        height_cm: heightCm,
        glucose_unit: data.glucoseUnit ?? 'mg/dL',
        blood_type: data.bloodType || null,
        emergency_contact: data.emergencyContact || null,
        accepted_terms_at: typeof meta.accepted_terms_at === 'string' ? meta.accepted_terms_at : null,
        accepted_privacy_at: typeof meta.accepted_privacy_at === 'string' ? meta.accepted_privacy_at : null,
        accepted_health_ai_consent_at: typeof meta.accepted_health_ai_consent_at === 'string' ? meta.accepted_health_ai_consent_at : null,
        age_confirmed_at: typeof meta.age_confirmed_at === 'string' ? meta.age_confirmed_at : null,
        legal_policy_version: typeof meta.legal_policy_version === 'string' ? meta.legal_policy_version : null,
      });

      const initialMemory = buildInitialMemory(babyCount, babyLabels, multiplesType, data.healthConditions, dietaryPreferences);
      await authService.initUserMemory(session.user.id, initialMemory);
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

    // Step 2: Due Date / Ultrasound OB-Lock / LMP
    <Box key="date" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" marginBottom="xs">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            How should we track your timeline?
          </Text>
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="m" color="textSecondary">
          Lock your doctor's due date, enter an ultrasound scan, or start from your last period.
        </Text>
        <DatingMethodSelector
          value={{
            datingSource: data.datingSource ?? 'lmp',
            obLockEnabled: Boolean(data.obLockEnabled),
            pregnancyStartDate: data.pregnancyStartDate,
            dueDate: data.dueDate,
            ultrasoundDate: data.ultrasoundDate ?? null,
            ultrasoundGaWeeks: data.ultrasoundGaWeeks ?? 8,
            ultrasoundGaDays: data.ultrasoundGaDays ?? 0,
          }}
          onChange={(next) => updateData(next)}
        />
      </Animated.View>
    </Box>,

    // Step 3: Singleton / Twins / Triplets
    <Box key="multiples" width="100%" paddingHorizontal="m">
      <Animated.View entering={FadeInRight.duration(400)}>
        <Box flexDirection="row" alignItems="center" justifyContent="center" gap="xs" marginBottom="s">
          <Text variant="h2" textAlign="center" style={{ flexShrink: 1 }}>
            How many babies?
          </Text>
          <BabyIcon size={22} color={theme.colors.primary} weight="fill" />
        </Box>
        <Text variant="bodySmall" textAlign="center" marginBottom="l" color="textSecondary">
          Kick counting, delivery planning windows, and weight-gain curves adapt automatically for twins and triplets.
        </Text>

        <Box flexDirection="row" gap="s" marginBottom="m">
          {([
            { count: 1 as const, label: 'One baby', hint: 'Singleton' },
            { count: 2 as const, label: 'Twins', hint: 'Baby A & B' },
            { count: 3 as const, label: 'Triplets', hint: 'A, B & C' },
          ]).map((opt) => {
            const selected = (data.babyCount ?? 1) === opt.count;
            return (
              <Touchable
                key={opt.count}
                style={{ flex: 1 }}
                flex={1}
                onPress={() =>
                  updateData({
                    babyCount: opt.count,
                    babyLabels: defaultBabyLabels(opt.count),
                    multiplesType:
                      opt.count === 1 ? null : opt.count === 3 ? 'triplets_unspecified' : data.multiplesType ?? 'unknown',
                  })
                }
              >
                <Box
                  alignItems="center"
                  paddingVertical="m"
                  paddingHorizontal="s"
                  borderRadius="l"
                  borderWidth={selected ? 2 : 1}
                  backgroundColor={selected ? 'primaryLight' : 'surfaceElevated'}
                  borderColor={selected ? 'primary' : 'border'}
                >
                  <Text variant="label" weight="bold" color={selected ? 'primaryDark' : 'textPrimary'}>
                    {opt.label}
                  </Text>
                  <Text variant="micro" color="textSecondary" marginTop="xs">
                    {opt.hint}
                  </Text>
                </Box>
              </Touchable>
            );
          })}
        </Box>

        {(data.babyCount ?? 1) === 2 && (
          <Box gap="s" marginTop="s">
            <Text variant="label" color="textSecondary">
              Twin type (optional — shown on ultrasound report)
            </Text>
            <Box flexDirection="row" flexWrap="wrap" gap="s">
              {([
                { value: 'dcda' as const, label: 'DCDA (separate placentas)' },
                { value: 'mcda' as const, label: 'MCDA (shared placenta)' },
                { value: 'mcma' as const, label: 'MCMA (shared sac)' },
                { value: 'unknown' as const, label: 'Not sure yet' },
              ]).map((opt) => {
                const selected = (data.multiplesType ?? 'unknown') === opt.value;
                return (
                  <Touchable key={opt.value} onPress={() => updateData({ multiplesType: opt.value })}>
                    <Box
                      borderRadius="full"
                      paddingHorizontal="m"
                      paddingVertical="s"
                      borderWidth={selected ? 2 : 1}
                      backgroundColor={selected ? 'accentLight' : 'surfaceElevated'}
                      borderColor={selected ? 'accent' : 'border'}
                    >
                      <Text
                        variant="caption"
                        weight={selected ? 'bold' : 'regular'}
                        color={selected ? 'accent' : 'textPrimary'}
                      >
                        {opt.label}
                      </Text>
                    </Box>
                  </Touchable>
                );
              })}
            </Box>
            <Text variant="caption" color="textMuted" marginTop="xs">
              General planning window: ~36–37 weeks for twins (37–38w DCDA, 36–37w MCDA). Always confirm your plan with your OB or MFM.
            </Text>
          </Box>
        )}

        {(data.babyCount ?? 1) === 3 && (
          <Box
            backgroundColor="warmSurfaceSoft"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
          >
            <Text variant="bodySmall" color="textSecondary">
              Triplet pregnancies typically deliver around 32–34 weeks under close OB/MFM care. The kick counter will track each baby separately.
            </Text>
          </Box>
        )}

        {(data.babyCount ?? 1) >= 2 && (
          <Box gap="s" marginTop="m">
            <Text variant="label" color="textSecondary">
              Baby names or labels (optional)
            </Text>
            <Text variant="caption" color="textMuted">
              Leave blank to keep {defaultBabyLabels((data.babyCount ?? 1) as 1 | 2 | 3).join(', ')}.
            </Text>
            {defaultBabyLabels((data.babyCount ?? 1) as 1 | 2 | 3).map((fallback, index) => (
              <Input
                key={fallback}
                label={fallback}
                placeholder={`e.g. ${fallback}`}
                value={data.babyLabels?.[index] === fallback ? '' : (data.babyLabels?.[index] ?? '')}
                onChangeText={(text) => {
                  const next = [...defaultBabyLabels((data.babyCount ?? 1) as 1 | 2 | 3)];
                  for (let i = 0; i < next.length; i += 1) {
                    if (data.babyLabels?.[i]) next[i] = data.babyLabels[i];
                  }
                  next[index] = text;
                  updateData({ babyLabels: next });
                }}
                maxLength={24}
              />
            ))}
          </Box>
        )}
      </Animated.View>
    </Box>,

    // Step 4: Dietary Preferences (multi-hue chips)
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
                      weight={selected ? 'semibold' : 'regular'}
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
                  const updated =
                    condition === 'None of the above'
                      ? selected
                        ? []
                        : ['None of the above']
                      : selected
                        ? data.healthConditions.filter((c) => c !== condition)
                        : [...data.healthConditions.filter((c) => c !== 'None of the above'), condition];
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
                      weight={selected ? 'semibold' : 'regular'}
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
        {(hasGdmCondition(data.healthConditions) || hasHypertensionCondition(data.healthConditions)) && (
          <Box
            backgroundColor="warmSurfaceSoft"
            borderRadius="l"
            padding="m"
            borderWidth={1}
            borderColor="border"
            marginTop="m"
          >
            <Text variant="caption" color="textSecondary">
              {hasGdmCondition(data.healthConditions) && hasHypertensionCondition(data.healthConditions)
                ? 'We will prioritize your Glucose diary (with 1h/2h post-meal timer) and Blood Pressure tracker on the Track tab.'
                : hasGdmCondition(data.healthConditions)
                  ? 'We will prioritize your Glucose diary with 1h/2h post-meal timers and doctor report export on the Track tab.'
                  : 'We will prioritize your Blood Pressure tracker with symptom checks and doctor report export on the Track tab.'}
            </Text>
          </Box>
        )}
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
                    weight="semibold"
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

        <Box flexDirection="row" gap="s" marginTop="xs">
          <Box flex={1}>
            <Input
              label="Pre-pregnancy Weight (kg)"
              placeholder="Optional"
              value={prePregWeightInput}
              onChangeText={setPrePregWeightInput}
              keyboardType="decimal-pad"
            />
          </Box>
          <Box flex={1}>
            <Input
              label="Height (cm)"
              placeholder="Optional"
              value={heightInput}
              onChangeText={setHeightInput}
              keyboardType="numeric"
            />
          </Box>
        </Box>
        <Text variant="micro" color="textMuted" marginBottom="s">
          Used only to show optional IOM weight-gain reference bands (singleton & twins).
        </Text>

        <Touchable onPress={handleComplete} style={{ marginTop: 8, alignItems: 'center' }}>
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
    (currentStep === 1 && datingPayload !== null) ||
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
