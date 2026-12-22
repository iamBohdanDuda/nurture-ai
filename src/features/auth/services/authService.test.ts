import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { supabase, invokeFunction } from '@/config/supabase';
import { authService } from './authService';
import { biometricAuthService } from './biometricAuthService';
import { useChatStore } from '@/stores/chatStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useOnboardingStore } from '@/stores/onboardingStore';

jest.mock('@/config/supabase', () => ({
  supabase: {
    auth: {
      exchangeCodeForSession: jest.fn(),
      verifyOtp: jest.fn(),
      setSession: jest.fn(),
      signOut: jest.fn(),
      updateUser: jest.fn(),
    },
    from: jest.fn(),
  },
  invokeFunction: jest.fn(),
}));

jest.mock('expo-linking', () => require('../../../../test/mocks/expoLinking').expoLinkingMock);

const auth = supabase.auth as jest.Mocked<typeof supabase.auth>;
const from = supabase.from as jest.Mock;
const invoke = invokeFunction as jest.Mock;

function queryChain(result: { data?: unknown; error?: unknown }) {
  const single = jest.fn().mockResolvedValue(result);
  const chain: Record<string, jest.Mock> = {};
  chain.single = single;
  chain.select = jest.fn(() => chain);
  chain.eq = jest.fn(() => chain);
  chain.insert = jest.fn(() => chain);
  chain.update = jest.fn(() => chain);
  return chain;
}

describe('authService', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    useChatStore.setState(useChatStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    useOnboardingStore.setState(useOnboardingStore.getInitialState(), true);
  });

  describe('completeRecoveryFromUrl', () => {
    it('exchanges a callback code for a session', async () => {
      auth.exchangeCodeForSession.mockResolvedValue({ data: { session: 'session' }, error: null } as never);
      const result = await authService.completeRecoveryFromUrl('nurtureai://reset-password?code=abc123');
      expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('abc123');
      expect(result.session).toBe('session');
    });

    it('verifies a recovery token hash', async () => {
      auth.verifyOtp.mockResolvedValue({ data: { session: 'session' }, error: null } as never);
      await authService.completeRecoveryFromUrl('nurtureai://reset-password?token_hash=hash&type=recovery');
      expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash', type: 'recovery' });
    });

    it('sets a session from a token pair in the fragment', async () => {
      auth.setSession.mockResolvedValue({ data: { session: 'session' }, error: null } as never);
      await authService.completeRecoveryFromUrl('https://app.example.com/reset-password#access_token=at&refresh_token=rt');
      expect(auth.setSession).toHaveBeenCalledWith({ access_token: 'at', refresh_token: 'rt' });
    });

    it('rejects a link that reports an error', async () => {
      await expect(
        authService.completeRecoveryFromUrl('nurtureai://reset-password?error_description=Link+expired')
      ).rejects.toThrow('Link expired');
      expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    });

    it('rejects a link without recovery credentials', async () => {
      await expect(
        authService.completeRecoveryFromUrl('nurtureai://reset-password')
      ).rejects.toThrow(/invalid or incomplete/i);
    });
  });

  it('wipes cached data and local stores when the account is cleared', async () => {
    await AsyncStorage.setItem('nurtureai-cache', '{"secret":true}');
    useChatStore.setState({ messages: [{ id: 'm-1', text: 'private', role: 'user', createdAt: '2026-01-01' }] } as never);
    useTrackingStore.setState({ hydrationLogs: [{ id: 'h-1' }] } as never);

    await authService.clearLocalData();

    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
    expect(await AsyncStorage.getItem('nurtureai-cache')).toBeNull();
    expect(useChatStore.getState().messages).toEqual([]);
    expect(useTrackingStore.getState().hydrationLogs).toEqual([]);
    // The stores re-persist their reset state, so the keys may exist again — but no
    // trace of the previous account may survive in them.
    const leftovers = await Promise.all(
      (await AsyncStorage.getAllKeys()).map(async (key) => [key, await AsyncStorage.getItem(key)] as const)
    );
    expect(leftovers.filter(([, value]) => value?.includes('private') || value?.includes('h-1'))).toEqual([]);
  });

  it('updates the profile instead of failing when the row already exists', async () => {
    const insertChain = queryChain({ data: null, error: { code: '23505' } });
    const updateChain = queryChain({ data: { id: 'user-1' }, error: null });
    from.mockReturnValueOnce(insertChain).mockReturnValueOnce(updateChain);

    const result = await authService.createUserProfile({
      id: 'user-1', email: 'parent@example.com', first_name: 'Alex', pregnancy_start_date: '2026-01-01',
    });

    expect(insertChain.insert).toHaveBeenCalled();
    expect(updateChain.update).toHaveBeenCalledWith(
      expect.objectContaining({ first_name: 'Alex' })
    );
    expect(result.id).toBe('user-1');
  });

  it('treats a missing profile row as no profile', async () => {
    from.mockReturnValue(queryChain({ data: null, error: { code: 'PGRST116' } }));
    await expect(authService.getUserProfile('user-1')).resolves.toBeNull();
  });

  it('surfaces unexpected profile lookup errors', async () => {
    from.mockReturnValue(queryChain({ data: null, error: { code: '42501' } }));
    await expect(authService.getUserProfile('user-1')).rejects.toEqual({ code: '42501' });
  });

  it('deletes the account through the edge function before signing out locally and clearing biometrics', async () => {
    const clearSpy = jest.spyOn(biometricAuthService, 'clearCredentials').mockResolvedValue(undefined);
    invoke.mockResolvedValue({ ok: true });
    await authService.deleteAccount();
    expect(invoke).toHaveBeenCalledWith('delete-account', {});
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(clearSpy).toHaveBeenCalled();
  });

  it('clears saved biometric credentials when the password is updated, while preserving them on sign-out', async () => {
    const clearSpy = jest.spyOn(biometricAuthService, 'clearCredentials').mockResolvedValue(undefined);
    auth.signOut.mockResolvedValue({ error: null } as never);
    await authService.signOut();
    expect(clearSpy).not.toHaveBeenCalled();

    auth.updateUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null } as never);
    await authService.updatePassword('new-secret12');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-secret12' });
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });
});
