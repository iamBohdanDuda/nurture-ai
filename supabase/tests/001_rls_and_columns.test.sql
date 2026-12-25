\set QUIET on
\pset pager off
BEGIN;
SELECT plan(259);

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

-- Fixed identities are local test rows, not credentials.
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
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'rls-a@example.test'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'rls-b@example.test'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, 'rls-c@example.test')
) AS ids(id, email);

INSERT INTO public.users (id, email, first_name, pregnancy_start_date) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'rls-a@example.test', 'A', '2026-01-01'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'rls-b@example.test', 'B', '2026-01-02');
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
  ('50000000-0000-4000-8000-00000000000a', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A symptom', 3),
  ('50000000-0000-4000-8000-00000000000b', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B symptom', 4);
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
INSERT INTO public.ai_usage (user_id, week_start, messages, scans) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date_trunc('week', now())::date, 2, 1),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', date_trunc('week', now())::date, 3, 2);
INSERT INTO public.edge_rate_limits (user_id, endpoint) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'fixture'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'fixture');
INSERT INTO public.domain_knowledge (id, topic, content)
VALUES ('d0000000-0000-4000-8000-000000000001', 'public topic', 'public content');

-- pgTAP numbers its assertions as they run, so helper functions must return the
-- TAP lines (a PERFORM would discard them and leave gaps in the numbering).
CREATE FUNCTION pg_temp.check_selects(user_id uuid, other_id uuid, label text)
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  owned_count bigint;
  other_count bigint;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs', 'ai_usage',
    'notification_preferences', 'habit_proposals', 'health_log_proposals', 'glucose_logs',
    'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = %L', table_name, user_id)
      INTO owned_count;
    EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = %L', table_name, other_id)
      INTO other_count;
    RETURN NEXT is(owned_count, 1::bigint, table_name || ': ' || label || ' reads owned rows');
    RETURN NEXT is(other_count, 0::bigint, table_name || ': ' || label || ' cannot read other rows');
  END LOOP;
END $$;

-- A table added after the list below was written would not appear in it, so the
-- list check alone cannot catch a new public table without RLS.
SELECT is((SELECT count(*) FROM pg_tables
  WHERE schemaname = 'public' AND NOT rowsecurity), 0::bigint,
  'no public table is missing RLS');

