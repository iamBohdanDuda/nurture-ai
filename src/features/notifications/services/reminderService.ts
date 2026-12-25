import { supabase } from '@/config/supabase';
import { useAuthStore } from '@/stores/authStore';
import { useTrackingStore } from '@/stores/trackingStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import {
  DEFAULT_DAILY_CALORIE_GOAL,
  DEFAULT_DAILY_WATER_GOAL_ML,
  useNotificationPreferencesStore,
} from '@/stores/notificationPreferencesStore';
import {
  type HabitProposal,
  type NotificationPreferences,
  type Reminder,
} from '@/types/database';
import {
  analyzeHabits,
  generateRuleBasedProposals,
  type HabitTrendSummary,
  type ProposalDraft,
} from './habitTrendAnalyzer';
import {
  syncScheduledNotifications,
  suppressNotificationsToday,
  type ScheduleOptions,
} from './notificationScheduler';

type Json = HabitProposal['suggested_payload'];

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  user_id: '',
  notifications_enabled: false,
  pills_enabled: true,
  hydration_enabled: true,
  quiet_hours_start: '22:00',
  quiet_hours_end: '08:00',
  daily_water_goal_ml: DEFAULT_DAILY_WATER_GOAL_ML,
  daily_calorie_goal: DEFAULT_DAILY_CALORIE_GOAL,
  timezone: null,
  last_ai_review_at: null,
  updated_at: new Date(0).toISOString(),
};

export interface ReminderInput {
  title: string;
  body?: string | null;
  reminder_type: Reminder['reminder_type'];
  schedule_kind?: Reminder['schedule_kind'];
  time_of_day?: string | null;
  days_of_week?: number[] | null;
  interval_minutes?: number | null;
  target_key?: string | null;
  is_active?: boolean;
  source?: Reminder['source'];
}

export interface NotificationDashboard {
  preferences: NotificationPreferences;
  reminders: Reminder[];
  proposals: HabitProposal[];
  summary: HabitTrendSummary;
}

const validTime = (value: unknown): string | null =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;

function proposalPayload(proposal: HabitProposal): Record<string, unknown> {
  const payload = proposal.suggested_payload;
  return payload && typeof payload === 'object' && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : {};
}

