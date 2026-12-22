-- Multiples (twins/triplets), pregnancy status / loss pause mode, display tone preference,
-- persisted health conditions & dietary preferences, pre-pregnancy weight/height baseline,
-- glucose unit/targets, and archived_pregnancies table for exportable/deletable history.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS baby_count SMALLINT NOT NULL DEFAULT 1
    CHECK (baby_count BETWEEN 1 AND 3),
  ADD COLUMN IF NOT EXISTS baby_labels TEXT[] NOT NULL DEFAULT ARRAY['Baby'],
  ADD COLUMN IF NOT EXISTS multiples_type TEXT
    CHECK (multiples_type IS NULL OR multiples_type IN ('dcda', 'mcda', 'mcma', 'triplets_unspecified', 'unknown')),
  ADD COLUMN IF NOT EXISTS pregnancy_status TEXT NOT NULL DEFAULT 'active'
    CHECK (pregnancy_status IN ('active', 'paused_loss', 'completed')),
  ADD COLUMN IF NOT EXISTS pregnancy_status_changed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS size_display_mode TEXT NOT NULL DEFAULT 'clinical'
    CHECK (size_display_mode IN ('clinical', 'comparison')),
  ADD COLUMN IF NOT EXISTS health_conditions TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS pre_pregnancy_weight_kg REAL
    CHECK (pre_pregnancy_weight_kg IS NULL OR pre_pregnancy_weight_kg BETWEEN 25 AND 350),
  ADD COLUMN IF NOT EXISTS height_cm REAL
    CHECK (height_cm IS NULL OR height_cm BETWEEN 100 AND 230),
  ADD COLUMN IF NOT EXISTS glucose_unit TEXT NOT NULL DEFAULT 'mg/dL'
    CHECK (glucose_unit IN ('mg/dL', 'mmol/L')),
  ADD COLUMN IF NOT EXISTS glucose_targets JSONB;

-- Explicit column grants are required because public.users revokes table-wide INSERT/UPDATE
-- to keep subscription_tier non-writable by clients (20260807000002_lock_users_billing_columns).
GRANT INSERT (
  baby_count,
  baby_labels,
  multiples_type,
  pregnancy_status,
  pregnancy_status_changed_at,
  size_display_mode,
  health_conditions,
  dietary_preferences,
  pre_pregnancy_weight_kg,
  height_cm,
  glucose_unit,
  glucose_targets
) ON public.users TO authenticated;

GRANT UPDATE (
  baby_count,
  baby_labels,
  multiples_type,
  pregnancy_status,
  pregnancy_status_changed_at,
  size_display_mode,
  health_conditions,
  dietary_preferences,
  pre_pregnancy_weight_kg,
  height_cm,
  glucose_unit,
  glucose_targets
) ON public.users TO authenticated;

-- ============================================================
-- archived_pregnancies: previous pregnancy history (exportable & individually deletable)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.archived_pregnancies (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('paused_loss', 'completed', 'archived')),
  pregnancy_start_date DATE NOT NULL,
  due_date DATE,
  ended_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  baby_count SMALLINT NOT NULL DEFAULT 1 CHECK (baby_count BETWEEN 1 AND 3),
  baby_labels TEXT[] NOT NULL DEFAULT ARRAY['Baby'],
  multiples_type TEXT
    CHECK (multiples_type IS NULL OR multiples_type IN ('dcda', 'mcda', 'mcma', 'triplets_unspecified', 'unknown')),
  health_conditions TEXT[] NOT NULL DEFAULT '{}',
  dietary_preferences TEXT[] NOT NULL DEFAULT '{}',
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.archived_pregnancies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own archived pregnancies"
  ON public.archived_pregnancies FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own archived pregnancies"
  ON public.archived_pregnancies FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own archived pregnancies"
  ON public.archived_pregnancies FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own archived pregnancies"
  ON public.archived_pregnancies FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_archived_pregnancies_user_ended
  ON public.archived_pregnancies (user_id, ended_at DESC);
