import React from 'react';
import { Alert } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { DropIcon, LightbulbIcon, PlusIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { reminderService } from '@/features/notifications/services/reminderService';
import { type Theme } from '@/theme/theme';

const WATER_GLASS_SIZE = 250; // ml

export function WaterTracker() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const { todayWater, logWater } = useTrackingStore();
  const waterGoal = useNotificationPreferencesStore((s) => s.daily_water_goal_ml);

  const progress = Math.min((todayWater / waterGoal) * 100, 100);
  const glasses = Math.floor(todayWater / WATER_GLASS_SIZE);

  const handleAddWater = async () => {
    if (!user?.id) return;
    try {
      await trackingService.logWater(user.id, WATER_GLASS_SIZE, waterGoal);
      logWater(WATER_GLASS_SIZE, undefined, waterGoal);
      reminderService
        .afterWaterLogged(user.id, useTrackingStore.getState().todayWater, waterGoal)
        .catch((error) => console.warn('Failed to update hydration nudges', error));
    } catch (err) {
      console.warn('Failed to save water log', err);
      Alert.alert('Not saved', 'Could not save this glass of water. Check your connection and try again.');
    }
  };

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      padding="m"
      style={{ borderRadius: 24, backgroundColor: '#FFFFFF' }}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between">
        <Box flex={1}>
          <Box flexDirection="row" alignItems="center" marginBottom="s">
            <Box
              width={36}
              height={36}
              borderRadius="full"
              backgroundColor="mintLight"
              alignItems="center"
              justifyContent="center"
            >
              <DropIcon size={19} color={theme.colors.info} weight="fill" />
            </Box>
            <Text variant="h3" marginLeft="s">Daily Hydration</Text>
          </Box>
          <Text variant="bodySmall" color="textSecondary">
            {todayWater} / {waterGoal} ml · {glasses} glasses
          </Text>
        </Box>

        {/* Add button with ring */}
        <Touchable
          onPress={handleAddWater}
          hitSlop={10}
          activeScale={0.9}
          accessibilityRole="button"
          accessibilityLabel="Add 250 ml water"
        >
          <ProgressRing
            progress={progress}
            size={64}
            strokeWidth={4}
            color={theme.colors.info}
            trackColor={theme.colors.mintLight}
          >
            <Box
              width={42}
              height={42}
              borderRadius="full"
              backgroundColor="info"
              alignItems="center"
              justifyContent="center"
              style={{ opacity: 0.9 }}
            >
              <PlusIcon size={24} color="#FFFFFF" weight="bold" />
            </Box>
          </ProgressRing>
        </Touchable>
      </Box>

      {/* Wave-style progress bar */}
      <Box
        width="100%"
        height={8}
        backgroundColor="mintLight"
        borderRadius="full"
        marginTop="m"
        overflow="hidden"
      >
        <LinearGradient
          colors={['#63B3ED', '#4299E1']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{
            height: 8,
            borderRadius: 9999,
            width: `${progress}%`,
          }}
        />
      </Box>

      <Box flexDirection="row" alignItems="center" gap="xs" marginTop="s">
        <LightbulbIcon size={14} color={theme.colors.textMuted} />
        <Text variant="caption" color="textMuted">
          250 ml ≈ 1 glass of water (+1 glass per tap)
        </Text>
      </Box>
    </Card>
  );
}
