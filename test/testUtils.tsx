import React, { type ReactElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@shopify/restyle';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { render, type RenderOptions } from '@testing-library/react-native';
import { theme } from '@/theme';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // gcTime: Infinity keeps React Query's GC timers from outliving the test run.
      // Without it a mutation arms a 5-minute timer and Jest hangs after the suite passes.
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

interface TestRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  queryClient?: QueryClient;
}

export async function renderWithProviders(ui: ReactElement, options: TestRenderOptions = {}) {
  const { queryClient = createTestQueryClient(), ...renderOptions } = options;
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ThemeProvider theme={theme}>
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider
            initialMetrics={{
              frame: { x: 0, y: 0, width: 390, height: 844 },
              insets: { top: 47, right: 0, bottom: 34, left: 0 },
            }}
          >
            {children}
          </SafeAreaProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
  }
  const result = await render(ui, { wrapper: Wrapper, ...renderOptions });
  return { ...result, queryClient };
}

export * from '@testing-library/react-native';
