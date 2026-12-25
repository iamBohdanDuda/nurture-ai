import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { NOTIFICATION_CATEGORIES, hasNotificationPermission, prepareNotifications } from '@/config/notifications';
import { formatTimeOfDay, localDateKey, parseTimeOfDay } from './habitTrendAnalyzer';

export const MANAGED_PREFIX = 'nai:reminder:';
export const GLUCOSE_TIMER_PREFIX = 'nai:glucose-timer:';

export interface SchedulingReminder {
  id: string;
  title: string;
  body: string | null;
  reminder_type: 'medication' | 'hydration' | 'appointment' | 'glucose' | 'blood_pressure';
  is_active: boolean;
  schedule_kind: 'daily' | 'interval' | 'weekdays' | 'one_time';
  time_of_day: string | null;
  days_of_week: number[] | null;
  interval_minutes: number | null;
  target_key: string | null;
}

export interface SchedulingPreferences {
  notifications_enabled: boolean;
  pills_enabled: boolean;
  hydration_enabled: boolean;
  quiet_hours_start: string;
  quiet_hours_end: string;
}

export interface ScheduleOptions {
  now?: Date;
  /** Minutes east of UTC; defaults to the device timezone. */
  utcOffsetMinutes?: number;
  hydrationMet?: boolean;
  lastHydrationAt?: string | null;
  /** Vitamin ids already ticked today: their reminders must not come back (double-dose risk). */
  vitaminsTaken?: string[];
  pregnancyStatus?: 'active' | 'paused_loss' | 'completed';
}

export interface PlannedNotification {
  identifier: string;
  reminder: SchedulingReminder;
  date: Date;
  dateKey: string;
}

const HORIZON_DAYS = 7;
const INTERVAL_HORIZON_DAYS = 2;
// shortcut: local notifications only cover a rolling 7-day horizon and resync on app
// foreground. A user who does not open the app for a week stops getting nudges;
// upgrade to remote push if that matters.
const DEFAULT_START: Record<SchedulingReminder['reminder_type'], string> = {
  medication: '08:00',
  hydration: '09:00',
  appointment: '09:00',
  glucose: '08:00',
  blood_pressure: '09:00',
};

const MEDICATION_COPY = [
  {
    title: (name: string) => `${name} time`,
    body: (name: string) => `A gentle nudge to take your ${name.toLowerCase()}. Log it in NurtureAI when you’re done.`,
  },
  {
    title: (name: string) => `Your ${name.toLowerCase()} check-in`,
    body: (name: string) => `Take a moment for your routine, then mark your ${name.toLowerCase()} as taken.`,
  },
  {
    title: (name: string) => `A gentle ${name.toLowerCase()} reminder`,
    body: (name: string) => `When you’re ready, take your ${name.toLowerCase()} as directed and check it off in the app.`,
  },
  {
    title: (name: string) => `${name}, when you’re ready`,
    body: () => 'Your reminder is here. One small step, then you can get back to your day.',
  },
];

const HYDRATION_COPY = [
  {
    title: 'Time for a water break',
    body: 'Pause for a glass of water when you’re ready, then add it to today’s total.',
  },
  {
    title: 'A little hydration check-in',
    body: 'When you’re ready, have some water and update your progress in NurtureAI.',
  },
  {
    title: 'Ready for a sip?',
    body: 'Keep your water nearby and take a few sips when it suits you.',
  },
  {
    title: 'Your next glass of water',
    body: 'Take a short break, pour a glass, and log it in NurtureAI.',
  },
];

function copyVariant(seed: string, length: number) {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return hash % length;
}

function startMinutes(reminder: SchedulingReminder): number {
  return parseTimeOfDay(reminder.time_of_day) ?? parseTimeOfDay(DEFAULT_START[reminder.reminder_type]) ?? 9 * 60;
}

export function isWithinQuietHours(minutes: number, quietStart: number, quietEnd: number): boolean {
  if (quietStart === quietEnd) return false;
  // A window like 22:00–08:00 crosses midnight.
  return quietStart < quietEnd
    ? minutes >= quietStart && minutes < quietEnd
    : minutes >= quietStart || minutes < quietEnd;
}

function quietRange(preferences: SchedulingPreferences): [number, number] {
  return [
    parseTimeOfDay(preferences.quiet_hours_start) ?? 22 * 60,
    parseTimeOfDay(preferences.quiet_hours_end) ?? 8 * 60,
  ];
}

function enabledFor(reminder: SchedulingReminder, preferences: SchedulingPreferences): boolean {
  if (!preferences.notifications_enabled || !reminder.is_active) return false;
  if (reminder.reminder_type === 'medication') return preferences.pills_enabled;
  if (reminder.reminder_type === 'hydration') return preferences.hydration_enabled;
  return true;
}

