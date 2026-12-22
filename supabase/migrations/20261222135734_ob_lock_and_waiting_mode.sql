-- OB-Lock (doctor-confirmed / ultrasound dating) and calm 40-42 week waiting mode.
-- pregnancy_start_date stays NOT NULL and synced to (effectiveDueDate - 280 days) so existing
-- queries remain backwards-compatible, while dating_source + locked_due_date are authoritative.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS dating_source TEXT NOT NULL DEFAULT 'lmp'
    CHECK (dating_source IN ('lmp', 'ultrasound', 'doctor_edd')),
  ADD COLUMN IF NOT EXISTS locked_due_date DATE,
  ADD COLUMN IF NOT EXISTS ultrasound_date DATE,
  ADD COLUMN IF NOT EXISTS ultrasound_ga_days INTEGER
    CHECK (ultrasound_ga_days IS NULL OR ultrasound_ga_days BETWEEN 28 AND 294),
  ADD COLUMN IF NOT EXISTS ob_lock_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS still_waiting_confirmed_at TIMESTAMPTZ;

-- Explicit column grants are required because public.users revokes table-wide INSERT/UPDATE
-- to keep subscription_tier non-writable by clients (20260807000002_lock_users_billing_columns).
GRANT INSERT (
  dating_source,
  locked_due_date,
  ultrasound_date,
  ultrasound_ga_days,
  ob_lock_enabled,
  still_waiting_confirmed_at
) ON public.users TO authenticated;

GRANT UPDATE (
  dating_source,
  locked_due_date,
  ultrasound_date,
  ultrasound_ga_days,
  ob_lock_enabled,
  still_waiting_confirmed_at
) ON public.users TO authenticated;
