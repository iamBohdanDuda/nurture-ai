-- Optional allergies, medications, and other medical/emergency notes displayed on the Pregnancy Card.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS medical_notes TEXT;

-- Explicit column grants are required because public.users revokes table-wide INSERT/UPDATE
-- to keep subscription_tier non-writable by clients (20260807000002_lock_users_billing_columns).
GRANT INSERT (medical_notes) ON public.users TO authenticated;
GRANT UPDATE (medical_notes) ON public.users TO authenticated;
