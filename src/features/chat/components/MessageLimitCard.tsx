import React from 'react';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import { ChatCircleDotsIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';

interface MessageLimitCardProps {
  messageCount: number;
  messageLimit: number;
}

const FEW_LEFT = 3;

/** Free plan: how much of the weekly message limit is used. Opens the paywall. */
export function MessageLimitCard({ messageCount, messageLimit }: MessageLimitCardProps) {
  const theme = useTheme<Theme>();
  const left = Math.max(0, messageLimit - messageCount);
  const isLow = left <= FEW_LEFT;

  return (
    <Touchable
      onPress={() => router.push('/(modals)/paywall')}
      activeScale={0.98}
      accessibilityLabel={`${messageCount} of ${messageLimit} messages used this week, ${left} left. View upgrade options`}
    >
      <Box
        marginTop="m"
        paddingHorizontal="m"
        borderRadius="l"
        backgroundColor="warmSurfaceSoft"
        borderWidth={1}
        borderColor="border"
        style={{ paddingVertical: 12 }}
      >
        <Box flexDirection="row" alignItems="center" gap="s" marginBottom="s">
          <ChatCircleDotsIcon size={15} color={theme.colors.textSecondary} />
          <Text variant="bodySmall" weight="medium" color="textPrimary" flex={1}>
            {messageCount}/{messageLimit} messages this week
          </Text>
          <Text variant="caption" weight="regular" color={isLow ? 'warning' : 'textMuted'}>
            {left} left
          </Text>
          {isLow && (
            <Box backgroundColor="primary" paddingHorizontal="s" borderRadius="full" style={{ paddingVertical: 2 }}>
              <Text variant="caption" color="textInverse" weight="bold">
                Upgrade
              </Text>
            </Box>
          )}
        </Box>
        <Box height={4} backgroundColor="border" borderRadius="full" overflow="hidden">
          <Box
            height={4}
            borderRadius="full"
            backgroundColor={left === 0 ? 'error' : 'primary'}
            style={{ width: `${Math.min(100, (messageCount / messageLimit) * 100)}%` }}
          />
        </Box>
      </Box>
    </Touchable>
  );
}
