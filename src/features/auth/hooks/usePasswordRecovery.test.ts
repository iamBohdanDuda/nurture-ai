import React from 'react';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { usePasswordRecovery } from './usePasswordRecovery';
import { authService } from '../services/authService';
import { useAuthStore } from '@/stores/authStore';
import { act, renderHook, waitFor } from '../../../../test/testUtils';

jest.mock('expo-linking', () => require('../../../../test/mocks/expoLinking').expoLinkingMock);

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

jest.mock('../services/authService', () => ({
  authService: { completeRecoveryFromUrl: jest.fn() },
}));

const linking = Linking as jest.Mocked<typeof Linking>;
const replace = router.replace as jest.Mock;
const completeRecovery = authService.completeRecoveryFromUrl as jest.Mock;

type UrlListener = (event: { url: string }) => void;

describe('usePasswordRecovery', () => {
  let listeners: UrlListener[] = [];

  beforeEach(() => {
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    replace.mockClear();
    completeRecovery.mockReset();
    linking.getInitialURL.mockReset();
    linking.getLinkingURL.mockReset();
    linking.addEventListener.mockReset();
    listeners = [];
    linking.addEventListener.mockImplementation(((_type: 'url', handler: UrlListener) => {
      listeners.push(handler);
      return { remove: jest.fn() };
    }) as unknown as typeof linking.addEventListener);
  });

  it('opens the reset screen for a cold-start recovery link and marks it ready', async () => {
    const url = 'nurtureai://reset-password?code=abc123';
    linking.getLinkingURL.mockReturnValue(null);
    linking.getInitialURL.mockResolvedValue(url);
    completeRecovery.mockResolvedValue({ session: null, user: null });

    await renderHook(() => usePasswordRecovery());

    await waitFor(() => expect(useAuthStore.getState().isPasswordRecoveryReady).toBe(true));
    expect(replace).toHaveBeenCalledWith('/(auth)/reset-password');
    expect(completeRecovery).toHaveBeenCalledWith(url);
    expect(useAuthStore.getState().recoveryError).toBeNull();
  });

  it('accepts a recovery token delivered in the URL fragment', async () => {
    const url = 'https://app.example.com/reset-password#access_token=at&refresh_token=rt';
    linking.getLinkingURL.mockReturnValue(null);
    linking.getInitialURL.mockResolvedValue(url);
    completeRecovery.mockResolvedValue({ session: null, user: null });

    await renderHook(() => usePasswordRecovery());

    await waitFor(() => expect(useAuthStore.getState().isPasswordRecoveryReady).toBe(true));
    expect(completeRecovery).toHaveBeenCalledWith(url);
  });

  it('reports an expired link without leaving the app in a pending state', async () => {
    linking.getLinkingURL.mockReturnValue(null);
    linking.getInitialURL.mockResolvedValue('nurtureai://reset-password?token_hash=abc&type=recovery');
    completeRecovery.mockRejectedValue(new Error('Token has expired or is invalid'));

    await renderHook(() => usePasswordRecovery());

    await waitFor(() => expect(useAuthStore.getState().recoveryError).toMatch(/invalid or has expired/i));
    expect(useAuthStore.getState().isPasswordRecoveryReady).toBe(false);
    expect(replace).toHaveBeenCalledWith('/(auth)/reset-password');
  });

  it('ignores links that are not password recovery links', async () => {
    linking.getLinkingURL.mockReturnValue(null);
    linking.getInitialURL.mockResolvedValue('nurtureai://home?code=abc123');

    await renderHook(() => usePasswordRecovery());

    await waitFor(() => expect(linking.getInitialURL).toHaveBeenCalled());
    expect(replace).not.toHaveBeenCalled();
    expect(completeRecovery).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isPasswordRecovery).toBe(false);
  });

  it('handles a recovery link that arrives while the app is open, once per link', async () => {
    const url = 'nurtureai://reset-password?code=late-link';
    linking.getLinkingURL.mockReturnValue(null);
    linking.getInitialURL.mockResolvedValue(null);
    completeRecovery.mockResolvedValue({ session: null, user: null });

    await renderHook(() => usePasswordRecovery());
    await waitFor(() => expect(listeners).toHaveLength(1));

    await act(async () => { listeners[0]({ url }); });
    await waitFor(() => expect(useAuthStore.getState().isPasswordRecoveryReady).toBe(true));

    await act(async () => { listeners[0]({ url }); });
    expect(completeRecovery).toHaveBeenCalledTimes(1);
  });
});
