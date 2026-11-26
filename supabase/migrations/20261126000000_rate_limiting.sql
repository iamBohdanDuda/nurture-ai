-- Migration: Per-user per-endpoint rate limiting for edge functions
-- Prevents billing abuse from leaked JWTs and brute-force attacks.
-- Only SECURITY DEFINER functions can read/write this table (no RLS policies).

CREATE TABLE IF NOT EXISTS public.edge_rate_limits (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL,
  endpoint TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_edge_rate_limits_lookup
  ON public.edge_rate_limits (user_id, endpoint, requested_at DESC);

ALTER TABLE public.edge_rate_limits ENABLE ROW LEVEL SECURITY;
-- No RLS policies: clients never access this table directly.

-- Returns TRUE if the request is allowed, FALSE if rate-limited.
-- Logs the request and prunes stale entries in the same call.
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_endpoint TEXT,
  p_max_requests INTEGER DEFAULT 5,
  p_window_seconds INTEGER DEFAULT 60
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
  v_window_start TIMESTAMPTZ := now() - make_interval(secs => p_window_seconds);
BEGIN
  -- Count requests in the current window
  SELECT count(*) INTO v_count
  FROM public.edge_rate_limits
  WHERE user_id = auth.uid()
    AND endpoint = p_endpoint
    AND requested_at > v_window_start;

  IF v_count >= p_max_requests THEN
    RETURN FALSE;
  END IF;

  -- Log this request
  INSERT INTO public.edge_rate_limits (user_id, endpoint)
  VALUES (auth.uid(), p_endpoint);

  -- Prune entries older than 2x the window to prevent unbounded growth
  DELETE FROM public.edge_rate_limits
  WHERE user_id = auth.uid()
    AND endpoint = p_endpoint
    AND requested_at < now() - make_interval(secs => p_window_seconds * 2);

  RETURN TRUE;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) TO authenticated;

