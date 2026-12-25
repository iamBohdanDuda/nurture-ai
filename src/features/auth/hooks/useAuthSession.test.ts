import { useAuthSession } from './useAuthSession';
import { authService } from '../services/authService';
import { supabase } from '@/config/supabase';
import { useAuthStore } from '@/stores/authStore';
import { act, renderHook, waitFor } from '../../../../test/testUtils';

jest.mock('@/config/supabase', () => ({ supabase: { auth: { onAuthStateChange: jest.fn() } } }));
jest.mock('../services/authService', () => ({
  authService: { getSession: jest.fn(), clearLocalData: jest.fn(async () => undefined) },
}));

const onAuthStateChange = supabase.auth.onAuthStateChange as jest.Mock;
const getSession = authService.getSession as jest.Mock;
const clearLocalData = authService.clearLocalData as jest.Mock;
const isAuthenticated = () => useAuthStore.getState().isAuthenticated;

describe('useAuthSession', () => {
  let emit: (event: string, session: unknown) => void;

  beforeEach(() => {
    clearLocalData.mockClear();
    onAuthStateChange.mockReset();
    onAuthStateChange.mockImplementation((callback) => {
      emit = callback;
      return { data: { subscription: { unsubscribe: jest.fn() } } };
    });
    getSession.mockReset();
    getSession.mockResolvedValue({ user: { id: 'user-1' } });
    useAuthStore.setState({ ...useAuthStore.getInitialState(), user: { id: 'user-1' } as never, isAuthenticated: true }, true);
  });

  it('returns to sign-in and clears the health data when the server ends the session', async () => {
    await renderHook(() => useAuthSession());
    await act(async () => emit('SIGNED_OUT', null));
    expect(isAuthenticated()).toBe(false);
    expect(clearLocalData).toHaveBeenCalled();
  });

  it('notices a session that ended before the app was listening', async () => {
    getSession.mockResolvedValue(null);
    await renderHook(() => useAuthSession());
    await waitFor(() => expect(isAuthenticated()).toBe(false));
  });

  it('keeps an offline user signed in', async () => {
    getSession.mockRejectedValue(new Error('Network request failed'));
    await renderHook(() => useAuthSession());
    await act(async () => emit('INITIAL_SESSION', null));
    expect(isAuthenticated()).toBe(true);
    expect(clearLocalData).not.toHaveBeenCalled();
  });
});
