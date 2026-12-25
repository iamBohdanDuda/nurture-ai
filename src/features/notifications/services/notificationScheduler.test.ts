import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { localDateKey } from './habitTrendAnalyzer';
import {
  buildNotificationPlan,
  cancelManagedNotifications,
  isWithinQuietHours,
  MANAGED_PREFIX,
  notificationContent,
  schedulePostMealGlucoseTimer,
  suppressNotificationsToday,
  syncScheduledNotifications,
  type SchedulingPreferences,
  type SchedulingReminder,
} from './notificationScheduler';

const NOW = new Date(2026, 11, 2, 8, 0, 0);
const OFFSET = -NOW.getTimezoneOffset();

const preferences: SchedulingPreferences = {
  notifications_enabled: true,
  pills_enabled: true,
  hydration_enabled: true,
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
};

function reminder(overrides: Partial<SchedulingReminder>): SchedulingReminder {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Prenatal',
    body: null,
    reminder_type: 'medication',
    is_active: true,
    schedule_kind: 'daily',
    time_of_day: '09:00',
    days_of_week: null,
    interval_minutes: null,
    target_key: 'prenatal',
    ...overrides,
  };
}

function plan(input: SchedulingReminder[], options: Parameters<typeof buildNotificationPlan>[2] = {}) {
  return buildNotificationPlan(input, preferences, { now: NOW, utcOffsetMinutes: OFFSET, ...options });
}

