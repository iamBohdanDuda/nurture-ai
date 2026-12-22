import React from 'react';
import { ScrollView, type ViewStyle, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { Box } from '@/theme/restyleComponents';
import { type Theme } from '@/theme/theme';

interface ScreenProps {
  children: React.ReactNode;
  scrollable?: boolean;
  padded?: boolean;
  safeTop?: boolean;
  safeBottom?: boolean;
  safeHorizontal?: boolean;
  hasTabBar?: boolean;
  backgroundColor?: keyof Theme['colors'];
  style?: ViewStyle;
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
}

export function Screen({
  children,
  scrollable = true,
  padded = true,
  safeTop = true,
  safeBottom = true,
  safeHorizontal = true,
  hasTabBar = true,
  backgroundColor = 'mainBackground',
  style,
  scrollRef,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme<Theme>();

  const containerStyle: ViewStyle = {
    flex: 1,
    backgroundColor: theme.colors[backgroundColor],
    paddingTop: safeTop ? insets.top : 0,
    paddingBottom: (!hasTabBar && safeBottom) ? insets.bottom : 0,
    paddingLeft: safeHorizontal ? insets.left : 0,
    paddingRight: safeHorizontal ? insets.right : 0,
    ...style,
  };

  const extraBottomPadding = hasTabBar ? 92 : (safeBottom ? insets.bottom + 16 : 16);

  const content = (
    <Box flex={1} paddingHorizontal={padded ? 'm' : '0'}>
      {children}
    </Box>
  );

  return (
    <KeyboardAvoidingView
      style={containerStyle}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {scrollable ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: extraBottomPadding }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </KeyboardAvoidingView>
  );
}
