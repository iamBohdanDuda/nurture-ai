import React from 'react';
import { useTheme } from '@shopify/restyle';
import { ArrowCounterClockwiseIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';
import { useWater } from '../hooks/useWater';

/** Removes the newest glass logged today. Renders nothing when there is none. */
export function UndoWaterButton() {
  const theme = useTheme<Theme>();
  const { lastGlass, undoLastGlass, isUndoing } = useWater();
  if (!lastGlass) return null;

  return (
    <Touchable
      onPress={undoLastGlass}
      disabled={isUndoing}
      accessibilityRole="button"
      style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
    >
      <Box flexDirection="row" alignItems="center" gap="xs">
        <ArrowCounterClockwiseIcon size={16} color={theme.colors.primaryDark} weight="bold" />
        <Text variant="bodySmall" weight="semibold" color="primaryDark">
          Undo last glass ({lastGlass.amount_ml} ml)
        </Text>
      </Box>
    </Touchable>
  );
}
