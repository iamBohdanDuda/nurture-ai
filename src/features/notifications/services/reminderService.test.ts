jest.mock('@/config/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('./notificationScheduler', () => ({
  syncScheduledNotifications: jest.fn(async () => 0),
  suppressNotificationsToday: jest.fn(async () => 0),
}));

import { supabase } from '@/config/supabase';
import { type HabitProposal, type Reminder } from '@/types/database';
import { suppressNotificationsToday, syncScheduledNotifications } from './notificationScheduler';
import { useTrackingStore } from '@/stores/trackingStore';
import { DEFAULT_PREFERENCES, payloadToReminder, reminderService } from './reminderService';

const from = supabase.from as jest.Mock;
const suppress = suppressNotificationsToday as jest.Mock;

function proposal(overrides: Partial<HabitProposal> = {}): HabitProposal {
  return {
    id: 'prop-1',
    user_id: 'user-1',
    category: 'hydration',
    proposal_type: 'create_reminder',
    title: 'Hydration nudge',
    summary: 'Afternoons are your lowest intake window.',
    suggested_payload: {
      reminder_type: 'hydration',
      title: 'Hydration nudge',
      time_of_day: '14:00',
      interval_minutes: 120,
      target_key: 'hydration',
    },
    trend_snapshot: null,
    source: 'ai',
    status: 'pending',
    created_at: '2026-12-01T00:00:00.000Z',
    resolved_at: null,
    ...overrides,
  };
}

function mockProposalStatusUpdate() {
  const lastEq = jest.fn(async () => ({ error: null }));
  const firstEq = jest.fn(() => ({ eq: lastEq }));
  const update = jest.fn(() => ({ eq: firstEq }));
  from.mockReturnValueOnce({ update });
  return { update, firstEq, lastEq };
}

describe('payloadToReminder', () => {
  it('turns an interval proposal into a bounded reminder row', () => {
    const row = payloadToReminder('user-1', {
      reminder_type: 'hydration',
      title: 'Hydration nudge',
      time_of_day: '07:30',
      interval_minutes: 5000,
      days_of_week: [1, 9, 1, 3],
      target_key: 'x'.repeat(100),
    });

    expect(row).toMatchObject({
      user_id: 'user-1',
      title: 'Hydration nudge',
      reminder_type: 'hydration',
      schedule_kind: 'interval',
      time_of_day: '07:30',
      interval_minutes: 720,
      days_of_week: [1, 3],
      target_key: 'x'.repeat(60),
      source: 'ai_proposed',
      is_active: true,
    });
  });

  it('falls back to a daily medication reminder when the payload is incomplete', () => {
    const row = payloadToReminder('user-1', {
      reminder_type: 'diet',
      title: '',
      time_of_day: '25:00',
      days_of_week: ['monday'],
      interval_minutes: 'soon',
    });

    expect(row).toMatchObject({
      title: 'Wellness reminder',
      reminder_type: 'medication',
      schedule_kind: 'daily',
      time_of_day: null,
      interval_minutes: null,
      days_of_week: [],
    });
  });

  it('treats null, zero and negative intervals as a daily reminder', () => {
    for (const interval_minutes of [null, 0, -30]) {
      const row = payloadToReminder('user-1', { time_of_day: '09:00', interval_minutes });
      expect(row.schedule_kind).toBe('daily');
      expect(row.interval_minutes).toBeNull();
    }
  });
});