/** Turns an accepted proposal payload into a reminders row. */
export function payloadToReminder(userId: string, payload: Record<string, unknown>): Omit<Reminder, 'id'> {
  const title = String(payload.title ?? '').trim().slice(0, 80) || 'Wellness reminder';
  const reminderType: Reminder['reminder_type'] =
    payload.reminder_type === 'hydration' || payload.reminder_type === 'appointment'
      ? payload.reminder_type
      : 'medication';
  const interval = Number(payload.interval_minutes);
  const hasInterval = Number.isFinite(interval) && interval > 0;
  const days = Array.isArray(payload.days_of_week)
    ? [...new Set(payload.days_of_week.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))]
    : null;
  const timeOfDay = validTime(payload.time_of_day);

  return {
    user_id: userId,
    title,
    body: null,
    reminder_type: reminderType,
    cron_schedule: null,
    is_active: true,
    schedule_kind: hasInterval
      ? 'interval'
      : days && days.length
        ? 'weekdays'
        : 'daily',
    time_of_day: timeOfDay,
    days_of_week: days,
    interval_minutes: hasInterval ? Math.min(720, Math.max(15, interval)) : null,
    target_key: typeof payload.target_key === 'string' ? payload.target_key.slice(0, 60) : null,
    source: 'ai_proposed',
    quiet_start: null,
    quiet_end: null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function setAppSettings(preferences: NotificationPreferences): void {
  useNotificationPreferencesStore.getState().setSettings({
    notifications_enabled: preferences.notifications_enabled,
    pills_enabled: preferences.pills_enabled,
    hydration_enabled: preferences.hydration_enabled,
    quiet_hours_start: preferences.quiet_hours_start,
    quiet_hours_end: preferences.quiet_hours_end,
    daily_water_goal_ml: preferences.daily_water_goal_ml,
    daily_calorie_goal: preferences.daily_calorie_goal,
    last_ai_review_at: preferences.last_ai_review_at,
  });
}

export const reminderService = {
  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data ?? { ...DEFAULT_PREFERENCES, user_id: userId };
  },

  async updatePreferences(
    userId: string,
    updates: Partial<NotificationPreferences>
  ): Promise<NotificationPreferences> {
    const payload = {
      ...updates,
      user_id: userId,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? updates.timezone ?? null,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('notification_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select()
      .single();
    if (error) throw error;
    setAppSettings(data);
    return data;
  },

  async listReminders(userId: string): Promise<Reminder[]> {
    const { data, error } = await supabase
      .from('reminders')
      .select('*')
      .eq('user_id', userId)
      .order('created_at');
    if (error) throw error;
    return data ?? [];
  },

  async createReminder(userId: string, input: ReminderInput): Promise<Reminder> {
    const { data, error } = await supabase
      .from('reminders')
      .insert({
        user_id: userId,
        title: input.title,
        body: input.body ?? null,
        reminder_type: input.reminder_type,
        schedule_kind: input.schedule_kind ?? 'daily',
        time_of_day: validTime(input.time_of_day) ?? '09:00',
        days_of_week: input.days_of_week ?? null,
        interval_minutes: input.interval_minutes ?? null,
        target_key: input.target_key ?? null,
        is_active: input.is_active ?? true,
        source: input.source ?? 'manual',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateReminder(id: string, updates: Partial<ReminderInput>): Promise<Reminder> {
    const { data, error } = await supabase
      .from('reminders')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async deleteReminder(id: string): Promise<void> {
    const { error } = await supabase.from('reminders').delete().eq('id', id);
    if (error) throw error;
  },

  async listProposals(userId: string): Promise<HabitProposal[]> {
    const { data, error } = await supabase
      .from('habit_proposals')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  /** Adds code-side suggestions once; a dismissed proposal is not recreated on the next visit. */
  async ensureRuleProposals(userId: string, summary: HabitTrendSummary): Promise<number> {
    const drafts = generateRuleBasedProposals(summary);
    if (!drafts.length) return 0;

    const { data: existing, error } = await supabase
      .from('habit_proposals')
      .select('title')
      .eq('user_id', userId)
      .eq('source', 'code_rule');
    if (error) throw error;
    const seen = new Set((existing ?? []).map((row) => row.title));
    const fresh = drafts.filter((draft) => !seen.has(draft.title));
    if (!fresh.length) return 0;

    const { error: insertError } = await supabase.from('habit_proposals').insert(
      fresh.map((draft: ProposalDraft) => ({
        user_id: userId,
        category: draft.category,
        proposal_type: draft.proposal_type,
        title: draft.title,
        summary: draft.summary,
        suggested_payload: draft.suggested_payload as Json,
        trend_snapshot: summary as unknown as Json,
        source: 'code_rule' as const,
        status: 'pending' as const,
      }))
    );
    if (insertError) throw insertError;
    return fresh.length;
  },

  async applyProposal(userId: string, proposal: HabitProposal): Promise<void> {
    const payload = proposalPayload(proposal);
    const reminderId = typeof payload.reminder_id === 'string' ? payload.reminder_id : null;

    if (proposal.proposal_type !== 'habit_tip') {
      if (proposal.proposal_type === 'adjust_time' && reminderId && validTime(payload.time_of_day)) {
        // Only the time: a pill taken on Mondays must not start ringing every day.
        await this.updateReminder(reminderId, { time_of_day: validTime(payload.time_of_day) });
      } else {
        const row = payloadToReminder(userId, payload);
        await this.createReminder(userId, {
          title: row.title,
          body: row.body,
          reminder_type: row.reminder_type,
          schedule_kind: row.schedule_kind,
          time_of_day: row.time_of_day,
          days_of_week: row.days_of_week,
          interval_minutes: row.interval_minutes,
          target_key: row.target_key,
          is_active: row.is_active,
          source: proposal.source === 'ai' ? 'ai_proposed' : 'manual',
        });
      }
    }

    const { error } = await supabase
      .from('habit_proposals')
      .update({ status: 'accepted', resolved_at: new Date().toISOString() })
      .eq('id', proposal.id)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async dismissProposal(userId: string, proposalId: string): Promise<void> {
    const { error } = await supabase
      .from('habit_proposals')
      .update({ status: 'dismissed', resolved_at: new Date().toISOString() })
      .eq('id', proposalId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async loadHabitSummary(
    userId: string,
    preferences: NotificationPreferences,
    reminders: Reminder[]
  ): Promise<HabitTrendSummary> {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [hydration, vitamins, meals] = await Promise.all([
      supabase
        .from('hydration_logs')
        .select('amount_ml, logged_at')
        .eq('user_id', userId)
        .gte('logged_at', since),
      supabase
        .from('vitamin_logs')
        .select('vitamin_name, logged_at')
        .eq('user_id', userId)
        .gte('logged_at', since),
      supabase
        .from('meal_logs')
        .select('calories, protein_g, carbs_g, fat_g, is_pregnancy_safe, safety_analysis, logged_at')
        .eq('user_id', userId)
        .gte('logged_at', since),
    ]);
    const failed = hydration.error ?? vitamins.error ?? meals.error;
    if (failed) throw failed;

    return analyzeHabits({
      hydration: hydration.data ?? [],
      vitamins: vitamins.data ?? [],
      meals: meals.data ?? [],
      reminders,
      days: 14,
      goalMl: preferences.daily_water_goal_ml,
      utcOffsetMinutes: -new Date().getTimezoneOffset(),
      lastAiReviewAt: preferences.last_ai_review_at,
      isPro: useSubscriptionStore.getState().isPremium,
    });
  },

  async loadDashboard(userId: string): Promise<NotificationDashboard> {
    const preferences = await this.getPreferences(userId);
    const reminders = await this.listReminders(userId);
    const summary = await this.loadHabitSummary(userId, preferences, reminders);
    await this.ensureRuleProposals(userId, summary);
    const proposals = await this.listProposals(userId);
    setAppSettings(preferences);
    return { preferences, reminders, proposals, summary };
  },

  async syncNotificationsForUser(userId: string, options: ScheduleOptions = {}): Promise<number> {
    const preferences = await this.getPreferences(userId);
    setAppSettings(preferences);
    const reminders = await this.listReminders(userId);
    // The schedule is rebuilt from scratch, so without today's progress a pill already taken would ring again.
    useTrackingStore.getState().checkAndResetIfNewDay();
    const { vitaminsTaken, todayWater, hydrationLogs } = useTrackingStore.getState();
    return syncScheduledNotifications(reminders, preferences, {
      vitaminsTaken,
      hydrationMet: todayWater >= preferences.daily_water_goal_ml,
      lastHydrationAt: todayWater > 0 ? hydrationLogs[0]?.logged_at : null,
      ...options,
      now: new Date(),
      utcOffsetMinutes: -new Date().getTimezoneOffset(),
      pregnancyStatus: options.pregnancyStatus ?? useAuthStore.getState().user?.pregnancy_status ?? 'active',
    });
  },

  /** Water logged: cancel the rest of today when the goal is met, otherwise snooze the next nudge. */
  async afterWaterLogged(userId: string, todayWaterMl: number, goalMl: number): Promise<void> {
    if (todayWaterMl >= goalMl) {
      await suppressNotificationsToday({ reminderType: 'hydration' });
      return;
    }
    await this.syncNotificationsForUser(userId, {
      lastHydrationAt: new Date().toISOString(),
      hydrationMet: false,
    });
  },

  async afterVitaminLogged(targetKey: string): Promise<void> {
    await suppressNotificationsToday({ reminderType: 'medication', targetKey });
  },
};
