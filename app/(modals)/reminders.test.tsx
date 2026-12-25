import React from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import RemindersScreen from './reminders';
import { act, fireEvent, renderWithProviders, waitFor } from '../../test/testUtils';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { hasNotificationPermission, requestNotificationPermission } from '@/config/notifications';
import { invokeFunction } from '@/config/supabase';
import {
  DEFAULT_PREFERENCES,
  reminderService,
} from '@/features/notifications/services/reminderService';
import { type HabitProposal, type Reminder } from '@/types/database';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
}));

jest.mock('@/config/supabase', () => ({
  supabase: { from: jest.fn() },
  invokeFunction: jest.fn(),
}));

jest.mock('@/config/notifications', () => ({
  NOTIFICATION_CATEGORIES: { medication: 'NAI_MEDICATION', hydration: 'NAI_HYDRATION' },
  prepareNotifications: jest.fn(async () => undefined),
  hasNotificationPermission: jest.fn(async () => false),
  requestNotificationPermission: jest.fn(async () => true),
}));

jest.mock('@/features/notifications/services/notificationScheduler', () => ({
  syncScheduledNotifications: jest.fn(async () => 0),
}));

jest.mock('@expo/ui/community/datetime-picker', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: Record<string, unknown>) => React.createElement(View, props),
  };
});

jest.mock('@/features/notifications/services/reminderService', () => {
  const actual = jest.requireActual('@/features/notifications/services/reminderService');
  return {
    ...actual,
    reminderService: {
      loadDashboard: jest.fn(),
      updatePreferences: jest.fn(),
      createReminder: jest.fn(),
      updateReminder: jest.fn(),
      deleteReminder: jest.fn(),
      applyProposal: jest.fn(),
      dismissProposal: jest.fn(),
      syncNotificationsForUser: jest.fn(async () => 0),
    },
  };
});

const loadDashboard = reminderService.loadDashboard as jest.Mock;
const updatePreferences = reminderService.updatePreferences as jest.Mock;
const createReminder = reminderService.createReminder as jest.Mock;
const updateReminder = reminderService.updateReminder as jest.Mock;
const deleteReminder = reminderService.deleteReminder as jest.Mock;
const applyProposal = reminderService.applyProposal as jest.Mock;
const dismissProposal = reminderService.dismissProposal as jest.Mock;
const syncForUser = reminderService.syncNotificationsForUser as jest.Mock;
const invoke = invokeFunction as jest.Mock;

const REMINDER: Reminder = {
  id: 'rem-1',
  user_id: 'user-1',
  title: 'Prenatal',
  body: 'Time for prenatal.',
  reminder_type: 'medication',
  cron_schedule: null,
  is_active: true,
  schedule_kind: 'daily',
  time_of_day: '08:00',
  days_of_week: null,
  interval_minutes: null,
  target_key: 'prenatal',
  source: 'manual',
  quiet_start: null,
  quiet_end: null,
  timezone: 'UTC',
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
};

const PROPOSAL: HabitProposal = {
  id: 'prop-1',
  user_id: 'user-1',
  category: 'hydration',
  proposal_type: 'create_reminder',
  title: 'Add an afternoon hydration nudge',
  summary: 'You tend to drink less water after lunch.',
  suggested_payload: { reminder_type: 'hydration', time_of_day: '14:00', interval_minutes: 120 },
  trend_snapshot: null,
  source: 'code_rule',
  status: 'pending',
  created_at: '2026-12-02T00:00:00.000Z',
  resolved_at: null,
};

function makeDashboard(overrides: Partial<Awaited<ReturnType<typeof reminderService.loadDashboard>>> = {}) {
  return {
    preferences: { ...DEFAULT_PREFERENCES, user_id: 'user-1' },
    reminders: [REMINDER],
    proposals: [PROPOSAL],
    summary: {
      window_days: 14,
      hydration: {
        tracked_days: 4,
        avg_ml: 1750,
        goal_ml: 2000,
        goal_hit_rate: 0.5,
        current_streak: 2,
        trend: 'stable' as const,
        time_of_day: { morning: 4000, afternoon: 1000, evening: 2000 },
        weakest_window: 'afternoon' as const,
        weekday_avg_ml: 1800,
        weekend_avg_ml: 1600,
      },
      vitamins: [{ name: 'Prenatal', adherence_rate: 0.9, missed_days: 1, median_time: '08:15' }],
      vitamin_drift: [],
      diet: {
        tracked_days: 2,
        avg_meals_per_day: 2,
        avg_calories: 1800,
        avg_protein_g: 70,
        avg_carbs_g: 200,
        avg_fat_g: 60,
        unsafe_meal_count: 0,
        unchecked_meal_count: 0,
      },
      needs_weekly_ai_review: true,
    },
    ...overrides,
  };
}

