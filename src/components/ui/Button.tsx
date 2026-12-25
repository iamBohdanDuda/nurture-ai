import React from 'react';
import { useTheme } from '@shopify/restyle';
import { Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSoft' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  fullWidth?: boolean;
  /** Overrides the title for screen readers. */
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  icon,
  fullWidth = true,
  accessibilityLabel,
}: ButtonProps) {
  const theme = useTheme<Theme>();

  const sizeStyles: Record<ButtonSize, { height: number; paddingH: keyof Theme['spacing']; textVariant: 'button' | 'buttonSmall' }> = {
    sm: { height: 44, paddingH: 's', textVariant: 'buttonSmall' },
    md: { height: 48, paddingH: 'm', textVariant: 'button' },
    lg: { height: 56, paddingH: 'l', textVariant: 'button' },
  };

  const variantStyles: Record<ButtonVariant, { bg: keyof Theme['colors']; textColor: keyof Theme['colors']; borderColor?: keyof Theme['colors'] }> = {
    primary: { bg: 'primary', textColor: 'textInverse' },
    secondary: { bg: 'primaryLight', textColor: 'primaryDark' },
    ghost: { bg: 'transparent', textColor: 'primary' },
    danger: { bg: 'error', textColor: 'textInverse' },
    dangerSoft: { bg: 'errorSoft', textColor: 'error' },
    outline: { bg: 'transparent', textColor: 'primary', borderColor: 'primary' },
  };

  const { height, paddingH, textVariant } = sizeStyles[size];
  const { bg, textColor, borderColor } = variantStyles[variant];

  return (
    <Touchable
      onPress={onPress}
      disabled={disabled || loading}
      activeScale={0.97}
      accessibilityRole="button"
      accessibilityLabel={loading ? 'Loading...' : accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading }}
      // Touchable fades whatever is disabled; the greyed colours below already say it and stay readable
      style={{ opacity: 1 }}
    >
      <Box
        backgroundColor={disabled && variant !== 'ghost' ? 'disabledBackground' : bg}
        borderRadius="l"
        minHeight={height}
        paddingHorizontal={paddingH}
        flexDirection="row"
        alignItems="center"
        justifyContent="center"
        borderWidth={variant === 'outline' || variant === 'ghost' ? 1 : 0}
        borderColor={disabled ? 'border' : borderColor || (variant === 'ghost' ? 'border' : undefined)}
        width={fullWidth ? '100%' : undefined}
        style={
          variant === 'primary' && !disabled
            ? {
                shadowColor: theme.colors.primary,
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.18,
                shadowRadius: 8,
                elevation: 3,
              }
            : undefined
        }
      >
        {icon && <Box marginRight="s">{icon}</Box>}
        <Text variant={textVariant} color={disabled ? 'textMuted' : textColor}>
          {loading ? 'Loading...' : title}
        </Text>
      </Box>
    </Touchable>
  );
}
