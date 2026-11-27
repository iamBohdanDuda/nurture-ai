import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders, corsHeadersFor, checkRateLimit, getCaller, json } from '../_shared/auth.ts';

// Deletes the caller's auth user; every table with ON DELETE CASCADE on auth.users goes with it.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });

  const caller = await getCaller(req);
  if (!caller) return json({ error: 'Unauthorized' }, 401);

    // Rate limit: 2 requests per minute per user
    if (!(await checkRateLimit(caller.supabase, 'delete-account', 2))) {
      return json({ error: 'Too many requests. Please wait a moment.' }, 429);
    }

  const userId = caller.user.id;

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // These tables predate the repo's migrations (or lack FK cascades in older deployments),
  // so delete them explicitly before removing the auth user.
  for (const [table, column] of [
    ['edge_rate_limits', 'user_id'],
    ['chat_history', 'user_id'],
    ['user_memory', 'user_id'],
    ['users', 'id'],
  ]) {
    const { error } = await admin.from(table).delete().eq(column, userId);
    if (error) {
      console.error(`delete-account: ${table}`, error);
      return json({ error: 'Could not delete account data' }, 500);
    }
  }

  // Best-effort RevenueCat subscriber deletion when secret key is configured.
  const rcKey = Deno.env.get('REVENUECAT_SECRET_KEY');
  if (rcKey) {
    try {
      const rcRes = await fetch(
        `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${rcKey}` },
        }
      );
      if (!rcRes.ok && rcRes.status !== 404) {
        console.warn(`delete-account: revenuecat status ${rcRes.status}`);
      }
    } catch (rcErr) {
      console.warn('delete-account: revenuecat request failed', rcErr);
    }
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error('delete-account: auth user', error);
    return json({ error: 'Could not delete account' }, 500);
  }
  return json({ deleted: true });
});
