import React from 'react';
import { router } from 'expo-router';
import { useTheme } from '@shopify/restyle';
import {
  ChatCircleDotsIcon,
  ExportIcon,
  GearIcon,
  HandHeartIcon,
  HeartIcon,
} from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { Button } from '@/components/ui/Button';
import { LOSS_SUPPORT_GUIDANCE } from '@/utils/pregnancy';
import { type Theme } from '@/theme/theme';

interface PausedJourneyViewProps {
  onOpenSettings?: () => void;
}

export function PausedJourneyView({ onOpenSettings }: PausedJourneyViewProps) {
  const theme = useTheme<Theme>();

  return (
    <Box gap="m" marginBottom="l">
      <Card
        variant="elevated"
        padding="l"
        style={{
          borderRadius: 24,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <Box alignItems="center" marginBottom="m">
          <Box
            width={60}
            height={60}
            borderRadius="full"
            backgroundColor="warmSurfaceSoft"
            alignItems="center"
            justifyContent="center"
            marginBottom="s"
          >
            <HandHeartIcon size={28} color={theme.colors.textSecondary} weight="fill" />
          </Box>
          <Text variant="h2" color="textPrimary" textAlign="center">
            Your timeline is paused
          </Text>
          <Text variant="bodySmall" color="textSecondary" textAlign="center" marginTop="xs">
            We are sorry you are going through this. Baby-size updates, countdowns, and prenatal reminders have been turned off.
          </Text>
        </Box>

        <Box gap="s">
          {LOSS_SUPPORT_GUIDANCE.map((item) => (
            <Box
              key={item.title}
              backgroundColor="warmSurfaceSoft"
              borderRadius="m"
              padding="m"
              borderWidth={1}
              borderColor="border"
            >
              <Text variant="bodySmall" weight="semibold" color="textPrimary" marginBottom="xs">
                {item.title}
              </Text>
              <Text variant="caption" color="textSecondary">
                {item.detail}
              </Text>
            </Box>
          ))}
        </Box>
      </Card>

      <Card
        variant="elevated"
        padding="m"
        style={{
          borderRadius: 20,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: theme.colors.border,
        }}
      >
        <Box flexDirection="row" alignItems="center" gap="xs" marginBottom="s">
          <HeartIcon size={18} color={theme.colors.textSecondary} weight="fill" />
          <Text variant="h3" color="textPrimary">
            Your records & options
          </Text>
        </Box>
        <Text variant="caption" color="textSecondary" marginBottom="m">
          Your previous pregnancy remains archived in your history. You can export it for your records, keep it privately, start a new journey when you are ready, or delete it permanently from Settings.
        </Text>

        <Box gap="s">
          <Button
            title="Manage Archive & Settings"
            onPress={onOpenSettings ?? (() => router.push('/(modals)/settings'))}
            variant="outline"
            size="sm"
          />
          <Button
            title="Open Appointment Summary / Export"
            onPress={() => router.push('/(modals)/doctor-report' as any)}
            variant="ghost"
            size="sm"
          />
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" paddingHorizontal="s" paddingTop="xs">
            <Box flexDirection="row" alignItems="center" gap="xs">
              <ChatCircleDotsIcon size={16} color={theme.colors.textMuted} />
              <Text variant="caption" color="textMuted">
                AI chat remains available if you want quiet support
              </Text>
            </Box>
            <ExportIcon size={14} color={theme.colors.textMuted} />
          </Box>
        </Box>
      </Card>

      <Box alignItems="center">
        <Box flexDirection="row" alignItems="center" gap="xs">
          <GearIcon size={13} color={theme.colors.textMuted} />
          <Text variant="micro" color="textMuted">
            Not a replacement for medical care or bereavement counseling
          </Text>
        </Box>
      </Box>
    </Box>
  );
}
