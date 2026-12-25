import React, { useState } from 'react';
import { TextInput, type TextInputProps, type ViewStyle } from 'react-native';
import { useTheme } from '@shopify/restyle';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { EyeIcon, EyeSlashIcon } from 'phosphor-react-native';
import { Touchable } from '@/components/primitives/Touchable';
import { Box, Text } from '@/theme/restyleComponents';
import { type Theme } from '@/theme/theme';
import { inputTextStyle } from '@/theme/typography';

interface InputProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export function Input({
  label,
  error,
  hint,
  leftIcon,
  rightIcon,
  containerStyle,
  secureTextEntry,
  onFocus,
  onBlur,
  ...textInputProps
}: InputProps) {
  const theme = useTheme<Theme>();
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const borderProgress = useSharedValue(0);

  const showPasswordToggle = Boolean(secureTextEntry && !rightIcon);
  const resolvedSecureTextEntry = secureTextEntry ? !isPasswordVisible : false;
  const passwordToggleLabel = `${isPasswordVisible ? 'Hide' : 'Show'} ${label ? label.toLowerCase() : 'password'}`;

  const animatedBorderStyle = useAnimatedStyle(() => ({
    borderColor: borderProgress.value === 1
      ? theme.colors.borderFocused
      : error
        ? theme.colors.error
        : theme.colors.border,
  }));

  const handleFocus = (e: any) => {
    setIsFocused(true);
    borderProgress.value = withTiming(1, { duration: 200 });
    onFocus?.(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    borderProgress.value = withTiming(0, { duration: 200 });
    onBlur?.(e);
  };

  return (
    <Box marginBottom="m" style={containerStyle}>
      {label && (
        <Text variant="label" marginBottom="xs">
          {label}
        </Text>
      )}

      <Animated.View
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: theme.colors.inputBackground,
            borderRadius: theme.borderRadii.l,
            borderWidth: 1.5,
            paddingHorizontal: theme.spacing.m,
            height: 52,
          },
          animatedBorderStyle,
        ]}
      >
        {leftIcon && (
          <Box marginRight="s">{leftIcon}</Box>
        )}
        <TextInput
          accessibilityLabel={label}
          {...textInputProps}
          secureTextEntry={resolvedSecureTextEntry}
          autoCapitalize={secureTextEntry ? (textInputProps.autoCapitalize ?? 'none') : textInputProps.autoCapitalize}
          autoCorrect={secureTextEntry ? (textInputProps.autoCorrect ?? false) : textInputProps.autoCorrect}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholderTextColor={theme.colors.inputPlaceholder}
          style={{
            ...inputTextStyle,
            flex: 1,
            color: theme.colors.textPrimary,
          }}
        />
        {showPasswordToggle ? (
          <Box marginLeft="s">
            <Touchable
              onPress={() => setIsPasswordVisible((visible) => !visible)}
              disabled={textInputProps.editable === false}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={passwordToggleLabel}
            >
              {isPasswordVisible ? (
                <EyeSlashIcon size={20} color={theme.colors.textMuted} />
              ) : (
                <EyeIcon size={20} color={theme.colors.textMuted} />
              )}
            </Touchable>
          </Box>
        ) : rightIcon ? (
          <Box marginLeft="s">{rightIcon}</Box>
        ) : null}
      </Animated.View>

      {error && (
        <Text variant="caption" color="error" marginTop="xs">
          {error}
        </Text>
      )}
      {hint && !error && (
        <Text variant="caption" color="textMuted" marginTop="xs">
          {hint}
        </Text>
      )}
    </Box>
  );
}
