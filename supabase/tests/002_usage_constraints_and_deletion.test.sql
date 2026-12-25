\set QUIET on
\pset pager off
BEGIN;
SELECT plan(103);

-- Both GUC forms are set on purpose. The Postgres image ships auth.uid() reading only
-- the legacy singular 'request.jwt.claim.sub'; a stack that has run GoTrue's migrations
-- reads the JSON 'request.jwt.claims' instead. Setting both keeps the fixtures working
-- on either stack.
CREATE FUNCTION pg_temp.as_user(user_id uuid)
RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  SELECT set_config('request.jwt.claim.sub', user_id::text, true);
  SELECT set_config('request.jwt.claim.role', 'authenticated', true);
$$;
CREATE FUNCTION pg_temp.as_anon()
RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
  SELECT set_config('request.jwt.claim.role', 'anon', true);
  -- Clear the subject: a leftover sub would still authenticate the caller.
  SELECT set_config('request.jwt.claim.sub', '', true);
$$;

-- No email_confirmed_at column: auth.users.confirmed_at is a generated column
-- (LEAST(email_confirmed_at, phone_confirmed_at)) and cannot be inserted, and
-- email_confirmed_at is nullable, so the fixtures omit both.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data
)
SELECT '00000000-0000-0000-0000-000000000000', ids.id, 'authenticated', 'authenticated',
  ids.email, crypt('local-test-password', gen_salt('bf')), now(), now(),
  '{"provider":"email","providers":["email"]}', '{}'
FROM (VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'cascade-a@example.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'cascade-b@example.test')
) AS ids(id, email);

INSERT INTO public.users (id, email, pregnancy_start_date) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cascade-a@example.test', '2026-01-01'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cascade-b@example.test', '2026-01-02');
INSERT INTO public.user_memory (user_id, markdown_summary) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A memory'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B memory');
INSERT INTO public.chats (id, user_id, title) VALUES
  ('10000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A chat'),
  ('10000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B chat');
