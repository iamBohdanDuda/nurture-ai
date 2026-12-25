import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';
import { router } from 'expo-router';
import { subscribeToNotificationResponses, takeLastNotificationResponse } from '@/config/notifications';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { getAllVitamins, useTrackingStore } from '@/stores/trackingStore';
import { authService } from '@/features/auth/services/authService';
import { trackingService } from '@/features/tracking/services/trackingService';
import { toISODateKey } from '@/utils/date';
import { cancelManagedNotifications } from '../services/notificationScheduler';
import { reminderService } from '../services/reminderService';

// Coming back to the app refreshes the logs at most this often.
const LOG_SYNC_INTERVAL_MS = 5 * 60 * 1000;

async function handleNotificationAction(action: string, data: Record<string, unknown>) {
  const user = useAuthStore.getState().user;
  if (!user?.id) return;
  const tracking = useTrackingStore.getState();

  if (action === 'WATER_250') {
    const waterGoal = useNotificationPreferencesStore.getState().daily_water_goal_ml;
    tracking.addWaterLog(await trackingService.logWater(user.id, 250, waterGoal));
    await reminderService
      .afterWaterLogged(user.id, useTrackingStore.getState().todayWater, waterGoal)
      .catch((error) => console.warn('[Notifications] water suppression failed', error));
    return;
  }

  if (action === 'PRENATAL_TAKEN') {
    // The button is shown on every pill reminder; the notification says which pill it is for.
    const vitamin = getAllVitamins(tracking).find((item) => item.id === data.targetKey);
    if (!vitamin) {
      router.push('/(tabs)/track');
      return;
    }
    const { dateKey } = data;
    if (typeof dateKey === 'string' && dateKey !== toISODateKey(new Date())) {
      // Yesterday's reminder tapped after midnight: record that day, and leave today's dose and reminder alone.
      const loggedAt = new Date(`${dateKey}T23:59:00`).toISOString();
      await trackingService.logVitamin(user.id, vitamin.name, { loggedAt });
      return;
    }
    tracking.checkAndResetIfNewDay();
    if (!useTrackingStore.getState().vitaminsTaken.includes(vitamin.id)) {
      await trackingService.logVitamin(user.id, vitamin.name);
      tracking.toggleVitamin(vitamin.id);
    }
    await reminderService
      .afterVitaminLogged(vitamin.id)
      .catch((error) => console.warn('[Notifications] pill suppression failed', error));
    return;
  }

  if (action === 'LOG_GLUCOSE') {
    router.push('/(tabs)/track?tab=glucose' as never);
    return;
  }

  if (typeof data.url === 'string') router.push(data.url as never);
}

function reportFailedAction(error: unknown) {
  console.warn('[Notifications] quick action failed', error);
  Alert.alert('Not saved', 'Could not save this from the notification. Open Track and log it there.');
}

/**
 * Keeps the profile, on-device logs and reminder schedule in sync with the server and handles
 * notification taps / quick actions. Local-only V1: no push token is registered.
 */
export function useNotificationBootstrap() {
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    let cancelled = false;
    let lastLogSync = 0;
    const sync = async () => {
      if (!user?.id) return;
      useTrackingStore.getState().checkAndResetIfNewDay();
      // Before the schedule: a pregnancy paused on another device must not keep ringing here.
      await authService.refreshProfile(user.id).catch((error) => console.warn('[Auth] profile refresh failed', error));
      try {
        // Logs first: the schedule skips pills already taken, including those ticked on another device.
        if (Date.now() - lastLogSync > LOG_SYNC_INTERVAL_MS) {
          await trackingService.syncLogs(user.id);
          lastLogSync = Date.now();
        }
      } catch (error) {
        console.warn('[Tracking] log sync failed', error);
      }
      if (cancelled) return;
      await reminderService.syncNotificationsForUser(user.id).catch((error) => {
        if (!cancelled) console.warn('[Notifications] sync failed', error);
      });
    };

    if (!user?.id) {
      useNotificationPreferencesStore.getState().resetSettings();
      cancelManagedNotifications().catch(() => {});
      return;
    }

    sync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [user?.id]);

  useEffect(() => {
    const subscription = subscribeToNotificationResponses((action, data) =>
      handleNotificationAction(action, data).catch(reportFailedAction)
    );
    return () => subscription.remove();
  }, []);

  // Cold start: wait for the session so the quick action has a user to write for.
  useEffect(() => {
    if (!user?.id) return;
    takeLastNotificationResponse()
      .then((response) =>
        response ? handleNotificationAction(response.actionIdentifier, response.data) : undefined
      )
      .catch(reportFailedAction);
  }, [user?.id]);
}
