import React, { useState } from 'react';
import { Modal, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen } from '@/components/layout/Screen';
import { Box, Text, Card } from '@/theme/restyleComponents';
import { CloseButton } from '@/components/layout/CloseButton';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { WaitingModeCard } from '@/components/pregnancy/WaitingModeCard';
import { PausedJourneyView } from '@/components/pregnancy/PausedJourneyView';
import { Touchable } from '@/components/primitives/Touchable';
import { usePregnancyWeek } from '@/hooks/usePregnancyWeek';
import { useAuthStore } from '@/stores/authStore';
import { getAllVitamins, useTrackingStore } from '@/stores/trackingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { reminderService } from '@/features/notifications/services/reminderService';
import {
  getMultipleWeekNote,
  getWeekInfo,
  hasGdmCondition,
  hasHypertensionCondition,
} from '@/utils/pregnancy';
import { defaultBabyLabels, formatDate, formatGaDays, formatTrimesterLabel, getDueDateWeekRange, resolveBabyLabels } from '@/utils/date';
import { BellIcon, CalendarIcon, CameraIcon, CaretRightIcon, ChatCircleDotsIcon, CheckIcon, DropIcon, ForkKnifeIcon, GiftIcon, HandIcon, HeartbeatIcon, InfoIcon, LockIcon, PersonIcon, PillIcon, PlantIcon, PlusIcon, RulerIcon, SparkleIcon, TestTubeIcon } from 'phosphor-react-native';
import { type Theme, GRADIENTS } from '@/theme/theme';

