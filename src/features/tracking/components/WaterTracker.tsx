import React from 'react';
import { useTheme } from '@shopify/restyle';
import { LightbulbIcon, PlusIcon } from 'phosphor-react-native';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { type Theme } from '@/theme/theme';
import { FEATURES } from '@/theme/features';
import { useWater, WATER_GLASS_ML } from '../hooks/useWater';
import { UndoWaterButton } from './UndoWaterButton';

export function WaterTracker() {
  const theme = useTheme<Theme>();
  const { todayWater, waterGoal, addGlass } = useWater();

  const progress = Math.min((todayWater / waterGoal) * 100, 100);
  const glasses = Math.floor(todayWater / WATER_GLASS_ML);

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      padding="m"
      style={{ borderRadius: 24 }}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between">
        <Box flex={1}>
          <Box flexDirection="row" alignItems="center" marginBottom="s">
            <FeatureIcon feature="water" />
            <Text variant="h3" marginLeft="s">Daily Hydration</Text>
          </Box>
          <Text variant="bodySmall" color="textSecondary">
            {todayWater} / {waterGoal} ml · {glasses} glasses
          </Text>
        </Box>

        {/* Add button with ring */}
        <Touchable
          onPress={addGlass}
          hitSlop={10}
          activeScale={0.9}
          accessibilityRole="button"
          accessibilityLabel="Add 250 ml water"
        >
          <ProgressRing
            progress={progress}
            size={64}
            strokeWidth={4}
            color={theme.colors[FEATURES.water.color]}
            trackColor={theme.colors[FEATURES.water.soft]}
          >
            <Box
              width={42}
              height={42}
              borderRadius="full"
              backgroundColor={FEATURES.water.color}
              alignItems="center"
              justifyContent="center"
            >
              <PlusIcon size={24} color={theme.colors.textInverse} weight="bold" />
            </Box>
          </ProgressRing>
        </Touchable>
      </Box>

      {/* Wave-style progress bar */}
      <Box
        width="100%"
        height={8}
        backgroundColor={FEATURES.water.soft}
        borderRadius="full"
        marginTop="m"
        overflow="hidden"
      >
        <Box
          backgroundColor={FEATURES.water.color}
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
      <UndoWaterButton />
    </Card>
  );
}
