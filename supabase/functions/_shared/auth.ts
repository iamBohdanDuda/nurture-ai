import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

// ---------------------------------------------------------------------------
// CORS — restrict to known origins; mobile clients send no Origin header
// ---------------------------------------------------------------------------
// Set ALLOWED_ORIGINS (comma-separated) as an edge-function secret for web deployments.
// Falls back to SUPABASE_URL so dev/mobile works out of the box.
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || Deno.env.get('SUPABASE_URL') || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

/**
 * Default CORS headers using the first allowed origin.
 * Used by `json()` for every response — mobile clients ignore CORS anyway.
 */
export function createCorsHeaders(allowedOrigins: readonly string[]): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigins[0] ?? '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

export const corsHeaders: Record<string, string> = createCorsHeaders(ALLOWED_ORIGINS);

/**
 * Dynamic CORS headers for the OPTIONS preflight handler.
 * Reflects the request's Origin only if it is on the allowlist.
 */
export function corsHeadersFor(req: Request): Record<string, string> {
  const origin = req.headers.get('origin');
  const reflected = origin && ALLOWED_ORIGINS.includes(origin)
    ? origin
    : (ALLOWED_ORIGINS[0] ?? '');
  return {
    'Access-Control-Allow-Origin': reflected,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    ...(origin ? { Vary: 'Origin' } : {}),
  };
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ---------------------------------------------------------------------------
// Auth — resolve the calling user from their JWT
// ---------------------------------------------------------------------------

/**
 * Resolves the calling user from their JWT and returns a Supabase client that
 * acts as that user, so RLS applies to every query. Null when the caller is not
 * a signed-in user (missing token, or just the anon key).
 */
export async function getCaller(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) return null;

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

// ---------------------------------------------------------------------------
// Gemini — with mandatory safety settings
// ---------------------------------------------------------------------------

const GEMINI_SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
];

/** Gemini generateContent call with enforced safety settings. Key goes in a header, never the URL. */
export async function gemini(model: string, payload: Record<string, unknown>) {
  const safePayload = {
    ...payload,
    safetySettings: payload.safetySettings ?? GEMINI_SAFETY_SETTINGS,
  };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify(safePayload),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    throw new Error(`Gemini error (${res.status}): ${data.error?.message ?? 'unknown'}`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// RevenueCat
// ---------------------------------------------------------------------------

/** RevenueCat is the source of truth for Pro (the app logs in to RevenueCat with the Supabase user id). */
export async function isPremium(userId: string): Promise<boolean> {
  const key = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (!key) {
    console.warn('REVENUECAT_SECRET_KEY not set: free limits are not enforced');
    return true;
  }
  try {
    const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
    const { subscriber } = await res.json();
    // deno-lint-ignore no-explicit-any
    return Object.values(subscriber?.entitlements ?? {}).some(
      (e: any) => !e.expires_date || Date.parse(e.expires_date) > Date.now()
    );
  } catch (err) {
    // ponytail: fail open so a RevenueCat outage doesn't lock out paying users.
    console.warn('RevenueCat check failed, allowing request:', err);
    return true;
  }
}

// ---------------------------------------------------------------------------
// Usage metering
// ---------------------------------------------------------------------------

/**
 * This week's free-tier counters. The counters live in a table users can't write, so deleting
 * chats or reinstalling doesn't reset them. Callers increment only after the model answered.
 */
export async function weeklyUsage(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc('get_ai_usage').maybeSingle();
  if (error) throw error;
  const row = data as { messages: number; scans: number } | null;
  return { messages: row?.messages ?? 0, scans: row?.scans ?? 0 };
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

/**
 * Checks and records a rate-limited request. Returns true if allowed, false if blocked.
 * Uses the server-side `check_rate_limit` SECURITY DEFINER function so users can't
 * tamper with or reset their own counters.
 */
export async function checkRateLimit(
  supabase: SupabaseClient,
  endpoint: string,
  maxRequests = 5,
  windowSeconds = 60
): Promise<boolean> {
  const { data, error } = await supabase.rpc('check_rate_limit', {
    p_endpoint: endpoint,
    p_max_requests: maxRequests,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    // Fail open: a broken rate limiter shouldn't block legitimate users.
    console.error('check_rate_limit error (allowing request):', error);
    return true;
  }
  return data === true;
}

// ---------------------------------------------------------------------------
// Input sanitization — prompt injection defense
// ---------------------------------------------------------------------------

// Strips structural delimiters that LLMs interpret as role/instruction boundaries.
// Does NOT block the message — over-blocking loses users. The hardened system prompt
// and Gemini's safety settings handle behavioral jailbreaks.
const INJECTION_DELIMITERS = [
  /\[SYSTEM\]/gi,
  /\[INST\]/gi,
  /\[\/INST\]/gi,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /<\|system\|>/gi,
  /<\|user\|>/gi,
  /<\|assistant\|>/gi,
  /<<SYS>>/gi,
  /<<\/SYS>>/gi,
];

/** Strips known prompt-injection delimiters from user text. */
export function sanitizeInput(text: string): string {
  let clean = text;
  for (const re of INJECTION_DELIMITERS) {
    clean = clean.replace(re, '');
  }
  return clean.trim();
}