describe('RemindersScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState(useAuthStore.getInitialState(), true);
    useSubscriptionStore.setState(useSubscriptionStore.getInitialState(), true);
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05' } as never,
    });
    (hasNotificationPermission as jest.Mock).mockResolvedValue(false);
    (requestNotificationPermission as jest.Mock).mockResolvedValue(true);
    loadDashboard.mockResolvedValue(makeDashboard());
    updatePreferences.mockResolvedValue({
      ...DEFAULT_PREFERENCES,
      user_id: 'user-1',
      notifications_enabled: true,
    });
    createReminder.mockResolvedValue(REMINDER);
    updateReminder.mockResolvedValue(REMINDER);
    deleteReminder.mockResolvedValue(undefined);
    applyProposal.mockResolvedValue(undefined);
    dismissProposal.mockResolvedValue(undefined);
    invoke.mockResolvedValue({ summary: 'Great hydration consistency this week!' });
  });

  it('loads smart insights, proposals, and enables notifications on permission grant', async () => {
    const screen = await renderWithProviders(<RemindersScreen />);

    await waitFor(() => expect(screen.getByText('Gentle reminders, on your terms')).toBeTruthy());
    expect(screen.getByText(/1750\s*ml\/day/)).toBeTruthy();
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('2 days')).toBeTruthy();
    expect(screen.getByText('Add an afternoon hydration nudge')).toBeTruthy();
    expect(screen.getByText('Upgrade to Nurture+ Pro')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Enable Notifications' }));

    await waitFor(() => expect(requestNotificationPermission).toHaveBeenCalled());
    expect(updatePreferences).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ notifications_enabled: true })
    );
    expect(syncForUser).toHaveBeenCalledWith('user-1');
  });

  it('creates a hydration reminder and applies/dismisses proposals', async () => {
    const screen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(screen.getByText('Add an afternoon hydration nudge')).toBeTruthy());

    await fireEvent.press(screen.getByRole('button', { name: 'Apply' }));
    await waitFor(() => expect(applyProposal).toHaveBeenCalledWith('user-1', PROPOSAL));

    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    await waitFor(() => expect(dismissProposal).toHaveBeenCalledWith('user-1', 'prop-1'));
    expect(screen.queryByText('Add an afternoon hydration nudge')).toBeNull();

    const addButtons = screen.getAllByRole('button', { name: 'Add' });
    await fireEvent.press(addButtons[1]);
    await waitFor(() =>
      expect(createReminder).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          reminder_type: 'hydration',
          schedule_kind: 'interval',
          interval_minutes: 120,
        })
      )
    );
  });

  it('routes free users to the paywall from Weekly AI Review', async () => {
    const freeScreen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(freeScreen.getByText('Upgrade to Nurture+ Pro')).toBeTruthy());

    await fireEvent.press(freeScreen.getByRole('button', { name: 'Upgrade to Nurture+ Pro' }));
    expect(router.push).toHaveBeenCalledWith('/(modals)/paywall');
  });

  it('lets Pro users run Weekly AI Review', async () => {
    useSubscriptionStore.setState({ tier: 'premium', isPremium: true });
    const proScreen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(proScreen.getByRole('button', { name: 'Run Weekly Review' })).toBeTruthy());

    await fireEvent.press(proScreen.getByRole('button', { name: 'Run Weekly Review' }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('habit-advisor', {
        trend_summary: expect.objectContaining({ window_days: 14 }),
        // Without the id the advisor cannot suggest moving this reminder.
        active_reminders: [expect.objectContaining({ id: 'rem-1', time_of_day: '08:00' })],
        pregnancy_week: expect.any(Number),
      })
    );
  });

  it('does not send a pregnancy week to the review after a loss', async () => {
    useSubscriptionStore.setState({ tier: 'premium', isPremium: true });
    useAuthStore.setState({
      user: { id: 'user-1', pregnancy_start_date: '2026-07-05', pregnancy_status: 'paused_loss' } as never,
    });
    const screen = await renderWithProviders(<RemindersScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Run Weekly Review' }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith('habit-advisor', expect.objectContaining({ pregnancy_week: null }))
    );
  });

  it.each([
    ['cooldown', /already had a review in the last 7 days/],
    ['AI service unavailable', /could not be created/],
  ])('explains a review that failed with "%s"', async (code, message) => {
    const alert = jest.spyOn(Alert, 'alert');
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    useSubscriptionStore.setState({ tier: 'premium', isPremium: true });
    invoke.mockRejectedValueOnce(new Error(code));
    const screen = await renderWithProviders(<RemindersScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: 'Run Weekly Review' }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Review unavailable', expect.stringMatching(message)));
  });

  it('rejects out-of-range goals before saving', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const screen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(screen.getByText('Your Notification Rhythm')).toBeTruthy());

    await fireEvent.changeText(screen.getByLabelText('Daily water (ml)'), '400');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Preferences' }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Check your water goal', expect.any(String)));
    expect(updatePreferences).not.toHaveBeenCalled();
  });

  it('saves valid quiet hours and goals', async () => {
    const screen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(screen.getByText('Your Notification Rhythm')).toBeTruthy());

    await fireEvent.press(screen.getByRole('button', { name: 'Select Quiet hours start' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Quiet hours start hour 21' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Quiet hours start minute 30' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done selecting Quiet hours start' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Select Quiet hours end' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Quiet hours end hour 07' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Quiet hours end minute 30' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done selecting Quiet hours end' }));
    await fireEvent.changeText(screen.getByLabelText('Daily water (ml)'), '2500');
    await fireEvent.changeText(screen.getByLabelText('Daily calories'), '2300');
    await fireEvent.press(screen.getByRole('button', { name: 'Save Preferences' }));

    await waitFor(() =>
      expect(updatePreferences).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          quiet_hours_start: '21:30',
          quiet_hours_end: '07:30',
          daily_water_goal_ml: 2500,
          daily_calorie_goal: 2300,
        })
      )
    );
  });

  it('toggles a reminder category and re-syncs the schedule', async () => {
    const screen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(screen.getByLabelText('Pill & vitamin reminders')).toBeTruthy());

    await fireEvent(screen.getByLabelText('Pill & vitamin reminders'), 'valueChange', false);

    await waitFor(() =>
      expect(updatePreferences).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ pills_enabled: false })
      )
    );
    expect(syncForUser).toHaveBeenCalledWith('user-1');
  });

  it('saves a reminder time and deletes after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const screen = await renderWithProviders(<RemindersScreen />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save Prenatal time' })).toBeTruthy());

    await fireEvent.press(screen.getByRole('button', { name: 'Save Prenatal time' }));
    await waitFor(() => expect(updateReminder).toHaveBeenCalledWith('rem-1', { time_of_day: '08:00' }));
    expect(syncForUser).toHaveBeenCalledWith('user-1');

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Prenatal' }));
    const buttons = alert.mock.calls.find((call) => call[0] === 'Delete reminder')?.[2] as
      | Array<{ text: string; onPress?: () => void }>
      | undefined;
    const confirm = buttons?.find((button) => button.text === 'Delete');
    await act(async () => {
      confirm?.onPress?.();
    });

    await waitFor(() => expect(deleteReminder).toHaveBeenCalledWith('rem-1'));
  });

  it('hides the switches when loading fails, so defaults cannot overwrite the real settings', async () => {
    loadDashboard.mockRejectedValueOnce(new Error('offline'));
    const screen = await renderWithProviders(<RemindersScreen />);

    const retry = await screen.findByRole('button', { name: 'Try Again' });
    expect(screen.queryByLabelText('Pill & vitamin reminders')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save Preferences' })).toBeNull();

    await fireEvent.press(retry);
    expect(await screen.findByLabelText('Pill & vitamin reminders')).toBeTruthy();
  });

  it('warns when reminders are on but the phone blocks them', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(jest.fn());
    (requestNotificationPermission as jest.Mock).mockResolvedValue(false);
    loadDashboard.mockResolvedValue(
      makeDashboard({ preferences: { ...DEFAULT_PREFERENCES, user_id: 'user-1', notifications_enabled: true } })
    );
    const screen = await renderWithProviders(<RemindersScreen />);

    expect(await screen.findByText(/This phone is blocking notifications/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Enable Notifications' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Notifications are off', expect.any(String), expect.any(Array)));
    const buttons = alert.mock.calls.at(-1)?.[2] as Array<{ text: string }>;
    expect(buttons.map((button) => button.text)).toContain('Open Settings');
  });
});
