import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@shopify/restyle';
import { QueryClientProvider } from '@tanstack/react-query';
import { theme } from '@/theme';
import { queryClient } from '@/services/api';
import { useRevenueCat } from '@/hooks/useRevenueCat';
import { useAuthSession } from '@/features/auth/hooks/useAuthSession';
import { usePasswordRecovery } from '@/features/auth/hooks/usePasswordRecovery';
import { useNotificationBootstrap } from '@/features/notifications/hooks/useNotificationBootstrap';

interface ProvidersProps {
  children: React.ReactNode;
}

export function Providers({ children }: ProvidersProps) {
  useRevenueCat();
  useAuthSession();
  usePasswordRecovery();
  useNotificationBootstrap();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider theme={theme} children={
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider>
            {children}
          </SafeAreaProvider>
        </QueryClientProvider>
      } />
    </GestureHandlerRootView>
  );
}
