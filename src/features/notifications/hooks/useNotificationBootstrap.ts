import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { subscribeToNotificationResponses, takeLastNotificationResponse } from '@/config/notifications';
import { useAuthStore } from '@/stores/authStore';
import { useNotificationPreferencesStore } from '@/stores/notificationPreferencesStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { trackingService } from '@/features/tracking/services/trackingService';
import { cancelManagedNotifications } from '../services/notificationScheduler';
import { reminderService } from '../services/reminderService';

async function handleNotificationAction(action: string, data: Record<string, unknown>) {
  const user = useAuthStore.getState().user;
  if (!user?.id) return;
  const tracking = useTrackingStore.getState();

  if (action === 'WATER_250') {
    const waterGoal = useNotificationPreferencesStore.getState().daily_water_goal_ml;
    await trackingService.logWater(user.id, 250, waterGoal);
    tracking.logWater(250, undefined, waterGoal);
    await reminderService
      .afterWaterLogged(user.id, useTrackingStore.getState().todayWater, waterGoal)
      .catch((error) => console.warn('[Notifications] water suppression failed', error));
    return;
  }

  if (action === 'PRENATAL_TAKEN') {
    if (!tracking.vitaminsTaken.includes('prenatal')) {
      await trackingService.logVitamin(user.id, 'Prenatal Multivitamin');
      tracking.toggleVitamin('prenatal');
    }
    await reminderService
      .afterVitaminLogged('prenatal')
      .catch((error) => console.warn('[Notifications] pill suppression failed', error));
    return;
  }

  if (action === 'LOG_GLUCOSE') {
    router.push('/(tabs)/track?tab=glucose' as never);
    return;
  }

  if (typeof data.url === 'string') router.push(data.url as never);
}

/**
 * Keeps the on-device schedule in sync with the server preferences and handles
 * notification taps / quick actions. Local-only V1: no push token is registered.
 */
export function useNotificationBootstrap() {
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      if (!user?.id) return;
      reminderService.syncNotificationsForUser(user.id).catch((error) => {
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
      handleNotificationAction(action, data).catch((error) =>
        console.warn('[Notifications] quick action failed', error)
      )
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
      .catch((error) => console.warn('[Notifications] cold-start tap failed', error));
  }, [user?.id]);
}