-- COLLATE "default": pg_tables.tablename is a `name` (C collation) and cannot be
-- compared with the text literals below without an explicit collation.
SELECT results_eq(
  $$SELECT tablename::text COLLATE "default" FROM pg_tables
    WHERE schemaname = 'public' AND rowsecurity AND tablename IN
    ('users', 'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
     'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs', 'ai_usage',
     'edge_rate_limits', 'domain_knowledge', 'notification_preferences', 'habit_proposals',
     'health_log_proposals', 'glucose_logs', 'blood_pressure_logs', 'archived_pregnancies',
     'ai_response_reports') ORDER BY tablename$$,
  $$VALUES ('ai_response_reports'), ('ai_usage'), ('archived_pregnancies'), ('blood_pressure_logs'), ('chat_history'),
    ('chats'), ('domain_knowledge'), ('edge_rate_limits'), ('glucose_logs'), ('habit_proposals'),
    ('health_log_proposals'), ('hydration_logs'), ('kick_logs'), ('meal_logs'),
    ('notification_preferences'), ('reminders'), ('symptom_logs'), ('user_memory'), ('users'),
    ('vitamin_logs'), ('weight_logs')$$,
  'RLS is enabled on every client-visible application table'
);

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
SELECT * FROM pg_temp.check_selects('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'user A');
SELECT is((SELECT count(*) FROM public.users WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1::bigint, 'users: user A reads own profile');
SELECT is((SELECT count(*) FROM public.users WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  0::bigint, 'users: user A cannot read B profile');
SELECT is((SELECT count(*) FROM public.edge_rate_limits), 0::bigint,
  'authenticated roles cannot read rate-limit storage');

SELECT pg_temp.as_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
SELECT * FROM pg_temp.check_selects('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'user B');

SET LOCAL ROLE anon;
SELECT pg_temp.as_anon();
CREATE FUNCTION pg_temp.check_anon_selects()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  visible_count bigint;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs', 'ai_usage',
    'edge_rate_limits', 'notification_preferences', 'habit_proposals', 'health_log_proposals',
    'glucose_logs', 'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ] LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', table_name) INTO visible_count;
    RETURN NEXT is(visible_count, 0::bigint, table_name || ': anonymous reads are denied');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_anon_selects();
SELECT is((SELECT count(*) FROM public.domain_knowledge), 1::bigint,
  'domain knowledge remains anonymously readable');
SELECT throws_ok($$
  INSERT INTO public.domain_knowledge (topic, content) VALUES ('blocked', 'blocked')
$$, '42501', NULL, 'anonymous users cannot write domain knowledge');

SET LOCAL ROLE authenticated;
SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
SELECT is((SELECT count(*) FROM public.domain_knowledge), 1::bigint,
  'domain knowledge remains readable by authenticated users');

-- RLS permits an owned profile row; column grants independently protect server-owned fields.
SELECT ok(has_column_privilege('authenticated', 'public.users', 'first_name', 'UPDATE'),
  'authenticated users can update their first name');
SELECT ok(NOT has_column_privilege('authenticated', 'public.users', 'subscription_tier', 'UPDATE'),
  'subscription tier has no client UPDATE grant');
SELECT ok(NOT has_column_privilege('authenticated', 'public.users', 'id', 'UPDATE'),
  'profile id has no client UPDATE grant');
SELECT ok(NOT has_column_privilege('authenticated', 'public.users', 'email', 'UPDATE'),
  'profile email has no client UPDATE grant');
SELECT ok(NOT has_column_privilege('authenticated', 'public.users', 'created_at', 'UPDATE'),
  'profile creation time has no client UPDATE grant');
SELECT throws_ok($$
  UPDATE public.users SET subscription_tier = 'premium'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '42501', NULL, 'a user cannot grant themselves premium');
SELECT throws_ok($$
  UPDATE public.users SET id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '42501', NULL, 'a user cannot change their profile id');
SELECT throws_ok($$
  UPDATE public.users SET email = 'stolen@example.test'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '42501', NULL, 'a user cannot change their profile email');
SELECT throws_ok($$
  UPDATE public.users SET created_at = '2000-01-01'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '42501', NULL, 'a user cannot change their profile creation time');
SELECT lives_ok($$
  UPDATE public.users SET first_name = 'Updated', pregnancy_start_date = '2026-02-01',
    dating_source = 'ultrasound', locked_due_date = '2026-11-08',
    ultrasound_date = '2026-04-28', ultrasound_ga_days = 86,
    ob_lock_enabled = true, still_waiting_confirmed_at = now(),
    baby_count = 2, baby_labels = ARRAY['Baby A', 'Baby B'], multiples_type = 'mcda',
    pregnancy_status = 'active', size_display_mode = 'clinical',
    health_conditions = ARRAY['Gestational diabetes'], dietary_preferences = ARRAY['Vegetarian'],
    pre_pregnancy_weight_kg = 64, height_cm = 166, glucose_unit = 'mmol/L',
    blood_type = 'A+', emergency_contact = 'Emergency contact'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, 'allowed profile, OB-Lock, waiting-mode and emergency fields can be updated');
SELECT throws_ok($$
  UPDATE public.users SET baby_count = 4
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'invalid baby_count is rejected by check constraint');
SELECT throws_ok($$
  UPDATE public.users SET pregnancy_status = 'invalid'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'invalid pregnancy_status is rejected by check constraint');
SELECT throws_ok($$
  UPDATE public.users SET glucose_unit = 'percent'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'invalid glucose_unit is rejected by check constraint');
SELECT throws_ok($$
  UPDATE public.blood_pressure_logs SET systolic_mmhg = 80, diastolic_mmhg = 90
  WHERE id = 'c1000000-0000-4000-8000-00000000000a'
$$, '23514', NULL, 'blood pressure rejects systolic <= diastolic');
SELECT throws_ok($$
  UPDATE public.users SET dating_source = 'invalid'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'invalid dating_source is rejected by check constraint');
SELECT throws_ok($$
  UPDATE public.users SET ultrasound_ga_days = 10
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '23514', NULL, 'out-of-range ultrasound_ga_days is rejected by check constraint');

SELECT pg_temp.as_user('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
SELECT lives_ok($$
  INSERT INTO public.users (
    id, email, first_name, pregnancy_start_date, dating_source, locked_due_date,
    ultrasound_date, ultrasound_ga_days, ob_lock_enabled, still_waiting_confirmed_at,
    blood_type, emergency_contact,
    accepted_terms_at, accepted_privacy_at, accepted_health_ai_consent_at,
    age_confirmed_at, legal_policy_version
  ) VALUES (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'rls-c@example.test', 'C', '2026-01-03',
    'doctor_edd', '2026-10-10', NULL, NULL, true, NULL,
    'O+', 'Contact', now(), now(), now(), now(), 'test-policy-v1'
  )
$$, 'a user can insert their own profile with OB-Lock and consent fields');
SELECT is((SELECT subscription_tier FROM public.users
  WHERE id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'), 'free',
  'an inserted profile receives the free-tier default');
SELECT throws_ok($$
  INSERT INTO public.users (id, email, pregnancy_start_date, subscription_tier)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'other@example.test', '2026-01-01', 'premium')
$$, '42501', NULL, 'subscription tier cannot be supplied during profile insert');
SELECT throws_ok($$
  INSERT INTO public.users (id, email, pregnancy_start_date)
  VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'duplicate-b@example.test', '2026-01-01')
$$, '42501', NULL, 'a user cannot insert a profile for another auth user');

SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
CREATE FUNCTION pg_temp.check_cross_user_writes()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  affected bigint;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs',
    'notification_preferences', 'habit_proposals', 'health_log_proposals', 'glucose_logs',
    'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ] LOOP
    EXECUTE format('UPDATE public.%I SET user_id = %L WHERE user_id = %L', table_name,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 0::bigint, table_name || ': user A cannot update B rows');
    EXECUTE format('DELETE FROM public.%I WHERE user_id = %L', table_name,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 0::bigint, table_name || ': user A cannot delete B rows');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_cross_user_writes();
WITH changed AS (
  UPDATE public.users SET first_name = 'Stolen'
  WHERE id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' RETURNING id
) SELECT is(count(*), 0::bigint, 'user A cannot update B profile') FROM changed;
WITH changed AS (
  UPDATE public.ai_usage SET messages = 0
  WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' RETURNING user_id
) SELECT is(count(*), 0::bigint, 'user A cannot update B usage') FROM changed;
WITH changed AS (
  DELETE FROM public.ai_usage
  WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' RETURNING user_id
) SELECT is(count(*), 0::bigint, 'user A cannot delete B usage') FROM changed;
WITH changed AS (
  UPDATE public.edge_rate_limits SET endpoint = 'tampered'
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'rate-limit rows cannot be updated directly') FROM changed;
WITH changed AS (
  DELETE FROM public.edge_rate_limits
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'rate-limit rows cannot be deleted directly') FROM changed;

CREATE FUNCTION pg_temp.check_forbidden_inserts(actor text)
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  names text[] := ARRAY[
    'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs',
    'ai_usage', 'edge_rate_limits', 'notification_preferences', 'habit_proposals',
    'health_log_proposals', 'glucose_logs', 'blood_pressure_logs', 'archived_pregnancies', 'ai_response_reports'
  ];
  commands text[] := ARRAY[
    $cmd$INSERT INTO public.user_memory (user_id, markdown_summary)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$,
    $cmd$INSERT INTO public.chats (id, user_id, title)
      VALUES ('10000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$,
    $cmd$INSERT INTO public.chat_history (id, user_id, chat_id, role, content)
      VALUES ('20000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        '10000000-0000-4000-8000-00000000000b', 'user', 'forged')$cmd$,
    $cmd$INSERT INTO public.reminders (id, user_id, title, reminder_type)
      VALUES ('30000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged', 'medication')$cmd$,
    $cmd$INSERT INTO public.hydration_logs (id, user_id)
      VALUES ('40000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$cmd$,
    $cmd$INSERT INTO public.symptom_logs (id, user_id, symptom_name, severity)
      VALUES ('50000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged', 3)$cmd$,
    $cmd$INSERT INTO public.meal_logs (id, user_id, meal_name)
      VALUES ('60000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$,
    $cmd$INSERT INTO public.vitamin_logs (id, user_id, vitamin_name)
      VALUES ('70000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$,
    $cmd$INSERT INTO public.weight_logs (id, user_id, weight_kg)
      VALUES ('80000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 70)$cmd$,
    $cmd$INSERT INTO public.kick_logs (id, user_id)
      VALUES ('90000000-0000-4000-8000-0000000000b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$cmd$,
    $cmd$INSERT INTO public.ai_usage (user_id, week_start, messages)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', date_trunc('week', now())::date - 7, 99)$cmd$,
    $cmd$INSERT INTO public.edge_rate_limits (user_id, endpoint)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$,
    $cmd$INSERT INTO public.notification_preferences (user_id)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$cmd$,
    $cmd$INSERT INTO public.habit_proposals (user_id, category, proposal_type, title, summary, source)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'hydration', 'habit_tip', 'forged', 'forged', 'ai')$cmd$,
    $cmd$INSERT INTO public.health_log_proposals (user_id, chat_id, kind, payload)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '10000000-0000-4000-8000-00000000000b',
        'glucose', '{"value_mgdl": 95, "context": "fasting"}')$cmd$,
    $cmd$INSERT INTO public.glucose_logs (user_id, value_mgdl, measurement_context)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 95, 'fasting')$cmd$,
    $cmd$INSERT INTO public.blood_pressure_logs (user_id, systolic_mmhg, diastolic_mmhg)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 120, 80)$cmd$,
    $cmd$INSERT INTO public.archived_pregnancies (user_id, label, status, pregnancy_start_date)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged', 'paused_loss', '2025-01-01')$cmd$,
    $cmd$INSERT INTO public.ai_response_reports (user_id, content)
      VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged')$cmd$
  ];
  i integer;
BEGIN
  FOR i IN 1..array_length(commands, 1) LOOP
    RETURN NEXT throws_ok(commands[i], '42501', NULL,
      names[i] || ': ' || actor || ' cannot insert another user''s row');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_forbidden_inserts('user A');

-- A report is written once and may only point at the caller's own message.
SELECT lives_ok($$
  INSERT INTO public.ai_response_reports (user_id, message_id, content)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '20000000-0000-4000-8000-00000000000a', 'unsafe reply')
$$, 'a user can report a reply from their own chat');
SELECT throws_ok($$
  INSERT INTO public.ai_response_reports (user_id, message_id, content)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '20000000-0000-4000-8000-00000000000b', 'forged')
$$, '42501', NULL, 'a report cannot reference another user''s message');
WITH changed AS (
  UPDATE public.ai_response_reports SET content = 'changed' WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'reports have no client UPDATE policy') FROM changed;
WITH changed AS (
  DELETE FROM public.ai_response_reports WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'reports have no client DELETE policy') FROM changed;

-- Chat messages must belong to both the caller and one of the caller's chats.
SELECT throws_ok($$
  INSERT INTO public.chat_history (id, user_id, chat_id, role, content)
  VALUES ('20000000-0000-4000-8000-0000000000a2',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '10000000-0000-4000-8000-00000000000b', 'user', 'cross-chat attack')
$$, '42501', NULL, 'own user_id cannot be combined with another user''s chat_id');
SELECT throws_ok($$
  INSERT INTO public.chat_history (user_id, chat_id, role, content)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', NULL, 'user', 'orphan message')
$$, '42501', NULL, 'chat history cannot be inserted without an owned chat');
SELECT lives_ok($$
  INSERT INTO public.chat_history (id, user_id, chat_id, role, content)
  VALUES ('20000000-0000-4000-8000-0000000000a1',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '10000000-0000-4000-8000-00000000000a', 'assistant', 'owned message')
$$, 'a user can insert a message into their own chat');
WITH changed AS (
  UPDATE public.chat_history SET content = 'not writable'
  WHERE id = '20000000-0000-4000-8000-00000000000a' RETURNING id
) SELECT is(count(*), 0::bigint, 'chat history has no client UPDATE policy') FROM changed;
WITH changed AS (
  DELETE FROM public.chat_history
  WHERE id = '20000000-0000-4000-8000-0000000000a1' RETURNING id
) SELECT is(count(*), 1::bigint, 'a user can delete their own message') FROM changed;

SELECT lives_ok($$
  INSERT INTO public.chats (id, user_id, title)
  VALUES ('10000000-0000-4000-8000-0000000000a1',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owned chat')
$$, 'a user can insert their own chat');
WITH changed AS (
  UPDATE public.chats SET title = 'renamed'
  WHERE id = '10000000-0000-4000-8000-0000000000a1' RETURNING id
) SELECT is(count(*), 1::bigint, 'a user can update their own chat') FROM changed;
WITH changed AS (
  DELETE FROM public.chats WHERE id = '10000000-0000-4000-8000-0000000000a1' RETURNING id
) SELECT is(count(*), 1::bigint, 'a user can delete their own chat') FROM changed;

SELECT pg_temp.as_user('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
SELECT lives_ok($$
  INSERT INTO public.user_memory (user_id, markdown_summary)
  VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'owned memory')
$$, 'a user can insert their own memory');
WITH changed AS (
  UPDATE public.user_memory SET markdown_summary = 'updated'
  WHERE user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' RETURNING user_id
) SELECT is(count(*), 1::bigint, 'a user can update their own memory') FROM changed;
WITH changed AS (
  DELETE FROM public.user_memory
  WHERE user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' RETURNING user_id
) SELECT is(count(*), 0::bigint, 'user memory has no client DELETE policy') FROM changed;
SELECT pg_temp.as_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
WITH changed AS (
  DELETE FROM public.users WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'profiles have no client DELETE policy') FROM changed;

INSERT INTO public.reminders (id, user_id, title, reminder_type)
VALUES ('30000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owned', 'appointment');
INSERT INTO public.hydration_logs (id, user_id, amount_ml)
VALUES ('40000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 300);
INSERT INTO public.symptom_logs (id, user_id, symptom_name, severity)
VALUES ('50000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owned', 5);
INSERT INTO public.meal_logs (id, user_id, meal_name)
VALUES ('60000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owned');
INSERT INTO public.vitamin_logs (id, user_id, vitamin_name)
VALUES ('70000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'owned');
INSERT INTO public.weight_logs (id, user_id, weight_kg)
VALUES ('80000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 66);
INSERT INTO public.kick_logs (id, user_id, kick_count)
VALUES ('90000000-0000-4000-8000-0000000000a1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 10);
SELECT pass('owner INSERTs succeed for reminders and all six tracking tables');

CREATE FUNCTION pg_temp.check_owner_writes()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  row_id text;
  affected bigint;
BEGIN
  FOR table_name, row_id IN SELECT * FROM (VALUES
    ('reminders', '30000000-0000-4000-8000-0000000000a1'),
    ('hydration_logs', '40000000-0000-4000-8000-0000000000a1'),
    ('symptom_logs', '50000000-0000-4000-8000-0000000000a1'),
    ('meal_logs', '60000000-0000-4000-8000-0000000000a1'),
    ('vitamin_logs', '70000000-0000-4000-8000-0000000000a1'),
    ('weight_logs', '80000000-0000-4000-8000-0000000000a1'),
    ('kick_logs', '90000000-0000-4000-8000-0000000000a1')
  ) AS fixtures(name, id) LOOP
    EXECUTE format('UPDATE public.%I SET user_id = user_id WHERE id = %L', table_name, row_id);
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 1::bigint, table_name || ': owner UPDATE succeeds');
    EXECUTE format('DELETE FROM public.%I WHERE id = %L', table_name, row_id);
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 1::bigint, table_name || ': owner DELETE succeeds');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_owner_writes();

SELECT throws_ok($$
  INSERT INTO public.ai_usage (user_id, week_start, messages)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date_trunc('week', now())::date - 7, 99)
$$, '42501', NULL, 'a user cannot insert their own usage counter directly');
WITH changed AS (
  UPDATE public.ai_usage SET messages = 0
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING user_id
) SELECT is(count(*), 0::bigint, 'a user cannot update their own usage counter') FROM changed;
WITH changed AS (
  DELETE FROM public.ai_usage
  WHERE user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING user_id
) SELECT is(count(*), 0::bigint, 'a user cannot delete their own usage counter') FROM changed;
SELECT throws_ok($$
  INSERT INTO public.edge_rate_limits (user_id, endpoint)
  VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'direct')
$$, '42501', NULL, 'a user cannot insert rate-limit rows directly');

SET LOCAL ROLE anon;
SELECT pg_temp.as_anon();
SELECT * FROM pg_temp.check_forbidden_inserts('anonymous role');
SELECT throws_ok($$
  INSERT INTO public.users (id, email, pregnancy_start_date)
  VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'anon@example.test', '2026-01-01')
$$, '42501', NULL, 'anonymous users cannot insert profiles');
SELECT throws_ok($$
  UPDATE public.users SET first_name = 'anonymous'
  WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
$$, '42501', NULL, 'anonymous users lack profile UPDATE privilege');
CREATE FUNCTION pg_temp.check_anon_writes()
RETURNS SETOF text LANGUAGE plpgsql AS $$
DECLARE
  table_name text;
  affected bigint;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'user_memory', 'chats', 'chat_history', 'reminders', 'hydration_logs',
    'symptom_logs', 'meal_logs', 'vitamin_logs', 'weight_logs', 'kick_logs',
    'ai_usage', 'edge_rate_limits'
  ] LOOP
    EXECUTE format('UPDATE public.%I SET user_id = %L WHERE user_id = %L', table_name,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 0::bigint, table_name || ': anonymous UPDATE affects no rows');
    EXECUTE format('DELETE FROM public.%I WHERE user_id = %L', table_name,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN NEXT is(affected, 0::bigint, table_name || ': anonymous DELETE affects no rows');
  END LOOP;
END $$;
SELECT * FROM pg_temp.check_anon_writes();
WITH changed AS (
  DELETE FROM public.users WHERE id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' RETURNING id
) SELECT is(count(*), 0::bigint, 'anonymous profile DELETE affects no rows') FROM changed;

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;




