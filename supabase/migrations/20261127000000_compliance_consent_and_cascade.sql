-- Migration: Legal compliance updates
-- 1. Ensure edge_rate_limits cascades on auth.users deletion
DELETE FROM public.edge_rate_limits
WHERE user_id NOT IN (SELECT id FROM auth.users);

ALTER TABLE public.edge_rate_limits
  ADD CONSTRAINT edge_rate_limits_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- 2. Add explicit consent & age-gate audit columns to public.users
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS accepted_terms_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_privacy_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accepted_health_ai_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS age_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS legal_policy_version TEXT;
