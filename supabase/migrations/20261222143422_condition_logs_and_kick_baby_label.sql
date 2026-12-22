-- Condition tracking (GDM glucose diary, blood pressure/preeclampsia log),
-- per-baby kick logging (Baby A / B / C), and glucose/BP reminder types.

-- ============================================================
-- 1. Extend kick_logs for multiples (per-baby counts & shared session)
-- ============================================================
ALTER TABLE public.kick_logs
  ADD COLUMN IF NOT EXISTS baby_label TEXT NOT NULL DEFAULT 'Baby',
  ADD COLUMN IF NOT EXISTS session_id UUID;

CREATE INDEX IF NOT EXISTS idx_kick_logs_user_session
  ON public.kick_logs (user_id, session_id)
  WHERE session_id IS NOT NULL;

-- ============================================================
-- 2. glucose_logs (canonical mg/dL avoids rounding drift when switching units)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.glucose_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  value_mgdl NUMERIC(5,1) NOT NULL CHECK (value_mgdl BETWEEN 20 AND 700),
  measurement_context TEXT NOT NULL CHECK (
    measurement_context IN ('fasting', 'pre_meal', 'post_1h', 'post_2h', 'bedtime', 'other')
  ),
  meal_log_id UUID REFERENCES public.meal_logs(id) ON DELETE SET NULL,
  carbs_g REAL CHECK (carbs_g IS NULL OR carbs_g BETWEEN 0 AND 500),
  pregnancy_week INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.glucose_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own glucose logs"
  ON public.glucose_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own glucose logs"
  ON public.glucose_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own glucose logs"
  ON public.glucose_logs FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own glucose logs"
  ON public.glucose_logs FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_glucose_logs_user_date
  ON public.glucose_logs (user_id, logged_at DESC);

-- ============================================================
-- 3. blood_pressure_logs
-- ============================================================
CREATE TABLE IF NOT EXISTS public.blood_pressure_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  systolic_mmhg SMALLINT NOT NULL CHECK (systolic_mmhg BETWEEN 50 AND 280),
  diastolic_mmhg SMALLINT NOT NULL CHECK (diastolic_mmhg BETWEEN 30 AND 180),
  pulse_bpm SMALLINT CHECK (pulse_bpm IS NULL OR pulse_bpm BETWEEN 30 AND 240),
  position TEXT CHECK (position IS NULL OR position IN ('seated', 'left_side', 'standing')),
  symptoms TEXT[] NOT NULL DEFAULT '{}',
  pregnancy_week INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (systolic_mmhg > diastolic_mmhg)
);

ALTER TABLE public.blood_pressure_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own blood pressure logs"
  ON public.blood_pressure_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own blood pressure logs"
  ON public.blood_pressure_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own blood pressure logs"
  ON public.blood_pressure_logs FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own blood pressure logs"
  ON public.blood_pressure_logs FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_blood_pressure_logs_user_date
  ON public.blood_pressure_logs (user_id, logged_at DESC);

-- ============================================================
-- 4. Allow glucose and blood_pressure reminder types
-- ============================================================
ALTER TABLE public.reminders
  DROP CONSTRAINT IF EXISTS reminders_reminder_type_check;

ALTER TABLE public.reminders
  ADD CONSTRAINT reminders_reminder_type_check
    CHECK (reminder_type IN ('medication', 'hydration', 'appointment', 'glucose', 'blood_pressure'));
