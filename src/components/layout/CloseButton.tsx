import React from 'react';
import { useTheme } from '@shopify/restyle';
import { XIcon } from 'phosphor-react-native';
import { Box } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';

interface CloseButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
}

export function CloseButton({ onPress, accessibilityLabel }: CloseButtonProps) {
  const theme = useTheme<Theme>();

  return (
    <Touchable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Box
        width={34}
        height={34}
        borderRadius="full"
        backgroundColor="warmSurfaceSoft"
        borderWidth={1}
        borderColor="border"
        alignItems="center"
        justifyContent="center"
      >
        <XIcon size={18} color={theme.colors.textPrimary} weight="bold" />
      </Box>
    </Touchable>
  );
}
