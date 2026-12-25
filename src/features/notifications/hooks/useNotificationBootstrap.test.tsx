import { AppState } from 'react-native';
import { router } from 'expo-router';
import { act, renderHook, waitFor } from '../../../../test/testUtils';
import { subscribeToNotificationResponses, takeLastNotificationResponse } from '@/config/notifications';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { cancelManagedNotifications } from '../services/notificationScheduler';
import { reminderService } from '../services/reminderService';
import { useNotificationBootstrap } from './useNotificationBootstrap';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

jest.mock('@/config/notifications', () => ({
  subscribeToNotificationResponses: jest.fn(() => ({ remove: jest.fn() })),
  takeLastNotificationResponse: jest.fn(async () => null),
}));

jest.mock('@/features/auth/services/authService', () => ({
  authService: { refreshProfile: jest.fn(async () => undefined) },
}));

jest.mock('@/features/tracking/services/trackingService', () => ({
  trackingService: { logWater: jest.fn(), logVitamin: jest.fn(), syncLogs: jest.fn(async () => undefined) },
}));

jest.mock('../services/reminderService', () => ({
  reminderService: {
    syncNotificationsForUser: jest.fn(async () => 0),
    afterWaterLogged: jest.fn(async () => undefined),
    afterVitaminLogged: jest.fn(async () => undefined),
  },
}));

jest.mock('../services/notificationScheduler', () => ({
  cancelManagedNotifications: jest.fn(async () => undefined),
}));

const logWater = trackingService.logWater as jest.Mock;
const logVitamin = trackingService.logVitamin as jest.Mock;
const syncLogs = trackingService.syncLogs as jest.Mock;
const sync = reminderService.syncNotificationsForUser as jest.Mock;
const afterWaterLogged = reminderService.afterWaterLogged as jest.Mock;
const afterVitaminLogged = reminderService.afterVitaminLogged as jest.Mock;
const takeLastResponse = takeLastNotificationResponse as jest.Mock;
const subscribe = jest.fn();

function capturedHandler(): (action: string, data: Record<string, unknown>) => Promise<void> {
  return (subscribeToNotificationResponses as jest.Mock).mock.calls[0][0];
}

describe('useNotificationBootstrap', () => {
  beforeEach(() => {
    subscribe.mockClear();
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useNotificationPreferencesStore.setState(useNotificationPreferencesStore.getInitialState(), true);
    logWater.mockImplementation(async () => ({ id: 'water-1', amount_ml: 250, logged_at: new Date().toISOString() }));
    syncLogs.mockReset();
    syncLogs.mockResolvedValue(undefined);
    logVitamin.mockClear();
    afterVitaminLogged.mockClear();
    logVitamin.mockResolvedValue({});
  });

  it('syncs the schedule for the signed-in user', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });

    renderHook(() => useNotificationBootstrap());

    await waitFor(() => expect(sync).toHaveBeenCalledWith('user-1'));
  });

  it('logs 250 ml from the water quick action and suppresses the next nudge', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('WATER_250', {});
    });

    expect(logWater).toHaveBeenCalledWith('user-1', 250, 2000);
    expect(useTrackingStore.getState().todayWater).toBe(250);
    expect(afterWaterLogged).toHaveBeenCalledWith('user-1', 250, 2000);
  });

  it('marks the prenatal vitamin from the notification button', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('PRENATAL_TAKEN', { targetKey: 'prenatal' });
    });

    expect(logVitamin).toHaveBeenCalledWith('user-1', 'Prenatal Multivitamin');
    expect(useTrackingStore.getState().vitaminsTaken).toContain('prenatal');
    expect(afterVitaminLogged).toHaveBeenCalledWith('prenatal');
  });

  it('logs the pill the reminder was for, not the prenatal', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    useTrackingStore.setState({ renamedDefaultVitamins: { iron: 'Iron 65 mg' } });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('PRENATAL_TAKEN', { targetKey: 'iron' });
    });

    expect(logVitamin).toHaveBeenCalledTimes(1);
    expect(logVitamin).toHaveBeenCalledWith('user-1', 'Iron 65 mg');
    expect(useTrackingStore.getState().vitaminsTaken).toEqual(['iron']);
    expect(afterVitaminLogged).toHaveBeenCalledWith('iron');
  });

  it('opens Track instead of guessing when the reminder is not linked to a vitamin', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('PRENATAL_TAKEN', { targetKey: null });
    });

    expect(logVitamin).not.toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/(tabs)/track');
  });

  it("records last night's pill on its own day and leaves today's dose open", async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('PRENATAL_TAKEN', { targetKey: 'prenatal', dateKey: '2026-01-05' });
    });

    expect(logVitamin).toHaveBeenCalledWith('user-1', 'Prenatal Multivitamin', {
      loggedAt: new Date(2026, 0, 5, 23, 59).toISOString(),
    });
    expect(useTrackingStore.getState().vitaminsTaken).toEqual([]);
    expect(afterVitaminLogged).not.toHaveBeenCalled();
  });

  it('refreshes the profile and logs before planning reminders, and still plans them when that fails', async () => {
    const order: string[] = [];
    (authService.refreshProfile as jest.Mock).mockImplementationOnce(async () => {
      order.push('profile');
      throw new Error('offline');
    });
    syncLogs.mockImplementation(async () => {
      order.push('logs');
      throw new Error('offline');
    });
    sync.mockImplementation(async () => {
      order.push('reminders');
      return 0;
    });
    useAuthStore.setState({ user: { id: 'user-1' } as never });

    renderHook(() => useNotificationBootstrap());

    await waitFor(() => expect(order).toEqual(['profile', 'logs', 'reminders']));
  });

  it('routes a cold-start notification tap after the session is available', async () => {
    takeLastResponse.mockResolvedValueOnce({ actionIdentifier: 'default', data: { url: '/(modals)/reminders' } });
    useAuthStore.setState({ user: { id: 'user-1' } as never });

    renderHook(() => useNotificationBootstrap());

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/(modals)/reminders'));
  });

  it('routes a notification tap while the app is running', async () => {
    useAuthStore.setState({ user: { id: 'user-1' } as never });
    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(subscribeToNotificationResponses).toHaveBeenCalled());

    await act(async () => {
      await capturedHandler()('default', { url: '/(tabs)/track' });
    });

    expect(router.push).toHaveBeenCalledWith('/(tabs)/track');
  });

  it('clears preferences and cancels scheduled reminders on sign-out', async () => {
    useNotificationPreferencesStore.setState({ notifications_enabled: true, daily_water_goal_ml: 3000 });

    renderHook(() => useNotificationBootstrap());

    await waitFor(() => expect(cancelManagedNotifications).toHaveBeenCalled());
    expect(useNotificationPreferencesStore.getState().notifications_enabled).toBe(false);
    expect(useNotificationPreferencesStore.getState().daily_water_goal_ml).toBe(2000);
    expect(sync).not.toHaveBeenCalled();
  });

  it('re-syncs the schedule when the app returns to the foreground', async () => {
    let onAppStateChange: ((state: string) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, listener: (state: string) => void) => {
      onAppStateChange = listener;
      return { remove: jest.fn() };
    }) as never);
    useAuthStore.setState({ user: { id: 'user-1' } as never });

    renderHook(() => useNotificationBootstrap());
    await waitFor(() => expect(sync).toHaveBeenCalledWith('user-1'));

    sync.mockClear();
    await act(async () => {
      onAppStateChange?.('active');
    });

    await waitFor(() => expect(sync).toHaveBeenCalledWith('user-1'));
  });
});