INSERT INTO public.chat_history (id, user_id, chat_id, role, content) VALUES
  ('20000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '10000000-0000-4000-8000-00000000000a', 'user', 'A message'),
  ('20000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '10000000-0000-4000-8000-00000000000b', 'user', 'B message');
INSERT INTO public.health_log_proposals (id, user_id, chat_id, message_id, kind, payload) VALUES
  ('e1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-00000000000a',
   'glucose', '{"value_mgdl": 98, "context": "fasting"}'),
  ('e1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '10000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-00000000000b',
   'blood_pressure', '{"systolic_mmhg": 120, "diastolic_mmhg": 80}');
INSERT INTO public.ai_response_reports (id, user_id, message_id, content) VALUES
  ('f1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '20000000-0000-4000-8000-00000000000a', 'A reported reply'),
  ('f1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   '20000000-0000-4000-8000-00000000000b', 'B reported reply');
INSERT INTO public.reminders (id, user_id, title, reminder_type) VALUES
  ('30000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A reminder', 'medication'),
  ('30000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B reminder', 'hydration');
INSERT INTO public.notification_preferences (user_id, daily_water_goal_ml) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2000),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 2200);
INSERT INTO public.habit_proposals (id, user_id, category, proposal_type, title, summary, source) VALUES
  ('a1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   'hydration', 'habit_tip', 'A tip', 'A suggestion', 'code_rule'),
  ('a1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
   'hydration', 'habit_tip', 'B tip', 'B suggestion', 'code_rule');
INSERT INTO public.hydration_logs (id, user_id) VALUES
  ('40000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('40000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.symptom_logs (id, user_id, symptom_name, severity) VALUES
  ('50000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A symptom', 1),
  ('50000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B symptom', 5);
INSERT INTO public.meal_logs (id, user_id, meal_name) VALUES
  ('60000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A meal'),
  ('60000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B meal');
INSERT INTO public.vitamin_logs (id, user_id, vitamin_name) VALUES
  ('70000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A vitamin'),
  ('70000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B vitamin');
INSERT INTO public.weight_logs (id, user_id, weight_kg) VALUES
  ('80000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 65),
  ('80000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 70);
INSERT INTO public.kick_logs (id, user_id) VALUES
  ('90000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('90000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.glucose_logs (id, user_id, value_mgdl, measurement_context) VALUES
  ('b1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 98, 'fasting'),
  ('b1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 112, 'post_1h');
INSERT INTO public.blood_pressure_logs (id, user_id, systolic_mmhg, diastolic_mmhg) VALUES
  ('c1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 118, 76),
  ('c1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 124, 80);
INSERT INTO public.archived_pregnancies (id, user_id, label, status, pregnancy_start_date) VALUES
  ('d1000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A prior', 'paused_loss', '2025-01-01'),
  ('d1000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B prior', 'completed', '2025-02-01');
INSERT INTO public.edge_rate_limits (user_id, endpoint, requested_at) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'prune', now() - interval '3 hours');

-- Constraint tests run as the local superuser so column grants and RLS cannot mask them.
SELECT throws_ok($$
  UPDATE public.users SET subscription_tier = 'enterprise'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'subscription_tier rejects values outside free and premium');
SELECT throws_ok($$
  UPDATE public.users SET email = 'cascade-a@example.test'
  WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
$$, '23505', NULL, 'profile emails are unique');
SELECT throws_ok($$
  UPDATE public.users SET pregnancy_start_date = NULL
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23502', NULL, 'pregnancy_start_date is required');
SELECT throws_ok($$
  UPDATE public.chat_history SET role = 'system'
  WHERE id = '20000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'chat roles are limited to user and assistant');
SELECT throws_ok($$
  UPDATE public.reminders SET reminder_type = 'other'
  WHERE id = '30000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'reminder_type rejects unsupported values');
SELECT throws_ok($$
  UPDATE public.reminders SET schedule_kind = 'hourly'
  WHERE id = '30000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'schedule_kind rejects unsupported values');
SELECT throws_ok($$
  UPDATE public.reminders SET time_of_day = '8:00'
  WHERE id = '30000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'time_of_day requires a zero-padded HH:mm value');
SELECT throws_ok($$
  UPDATE public.reminders SET interval_minutes = 10
  WHERE id = '30000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'interval_minutes rejects values below 15');
SELECT throws_ok($$
  UPDATE public.notification_preferences SET daily_water_goal_ml = 400
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'daily water goal rejects values below 500');
SELECT throws_ok($$
  UPDATE public.notification_preferences SET quiet_hours_start = '25:00'
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'quiet hours require a valid HH:mm value');
SELECT throws_ok($$
  UPDATE public.habit_proposals SET category = 'sleep'
  WHERE id = 'a1000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'habit proposal category rejects unsupported values');
SELECT throws_ok($$
  UPDATE public.habit_proposals SET status = 'later'
  WHERE id = 'a1000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'habit proposal status rejects unsupported values');
SELECT throws_ok($$
  UPDATE public.symptom_logs SET severity = 0
  WHERE id = '50000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'symptom severity rejects values below one');
SELECT throws_ok($$
  UPDATE public.symptom_logs SET severity = 6
  WHERE id = '50000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'symptom severity rejects values above five');
SELECT throws_ok($$
  INSERT INTO public.chats (id, user_id, title)
  VALUES ('10000000-0000-4000-8000-00000000000a',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'duplicate')
$$, '23505', NULL, 'chat primary keys reject duplicate ids');
SELECT throws_ok($$
  INSERT INTO public.chat_history (user_id, chat_id, role, content)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '10000000-0000-4000-8000-0000000000ff', 'user', 'orphan')
$$, '23503', NULL, 'chat messages require an existing chat');
SELECT throws_ok($$
  INSERT INTO public.user_memory (user_id, markdown_summary)
  VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')
$$, '23503', NULL, 'user memory requires an existing profile');

-- pgTAP numbers its assertions as they run, so helper functions must return the
-- TAP lines (a PERFORM would discard them and leave gaps in the numbering).
CREATE FUNCTION pg_temp.check_fk_orphans()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  names text[] := ARRAY[
    'chats', 'reminders', 'hydration_logs', 'symptom_logs', 'meal_logs',
    'vitamin_logs', 'weight_logs', 'kick_logs', 'edge_rate_limits',
    'notification_preferences', 'habit_proposals', 'health_log_proposals', 'glucose_logs',
    'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ];
  commands text[] := ARRAY[
    $cmd$INSERT INTO public.chats (user_id, title)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')$cmd$,
    $cmd$INSERT INTO public.reminders (user_id, title, reminder_type)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan', 'medication')$cmd$,
    $cmd$INSERT INTO public.hydration_logs (user_id)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$cmd$,
    $cmd$INSERT INTO public.symptom_logs (user_id, symptom_name, severity)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan', 3)$cmd$,
    $cmd$INSERT INTO public.meal_logs (user_id, meal_name)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')$cmd$,
    $cmd$INSERT INTO public.vitamin_logs (user_id, vitamin_name)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')$cmd$,
    $cmd$INSERT INTO public.weight_logs (user_id, weight_kg)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 60)$cmd$,
    $cmd$INSERT INTO public.kick_logs (user_id)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$cmd$,
    $cmd$INSERT INTO public.edge_rate_limits (user_id, endpoint)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')$cmd$,
    $cmd$INSERT INTO public.notification_preferences (user_id)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')$cmd$,
    $cmd$INSERT INTO public.habit_proposals (user_id, category, proposal_type, title, summary, source)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'hydration', 'habit_tip', 'orphan', 'orphan', 'code_rule')$cmd$,
    $cmd$INSERT INTO public.health_log_proposals (user_id, chat_id, kind, payload)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '10000000-0000-4000-8000-00000000000a',
        'glucose', '{"value_mgdl": 95, "context": "fasting"}')$cmd$,
    $cmd$INSERT INTO public.glucose_logs (user_id, value_mgdl, measurement_context)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 95, 'fasting')$cmd$,
    $cmd$INSERT INTO public.blood_pressure_logs (user_id, systolic_mmhg, diastolic_mmhg)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 120, 80)$cmd$,
    $cmd$INSERT INTO public.archived_pregnancies (user_id, label, status, pregnancy_start_date)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan', 'paused_loss', '2025-01-01')$cmd$,
    $cmd$INSERT INTO public.ai_response_reports (user_id, content)
      VALUES ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'orphan')$cmd$
  ];
  i integer;
BEGIN
  FOR i IN 1..array_length(commands, 1) LOOP
    RETURN NEXT throws_ok(commands[i], '23503', NULL,
      names[i] || ': user_id foreign key rejects an unknown auth user');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_fk_orphans();

INSERT INTO public.ai_usage (user_id, week_start, messages)
VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date_trunc('week', now())::date - 7, 4);
SELECT throws_ok($$
  INSERT INTO public.ai_usage (user_id, week_start, messages)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date_trunc('week', now())::date - 7, 5)
$$, '23505', NULL, 'usage primary key permits only one row per user and week');

INSERT INTO public.chats (id, user_id, title)
VALUES ('10000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'chat cascade');
INSERT INTO public.chat_history (id, user_id, chat_id, role, content)
VALUES ('20000000-0000-4000-8000-0000000000c1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '10000000-0000-4000-8000-0000000000a1', 'assistant', 'child message');
INSERT INTO public.ai_response_reports (id, user_id, message_id, content)
VALUES ('f1000000-0000-4000-8000-0000000000c1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  '20000000-0000-4000-8000-0000000000c1', 'child message');
DELETE FROM public.chats WHERE id = '10000000-0000-4000-8000-0000000000a1';
SELECT is((SELECT count(*) FROM public.chat_history
  WHERE chat_id = '10000000-0000-4000-8000-0000000000a1'), 0::bigint,
  'deleting a chat cascades to its messages');
SELECT results_eq(
  $$SELECT message_id, content FROM public.ai_response_reports
    WHERE id = 'f1000000-0000-4000-8000-0000000000c1'$$,
  $$VALUES (NULL::uuid, 'child message')$$,
  'deleting a chat keeps the reported text and only clears the message link');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
SELECT is((SELECT count(*) FROM public.get_ai_usage()), 0::bigint,
  'get_ai_usage returns no current-week row before first use');
SELECT is(public.increment_ai_usage(), 1, 'first message increment returns one');
SELECT is(public.increment_ai_usage(), 2, 'second message increment returns two');
SELECT is(public.increment_ai_scans(), 1, 'first scan increment returns one');
SELECT results_eq(
  $$SELECT messages, scans FROM public.get_ai_usage()$$,
  $$VALUES (2, 1)$$,
  'get_ai_usage reads both counters without incrementing them'
);
SELECT results_eq(
  $$SELECT messages, scans FROM public.get_ai_usage()$$,
  $$VALUES (2, 1)$$,
  'repeated get_ai_usage calls leave both counters unchanged'
);

SELECT pg_temp.as_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
SELECT is(public.increment_ai_usage(), 1, 'user B message counter starts independently');
SELECT is(public.increment_ai_scans(), 1, 'user B scan counter starts independently');
SELECT results_eq(
  $$SELECT messages, scans FROM public.get_ai_usage()$$,
  $$VALUES (1, 1)$$,
  'user B reads only user B counters'
);
SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
SELECT results_eq(
  $$SELECT messages, scans FROM public.get_ai_usage()$$,
  $$VALUES (2, 1)$$,
  'user B RPC calls do not change user A counters'
);

-- Two requests fit the limit. The denied third request must not create another row.
SELECT ok(public.check_rate_limit('chat', 2, 60), 'rate limit allows request one');
SELECT ok(public.check_rate_limit('chat', 2, 60), 'rate limit allows request two');
SELECT ok(NOT public.check_rate_limit('chat', 2, 60), 'rate limit denies request three');
SELECT ok(public.check_rate_limit('meal', 1, 60), 'rate limits are isolated by endpoint');
SELECT ok(public.check_rate_limit('prune', 1, 60),
  'requests older than the window do not consume the current limit');

SELECT pg_temp.as_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
SELECT ok(public.check_rate_limit('chat', 1, 60), 'user B has an independent rate-limit budget');
SELECT ok(NOT public.check_rate_limit('chat', 1, 60), 'user B is limited independently of user A');

RESET ROLE;
SELECT is((SELECT count(*) FROM public.edge_rate_limits
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND endpoint = 'chat'), 2::bigint,
  'a denied request is not logged');
SELECT is((SELECT count(*) FROM public.edge_rate_limits
  WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' AND endpoint = 'chat'), 1::bigint,
  'only the allowed user B request is logged');
SELECT is((SELECT count(*) FROM public.edge_rate_limits
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND endpoint = 'prune'), 1::bigint,
  'rate-limit calls prune stale entries for the same user and endpoint');
SELECT ok(NOT EXISTS (SELECT 1 FROM public.edge_rate_limits
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    AND endpoint = 'prune' AND requested_at < now() - interval '2 minutes'),
  'the stale rate-limit entry was physically removed');

SET LOCAL ROLE anon;
SELECT pg_temp.as_anon();
SELECT throws_ok($$SELECT public.get_ai_usage()$$, '42501', NULL,
  'anonymous roles cannot execute get_ai_usage');
SELECT throws_ok($$SELECT public.increment_ai_usage()$$, '42501', NULL,
  'anonymous roles cannot execute increment_ai_usage');
SELECT throws_ok($$SELECT public.increment_ai_scans()$$, '42501', NULL,
  'anonymous roles cannot execute increment_ai_scans');
SELECT throws_ok($$SELECT public.check_rate_limit('chat', 1, 60)$$, '42501', NULL,
  'anonymous roles cannot execute check_rate_limit');
RESET ROLE;

-- This is the database half of delete-account: the Edge Function ultimately deletes auth.users.
DELETE FROM auth.users WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SELECT ok(NOT EXISTS (SELECT 1 FROM auth.users
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'deleted auth user is absent');
SELECT ok(NOT EXISTS (SELECT 1 FROM public.users
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'profile cascades from auth user deletion');

CREATE FUNCTION pg_temp.check_cascade()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  deleted_count bigint;
  remaining_count bigint;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs',
    'ai_usage', 'edge_rate_limits', 'notification_preferences', 'habit_proposals',
    'health_log_proposals', 'glucose_logs', 'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = %L', table_name,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') INTO deleted_count;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = %L', table_name,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') INTO remaining_count;
    RETURN NEXT is(deleted_count, 0::bigint, table_name || ': account deletion removes user A rows');
    RETURN NEXT ok(remaining_count > 0, table_name || ': account deletion preserves user B rows');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_cascade();
SELECT is((SELECT count(*) FROM public.users
  WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1::bigint,
  'account deletion preserves user B profile');
SELECT is((SELECT count(*) FROM auth.users
  WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 1::bigint,
  'account deletion preserves user B auth identity');

SELECT * FROM finish();
ROLLBACK;


