import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import theme from '@/theme/theme';

export const NOTIFICATION_CATEGORIES = {
  medication: 'NAI_MEDICATION',
  hydration: 'NAI_HYDRATION',
  glucose: 'NAI_GLUCOSE',
} as const;

// Local-only V1: everything is scheduled and cancelled on the device.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const CHANNELS = [
  { id: 'pills', name: 'Pill & vitamin reminders', importance: Notifications.AndroidImportance.HIGH },
  { id: 'hydration', name: 'Hydration nudges', importance: Notifications.AndroidImportance.DEFAULT },
  { id: 'glucose', name: 'Post-meal glucose timer', importance: Notifications.AndroidImportance.HIGH },
  { id: 'insights', name: 'Weekly insights', importance: Notifications.AndroidImportance.DEFAULT },
] as const;

let channelsReady = false;
let categoriesReady = false;

export async function prepareNotifications(): Promise<void> {
  if (Platform.OS === 'android' && !channelsReady) {
    await Promise.all(
      CHANNELS.map((channel) =>
        Notifications.setNotificationChannelAsync(channel.id, {
          name: channel.name,
          importance: channel.importance,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: theme.colors.primary,
        })
      )
    );
    channelsReady = true;
  }

  if (!categoriesReady) {
    await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORIES.medication, [
      {
        identifier: 'PRENATAL_TAKEN',
        buttonTitle: 'Mark prenatal taken',
        options: { opensAppToForeground: true },
      },
    ]);
    await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORIES.hydration, [
      {
        identifier: 'WATER_250',
        buttonTitle: '+250 ml water',
        options: { opensAppToForeground: true },
      },
    ]);
    await Notifications.setNotificationCategoryAsync(NOTIFICATION_CATEGORIES.glucose, [
      {
        identifier: 'LOG_GLUCOSE',
        buttonTitle: 'Log glucose',
        options: { opensAppToForeground: true },
      },
    ]);
    categoriesReady = true;
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted';
}

export async function requestNotificationPermission(): Promise<boolean> {
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === 'granted') {
    await prepareNotifications();
    return true;
  }
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return false;
  await prepareNotifications();
  return true;
}

/** Routes the notification tap and quick actions; the caller supplies the handlers. */
export function subscribeToNotificationResponses(
  onAction: (actionIdentifier: string, data: Record<string, unknown>) => Promise<void> | void
) {
  return Notifications.addNotificationResponseReceivedListener((response) => {
    const data = (response.notification.request.content.data ?? {}) as Record<string, unknown>;
    Promise.resolve(onAction(response.actionIdentifier, data)).catch((error) =>
      console.warn('[Notifications] quick action failed', error)
    );
  });
}

/** The tap that cold-started the app, if any. Cleared so a later launch doesn't replay it. */
export async function takeLastNotificationResponse(): Promise<
  { actionIdentifier: string; data: Record<string, unknown> } | null
> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (!response) return null;
  await Notifications.clearLastNotificationResponseAsync();
  return {
    actionIdentifier: response.actionIdentifier,
    data: (response.notification.request.content.data ?? {}) as Record<string, unknown>,
  };
}

export async function cancelAllScheduledNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
