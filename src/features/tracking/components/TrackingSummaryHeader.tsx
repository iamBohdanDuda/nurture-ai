import React from 'react';
import { useTheme } from '@shopify/restyle';
import { LinearGradient } from 'expo-linear-gradient';
import { DropIcon, ForkKnifeIcon, PersonIcon, PillIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { useTrackingStore } from '@/stores/trackingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { type Theme } from '@/theme/theme';

export function TrackingSummaryHeader() {
  const theme = useTheme<Theme>();
  const { todayWater, todayCalories, todaySymptoms, vitaminsTaken, todayWeight } = useTrackingStore();
  const waterTarget = useNotificationPreferencesStore((s) => s.daily_water_goal_ml);
  const caloriesTarget = useNotificationPreferencesStore((s) => s.daily_calorie_goal);

  const waterPercent = Math.min(100, Math.round((todayWater / waterTarget) * 100));
  const vitaminsPercent = vitaminsTaken.length > 0 ? 100 : 0;
  const caloriesPercent = Math.min(100, Math.round((todayCalories / caloriesTarget) * 100));

  const metrics = [
    {
      label: 'HYDRATION',
      value: `${todayWater}`,
      unit: 'ml',
      percent: waterPercent,
      color: theme.colors.info,
      icon: DropIcon,
      bgColor: theme.colors.mintLight,
    },
    {
      label: 'VITAMINS',
      value: vitaminsTaken.length > 0 ? 'Done' : 'Pending',
      unit: '',
      percent: vitaminsPercent,
      color: theme.colors.secondary,
      icon: PillIcon,
      bgColor: theme.colors.secondaryLight,
    },
    {
      label: 'CALORIES',
      value: `${todayCalories}`,
      unit: 'kcal',
      percent: caloriesPercent,
      color: theme.colors.accent,
      icon: ForkKnifeIcon,
      bgColor: theme.colors.accentLight,
    },
    {
      label: 'WEIGHT',
      value: todayWeight ? `${todayWeight}` : '—',
      unit: todayWeight ? 'kg' : '',
      percent: todayWeight ? 100 : 0,
      color: theme.colors.coral,
      icon: PersonIcon,
      bgColor: theme.colors.coralLight,
    },
  ];

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      padding="l"
      style={{
        borderRadius: 24,
        backgroundColor: '#FFFFFF',
      }}
    >
      <Text variant="h3" marginBottom="xs">
        Today's Health Summary
      </Text>
      <Text variant="caption" color="textMuted" marginBottom="m">
        Your daily health metric snapshot
      </Text>

      {/* Progress Rings Row */}
      <Box flexDirection="row" justifyContent="space-around" alignItems="center">
        {metrics.map((metric) => (
          <Box key={metric.label} alignItems="center">
            <ProgressRing
              progress={metric.percent}
              size={64}
              strokeWidth={5}
              color={metric.color}
              trackColor={metric.bgColor}
            >
              <metric.icon size={18} color={metric.color} weight="fill" />
            </ProgressRing>
            <Text variant="caption" color="textMuted" marginTop="xs" style={{ fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' }}>
              {metric.label}
            </Text>
            <Text variant="caption" fontFamily="Inter_700Bold" color="textPrimary" marginTop="0">
              {metric.value}{metric.unit ? ` ${metric.unit}` : ''}
            </Text>
          </Box>
        ))}
      </Box>
    </Card>
  );
}
