-- Allow authenticated users to insert their own consent audit fields during onboarding.
-- Row-level security still restricts inserts to the user's own profile.
GRANT INSERT (
  accepted_terms_at,
  accepted_privacy_at,
  accepted_health_ai_consent_at,
  age_confirmed_at,
  legal_policy_version
) ON public.users TO authenticated;