function atLocalTime(base: Date, dayOffset: number, minutes: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + dayOffset,
    Math.floor(minutes / 60),
    minutes % 60,
    0,
    0
  );
}

function offsetFor(now: Date, options: ScheduleOptions): number {
  return options.utcOffsetMinutes ?? -now.getTimezoneOffset();
}

function planReminder(
  reminder: SchedulingReminder,
  preferences: SchedulingPreferences,
  options: ScheduleOptions,
  now: Date,
  offset: number
): PlannedNotification[] {
  if (!enabledFor(reminder, preferences)) return [];
  const [quietStart, quietEnd] = quietRange(preferences);
  const start = startMinutes(reminder);
  const horizon = reminder.schedule_kind === 'interval' ? INTERVAL_HORIZON_DAYS : HORIZON_DAYS;
  const todayKey = localDateKey(now, offset);
  const lastHydrationAt = options.lastHydrationAt ? new Date(options.lastHydrationAt) : null;
  const lastHydrationMinutes = lastHydrationAt
    ? lastHydrationAt.getHours() * 60 + lastHydrationAt.getMinutes()
    : null;

  const candidates: Date[] = [];
  for (let day = 0; day < horizon; day++) {
    const dayDate = atLocalTime(now, day, start);
    const dateKey = localDateKey(dayDate, offset);
    const isToday = dateKey === todayKey;
    const doneToday =
      isToday &&
      ((reminder.reminder_type === 'hydration' && !!options.hydrationMet) ||
        (reminder.reminder_type === 'medication' &&
          !!reminder.target_key &&
          !!options.vitaminsTaken?.includes(reminder.target_key)));

    if (reminder.schedule_kind === 'one_time' && day > 0) continue;
    if (reminder.schedule_kind === 'weekdays') {
      const weekdays = reminder.days_of_week ?? [0, 1, 2, 3, 4, 5, 6];
      if (!weekdays.includes(dayDate.getDay())) continue;
    }

    if (reminder.schedule_kind === 'interval') {
      const step = Math.min(720, Math.max(15, reminder.interval_minutes ?? 120));
      const windowEnd = quietStart > start ? quietStart : start + 12 * 60;
      for (let minutes = start; minutes < windowEnd; minutes += step) {
        if (doneToday) continue;
        // Logging water pushes the next nudge back by one interval instead of firing immediately.
        if (isToday && lastHydrationMinutes !== null && minutes < lastHydrationMinutes + step) continue;
        candidates.push(atLocalTime(now, day, minutes));
      }
      continue;
    }

    if (doneToday) continue;
    candidates.push(dayDate);
  }

  return candidates
    .filter((date) => date.getTime() > now.getTime())
    .filter((date) => {
      const minutes = date.getHours() * 60 + date.getMinutes();
      // A pill or check at a time the user picked must ring; quiet hours only hold back water and repeats.
      if (reminder.reminder_type !== 'hydration' && minutes === start) return true;
      return !isWithinQuietHours(minutes, quietStart, quietEnd);
    })
    .map((date) => {
      const dateKey = localDateKey(date, offset);
      const hhmm = formatTimeOfDay(date.getHours() * 60 + date.getMinutes());
      return {
        identifier: `${MANAGED_PREFIX}${reminder.id}:${dateKey}:${hhmm}`,
        reminder,
        date,
        dateKey,
      };
    });
}

