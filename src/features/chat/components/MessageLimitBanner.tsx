import React from 'react';
import { router } from 'expo-router';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { FREE_MESSAGE_LIMIT } from '@/core/constants';
import { WarningCircleIcon } from 'phosphor-react-native';
import { useTheme } from '@shopify/restyle';
import { type Theme } from '@/theme/theme';

interface MessageLimitBannerProps {
  messageCount: number;
  messageLimit: number;
  isPremium: boolean;
}

export function MessageLimitBanner({
  messageCount,
  messageLimit,
  isPremium,
}: MessageLimitBannerProps) {
  const theme = useTheme<Theme>();

  if (isPremium) return null;

  const remaining = messageLimit - messageCount;
  const isWarning = remaining <= 3 && remaining > 0;

  if (!isWarning) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(300)}
      exiting={FadeOutUp.duration(200)}
    >
      <Box
        backgroundColor="warningSoft"
        borderRadius="m"
        paddingHorizontal="m"
        paddingVertical="s"
        marginHorizontal="m"
        marginBottom="s"
        flexDirection="row"
        alignItems="center"
      >
        <WarningCircleIcon size={20} color={theme.colors.warning} weight="fill" style={{ marginRight: 8 }} />
        <Box flex={1}>
          <Text variant="bodySmall" color="textPrimary">
            {remaining} message{remaining !== 1 ? 's' : ''} remaining this week
          </Text>
        </Box>

        <Touchable
          onPress={() => router.push('/(modals)/paywall')}
          activeScale={0.95}
        >
          <Box
            backgroundColor="primary"
            borderRadius="full"
            paddingHorizontal="m"
            paddingVertical="xs"
          >
            <Text
              variant="buttonSmall"
              color="textInverse"
            >
              Upgrade
            </Text>
          </Box>
        </Touchable>
      </Box>
    </Animated.View>
  );
}
