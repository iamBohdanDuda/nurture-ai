import React, { useEffect, useState, useRef } from 'react';
import { Modal, StyleSheet, Alert, ScrollView } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { BowlFoodIcon, CameraIcon, FlagIcon, ForkKnifeIcon, ImagesIcon, PencilSimpleIcon, TrashIcon, WarningCircleIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { CloseButton } from '@/components/layout/CloseButton';
import { Touchable } from '@/components/primitives/Touchable';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { useTrackingStore } from '@/stores/trackingStore';
import { chatService } from '@/features/chat/services/chatService';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { type Theme } from '@/theme/theme';
import { FEATURES } from '@/theme/features';
import { formatLogTimestamp } from '@/utils/date';
import { FREE_PHOTO_LIMIT } from '@/core/constants';
import { type MealLog } from '@/types/database';
import { confirmReport } from '@/utils/confirmReport';
import { hasGdmCondition } from '@/utils/pregnancy';
import { schedulePostMealGlucoseTimer } from '@/features/notifications/services/notificationScheduler';
import { ManualMealModal } from './ManualMealModal';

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

const ADDED_MANUALLY = 'Added manually • Safety not checked';

/** Only the macros that are known: a meal added by hand may have just one of them. */
function macroLabels(meal: MealLog): string[] {
  const macros: [string, number | null][] = [
    ['Protein', meal.protein_g],
    ['Carbs', meal.carbs_g],
    ['Fat', meal.fat_g],
  ];
  return macros.filter(([, grams]) => grams != null).map(([label, grams]) => `${label}: ${grams}g`);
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
  const [isManualOpen, setIsManualOpen] = useState(false);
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
    } else {
      offerGlucoseTimer(log);
    }
  };

  const offerGlucoseTimer = (meal: MealLog) => {
    if (!hasGdm) return;
    const startTimer = (targetMinutes: 60 | 120) => {
      void schedulePostMealGlucoseTimer(targetMinutes, meal.meal_name)
        .then(({ identifier, dueAtIso }) =>
          setActivePostMealTimer({
            mealLogId: meal.id,
            mealName: meal.meal_name,
            targetMinutes,
            startedAtIso: new Date().toISOString(),
            dueAtIso,
            notificationId: identifier,
          })
        )
        .catch(() => {});
    };
    Alert.alert('Start post-meal glucose timer?', `Track your blood sugar after "${meal.meal_name}".`, [
      { text: 'Skip', style: 'cancel' },
      { text: '1h Timer', onPress: () => startTimer(60) },
      { text: '2h Timer', onPress: () => startTimer(120) },
    ]);
  };

  const reportScan = (meal: MealLog) => {
    if (!user?.id) return;
    const text = [
      `Meal scan: ${meal.meal_name} (${meal.calories} kcal)`,
      meal.description,
      `Marked ${meal.is_pregnancy_safe ? 'safe' : 'not safe'}: ${meal.safety_analysis}`,
    ].join('\n');
    confirmReport('Report this meal scan?', () => chatService.reportAiResponse(user.id, null, text));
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
      <LinearGradient
        colors={[theme.colors.surfaceElevated, theme.colors[FEATURES.nutrition.soft]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 20 }}
      />

      <Box flexDirection="row" alignItems="center" marginBottom="s">
        <FeatureIcon feature="nutrition" />
        <Text variant="h3" marginLeft="s">Meals</Text>
      </Box>
      <Text variant="bodySmall" color="textSecondary" marginBottom={isPremium ? 'm' : 'xs'}>
        Scan a photo to estimate calories, macros and pregnancy safety, or add a meal yourself.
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
        <Text variant="statValue" color={FEATURES.nutrition.color}>
          {todayCalories}
        </Text>
        <Text variant="overline">
          KCAL LOGGED TODAY
        </Text>
        <Box flexDirection="row" gap="s" marginTop="m">
          <Box flex={1}>
            <Button
              title="Gallery"
              icon={<ImagesIcon size={20} color={isAnalyzing ? theme.colors.textMuted : theme.colors.primaryDark} weight="fill" />}
              onPress={pickImage}
              disabled={isAnalyzing}
              variant="secondary"
              accessibilityLabel="Choose meal photo"
            />
          </Box>
          <Box flex={1}>
            <Button
              title={isAnalyzing ? 'Scanning...' : 'Scan Meal'}
              icon={<CameraIcon size={20} color={isAnalyzing ? theme.colors.textMuted : theme.colors.textInverse} weight="fill" />}
              onPress={openCamera}
              disabled={isAnalyzing}
              accessibilityLabel="Open meal camera"
            />
          </Box>
        </Box>
        <Box marginTop="s">
          <Button
            title="Add Without a Photo"
            icon={<PencilSimpleIcon size={20} color={theme.colors.primaryDark} />}
            onPress={() => setIsManualOpen(true)}
            variant="outline"
          />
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
                backgroundColor="warmSurfaceSoft"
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
                      backgroundColor={FEATURES.nutrition.soft}
                      borderRadius="full"
                      paddingHorizontal="s"
                      paddingVertical="xs"
                      marginLeft="s"
                    >
                      <Text variant="caption" color="textPrimary" weight="semibold">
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
                {!!meal.description && (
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
                {meal.safety_analysis === null ? (
                  <Text variant="micro" weight="regular" color="textMuted" marginTop="xs">
                    {ADDED_MANUALLY}
                  </Text>
                ) : (
                  <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginTop="xs">
                    <Text variant="micro" weight="regular" color="textMuted">
                      AI estimate • Verify ingredients directly
                    </Text>
                    <Touchable
                      onPress={() => reportScan(meal)}
                      hitSlop={12}
                      accessibilityRole="button"
                      accessibilityLabel={`Report the scan of ${meal.meal_name}`}
                    >
                      <Box flexDirection="row" alignItems="center" gap="xs">
                        <FlagIcon size={11} color={theme.colors.textMuted} />
                        <Text variant="micro" weight="regular" color="textMuted">
                          Report
                        </Text>
                      </Box>
                    </Touchable>
                  </Box>
                )}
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
                  Scan a photo of your meal or add one yourself to see it here.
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
                    shadowColor: theme.colors.shadow,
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
                    backgroundColor={FEATURES.nutrition.soft}
                    alignSelf="flex-start"
                    borderRadius="full"
                    paddingHorizontal="s"
                    paddingVertical="xs"
                    marginBottom="s"
                  >
                    <Text variant="caption" color="textPrimary" weight="bold">
                      {meal.calories} kcal
                    </Text>
                  </Box>

                  {!!meal.description && (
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

                  {meal.safety_analysis === null && (
                    <Text variant="caption" color="textMuted" marginBottom="s">
                      {ADDED_MANUALLY}
                    </Text>
                  )}

                  {macroLabels(meal).length > 0 && (
                    <Box flexDirection="row" gap="m" borderTopWidth={1} borderColor="border" paddingTop="s">
                      {macroLabels(meal).map((label) => (
                        <Text key={label} variant="caption" color="textSecondary" weight="semibold">
                          {label}
                        </Text>
                      ))}
                    </Box>
                  )}
                </Box>
              ))
            )}
          </ScrollView>
        </Box>
      </Modal>

      {isManualOpen && (
        <ManualMealModal
          onClose={() => setIsManualOpen(false)}
          onSaved={(meal) => {
            addMealLog(meal);
            offerGlucoseTimer(meal);
          }}
        />
      )}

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