describe('notificationScheduler', () => {
  it('knows overnight and same-day quiet windows', () => {
    expect(isWithinQuietHours(23 * 60, 22 * 60, 8 * 60)).toBe(true);
    expect(isWithinQuietHours(7 * 60, 22 * 60, 8 * 60)).toBe(true);
    expect(isWithinQuietHours(9 * 60, 22 * 60, 8 * 60)).toBe(false);
    expect(isWithinQuietHours(13 * 60, 12 * 60, 14 * 60)).toBe(true);
    expect(isWithinQuietHours(15 * 60, 12 * 60, 14 * 60)).toBe(false);
    expect(isWithinQuietHours(9 * 60, 9 * 60, 9 * 60)).toBe(false);
  });

  it('schedules a daily reminder for the next seven days at its local time', () => {
    const result = plan([reminder({})]);
    expect(result).toHaveLength(7);
    expect(result.every((item) => item.date.getHours() === 9 && item.date.getMinutes() === 0)).toBe(true);
    expect(result[0].identifier).toContain(':09:00');
    expect(new Set(result.map((item) => item.identifier)).size).toBe(7);
  });

  it('rings at the time the user picked, even inside quiet hours', () => {
    expect(plan([reminder({ time_of_day: '23:00' })])).toHaveLength(7);
    // 06:00 has already passed today.
    expect(plan([reminder({ time_of_day: '06:00' })])).toHaveLength(6);
    expect(plan([reminder({ reminder_type: 'glucose', time_of_day: '07:00' })])).toHaveLength(6);
  });

  it('keeps water nudges and repeats out of quiet hours', () => {
    expect(plan([reminder({ reminder_type: 'hydration', time_of_day: '23:00' })])).toEqual([]);
    const repeats = plan([reminder({ schedule_kind: 'interval', time_of_day: '23:00', interval_minutes: 120 })]);
    expect(repeats.map((item) => item.date.getHours())).toEqual(expect.not.arrayContaining([1, 3, 5, 7]));
  });

  it('does not schedule a pill again on the day it was taken', () => {
    const today = localDateKey(NOW, OFFSET);
    const result = plan([reminder({}), reminder({ id: 'iron', target_key: 'iron' })], { vitaminsTaken: ['prenatal'] });
    expect(result.filter((item) => item.dateKey === today).map((item) => item.reminder.id)).toEqual(['iron']);
    // Tomorrow's dose is still planned.
    expect(result.filter((item) => item.reminder.target_key === 'prenatal')).toHaveLength(6);
  });

  it('schedules interval nudges from the start time until quiet hours begin', () => {
    const result = plan([
      reminder({ reminder_type: 'hydration', schedule_kind: 'interval', time_of_day: '09:00', interval_minutes: 120 }),
    ]);
    // 09, 11, 13, 15, 17, 19, 21 for two days.
    expect(result).toHaveLength(14);
    expect(result.filter((item) => item.dateKey === localDateKey(NOW, OFFSET))).toHaveLength(7);
  });

  it('suppresses the rest of today once the water goal is met', () => {
    const result = plan(
      [reminder({ reminder_type: 'hydration', schedule_kind: 'interval', time_of_day: '09:00', interval_minutes: 120 })],
      { hydrationMet: true }
    );
    expect(result).toHaveLength(7);
    expect(result.every((item) => item.dateKey !== localDateKey(NOW, OFFSET))).toBe(true);
  });

  it('pushes the next nudge back after a logged glass', () => {
    const result = plan(
      [reminder({ reminder_type: 'hydration', schedule_kind: 'interval', time_of_day: '09:00', interval_minutes: 120 })],
      { lastHydrationAt: new Date(2026, 11, 2, 10, 0, 0).toISOString() }
    );
    // 12:00 is still inside the two-hour buffer, so today starts at 13:00.
    const today = result.filter((item) => item.dateKey === localDateKey(NOW, OFFSET));
    expect(today.map((item) => item.date.getHours())).toEqual([13, 15, 17, 19, 21]);
  });

  it('honours days of week and one-time reminders', () => {
    const monday = plan([reminder({ schedule_kind: 'weekdays', days_of_week: [1] })]);
    expect(monday).toHaveLength(1);
    expect(monday[0].date.getDay()).toBe(1);
    expect(plan([reminder({ schedule_kind: 'one_time', time_of_day: '10:00' })])).toHaveLength(1);
    expect(plan([reminder({ schedule_kind: 'one_time', time_of_day: '07:00' })])).toEqual([]);
  });

  it('stops scheduling when the master or per-category toggle is off', () => {
    expect(buildNotificationPlan([reminder({})], { ...preferences, notifications_enabled: false }, { now: NOW })).toEqual([]);
    expect(buildNotificationPlan([reminder({})], { ...preferences, pills_enabled: false }, { now: NOW })).toEqual([]);
    expect(
      buildNotificationPlan(
        [reminder({ reminder_type: 'hydration' })],
        { ...preferences, hydration_enabled: false },
        { now: NOW }
      )
    ).toEqual([]);
  });

  it('builds tap data with the category and a reminder id', () => {
    const content = notificationContent(reminder({}), '2026-12-02');
    expect(content.data).toMatchObject({ reminderId: '11111111-1111-4111-8111-111111111111', dateKey: '2026-12-02' });
    expect(content.categoryIdentifier).toContain('MEDICATION');
    expect(notificationContent(reminder({ reminder_type: 'hydration' }), '2026-12-02').categoryIdentifier).toContain(
      'HYDRATION'
    );
  });

  it('uses custom copy and stable category variants for default reminders', () => {
    expect(notificationContent(reminder({ body: 'Take it with breakfast.' }), '2026-12-02').body).toBe(
      'Take it with breakfast.'
    );

    const first = notificationContent(reminder({ body: null }), '2026-12-02', '09:00');
    const later = notificationContent(reminder({ body: null }), '2026-12-02', '11:00');
    expect(notificationContent(reminder({ body: null }), '2026-12-02', '09:00')).toEqual(first);
    expect(first.title).not.toBe('Prenatal');
    expect(first.body).toContain('prenatal');
    expect(later.title).not.toBe(first.title);

    const hydration = notificationContent(
      reminder({ body: null, reminder_type: 'hydration' }),
      '2026-12-02',
      '09:00'
    );
    expect(hydration.title).not.toBe('Prenatal');
    expect(hydration.body).toMatch(/water|sips/);
  });

  it('rotates through several notification headers and refreshes legacy default bodies', () => {
    const slots = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00'];
    const titles = slots.map(
      (slot) => notificationContent(reminder({ body: null }), '2026-12-02', slot).title
    );
    expect(new Set(titles).size).toBeGreaterThan(2);
    expect(
      notificationContent(
        reminder({ body: 'Time for your prenatal.' }),
        '2026-12-02',
        '09:00'
      ).body
    ).not.toBe('Time for your prenatal.');
  });

  it('skips a time that already passed today but keeps the rest of the horizon', () => {
    const later = new Date(2026, 11, 2, 10, 0, 0);
    const result = plan([reminder({ time_of_day: '09:00' })], { now: later });
    expect(result).toHaveLength(6);
    expect(result.every((item) => item.date.getTime() > later.getTime())).toBe(true);
  });

  it('falls back to the per-category default start time', () => {
    expect(plan([reminder({ time_of_day: null, reminder_type: 'medication' })])[0].date.getHours()).toBe(8);
    expect(plan([reminder({ time_of_day: null, reminder_type: 'hydration' })])[0].date.getHours()).toBe(9);
    expect(plan([reminder({ time_of_day: null, reminder_type: 'appointment' })])[0].date.getHours()).toBe(9);
  });

  it('deduplicates identical reminder ids across the plan', () => {
    const duplicate = reminder({});
    expect(plan([duplicate, duplicate])).toHaveLength(7);
  });

  it('cancels only notifications created by this app', async () => {
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce([
      { identifier: `${MANAGED_PREFIX}one:2026-12-02:09:00`, content: { data: {} } },
      { identifier: 'unmanaged:1', content: { data: {} } },
    ]);

    await cancelManagedNotifications();

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledWith(`${MANAGED_PREFIX}one:2026-12-02:09:00`);
  });

  it('replaces the managed schedule and returns how many reminders were planned', async () => {
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce([
      { identifier: `${MANAGED_PREFIX}old:2026-12-02:08:00`, content: { data: {} } },
    ]);

    await expect(
      syncScheduledNotifications([reminder({})], preferences, { now: NOW, utcOffsetMinutes: OFFSET })
    ).resolves.toBe(7);

    expect(cancel).toHaveBeenCalledWith(`${MANAGED_PREFIX}old:2026-12-02:08:00`);
    expect(schedule).toHaveBeenCalledTimes(7);
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: expect.stringContaining(MANAGED_PREFIX),
        trigger: expect.objectContaining({ type: 'date', date: expect.any(Date) }),
      })
    );
  });

  it('clears stale entries without scheduling when permission is denied', async () => {
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce([
      { identifier: `${MANAGED_PREFIX}old:2026-12-02:08:00`, content: { data: {} } },
    ]);
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    schedule.mockClear();
    cancel.mockClear();

    await expect(
      syncScheduledNotifications([reminder({})], preferences, { now: NOW, utcOffsetMinutes: OFFSET })
    ).resolves.toBe(0);

    expect(schedule).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledWith(`${MANAGED_PREFIX}old:2026-12-02:08:00`);
  });

  it('rejects the post-meal timer when permission is denied', async () => {
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied' });
    schedule.mockClear();

    await expect(schedulePostMealGlucoseTimer(60, 'Lunch', NOW)).rejects.toThrow(/permission/i);
    expect(schedule).not.toHaveBeenCalled();
  });

  it('routes Android notifications to the reminder category channel', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

    await syncScheduledNotifications(
      [
        reminder({ reminder_type: 'medication', time_of_day: '08:00' }),
        reminder({
          id: '22222222-2222-4222-8222-222222222222',
          reminder_type: 'hydration',
          time_of_day: '09:00',
          target_key: 'hydration',
        }),
      ],
      preferences,
      { now: NOW, utcOffsetMinutes: OFFSET }
    );

    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: expect.objectContaining({ channelId: 'pills' }) })
    );
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({ trigger: expect.objectContaining({ channelId: 'hydration' }) })
    );
  });

  it('clears the schedule without creating new reminders when disabled', async () => {
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce([
      { identifier: `${MANAGED_PREFIX}old:2026-12-02:08:00`, content: { data: {} } },
    ]);

    await expect(
      syncScheduledNotifications(
        [reminder({})],
        { ...preferences, notifications_enabled: false },
        { now: NOW, utcOffsetMinutes: OFFSET }
      )
    ).resolves.toBe(0);

    expect(schedule).not.toHaveBeenCalled();
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      `${MANAGED_PREFIX}old:2026-12-02:08:00`
    );
  });

  it('cancels only today’s managed matching notifications', async () => {
    const todayKey = localDateKey(NOW, OFFSET);
    const tomorrowKey = localDateKey(new Date(NOW.getTime() + 86_400_000), OFFSET);
    const requests = [
      { identifier: `${MANAGED_PREFIX}one:${todayKey}:09:00`, content: { data: { reminderType: 'hydration' } } },
      { identifier: `${MANAGED_PREFIX}two:${todayKey}:10:00`, content: { data: { reminderType: 'medication' } } },
      { identifier: `${MANAGED_PREFIX}one:${tomorrowKey}:09:00`, content: { data: { reminderType: 'hydration' } } },
      { identifier: 'unmanaged:1', content: { data: { reminderType: 'hydration' } } },
    ];
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce(requests);
    cancel.mockClear();

    await expect(
      suppressNotificationsToday({ reminderType: 'hydration' }, NOW, OFFSET)
    ).resolves.toBe(1);
    expect(cancel).toHaveBeenCalledWith(`${MANAGED_PREFIX}one:${todayKey}:09:00`);
  });

  it('can narrow suppression to one reminder or one target key', async () => {
    const todayKey = localDateKey(NOW, OFFSET);
    const requests = [
      {
        identifier: `${MANAGED_PREFIX}one:${todayKey}:09:00`,
        content: { data: { reminderId: 'one', targetKey: 'prenatal', reminderType: 'medication' } },
      },
      {
        identifier: `${MANAGED_PREFIX}one:${todayKey}:11:00`,
        content: { data: { reminderId: 'one', targetKey: 'prenatal', reminderType: 'medication' } },
      },
      {
        identifier: `${MANAGED_PREFIX}two:${todayKey}:10:00`,
        content: { data: { reminderId: 'two', targetKey: 'iron', reminderType: 'medication' } },
      },
    ];
    const getAll = Notifications.getAllScheduledNotificationsAsync as jest.Mock;
    const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
    getAll.mockResolvedValueOnce(requests);
    cancel.mockClear();

    await expect(suppressNotificationsToday({ reminderType: 'medication', targetKey: 'prenatal' }, NOW, OFFSET)).resolves.toBe(2);
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(cancel).not.toHaveBeenCalledWith(`${MANAGED_PREFIX}two:${todayKey}:10:00`);

    cancel.mockClear();
    getAll.mockResolvedValueOnce(requests);
    await expect(suppressNotificationsToday({ reminderId: 'two' }, NOW, OFFSET)).resolves.toBe(1);
    expect(cancel).toHaveBeenCalledWith(`${MANAGED_PREFIX}two:${todayKey}:10:00`);
  });
});
