import React from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { type Icon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { CloseButton } from '@/components/layout/CloseButton';
import { type Theme } from '@/theme/theme';

interface ModalHeaderProps {
  title: string;
  subtitle?: string;
  icon: Icon;
  iconColor?: string;
  iconBackgroundColor?: keyof Theme['colors'];
  onClose: () => void;
  closeLabel: string;
}

export function ModalHeader({
  title,
  subtitle,
  icon: IconComponent,
  iconColor,
  iconBackgroundColor = 'warmSurfaceSoft',
  onClose,
  closeLabel,
}: ModalHeaderProps) {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();

  return (
    <Box
      paddingHorizontal="m"
      style={{ paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 16, paddingBottom: 16 }}
      borderBottomWidth={1}
      borderColor="border"
      flexDirection="row"
      justifyContent="space-between"
      alignItems="center"
      backgroundColor="surfaceElevated"
    >
      <Box flexDirection="row" alignItems="center" flex={1} marginRight="s">
        <Box
          width={36}
          height={36}
          borderRadius="full"
          backgroundColor={iconBackgroundColor}
          alignItems="center"
          justifyContent="center"
          marginRight="s"
        >
          <IconComponent size={18} color={iconColor ?? theme.colors.primary} weight="fill" />
        </Box>
        <Box flex={1}>
          <Text variant="h3" color="textPrimary" weight="bold">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" color="textMuted">
              {subtitle}
            </Text>
          ) : null}
        </Box>
      </Box>

      <CloseButton onPress={onClose} accessibilityLabel={closeLabel} />
    </Box>
  );
}
