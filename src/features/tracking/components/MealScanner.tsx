import React, { useEffect, useState, useRef } from 'react';
import { Modal, StyleSheet, Alert, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { BowlFoodIcon, CameraIcon, FlagIcon, ForkKnifeIcon, ImagesIcon, TrashIcon, WarningCircleIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { CloseButton } from '@/components/layout/CloseButton';
import { Touchable } from '@/components/primitives/Touchable';
import { GradientButton } from '@/components/ui/GradientComponents';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { type Theme } from '@/theme/theme';
import { formatLogTimestamp } from '@/utils/date';
import { FREE_PHOTO_LIMIT } from '@/core/constants';
import { type MealLog } from '@/types/database';
import { hasGdmCondition } from '@/utils/pregnancy';
import { schedulePostMealGlucoseTimer } from '@/features/notifications/services/notificationScheduler';

function showScanError(err: any) {
  if (err?.message === 'free_limit_reached') {
    Alert.alert('Free scans used', `You've used this week's ${FREE_PHOTO_LIMIT} free meal scans. Nurture Pro scans without limits.`, [
      { text: 'Not now', style: 'cancel' },
      { text: 'Upgrade', onPress: () => router.push('/(modals)/paywall') },
    ]);
    return;
  }
  Alert.alert('Analysis Failed', err?.message || 'Could not analyze the meal. Please try again.');
}

export function MealScanner() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const { todayCalories, mealLogs, addMealLog, removeMealLog, setActivePostMealTimer } = useTrackingStore();
  const hasGdm = hasGdmCondition(user?.health_conditions);
  
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [scansUsed, setScansUsed] = useState<number | null>(null);
  const cameraRef = useRef<CameraView>(null);

  useEffect(() => {
    if (isPremium || !user?.id) return;
    let active = true;
    trackingService
      .getWeeklyScans()
      .then((count) => {
        if (active) setScansUsed(count);
      })
      .catch((err) => console.warn('Failed to load weekly scan usage:', err));
    return () => {
      active = false;
    };
  }, [isPremium, user?.id]);

  const openCamera = async () => {
    if (!permission?.granted) {
      const { granted } = await requestPermission();
      if (!granted) return;
    }
    setIsCameraActive(true);
  };

  const closeCamera = () => {
    setIsCameraActive(false);
    setIsAnalyzing(false);
  };

  const analyzeAndLog = async (base64: string) => {
    if (!user?.id) return;
    let meal;
    try {
      meal = await trackingService.extractMealNutrition(base64);
    } catch (err: any) {
      if (err?.message === 'free_limit_reached') setScansUsed(FREE_PHOTO_LIMIT);
      throw err;
    }
    if (!isPremium) setScansUsed((prev) => Math.min(FREE_PHOTO_LIMIT, (prev ?? 0) + 1));
    const log = await trackingService.logMeal(
      user.id,
      meal.meal_name,
      meal.description,
      meal.calories,
      meal.macros,
      meal.is_pregnancy_safe,
      meal.safety_analysis
    );
    addMealLog(log);
    if (!meal.is_pregnancy_safe) {
      Alert.alert('Pregnancy safety concern', meal.safety_analysis);
    } else if (hasGdm) {
      Alert.alert(
        'Start post-meal glucose timer?',
        `Track your blood sugar after "${meal.meal_name}".`,
        [
          { text: 'Skip', style: 'cancel' },
          {
            text: '1h Timer',
            onPress: () => {
              void schedulePostMealGlucoseTimer(60, meal.meal_name)
                .then(({ identifier, dueAtIso }) =>
                  setActivePostMealTimer({
                    mealLogId: log.id,
                    mealName: meal.meal_name,
                    targetMinutes: 60,
                    startedAtIso: new Date().toISOString(),
                    dueAtIso,
                    notificationId: identifier,
                  })
                )
                .catch(() => {});
            },
          },
          {
            text: '2h Timer',
            onPress: () => {
              void schedulePostMealGlucoseTimer(120, meal.meal_name)
                .then(({ identifier, dueAtIso }) =>
                  setActivePostMealTimer({
                    mealLogId: log.id,
                    mealName: meal.meal_name,
                    targetMinutes: 120,
                    startedAtIso: new Date().toISOString(),
                    dueAtIso,
                    notificationId: identifier,
                  })
                )
                .catch(() => {});
            },
          },
        ]
      );
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current) return;
    
    setIsAnalyzing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.5,
      });
      
      if (!photo?.base64 || !user?.id) throw new Error('Failed to take photo');

      await analyzeAndLog(photo.base64);
      closeCamera();
    } catch (err: any) {
      console.warn('Failed to scan meal:', err);
      showScanError(err);
      setIsAnalyzing(false);
    }
  };

  const deleteMeal = async (meal: MealLog) => {
    if (!user?.id) return;
    try {
      await trackingService.deleteMeal(user.id, meal.id);
      removeMealLog(meal.id);
    } catch (err) {
      console.warn('Failed to delete meal log:', err);
      Alert.alert('Not deleted', 'Could not delete this meal. Check your connection and try again.');
    }
  };

  const confirmDeleteMeal = (meal: MealLog) => {
    Alert.alert('Delete Meal', `Remove "${meal.meal_name}" from your meal log?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteMeal(meal) },
    ]);
  };

  const pickImage = async () => {
    setIsAnalyzing(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 0.5,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64 && user?.id) {
        await analyzeAndLog(result.assets[0].base64);
      }
    } catch (err: any) {
      console.warn('Failed to scan meal from gallery:', err);
      showScanError(err);
    } finally {
      setIsAnalyzing(false);
    }
  };


  return (
    <Card
      variant="elevated"
      marginBottom="l"
      style={{ borderRadius: 20, overflow: 'hidden' }}
    >
      {/* Subtle lavender gradient */}
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors.accentLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" marginBottom="s">
        <Box
          width={36}
          height={36}
          borderRadius="full"
          alignItems="center"
          justifyContent="center"
          style={{ overflow: 'hidden' }}
        >
          <LinearGradient
            colors={['#B794F4', '#9F7AEA']}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CameraIcon size={18} color="#FFFFFF" weight="fill" />
          </LinearGradient>
        </Box>
        <Text variant="h3" marginLeft="s">Meal Scanner</Text>
      </Box>
      <Text variant="bodySmall" color="textSecondary" marginBottom={isPremium ? 'm' : 'xs'}>
        Take a photo to analyze calories, macros, and pregnancy safety.
      </Text>
      {!isPremium && (
        <Text
          variant="caption"
          color={scansUsed !== null && scansUsed >= FREE_PHOTO_LIMIT ? 'error' : 'textMuted'}
          marginBottom="m"
        >
          {Math.max(0, FREE_PHOTO_LIMIT - (scansUsed ?? 0))}/{FREE_PHOTO_LIMIT} free scans left this week
        </Text>
      )}

      <Box marginBottom="m">
        <Text variant="statValue" color="accent">
          {todayCalories}
        </Text>
        <Text variant="overline">
          KCAL LOGGED TODAY
        </Text>
        <Box flexDirection="row" gap="s" marginTop="m">
          <Touchable
            onPress={pickImage}
            activeScale={0.95}
            disabled={isAnalyzing}
            accessibilityRole="button"
            accessibilityLabel="Choose meal photo"
            style={{ flex: 1 }}
          >
            <Box style={{ overflow: 'hidden', borderRadius: 16 }}>
              <GradientButton preset="coral" height={48} borderRadius={16}>
                <Box flexDirection="row" alignItems="center">
                  <ImagesIcon size={20} color="#FFFFFF" weight="fill" />
                  <Text variant="buttonSmall" color="textInverse" marginLeft="s">
                    Gallery
                  </Text>
                </Box>
              </GradientButton>
            </Box>
          </Touchable>
          <Touchable
            onPress={openCamera}
            activeScale={0.95}
            disabled={isAnalyzing}
            accessibilityRole="button"
            accessibilityLabel="Open meal camera"
            style={{ flex: 1 }}
          >
            <Box style={{ overflow: 'hidden', borderRadius: 16 }}>
              <GradientButton preset="lavender" height={48} borderRadius={16}>
                <Box flexDirection="row" alignItems="center">
                  <CameraIcon size={20} color="#FFFFFF" weight="fill" />
                  <Text variant="buttonSmall" color="textInverse" marginLeft="s">
                    {isAnalyzing ? "Scanning..." : "Scan Meal"}
                  </Text>
                </Box>
              </GradientButton>
            </Box>
          </Touchable>
        </Box>
      </Box>

      {/* Recent Meal History */}
      {mealLogs.length > 0 && (
        <Box paddingTop="m" borderTopWidth={1} borderColor="border">
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="s">
            <Text variant="label" color="textSecondary">
              Recent Logged Meals
            </Text>
            <Touchable onPress={() => setIsHistoryModalOpen(true)}>
              <Text variant="caption" color="primary" weight="semibold">
                See All
              </Text>
            </Touchable>
          </Box>
          <Box gap="s">
            {mealLogs.slice(0, 3).map((meal) => (
              <Box
                key={meal.id}
                backgroundColor="peachSubtle"
                borderRadius="m"
                padding="m"
                style={{ borderRadius: 14 }}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start" marginBottom="xs">
                  <Box flexDirection="row" alignItems="center" flex={1} marginRight="s">
                    <Box flexShrink={1}>
                      <Text variant="bodySmall" weight="bold" numberOfLines={1}>
                        {meal.meal_name}
                      </Text>
                    </Box>
                    <Box
                      backgroundColor="secondaryLight"
                      borderRadius="full"
                      paddingHorizontal="s"
                      paddingVertical="xs"
                      marginLeft="s"
                    >
                      <Text variant="caption" color="secondary" weight="semibold">
                        {meal.calories} kcal{hasGdm && meal.carbs_g != null ? ` · ${Math.round(meal.carbs_g)}g C` : ''}
                      </Text>
                    </Box>
                  </Box>
                  <Box flexDirection="row" alignItems="center" gap="s">
                    <Text variant="caption" color="textMuted">
                      {formatLogTimestamp(meal.logged_at)}
                    </Text>
                    <Touchable
                      onPress={() => confirmDeleteMeal(meal)}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${meal.meal_name}`}
                    >
                      <TrashIcon size={15} color={theme.colors.textMuted} />
                    </Touchable>
                  </Box>
                </Box>
                {meal.description && (
                  <Text variant="caption" color="textSecondary" numberOfLines={2}>
                    {meal.description}
                  </Text>
                )}
                {meal.is_pregnancy_safe === false && (
                  <Box flexDirection="row" alignItems="flex-start" gap="xs" marginTop="xs">
                    <WarningCircleIcon size={16} color={theme.colors.error} weight="fill" />
                    <Text variant="caption" color="error" weight="semibold" numberOfLines={2}>
                      {meal.safety_analysis}
                    </Text>
                  </Box>
                )}
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginTop="xs">
                  <Text variant="micro" weight="regular" color="textMuted">
                    AI estimate • Verify ingredients directly
                  </Text>
                  <Touchable
                    onPress={() =>
                      Alert.alert(
                        'Report Meal Scan',
                        'Thank you for flagging this AI scan result. Photo estimates cannot detect hidden ingredients, cross-contamination, or personal allergies.',
                        [{ text: 'OK' }]
                      )
                    }
                  >
                    <Box flexDirection="row" alignItems="center" gap="xs">
                      <FlagIcon size={11} color={theme.colors.textMuted} />
                      <Text variant="micro" weight="regular" color="textMuted">
                        Report
                      </Text>
                    </Box>
                  </Touchable>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {/* AI Meal Scanner Disclaimer */}
      <Text variant="micro" weight="regular" color="textMuted" marginTop="s">
        AI photo estimates are informational only and cannot detect hidden ingredients, cross-contamination, pasteurization, pathogens, or allergies.
      </Text>

      {/* Full History Modal */}
      <Modal visible={isHistoryModalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setIsHistoryModalOpen(false)}>
        <Box flex={1} backgroundColor="mainBackground">
          <ModalHeader
            title="Meal History"
            subtitle="Logged meals & nutrition scans"
            icon={ForkKnifeIcon}
            onClose={() => setIsHistoryModalOpen(false)}
            closeLabel="Close meal history"
          />

          <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
            {mealLogs.length === 0 ? (
              <Box alignItems="center" justifyContent="center" paddingVertical="2xl">
                <Box
                  width={56}
                  height={56}
                  borderRadius="full"
                  backgroundColor="warmSurfaceSoft"
                  alignItems="center"
                  justifyContent="center"
                  marginBottom="m"
                >
                  <BowlFoodIcon size={28} color={theme.colors.textMuted} />
                </Box>
                <Text variant="body" weight="semibold" color="textPrimary">
                  No Meals Logged Yet
                </Text>
                <Text variant="caption" color="textMuted" textAlign="center" marginTop="xs" style={{ maxWidth: 240 }}>
                  Snap a photo of your meal or log nutrition to see your daily breakdown here.
                </Text>
              </Box>
            ) : (
              mealLogs.map((meal) => (
                <Box
                  key={meal.id}
                  backgroundColor="surfaceElevated"
                  borderRadius="xl"
                  padding="m"
                  borderWidth={1}
                  borderColor="border"
                  style={{
                    shadowColor: '#000',
                    shadowOpacity: 0.03,
                    shadowOffset: { width: 0, height: 2 },
                    shadowRadius: 6,
                    elevation: 1,
                  }}
                >
                  <Box flexDirection="row" justifyContent="space-between" alignItems="flex-start" marginBottom="xs">
                    <Box flex={1} marginRight="s">
                      <Text variant="body" weight="bold" color="textPrimary">
                        {meal.meal_name}
                      </Text>
                    </Box>
                    <Box flexDirection="row" alignItems="center" gap="s">
                      <Text variant="caption" color="textMuted">
                        {formatLogTimestamp(meal.logged_at)}
                      </Text>
                      <Touchable
                        onPress={() => confirmDeleteMeal(meal)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${meal.meal_name} from meal history`}
                      >
                        <TrashIcon size={16} color={theme.colors.textMuted} />
                      </Touchable>
                    </Box>
                  </Box>

                  <Box
                    backgroundColor="secondaryLight"
                    alignSelf="flex-start"
                    borderRadius="full"
                    paddingHorizontal="s"
                    paddingVertical="xs"
                    marginBottom="s"
                  >
                    <Text variant="caption" color="secondary" weight="bold">
                      {meal.calories} kcal
                    </Text>
                  </Box>

                  {meal.description && (
                    <Text variant="bodySmall" color="textSecondary" marginBottom="s">
                      {meal.description}
                    </Text>
                  )}

                  {meal.is_pregnancy_safe === false && (
                    <Box flexDirection="row" alignItems="flex-start" gap="xs" marginBottom="s">
                      <WarningCircleIcon size={18} color={theme.colors.error} weight="fill" />
                      <Text variant="bodySmall" color="error" weight="semibold">
                        {meal.safety_analysis}
                      </Text>
                    </Box>
                  )}

                  {(meal.protein_g !== undefined && meal.protein_g !== null) && (
                    <Box flexDirection="row" gap="m" borderTopWidth={1} borderColor="border" paddingTop="s">
                      <Text variant="caption" color="primary" weight="semibold">Protein: {meal.protein_g}g</Text>
                      <Text variant="caption" color="accent" weight="semibold">Carbs: {meal.carbs_g}g</Text>
                      <Text variant="caption" color="gold" weight="semibold">Fat: {meal.fat_g}g</Text>
                    </Box>
                  )}
                </Box>
              ))
            )}
          </ScrollView>
        </Box>
      </Modal>

      {/* Camera Modal */}
      <Modal visible={isCameraActive} animationType="slide" presentationStyle="fullScreen">
        <Box flex={1} backgroundColor="overlay">
          {isCameraActive && (
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
            >
              <Box flex={1} justifyContent="space-between" padding="l" paddingVertical="2xl">
                {/* Header Actions */}
                <Box flexDirection="row" justifyContent="flex-end">
                  <CloseButton onPress={closeCamera} accessibilityLabel="Close camera" />
                </Box>

                {/* Shutter / Analyzing */}
                <Box alignItems="center" marginBottom="xl">
                  {isAnalyzing ? (
                    <Box
                      backgroundColor="surfaceFrosted"
                      padding="l"
                      borderRadius="xl"
                    >
                      <Text variant="h3">Analyzing nutrition & safety...</Text>
                    </Box>
                  ) : (
                    <Touchable
                      onPress={takePicture}
                      accessibilityRole="button"
                      accessibilityLabel="Take meal photo"
                    >
                      <Box
                        width={80}
                        height={80}
                        borderRadius="full"
                        borderWidth={6}
                        borderColor="white"
                        backgroundColor="surfaceFrosted"
                      />
                    </Touchable>
                  )}
                </Box>
              </Box>
            </CameraView>
          )}
        </Box>
      </Modal>
    </Card>
  );
}
