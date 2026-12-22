import React from 'react';
import { Pressable, type ViewStyle, type Insets } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '@shopify/restyle';
import { type Theme } from '@/theme/theme';
import { Box, type BoxProps } from '@/theme/restyleComponents';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface TouchableProps extends Omit<BoxProps, 'hitSlop'> {
  onPress?: () => void;
  disabled?: boolean;
  activeScale?: number;
  children?: React.ReactNode;
  style?: ViewStyle;
  hitSlop?: Insets | number;
}

export function Touchable({
  onPress,
  disabled = false,
  activeScale = 0.97,
  children,
  style,
  hitSlop,
  ...pressableProps
}: TouchableProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(activeScale, { damping: 15, stiffness: 150 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 150 });
  };

  // Accessibility props land on the Pressable, not on the inner Box: a label on a
  // non-actionable child is never announced as the control's name. Route the whole
  // accessibility surface (label, role, state, hint, value, aria-*) there.
  const boxProps: BoxProps = {};
  const a11yProps: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(pressableProps)) {
    if (
      key === 'testID' ||
      key === 'accessible' ||
      key === 'importantForAccessibility' ||
      key === 'focusable' ||
      key.startsWith('accessibility') ||
      key.startsWith('onAccessibility') ||
      key.startsWith('aria')
    ) {
      a11yProps[key] = value;
    } else {
      (boxProps as Record<string, unknown>)[key] = value;
    }
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      {...a11yProps}
      style={[animatedStyle, { opacity: disabled ? 0.5 : 1 }, style]}
    >
      <Box {...boxProps}>{children}</Box>
    </AnimatedPressable>
  );
}
