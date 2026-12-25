import React from 'react';
import { useTheme } from '@shopify/restyle';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { getAllVitamins, useTrackingStore } from '@/stores/trackingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { fromKg } from '@/utils/weight';
import { type Theme } from '@/theme/theme';
import { FEATURES } from '@/theme/features';

export function TrackingSummaryHeader() {
  const theme = useTheme<Theme>();
  const tracking = useTrackingStore();
  const { todayWater, todayCalories, vitaminsTaken, todayWeight, weightUnit } = tracking;
  const waterTarget = useNotificationPreferencesStore((s) => s.daily_water_goal_ml);
  const caloriesTarget = useNotificationPreferencesStore((s) => s.daily_calorie_goal);

  const waterPercent = Math.min(100, Math.round((todayWater / waterTarget) * 100));
  const vitamins = getAllVitamins(tracking);
  const vitaminsDone = vitamins.filter((vitamin) => vitaminsTaken.includes(vitamin.id)).length;
  const vitaminsPercent = vitamins.length ? Math.round((vitaminsDone / vitamins.length) * 100) : 0;
  const caloriesPercent = Math.min(100, Math.round((todayCalories / caloriesTarget) * 100));

  const metrics = [
    {
      label: 'HYDRATION',
      value: `${todayWater}`,
      unit: 'ml',
      percent: waterPercent,
      feature: FEATURES.water,
    },
    {
      label: 'VITAMINS',
      value: vitamins.length ? `${vitaminsDone}/${vitamins.length}` : '—',
      unit: '',
      percent: vitaminsPercent,
      feature: FEATURES.vitamins,
    },
    {
      label: 'CALORIES',
      value: `${todayCalories}`,
      unit: 'kcal',
      percent: caloriesPercent,
      feature: FEATURES.nutrition,
    },
    {
      label: 'WEIGHT',
      value: todayWeight ? `${Number(fromKg(todayWeight, weightUnit).toFixed(1))}` : '—',
      unit: todayWeight ? weightUnit : '',
      percent: todayWeight ? 100 : 0,
      feature: FEATURES.weight,
    },
  ];

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      padding="l"
      style={{
        borderRadius: 24,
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
              color={theme.colors[metric.feature.color]}
              trackColor={theme.colors[metric.feature.soft]}
            >
              <metric.feature.icon size={18} color={theme.colors[metric.feature.color]} weight="fill" />
            </ProgressRing>
            <Text variant="overline" marginTop="xs">
              {metric.label}
            </Text>
            <Text variant="caption" weight="bold" color="textPrimary" marginTop="0">
              {metric.value}{metric.unit ? ` ${metric.unit}` : ''}
            </Text>
          </Box>
        ))}
      </Box>
    </Card>
  );
}
