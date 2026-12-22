import React from 'react';
import {
  createBox,
  createText,
  createRestyleComponent,
  createVariant,
  type VariantProps,
} from '@shopify/restyle';
import { type Theme } from './theme';
import { FONT_FAMILIES, type FontWeight } from './typography';

export const Box = createBox<Theme>();

const RestyleText = createText<Theme>();
type RestyleTextProps = React.ComponentProps<typeof RestyleText>;

export type TextProps = Omit<RestyleTextProps, 'fontFamily' | 'fontWeight'> & {
  /** Select Inter weight via static fontFamily instead of fontWeight. */
  weight?: FontWeight;
};

// Keep .ts extension to preserve existing imports across the codebase.
export function Text({ weight, ...props }: TextProps) {
  return React.createElement(RestyleText, {
    ...props,
    ...(weight ? { fontFamily: FONT_FAMILIES[weight] } : undefined),
  });
}

const cardVariant = createVariant<Theme, 'cardVariants'>({
  themeKey: 'cardVariants',
});

export const Card = createRestyleComponent<
  VariantProps<Theme, 'cardVariants'> & React.ComponentProps<typeof Box>,
  Theme
>([cardVariant], Box);

export type BoxProps = React.ComponentProps<typeof Box>;
export type CardProps = React.ComponentProps<typeof Card>;