export function HomeScreen() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const {
    currentWeek,
    gestationalLabel,
    dueDate,
    effectiveStartDate,
    trimester,
    progress,
    daysRemaining,
    daysPastDue,
    daysToWindowStart,
    phase,
    isWaitingMode,
    datingSource,
    isObLocked,
    stillWaitingConfirmedAt,
    babyCount,
    babyLabels,
    isMultiple,
    expectedDeliveryWindow,
    isPausedLoss,
    sizeDisplayMode,
  } = usePregnancyWeek();
  const multipleNote = getMultipleWeekNote(currentWeek, babyCount);
  const showGdmShortcut = hasGdmCondition(user?.health_conditions);
  const showBpShortcut = hasHypertensionCondition(user?.health_conditions);
  const {
    todayCalories,
    todayWater,
    vitaminsTaken,
    customVitamins,
    hiddenDefaultVitamins,
    renamedDefaultVitamins,
    logWater,
    toggleVitamin,
  } = useTrackingStore();
  const waterGoal = useNotificationPreferencesStore((s) => s.daily_water_goal_ml);
  const calorieGoal = useNotificationPreferencesStore((s) => s.daily_calorie_goal);
  const weekInfo = getWeekInfo(currentWeek);
  const [showDueModal, setShowDueModal] = useState(false);
  const [isConfirmingWaiting, setIsConfirmingWaiting] = useState(false);
  const [showBabyNamesModal, setShowBabyNamesModal] = useState(false);
  const [babyNamesDraft, setBabyNamesDraft] = useState<string[]>(babyLabels);
  const [isSavingBabyNames, setIsSavingBabyNames] = useState(false);

  const handleOpenBabyNames = () => {
    setBabyNamesDraft(babyLabels);
    setShowBabyNamesModal(true);
  };

  const handleSaveBabyNames = async () => {
    if (!user?.id) return;
    setIsSavingBabyNames(true);
    try {
      const updated = await authService.updateUserProfile(user.id, {
        baby_labels: resolveBabyLabels(babyCount, babyNamesDraft),
      });
      setUser(updated);
      setShowBabyNamesModal(false);
    } catch (err: any) {
      Alert.alert('Not saved', err?.message ?? 'Could not save baby names right now.');
    } finally {
      setIsSavingBabyNames(false);
    }
  };

  const handleConfirmStillWaiting = async () => {
    if (!user?.id) return;
    try {
      setIsConfirmingWaiting(true);
      const updated = await authService.updateUserProfile(user.id, {
        still_waiting_confirmed_at: new Date().toISOString(),
      });
      setUser(updated);
    } catch (err) {
      console.warn('Failed to save waiting confirmation', err);
      Alert.alert('Not saved', 'Could not save your status right now. Please try again.');
    } finally {
      setIsConfirmingWaiting(false);
    }
  };

  const allVitamins = getAllVitamins({
    customVitamins,
    hiddenDefaultVitamins,
    renamedDefaultVitamins,
  });
  const pendingVitamins = allVitamins.filter((vitamin) => !vitaminsTaken.includes(vitamin.id));
  const currentVitamin = pendingVitamins[0] ?? null;
  const takenVitaminCount = allVitamins.length - pendingVitamins.length;
  const vitaminsPercent = allVitamins.length
    ? Math.round((takenVitaminCount / allVitamins.length) * 100)
    : 100;

  // Same saves as the Track tab; these taps used to change only the on-device totals
  const addWater = async () => {
    if (!user?.id) return;
    try {
      await trackingService.logWater(user.id, 250, waterGoal);
      logWater(250, undefined, waterGoal);
      reminderService
        .afterWaterLogged(user.id, useTrackingStore.getState().todayWater, waterGoal)
        .catch((error) => console.warn('Failed to update hydration nudges', error));
    } catch (err) {
      console.warn('Failed to save water log', err);
      Alert.alert('Not saved', 'Could not save this glass of water. Check your connection and try again.');
    }
  };

  const logVitamin = (vitamin: { id: string; name: string }) => {
    toggleVitamin(vitamin.id);
    if (!user?.id) return;
    trackingService
      .logVitamin(user.id, vitamin.name)
      .then(() =>
        reminderService
          .afterVitaminLogged(vitamin.id)
          .catch((error) => console.warn('Failed to update pill reminders', error))
      )
      .catch((err) => {
        console.warn('Failed to sync vitamin log', err);
        toggleVitamin(vitamin.id);
        Alert.alert('Not saved', 'Could not save this vitamin. Check your connection and try again.');
      });
  };

  const greeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const trimesterLabel = formatTrimesterLabel(trimester);
  const progressStatusText = isWaitingMode
    ? phase === 'extended'
      ? `+${daysPastDue}d past EDD · Check in`
      : `+${daysPastDue}d past EDD · Waiting`
    : isMultiple && !isObLocked
      ? daysToWindowStart > 0
        ? `${daysToWindowStart}d to ${expectedDeliveryWindow.label}`
        : `Window: ${expectedDeliveryWindow.label}`
      : daysRemaining === 0
        ? 'Estimated due date'
        : `${daysRemaining} days to go`;

  const waterPercent = Math.min(100, Math.round((todayWater / waterGoal) * 100));
  const waterGoalLabel = waterGoal % 1000 === 0 ? `${waterGoal / 1000}L` : `${waterGoal}ml`;
  const allVitaminsTaken = currentVitamin === null;

  const navigateToTrack = (tab: 'all' | 'symptoms' | 'meals' | 'kicks' | 'weight' | 'glucose' | 'bp', section?: 'weight') => {
    router.push({
      pathname: '/(tabs)/track',
      params: { tab, ...(section ? { section } : {}), focus: String(Date.now()) },
    } as any);
  };

  return (
    <Screen scrollable safeTop padded={false} backgroundColor="mainBackground">
      {/* Editorial Header */}
      <Animated.View entering={FadeInDown.duration(450).delay(80)}>
        <Box
          paddingHorizontal="m"
          paddingTop="s"
          paddingBottom="m"
          flexDirection="row"
          justifyContent="space-between"
          alignItems="center"
        >
          <Box flex={1}>
            <Text variant="overline" color="textSecondary">
              {greeting()},
            </Text>
            <Text variant="h1" color="textPrimary" marginTop="xs">
              {user?.first_name?.trim() || 'Welcome back'}
            </Text>
          </Box>

          <Touchable
            onPress={() => router.push('/(modals)/reminders')}
            activeScale={0.9}
            accessibilityRole="button"
            accessibilityLabel="Reminders and insights"
            style={{ marginRight: 8 }}
          >
            <Box
              width={40}
              height={40}
              borderRadius="full"
              backgroundColor="surfaceElevated"
              borderWidth={1}
              borderColor="border"
              alignItems="center"
              justifyContent="center"
            >
              <BellIcon size={19} color={theme.colors.primary} weight="fill" />
            </Box>
          </Touchable>

          {/* Calendar & Today Button */}
          <Touchable
            onPress={() => router.push('/(modals)/calendar' as any)}
            activeScale={0.92}
            accessibilityRole="button"
            accessibilityLabel={`Week ${gestationalLabel}, view pregnancy calendar`}
          >
            <Box
              flexDirection="row"
              alignItems="center"
              justifyContent="center"
              height={40}
              backgroundColor="surfaceElevated"
              paddingHorizontal="m"
              borderRadius="full"
              borderWidth={1}
              borderColor="border"
              style={{
                shadowColor: theme.colors.shadow,
                shadowOpacity: 0.04,
                shadowOffset: { width: 0, height: 2 },
                shadowRadius: 8,
                elevation: 1,
              }}
            >
              <CalendarIcon size={17} color={theme.colors.primary} style={{ marginRight: 6 }} />
              <Text variant="caption" weight="semibold" color="textPrimary">
                Week {gestationalLabel}
              </Text>
            </Box>
          </Touchable>
        </Box>
      </Animated.View>

      <Box paddingHorizontal="m">
        {isPausedLoss ? (
          <PausedJourneyView />
        ) : (
        <>
        {/* Fetal Development Milestone Card */}
        <Animated.View entering={FadeInUp.duration(550).delay(150)}>
          <Card
            variant="elevated"
            marginBottom="l"
            padding="l"
            style={{
              borderRadius: 28,
              borderWidth: 1,
              borderColor: 'rgba(239, 231, 220, 0.7)',
              backgroundColor: '#FFFFFF',
              overflow: 'hidden',
            }}
          >
            {/* Ambient Background Aura */}
            <LinearGradient
              colors={[theme.colors.peachSubtle, '#FFFFFF', theme.colors.peachSubtle]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />

            <Box alignItems="center">
              {/* Category Pill */}
              <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="m" flexWrap="wrap" justifyContent="center">
                <Box
                  backgroundColor="peachLight"
                  paddingHorizontal="m"
                  paddingVertical="xs"
                  borderRadius="full"
                >
                  <Text
                    variant="overline"
                    color="textSecondary"
                  >
                    WEEK {gestationalLabel} · {trimesterLabel}
                  </Text>
                </Box>
                {isMultiple && (
                  <Touchable
                    onPress={handleOpenBabyNames}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${babyCount === 2 ? 'twin' : 'triplet'} names`}
                  >
                    <Box
                      backgroundColor="primaryLight"
                      paddingHorizontal="s"
                      paddingVertical="xs"
                      borderRadius="full"
                    >
                      <Text variant="micro" weight="bold" color="primaryDark">
                        {babyCount === 2 ? 'TWINS' : 'TRIPLETS'} · {babyLabels.join(', ')}
                      </Text>
                    </Box>
                  </Touchable>
                )}
                {isObLocked && (
                  <Box
                    flexDirection="row"
                    alignItems="center"
                    gap="xs"
                    backgroundColor="accentLight"
                    paddingHorizontal="s"
                    paddingVertical="xs"
                    borderRadius="full"
                  >
                    <LockIcon size={11} color={theme.colors.accent} weight="fill" />
                    <Text variant="micro" weight="bold" color="accent">
                      OB-LOCKED
                    </Text>
                  </Box>
                )}
              </Box>

              {/* Concentric Ambient Stage for Fruit */}
              <Box
                position="relative"
                alignItems="center"
                justifyContent="center"
                marginBottom="m"
              >
                {/* Outer soft glow ring */}
                <Box
                  width={140}
                  height={140}
                  borderRadius="full"
                  backgroundColor="peachLight"
                  style={{ opacity: 0.45, position: 'absolute' }}
                />

                {/* Inner Stage */}
                <Box
                  width={116}
                  height={116}
                  borderRadius="full"
                  backgroundColor="white"
                  borderWidth={1.5}
                  borderColor="border"
                  alignItems="center"
                  justifyContent="center"
                  style={{
                    shadowColor: theme.colors.shadow,
                    shadowOpacity: 0.08,
                    shadowOffset: { width: 0, height: 6 },
                    shadowRadius: 16,
                    elevation: 3,
                  }}
                >
                  <LinearGradient
                    colors={[theme.colors.peachSubtle, '#FFFFFF']}
                    style={{
                      width: 110,
                      height: 110,
                      borderRadius: 55,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <PlantIcon size={52} color={theme.colors.primary} weight="fill" />
                  </LinearGradient>
                </Box>
              </Box>

              {/* Clinical measurement heading or optional size comparison */}
              <Text variant="overline" color="textSecondary">
                {sizeDisplayMode === 'comparison'
                  ? isMultiple
                    ? 'Approximate size per baby (singleton reference)'
                    : 'Approximate size comparison'
                  : isMultiple
                    ? `Estimated measurements · ${babyCount} babies`
                    : 'Estimated fetal measurements'}
              </Text>
              <Box
                flexDirection="row"
                alignItems="center"
                justifyContent="center"
                gap="xs"
                marginTop="xs"
                marginBottom="s"
              >
                {sizeDisplayMode === 'comparison' ? (
                  <>
                    <PlantIcon size={20} color={theme.colors.primary} weight="fill" />
                    <Text variant="h2" color="textPrimary" weight="bold">
                      {weekInfo.comparisonName}
                    </Text>
                  </>
                ) : (
                  <Text variant="h2" color="textPrimary" weight="bold">
                    {weekInfo.babyLength} · {weekInfo.babyWeight}
                  </Text>
                )}
              </Box>

              {/* Measurements Row */}
              <Box flexDirection="row" gap="s" alignItems="center" marginBottom="m" flexWrap="wrap" justifyContent="center">
                <Box
                  backgroundColor="warmSurfaceSoft"
                  paddingHorizontal="m"
                  paddingVertical="s"
                  borderRadius="full"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    <RulerIcon size={14} color={theme.colors.textPrimary} />
                    <Text variant="caption" color="textPrimary" weight="semibold">
                      {weekInfo.babyLength} ({weekInfo.lengthBasis.toUpperCase()})
                    </Text>
                  </Box>
                </Box>
                <Box
                  backgroundColor="warmSurfaceSoft"
                  paddingHorizontal="m"
                  paddingVertical="s"
                  borderRadius="full"
                  borderWidth={1}
                  borderColor="border"
                >
                  <Box flexDirection="row" alignItems="center" gap="xs">
                    <PersonIcon size={14} color={theme.colors.textPrimary} weight="fill" />
                    <Text variant="caption" color="textPrimary" weight="semibold">
                      {weekInfo.babyWeight}{isMultiple ? ' each' : ''}
                    </Text>
                  </Box>
                </Box>
              </Box>

              {/* Developmental Summary */}
              <Text
                variant="bodySmall"
                textAlign="center"
                color="textSecondary"
                style={{ maxWidth: '92%' }}
                marginBottom={multipleNote ? 's' : 'l'}
              >
                {weekInfo.description}
              </Text>

              {multipleNote && (
                <Box
                  backgroundColor="warmSurfaceSoft"
                  borderRadius="m"
                  padding="s"
                  borderWidth={1}
                  borderColor="border"
                  marginBottom="l"
                  width="100%"
                >
                  <Text variant="caption" color="textSecondary" textAlign="center">
                    {multipleNote}
                  </Text>
                </Box>
              )}

              {/* Pregnancy Journey Progress Track */}
              <Box width="100%">
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="xs">
                  <Text variant="caption" weight="semibold" color="primary">
                    {Math.round(progress)}% of your journey
                  </Text>
                  <Text variant="caption" color={isWaitingMode ? 'accent' : 'textMuted'} weight={isWaitingMode ? 'semibold' : 'regular'}>
                    {progressStatusText}
                  </Text>
                </Box>

                {/* Progress bar with milestones */}
                <Box
                  width="100%"
                  height={8}
                  backgroundColor="border"
                  borderRadius="full"
                  overflow="hidden"
                >
                  <LinearGradient
                    colors={GRADIENTS.progress}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{
                      height: 8,
                      borderRadius: 9999,
                      width: `${progress}%`,
                    }}
                  />
                </Box>

                {/* Trimester Milestone Indicators */}
                <Box flexDirection="row" justifyContent="space-between" width="100%" marginTop="xs">
                  <Text variant="micro" weight="regular" color="textMuted">
                    1st Trimester
                  </Text>
                  <Text variant="micro" weight="regular" color="textMuted">
                    2nd Trimester
                  </Text>
                  <Text variant="micro" weight="regular" color="textMuted">
                    3rd Trimester
                  </Text>
                </Box>
              </Box>
            </Box>
          </Card>
        </Animated.View>

        {/* Calm 40–42 Week Waiting Mode Card */}
        {isWaitingMode && (
          <Animated.View entering={FadeInUp.duration(450).delay(200)}>
            <WaitingModeCard
              gestationalLabel={gestationalLabel}
              daysPastDue={daysPastDue}
              phase={phase}
              stillWaitingConfirmedAt={stillWaitingConfirmedAt}
              onConfirmStillWaiting={handleConfirmStillWaiting}
              isSaving={isConfirmingWaiting}
            />
          </Animated.View>
        )}

        {/* Today's Daily Wellness — Interactive Cards */}
        <Animated.View entering={FadeInUp.duration(500).delay(250)}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="s">
            <Text variant="h3">Today's Daily Care</Text>
            <Touchable onPress={() => navigateToTrack('all')}>
              <Text variant="caption" color="primary" weight="semibold">
                View All
              </Text>
            </Touchable>
          </Box>

          <Box flexDirection="row" gap="s" marginBottom="l">
            {/* 1. Interactive Water Card */}
            <Touchable
              style={{ flex: 1 }}
              flex={1}
              onPress={addWater}
              activeScale={0.96}
              accessibilityRole="button"
              accessibilityLabel="Add 250 ml water"
            >
              <Card
                variant="elevated"
                flex={1}
                padding="m"
                style={{
                  borderRadius: 22,
                  backgroundColor: '#FFFFFF',
                }}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="xs">
                  <Box
                    width={34}
                    height={34}
                    borderRadius="full"
                    backgroundColor="mintLight"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <DropIcon size={17} color={theme.colors.info} weight="fill" />
                  </Box>
                  <Box
                    backgroundColor="mintLight"
                    width={24}
                    height={24}
                    borderRadius="full"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <PlusIcon size={14} color={theme.colors.info} weight="bold" />
                  </Box>
                </Box>

                <Text variant="h3" color="textPrimary" marginTop="xs">
                  {todayWater}
                  <Text variant="caption" color="textMuted"> ml</Text>
                </Text>
                <Text variant="caption" color="textMuted" marginBottom="s">
                  {waterPercent}% of {waterGoalLabel}
                </Text>

                {/* Mini progress line */}
                <Box width="100%" height={4} backgroundColor="border" borderRadius="full" overflow="hidden">
                  <Box
                    height={4}
                    borderRadius="full"
                    backgroundColor="info"
                    style={{ width: `${waterPercent}%` }}
                  />
                </Box>
              </Card>
            </Touchable>

            {/* 2. Interactive Vitamins Card */}
            <Touchable
              style={{ flex: 1, opacity: 1 }}
              flex={1}
              onPress={() => currentVitamin && logVitamin(currentVitamin)}
              disabled={!currentVitamin}
              activeScale={0.96}
              accessibilityRole="button"
              accessibilityLabel={currentVitamin ? `Log ${currentVitamin.name}` : 'All vitamins taken'}
            >
              <Card
                variant="elevated"
                flex={1}
                padding="m"
                style={{
                  borderRadius: 22,
                  backgroundColor: '#FFFFFF',
                }}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="xs">
                  <Box
                    width={34}
                    height={34}
                    borderRadius="full"
                    backgroundColor="secondaryLight"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <PillIcon size={17} color={theme.colors.secondary} weight="fill" />
                  </Box>
                  <Box
                    backgroundColor={allVitaminsTaken ? 'secondary' : 'secondaryLight'}
                    width={24}
                    height={24}
                    borderRadius="full"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <CheckIcon
                      size={15}
                      color={allVitaminsTaken ? '#FFFFFF' : theme.colors.secondary}
                      weight="bold"
                    />
                  </Box>
                </Box>

                <Text variant="h3" color="textPrimary" marginTop="xs">
                  {takenVitaminCount}
                  <Text variant="caption" color="textMuted"> done</Text>
                </Text>
                <Text variant="caption" color="textMuted" marginBottom="s" numberOfLines={2}>
                  {currentVitamin ? currentVitamin.name : 'All taken'}
                </Text>

                {/* Status Indicator */}
                <Box width="100%" height={4} backgroundColor="border" borderRadius="full" overflow="hidden">
                  <Box
                    height={4}
                    borderRadius="full"
                    backgroundColor="secondary"
                    style={{ width: `${vitaminsPercent}%` }}
                  />
                </Box>
              </Card>
            </Touchable>

            {/* 3. Nutrition Card */}
            <Touchable
              flex={1}
              onPress={() => router.push('/(tabs)/track?tab=meals')}
              activeScale={0.96}
            >
              <Card
                variant="elevated"
                padding="m"
                style={{
                  borderRadius: 22,
                  backgroundColor: '#FFFFFF',
                }}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="xs">
                  <Box
                    width={34}
                    height={34}
                    borderRadius="full"
                    backgroundColor="coralLight"
                    alignItems="center"
                    justifyContent="center"
                  >
                    <ForkKnifeIcon size={17} color={theme.colors.coral} weight="fill" />
                  </Box>
                  <CaretRightIcon size={15} color={theme.colors.textMuted} weight="bold" />
                </Box>

                <Text variant="h3" color="textPrimary" marginTop="xs">
                  {todayCalories}
                  <Text variant="caption" color="textMuted"> kcal</Text>
                </Text>
                <Text variant="caption" color="textMuted" marginBottom="s">
                  Daily nutrition
                </Text>

                {/* Progress Line */}
                <Box width="100%" height={4} backgroundColor="border" borderRadius="full" overflow="hidden">
                  <Box
                    height={4}
                    borderRadius="full"
                    backgroundColor="coral"
                    style={{ width: `${Math.min(100, Math.round((todayCalories / calorieGoal) * 100))}%` }}
                  />
                </Box>
              </Card>
            </Touchable>
          </Box>
        </Animated.View>

        {/* Quick Actions — Tactile Grid */}
        <Animated.View entering={FadeInUp.duration(500).delay(350)}>
          <Text variant="h3" marginBottom="s">
            Care Shortcuts
          </Text>
          <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" rowGap="s" marginBottom="l">
            {[
              {
                icon: ChatCircleDotsIcon,
                title: 'Ask NurtureAI',
                subtitle: 'AI wellness & nutrition info',
                onPress: () => router.push('/(tabs)/chat'),
                color: theme.colors.primary,
                bg: theme.colors.primaryLight,
              },
              {
                icon: CameraIcon,
                title: 'Scan Meal',
                subtitle: 'Instant safety check',
                onPress: () => navigateToTrack('meals'),
                color: theme.colors.secondary,
                bg: theme.colors.secondaryLight,
              },
              {
                icon: HandIcon,
                title: isMultiple ? 'Kick Counter (Per Baby)' : 'Kick Counter',
                subtitle: isMultiple ? babyLabels.join(', ') : 'Record baby movement',
                onPress: () => navigateToTrack('kicks'),
                color: theme.colors.accent,
                bg: theme.colors.accentLight,
              },
              ...(showGdmShortcut
                ? [{
                    icon: TestTubeIcon,
                    title: 'Glucose Diary',
                    subtitle: 'Meals & 1h/2h timer',
                    onPress: () => navigateToTrack('glucose'),
                    color: theme.colors.info,
                    bg: theme.colors.mintLight,
                  }]
                : []),
              ...(showBpShortcut
                ? [{
                    icon: HeartbeatIcon,
                    title: 'Blood Pressure',
                    subtitle: 'Log BP & symptoms',
                    onPress: () => navigateToTrack('bp'),
                    color: theme.colors.coral,
                    bg: theme.colors.coralLight,
                  }]
                : []),
              {
                icon: PersonIcon,
                title: 'Weight & Body',
                subtitle: isMultiple ? 'Multiples weight curve' : 'Log pregnancy metrics',
                onPress: () => navigateToTrack('weight'),
                color: theme.colors.coral,
                bg: theme.colors.coralLight,
              },
            ].map((action) => (
              <Box key={action.title} width="48.5%">
                <Touchable onPress={action.onPress} activeScale={0.96}>
                  <Card
                    variant="elevated"
                    padding="m"
                    style={{
                      borderRadius: 22,
                      backgroundColor: '#FFFFFF',
                    }}
                  >
                    <Box
                      width={42}
                      height={42}
                      borderRadius="m"
                      alignItems="center"
                      justifyContent="center"
                      marginBottom="s"
                      style={{ backgroundColor: action.bg }}
                    >
                      <action.icon size={22} color={action.color} weight="fill" />
                    </Box>
                    <Text variant="label">
                      {action.title}
                    </Text>
                    <Text variant="caption" color="textMuted" marginTop="xs">
                      {action.subtitle}
                    </Text>
                  </Card>
                </Touchable>
              </Box>
            ))}
          </Box>
        </Animated.View>

        {/* Expected Due Week — Keepsake Banner */}
        <Animated.View entering={FadeInUp.duration(500).delay(450)}>
          <Touchable onPress={() => setShowDueModal(true)} activeScale={0.97}>
            <Card
              variant="elevated"
              marginBottom="l"
              padding="m"
              style={{
                borderRadius: 24,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: 'rgba(239, 231, 220, 0.8)',
              }}
            >
              <Box flexDirection="row" alignItems="center">
                <Box
                  width={48}
                  height={48}
                  borderRadius="l"
                  backgroundColor="peachLight"
                  alignItems="center"
                  justifyContent="center"
                  marginRight="m"
                >
                  <GiftIcon size={24} color={theme.colors.primary} />
                </Box>
                <Box flex={1}>
                  <Text variant="overline">
                    {isMultiple
                      ? `TYPICAL ${babyCount === 2 ? 'TWIN' : 'TRIPLET'} WINDOW`
                      : isObLocked
                        ? 'CONFIRMED DUE WINDOW'
                        : 'EXPECTED DUE WINDOW'}
                  </Text>
                  <Text variant="h3" color="textPrimary" marginTop="xs">
                    {isMultiple
                      ? `${expectedDeliveryWindow.label} · EDD ${dueDate ? formatDate(dueDate, 'MMM d') : '—'}`
                      : dueDate
                        ? getDueDateWeekRange(dueDate, { isDueDate: true })
                        : 'Tap to configure'}
                  </Text>
                </Box>
                <InfoIcon size={22} color={theme.colors.primary} />
              </Box>
            </Card>
          </Touchable>
        </Animated.View>
        </>
        )}
      </Box>

      {/* Edit Multiple Baby Names Modal */}
      <Modal
        visible={showBabyNamesModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBabyNamesModal(false)}
      >
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Box flex={1} backgroundColor="overlay" justifyContent="flex-end">
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false} style={{ flexGrow: 0, maxHeight: '85%' }}>
              <Box
                backgroundColor="surfaceElevated"
                borderTopLeftRadius="xl"
                borderTopRightRadius="xl"
                padding="l"
                gap="m"
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                  <Text variant="h3" color="textPrimary">
                    {babyCount === 2 ? 'Twin Names' : 'Triplet Names'}
                  </Text>
                  <CloseButton
                    onPress={() => setShowBabyNamesModal(false)}
                    accessibilityLabel="Close baby names editor"
                  />
                </Box>
                <Text variant="bodySmall" color="textSecondary">
                  Optionally give each baby a name or nickname. Leave blank to use default labels.
                </Text>
                <Box gap="s">
                  {defaultBabyLabels(babyCount).map((fallback, index) => (
                    <Input
                      key={fallback}
                      label={fallback}
                      placeholder={`e.g. ${fallback}`}
                      value={babyNamesDraft[index] === fallback ? '' : (babyNamesDraft[index] ?? '')}
                      onChangeText={(text) => {
                        setBabyNamesDraft((prev) => {
                          const next = [...defaultBabyLabels(babyCount)];
                          for (let i = 0; i < next.length; i += 1) {
                            if (prev[i]) next[i] = prev[i];
                          }
                          next[index] = text;
                          return next;
                        });
                      }}
                      maxLength={24}
                    />
                  ))}
                </Box>
                <Box gap="s">
                  <Button
                    title="Save Names"
                    onPress={handleSaveBabyNames}
                    loading={isSavingBabyNames}
                    variant="primary"
                  />
                  <Button
                    title="Cancel"
                    onPress={() => setShowBabyNamesModal(false)}
                    variant="ghost"
                  />
                </Box>
              </Box>
            </ScrollView>
          </Box>
        </KeyboardAvoidingView>
      </Modal>

      {/* Due Date Calculation Modal */}
      <Modal
        visible={showDueModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDueModal(false)}
      >
        <Box flex={1} backgroundColor="overlay" justifyContent="center" alignItems="center" padding="m">
          <Card
            variant="elevated"
            style={{ width: '100%', maxWidth: 360, borderRadius: 28, padding: 24, backgroundColor: '#FFFFFF' }}
          >
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="m">
              <Box flexDirection="row" alignItems="center">
                <Box
                  width={36}
                  height={36}
                  borderRadius="full"
                  backgroundColor="peachLight"
                  alignItems="center"
                  justifyContent="center"
                  marginRight="s"
                >
                  <SparkleIcon size={18} color={theme.colors.primary} weight="fill" />
                </Box>
                <Text variant="h3">Due Date Guide</Text>
              </Box>
              <CloseButton
                onPress={() => setShowDueModal(false)}
                accessibilityLabel="Close due date guide"
              />
            </Box>

            <Text variant="bodySmall" color="textSecondary" marginBottom="m">
              Here is how your pregnancy timeline and estimated due week are calculated:
            </Text>

            <Box gap="s" marginBottom="m">
              <Box
                backgroundColor="warmSurfaceSoft"
                padding="m"
                borderRadius="l"
                borderWidth={1}
                borderColor="border"
              >
                <Text variant="label" color="primary" marginBottom="xs">
                  {datingSource === 'doctor_edd'
                    ? '1. Doctor-Confirmed Due Date (OB-Lock)'
                    : datingSource === 'ultrasound'
                    ? '1. Ultrasound Dating Anchor'
                    : '1. Standard 40-Week Model (LMP)'}
                </Text>
                <Text variant="caption" color="textSecondary">
                  {datingSource === 'doctor_edd'
                    ? 'Your timeline is locked to the exact due date confirmed by your provider and is never overwritten by LMP estimates.'
                    : datingSource === 'ultrasound'
                    ? 'Calculated from your ultrasound scan date and gestational age at scan—never overwritten by period-based math.'
                    : "Calculated using Naegele's Rule — 280 days (40 weeks) from your recorded start date. You can lock a doctor or ultrasound date in Settings."}
                </Text>
              </Box>

              <Box
                backgroundColor="warmSurfaceSoft"
                padding="m"
                borderRadius="l"
                borderWidth={1}
                borderColor="border"
              >
                <Text variant="label" color="coral" marginBottom="xs">
                  2. Full-Term & Waiting Window (39–42 Weeks)
                </Text>
                <Text variant="caption" color="textSecondary">
                  Only ~4% of babies arrive on their exact day. After 40+0, NurtureAI switches to a calm waiting mode instead of resetting or assuming birth.
                </Text>
              </Box>

              {dueDate && effectiveStartDate && (
                <Box backgroundColor="peachLight" padding="m" borderRadius="l" borderWidth={1} borderColor="border">
                  {datingSource === 'ultrasound' && user?.ultrasound_date && user?.ultrasound_ga_days != null && (
                    <>
                      <Text variant="caption" color="textMuted">ULTRASOUND ANCHOR</Text>
                      <Text variant="bodySmall" weight="semibold" marginBottom="xs">
                        {formatDate(user.ultrasound_date, 'MMMM d, yyyy')} at {formatGaDays(user.ultrasound_ga_days)}
                      </Text>
                    </>
                  )}

                  <Text variant="caption" color="textMuted">EFFECTIVE DAY 0</Text>
                  <Text variant="bodySmall" weight="semibold" marginBottom="xs">
                    {formatDate(effectiveStartDate, 'MMMM d, yyyy')}
                  </Text>

                  <Text variant="caption" color="textMuted" marginTop="xs">
                    {isObLocked ? 'CONFIRMED DUE DATE' : 'ESTIMATED DUE DATE'}
                  </Text>
                  <Text variant="bodySmall" weight="bold" color="primary" marginBottom="xs">
                    {formatDate(dueDate, 'MMMM d, yyyy')}
                  </Text>

                  <Text variant="caption" color="textMuted" marginTop="xs">DUE WEEK RANGE</Text>
                  <Text variant="bodySmall" weight="bold" color="coral">
                    {getDueDateWeekRange(dueDate, { isDueDate: true })}
                  </Text>
                </Box>
              )}
            </Box>

            <Touchable onPress={() => setShowDueModal(false)} activeScale={0.96}>
              <Box
                backgroundColor="primary"
                borderRadius="l"
                paddingVertical="m"
                alignItems="center"
              >
                <Text variant="buttonSmall" color="textInverse">
                  Understood
                </Text>
              </Box>
            </Touchable>
          </Card>
        </Box>
      </Modal>
    </Screen>
  );
}