/** Pure schedule plan: what would be scheduled right now, without touching the device. */
export function buildNotificationPlan(
  reminders: SchedulingReminder[],
  preferences: SchedulingPreferences,
  options: ScheduleOptions = {}
): PlannedNotification[] {
  const now = options.now ?? new Date();
  const offset = offsetFor(now, options);
  const seen = new Set<string>();
  return reminders
    .flatMap((reminder) => planReminder(reminder, preferences, options, now, offset))
    .filter((item) => {
      if (seen.has(item.identifier)) return false;
      seen.add(item.identifier);
      return true;
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function notificationContent(reminder: SchedulingReminder, dateKey: string, slotKey = '') {
  const seed = `${reminder.id}:${dateKey}:${slotKey}`;
  const medicationCopy = reminder.reminder_type === 'medication'
    ? MEDICATION_COPY[copyVariant(seed, MEDICATION_COPY.length)]
    : null;
  const hydrationCopy = reminder.reminder_type === 'hydration'
    ? HYDRATION_COPY[copyVariant(seed, HYDRATION_COPY.length)]
    : null;
  const legacyDefaultBody =
    reminder.body === 'A glass of water now keeps your hydration on track.' ||
    reminder.body === `Time for your ${reminder.title.toLowerCase()}.` ||
    reminder.body === `Time for ${reminder.title}.`;
  const defaultBody = medicationCopy?.body(reminder.title) ?? hydrationCopy?.body ?? `Time for ${reminder.title}.`;

  return {
    title: medicationCopy?.title(reminder.title) ?? hydrationCopy?.title ?? reminder.title,
    body: reminder.body && !legacyDefaultBody ? reminder.body : defaultBody,
    sound: true,
    categoryIdentifier:
      reminder.reminder_type === 'hydration'
        ? NOTIFICATION_CATEGORIES.hydration
        : reminder.reminder_type === 'medication'
          ? NOTIFICATION_CATEGORIES.medication
          : undefined,
    data: {
      reminderId: reminder.id,
      reminderType: reminder.reminder_type,
      targetKey: reminder.target_key,
      dateKey,
      url: reminder.reminder_type === 'hydration' ? '/(tabs)/track' : '/(tabs)/track',
    },
  };
}

function channelFor(reminder: SchedulingReminder): string {
  if (reminder.reminder_type === 'hydration') return 'hydration';
  if (reminder.reminder_type === 'medication') return 'pills';
  if (reminder.reminder_type === 'glucose') return 'glucose';
  return 'insights';
}

export async function cancelPostMealGlucoseTimer(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const timers = scheduled.filter((request) => request.identifier.startsWith(GLUCOSE_TIMER_PREFIX));
  await Promise.all(timers.map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)));
}

export async function schedulePostMealGlucoseTimer(
  targetMinutes: 60 | 120,
  mealName?: string,
  now = new Date()
): Promise<{ identifier: string; dueAtIso: string }> {
  await prepareNotifications();
  if (!(await hasNotificationPermission())) {
    throw new Error('Notification permission is required to schedule the post-meal timer.');
  }
  await cancelPostMealGlucoseTimer();
  const dueAt = new Date(now.getTime() + targetMinutes * 60 * 1000);
  const identifier = `${GLUCOSE_TIMER_PREFIX}${dueAt.getTime()}`;
  const label = targetMinutes === 60 ? '1-hour' : '2-hour';

  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: `Time for your ${label} post-meal glucose check`,
      body: mealName
        ? `Logged after "${mealName}". Open NurtureAI to record your reading.`
        : 'Open NurtureAI to record your post-meal glucose reading.',
      sound: true,
      categoryIdentifier: NOTIFICATION_CATEGORIES.glucose,
      data: {
        kind: 'glucose_timer',
        targetMinutes,
        url: '/(tabs)/track?tab=glucose',
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: dueAt,
      channelId: Platform.OS === 'android' ? 'glucose' : undefined,
    },
  });

  return { identifier, dueAtIso: dueAt.toISOString() };
}

export async function cancelManagedNotifications(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const managed = scheduled.filter((request) => request.identifier.startsWith(MANAGED_PREFIX));
  await Promise.all(managed.map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)));
}

export async function syncScheduledNotifications(
  reminders: SchedulingReminder[],
  preferences: SchedulingPreferences,
  options: ScheduleOptions = {}
): Promise<number> {
  await prepareNotifications();
  // iOS rejects scheduling without authorization, so only clear stale entries.
  if (!(await hasNotificationPermission())) {
    await cancelManagedNotifications();
    return 0;
  }
  await cancelManagedNotifications();
  // Never fire prenatal nudges when a pregnancy has been paused after loss or completed.
  if (options.pregnancyStatus === 'paused_loss' || options.pregnancyStatus === 'completed') {
    await cancelPostMealGlucoseTimer();
    return 0;
  }
  if (!preferences.notifications_enabled) return 0;

  const plan = buildNotificationPlan(reminders, preferences, options);
  for (const item of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.identifier,
      content: notificationContent(item.reminder, item.dateKey, item.identifier),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.date,
        channelId: Platform.OS === 'android' ? channelFor(item.reminder) : undefined,
      },
    });
  }
  return plan.length;
}

export interface SuppressionFilter {
  reminderId?: string;
  reminderType?: string;
  targetKey?: string;
}

/** Cancels only today's remaining deliveries, so tomorrow's schedule survives. */
export async function suppressNotificationsToday(
  filter: SuppressionFilter,
  now = new Date(),
  utcOffsetMinutes = -now.getTimezoneOffset()
): Promise<number> {
  await prepareNotifications();
  const todayKey = localDateKey(now, utcOffsetMinutes);
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const matches = scheduled.filter((request) => {
    if (!request.identifier.startsWith(MANAGED_PREFIX)) return false;
    if (!request.identifier.includes(`:${todayKey}:`)) return false;
    const data = (request.content.data ?? {}) as Record<string, unknown>;
    if (filter.reminderId && data.reminderId !== filter.reminderId) return false;
    if (filter.reminderType && data.reminderType !== filter.reminderType) return false;
    if (filter.targetKey && data.targetKey !== filter.targetKey) return false;
    return true;
  });

  await Promise.all(matches.map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)));
  return matches.length;
}
