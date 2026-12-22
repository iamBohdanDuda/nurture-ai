-- Notifications V1: reminder schedules, notification preferences and habit proposals.
-- Delivery is local-only (expo-notifications on the device); these tables store the
-- user's configuration and the Pro weekly review proposals, never the scheduled alarms.

-- ============================================================
-- 1. Extend reminders with a schedule the client can render
-- ============================================================
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS body TEXT,
  ADD COLUMN IF NOT EXISTS schedule_kind TEXT NOT NULL DEFAULT 'daily',
  ADD COLUMN IF NOT EXISTS time_of_day TEXT,
  ADD COLUMN IF NOT EXISTS days_of_week SMALLINT[],
  ADD COLUMN IF NOT EXISTS interval_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS target_key TEXT,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS quiet_start TEXT,
  ADD COLUMN IF NOT EXISTS quiet_end TEXT,
  ADD COLUMN IF NOT EXISTS timezone TEXT,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE public.reminders
  ADD CONSTRAINT reminders_schedule_kind_check
    CHECK (schedule_kind IN ('daily', 'interval', 'weekdays', 'one_time')),
  ADD CONSTRAINT reminders_source_check
    CHECK (source IN ('manual', 'ai_proposed')),
  ADD CONSTRAINT reminders_time_of_day_check
    CHECK (time_of_day IS NULL OR time_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT reminders_quiet_time_check
    CHECK ((quiet_start IS NULL OR quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
       AND (quiet_end IS NULL OR quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')),
  ADD CONSTRAINT reminders_interval_check
    CHECK (interval_minutes IS NULL OR interval_minutes BETWEEN 15 AND 720);

-- ============================================================
-- 2. notification_preferences (one row per user)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  notifications_enabled BOOLEAN NOT NULL DEFAULT false,
  pills_enabled BOOLEAN NOT NULL DEFAULT true,
  hydration_enabled BOOLEAN NOT NULL DEFAULT true,
  quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
  quiet_hours_end TEXT NOT NULL DEFAULT '08:00',
  daily_water_goal_ml INTEGER NOT NULL DEFAULT 2000
    CHECK (daily_water_goal_ml BETWEEN 500 AND 6000),
  daily_calorie_goal INTEGER NOT NULL DEFAULT 2200
    CHECK (daily_calorie_goal BETWEEN 1000 AND 5000),
  timezone TEXT,
  last_ai_review_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_preferences_quiet_start_check
    CHECK (quiet_hours_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT notification_preferences_quiet_end_check
    CHECK (quiet_hours_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notification preferences."
  ON public.notification_preferences FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own notification preferences."
  ON public.notification_preferences FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own notification preferences."
  ON public.notification_preferences FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================
-- 3. habit_proposals (code-rule and weekly AI suggestions)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.habit_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('hydration', 'medication', 'diet')),
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ('create_reminder', 'adjust_time', 'habit_tip')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  suggested_payload JSONB,
  trend_snapshot JSONB,
  source TEXT NOT NULL CHECK (source IN ('code_rule', 'ai')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_habit_proposals_user_status
  ON public.habit_proposals (user_id, status, created_at DESC);

ALTER TABLE public.habit_proposals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own habit proposals."
  ON public.habit_proposals FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own habit proposals."
  ON public.habit_proposals FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own habit proposals."
  ON public.habit_proposals FOR UPDATE USING (auth.uid() = user_id);

-- ============================================================
-- 4. Unify the default hydration target at 2000 ml
-- ============================================================
ALTER TABLE public.hydration_logs ALTER COLUMN daily_target_ml SET DEFAULT 2000;