describe('syncNotificationsForUser', () => {
  beforeEach(() => {
    useTrackingStore.setState(useTrackingStore.getInitialState(), true);
    jest.spyOn(reminderService, 'getPreferences').mockResolvedValue({ ...DEFAULT_PREFERENCES, user_id: 'user-1' } as never);
    jest.spyOn(reminderService, 'listReminders').mockResolvedValue([]);
  });
  afterEach(() => jest.restoreAllMocks());

  it("passes today's progress, so a pill already taken is not scheduled again", async () => {
    const loggedAt = new Date().toISOString();
    useTrackingStore.setState({
      vitaminsTaken: ['prenatal'],
      todayWater: 2000,
      hydrationLogs: [{ id: 'w', user_id: 'user-1', amount_ml: 2000, daily_target_ml: 2000, logged_at: loggedAt }],
    });

    await reminderService.syncNotificationsForUser('user-1');

    expect(syncScheduledNotifications).toHaveBeenLastCalledWith(
      [],
      expect.anything(),
      expect.objectContaining({ vitaminsTaken: ['prenatal'], hydrationMet: true, lastHydrationAt: loggedAt })
    );
  });

  it("does not hold back today's pill because of yesterday's tick", async () => {
    useTrackingStore.setState({ vitaminsTaken: ['prenatal'], todayWater: 2000, lastResetDate: '2020-01-01' });

    await reminderService.syncNotificationsForUser('user-1');

    expect(syncScheduledNotifications).toHaveBeenLastCalledWith(
      [],
      expect.anything(),
      expect.objectContaining({ vitaminsTaken: [], hydrationMet: false, lastHydrationAt: null })
    );
  });
});

describe('notification suppression hooks', () => {
  it('cancels the rest of today once the water goal is met', async () => {
    const sync = jest.spyOn(reminderService, 'syncNotificationsForUser').mockResolvedValue(0);

    await reminderService.afterWaterLogged('user-1', 2000, 2000);

    expect(suppress).toHaveBeenCalledWith({ reminderType: 'hydration' });
    expect(sync).not.toHaveBeenCalled();
  });

  it('snoozes the next hydration nudge when the goal is not met', async () => {
    const sync = jest.spyOn(reminderService, 'syncNotificationsForUser').mockResolvedValue(0);

    await reminderService.afterWaterLogged('user-1', 250, 2000);

    expect(suppress).not.toHaveBeenCalled();
    expect(sync).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ hydrationMet: false, lastHydrationAt: expect.any(String) })
    );
  });

  it('cancels only the logged vitamin reminders left today', async () => {
    await reminderService.afterVitaminLogged('prenatal');

    expect(suppress).toHaveBeenCalledWith({ reminderType: 'medication', targetKey: 'prenatal' });
  });
});

describe('proposal resolution', () => {
  it('creates an interval reminder from a create_reminder proposal', async () => {
    const create = jest.spyOn(reminderService, 'createReminder').mockResolvedValue({} as Reminder);
    const { update, firstEq, lastEq } = mockProposalStatusUpdate();

    await reminderService.applyProposal('user-1', proposal());

    expect(create).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        title: 'Hydration nudge',
        reminder_type: 'hydration',
        schedule_kind: 'interval',
        time_of_day: '14:00',
        interval_minutes: 120,
        target_key: 'hydration',
        source: 'ai_proposed',
      })
    );
    expect(update).toHaveBeenCalledWith({ status: 'accepted', resolved_at: expect.any(String) });
    expect(firstEq).toHaveBeenCalledWith('id', 'prop-1');
    expect(lastEq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('moves an existing reminder for an adjust_time proposal', async () => {
    const updateReminder = jest.spyOn(reminderService, 'updateReminder').mockResolvedValue({} as Reminder);
    mockProposalStatusUpdate();

    await reminderService.applyProposal(
      'user-1',
      proposal({
        proposal_type: 'adjust_time',
        suggested_payload: {
          reminder_id: '11111111-1111-4111-8111-111111111111',
          time_of_day: '08:30',
        },
      })
    );

    expect(updateReminder).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', {
      time_of_day: '08:30',
      schedule_kind: 'daily',
    });
  });

  it('accepts a habit_tip without touching reminders', async () => {
    const create = jest.spyOn(reminderService, 'createReminder');
    const updateReminder = jest.spyOn(reminderService, 'updateReminder');
    mockProposalStatusUpdate();

    await reminderService.applyProposal('user-1', proposal({ proposal_type: 'habit_tip' }));

    expect(create).not.toHaveBeenCalled();
    expect(updateReminder).not.toHaveBeenCalled();
  });

  it('marks a dismissed proposal without touching reminders', async () => {
    const { update } = mockProposalStatusUpdate();

    await reminderService.dismissProposal('user-1', 'prop-1');

    expect(update).toHaveBeenCalledWith({ status: 'dismissed', resolved_at: expect.any(String) });
  });
});
