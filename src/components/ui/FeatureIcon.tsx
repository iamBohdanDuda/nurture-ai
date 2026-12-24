import React from 'react';
import { useTheme } from '@shopify/restyle';
import { Box } from '@/theme/restyleComponents';
import { FEATURES, type FeatureId } from '@/theme/features';
import { type Theme } from '@/theme/theme';

interface FeatureIconProps {
  feature: FeatureId;
  /** Circle diameter; the glyph is half of it. */
  size?: number;
}

/** A tracker's icon in its own colour. Use this instead of building a tinted circle by hand. */
export function FeatureIcon({ feature, size = 36 }: FeatureIconProps) {
  const theme = useTheme<Theme>();
  const { icon: Glyph, color, soft } = FEATURES[feature];

  return (
    <Box
      width={size}
      height={size}
      borderRadius="full"
      backgroundColor={soft}
      alignItems="center"
      justifyContent="center"
    >
      <Glyph size={Math.round(size / 2)} color={theme.colors[color]} weight="fill" />
    </Box>
  );
}
