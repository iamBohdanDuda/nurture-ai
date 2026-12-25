import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { Providers } from './providers';
import { useRevenueCat } from '@/hooks/useRevenueCat';
import { useAuthSession } from '@/features/auth/hooks/useAuthSession';
import { usePasswordRecovery } from '@/features/auth/hooks/usePasswordRecovery';
import { useNotificationBootstrap } from '@/features/notifications/hooks/useNotificationBootstrap';

jest.mock('react-native-gesture-handler', () => ({ GestureHandlerRootView: jest.requireActual('react-native').View }));
jest.mock('@/hooks/useRevenueCat', () => ({ useRevenueCat: jest.fn() }));
jest.mock('@/features/auth/hooks/useAuthSession', () => ({ useAuthSession: jest.fn() }));
jest.mock('@/features/auth/hooks/usePasswordRecovery', () => ({ usePasswordRecovery: jest.fn() }));
jest.mock('@/features/notifications/hooks/useNotificationBootstrap', () => ({ useNotificationBootstrap: jest.fn() }));

it('starts every app-wide listener', async () => {
  await render(<Providers><Text>App</Text></Providers>);
  for (const listener of [useRevenueCat, useAuthSession, usePasswordRecovery, useNotificationBootstrap]) {
    expect(listener).toHaveBeenCalled();
  }
});
