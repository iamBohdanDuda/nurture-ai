type NotificationsModule = typeof import('expo-notifications');
type ConfigModule = typeof import('./notifications');
type PlatformModule = typeof import('react-native').Platform;

function loadModules(): { notifications: NotificationsModule; config: ConfigModule; platform: PlatformModule } {
  jest.resetModules();
  const notifications = require('expo-notifications') as NotificationsModule;
  const config = require('./notifications') as ConfigModule;
  const { Platform } = require('react-native') as typeof import('react-native');
  return { notifications, config, platform: Platform };
}

describe('notification configuration', () => {
  it('creates the action categories once', async () => {
    const { notifications, config } = loadModules();

    await config.prepareNotifications();
    await config.prepareNotifications();

    expect(notifications.setNotificationChannelAsync).not.toHaveBeenCalled();
    expect(notifications.setNotificationCategoryAsync).toHaveBeenCalledTimes(3);
    expect(notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
      config.NOTIFICATION_CATEGORIES.medication,
      [expect.objectContaining({ identifier: 'PRENATAL_TAKEN' })]
    );
    expect(notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
      config.NOTIFICATION_CATEGORIES.hydration,
      [expect.objectContaining({ identifier: 'WATER_250' })]
    );
    expect(notifications.setNotificationCategoryAsync).toHaveBeenCalledWith(
      config.NOTIFICATION_CATEGORIES.glucose,
      [expect.objectContaining({ identifier: 'LOG_GLUCOSE' })]
    );
  });

  it('creates the Android channels once', async () => {
    const { notifications, config, platform } = loadModules();
    (platform as unknown as { OS: string }).OS = 'android';

    await config.prepareNotifications();
    await config.prepareNotifications();

    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(4);
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'pills',
      expect.objectContaining({ importance: notifications.AndroidImportance.HIGH })
    );
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'hydration',
      expect.objectContaining({ importance: notifications.AndroidImportance.DEFAULT })
    );
  });

  it('reads the current permission without prompting', async () => {
    const { notifications, config } = loadModules();
    (notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted' });
    await expect(config.hasNotificationPermission()).resolves.toBe(true);

    (notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    await expect(config.hasNotificationPermission()).resolves.toBe(false);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('skips the prompt when permission was already granted', async () => {
    const { notifications, config } = loadModules();
    (notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted' });

    await expect(config.requestNotificationPermission()).resolves.toBe(true);

    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(notifications.setNotificationCategoryAsync).toHaveBeenCalled();
  });

  it('keeps notifications off when the prompt is denied', async () => {
    const { notifications, config } = loadModules();
    (notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'undetermined' });
    (notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });

    await expect(config.requestNotificationPermission()).resolves.toBe(false);

    expect(notifications.requestPermissionsAsync).toHaveBeenCalled();
    expect(notifications.setNotificationCategoryAsync).not.toHaveBeenCalled();
  });

  it('maps and clears the cold-start notification response', async () => {
    const { notifications, config } = loadModules();
    (notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValueOnce(null);
    await expect(config.takeLastNotificationResponse()).resolves.toBeNull();
    expect(notifications.clearLastNotificationResponseAsync).not.toHaveBeenCalled();

    (notifications.getLastNotificationResponseAsync as jest.Mock).mockResolvedValueOnce({
      actionIdentifier: 'WATER_250',
      notification: { request: { content: { data: { url: '/(tabs)/track' } } } },
    });
    await expect(config.takeLastNotificationResponse()).resolves.toEqual({
      actionIdentifier: 'WATER_250',
      data: { url: '/(tabs)/track' },
    });
    expect(notifications.clearLastNotificationResponseAsync).toHaveBeenCalled();
  });

  it('forwards notification responses with their action and data', () => {
    const { notifications, config } = loadModules();
    const listener = jest.fn();
    (notifications.addNotificationResponseReceivedListener as jest.Mock).mockImplementation((callback) => {
      listener.mockImplementation(callback);
      return { remove: jest.fn() };
    });
    const onAction = jest.fn();

    config.subscribeToNotificationResponses(onAction);
    listener({
      actionIdentifier: 'PRENATAL_TAKEN',
      notification: { request: { content: { data: { reminderId: 'rem-1' } } } },
    });

    expect(onAction).toHaveBeenCalledWith('PRENATAL_TAKEN', { reminderId: 'rem-1' });
  });

  it('cancels every scheduled notification on sign-out', async () => {
    const { notifications, config } = loadModules();

    await config.cancelAllScheduledNotifications();

    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });
});
