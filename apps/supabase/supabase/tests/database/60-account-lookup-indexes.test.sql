-- 60-account-lookup-indexes.test.sql: the account lookups of the sign-in and recovery requests and of the identity provider's entry use an index, not a sequential scan of auth.users
--
-- With 5000 accounts in auth.users, each holding its own `identity_match_value`, every lookup below is measured by the `seq_scan` / `idx_scan` counters of `pg_stat_xact_all_tables` read just before and just after one real call, so a function that scans every account fails whatever its answer:
-- - the grant-holder test `private.email_holds_grant_in_project`, reached through `invitation_link_request` and `recovery_link_request`, probes `users_instance_id_email_idx`;
-- - `identity_account_find` probes `private.identity_match_values` by its match-value index on one arm and `users_instance_id_email_idx` on the other, and still answers the match-value holder first and the oldest holder of either side;
-- - `private.caller_pending_email_taken` probes `users_instance_id_email_idx` for the caller's pending address.
-- Each of them finds an account by its address through `private.account_ids_with_email`, which matches the address case- and space-insensitively, every account holding it, and which no API role can execute.
-- `private.identity_match_values` follows every write of `raw_app_meta_data.identity_match_value` through the trigger `sync_identity_match_value` on auth.users; only definer functions reach it. The last check drops the side table's match-value index and sees the match arm fall back to a sequential scan, which shows that the counters detect a missing index.
--
-- Only deltas around one call are asserted, never absolute counters. Every assertion's description begins with `ACCOUNT-LOOKUP: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 301-auth-functions.sql (private.account_ids_with_email, private.caller_pending_email_taken, private.grant_reaches_project)
-- - 506-invitation-rpcs.sql (invitation_link_request, recovery_link_request, private.email_holds_grant_in_project, identity_account_find, private.identity_match_values, private.sync_identity_match_value)
-- - auth.users (Supabase Auth) and its index users_instance_id_email_idx
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (36);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- 5000 accounts with predictable ids, addresses and match values.
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    email_confirmed_at,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
SELECT
  (
    '00000000-0000-4000-8000-' || lpad(g::text, 12, '0')
  )::uuid,
  '00000000-0000-0000-0000-000000000000',
  'perf-' || g || '@load.test',
  '',
  'authenticated',
  'authenticated',
  now(),
  '{}'::jsonb,
  jsonb_build_object('identity_match_value', 'perf-' || g),
  now(),
  now()
FROM
  generate_series(1, 5000) AS g;

-- Two holders of one match value and two holders of one placeholder address, the younger of each inserted first. The two addresses differ only by case, which the address unique key allows and the lower-cased lookup matches.
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    email_confirmed_at,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000060b2',
    '00000000-0000-0000-0000-000000000000',
    'dup-match-young@load.test',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{"identity_match_value": "dup-match"}'::jsonb,
    now() - interval '1 hour',
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-0000000060b1',
    '00000000-0000-0000-0000-000000000000',
    'dup-match-old@load.test',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{"identity_match_value": "dup-match"}'::jsonb,
    now() - interval '2 hours',
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-0000000060c2',
    '00000000-0000-0000-0000-000000000000',
    'DUP-PLACE@load.test',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now() - interval '1 hour',
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-0000000060c1',
    '00000000-0000-0000-0000-000000000000',
    'dup-place@load.test',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now() - interval '2 hours',
    now()
  );

-- candidate_a is changing its address to another account's, written in another case and with surrounding spaces.
UPDATE auth.users
SET
  email_change = '  PERF-4002@Load.Test '
WHERE
  id = test_user_id ('candidate_a');

-- One grant per seeded account, in project B, as a project where every candidate holds a grant has. With only the fixture's handful of grants the planner would start from public.grants and reach auth.users by its primary key, and the grant-holder lookup would make no sequential scan of auth.users whatever its address predicate.
INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
SELECT
  (
    '00000000-0000-4000-8000-' || lpad(g::text, 12, '0')
  )::uuid,
  'project',
  NULL,
  test_id ('project_b'),
  'admin'
FROM
  generate_series(1, 5000) AS g;

ANALYZE auth.users;

ANALYZE public.grants;

-- scan_marks holds the counters of auth.users and of the side table at a labelled moment; scan_delta subtracts two moments. Both run as postgres only. to_regclass keeps them working while the side table does not exist.
CREATE TEMP TABLE scan_marks (
  label text NOT NULL,
  rel text NOT NULL,
  seq bigint NOT NULL,
  idx bigint NOT NULL,
  PRIMARY KEY (label, rel)
);

CREATE FUNCTION pg_temp.mark (p_label text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO scan_marks (label, rel, seq, idx)
  SELECT p_label, r.rel, COALESCE(s.seq_scan, 0), COALESCE(s.idx_scan, 0)
  FROM unnest(ARRAY['auth.users', 'private.identity_match_values']) AS r (rel) LEFT JOIN pg_stat_xact_all_tables s ON s.relid = to_regclass(r.rel);
$$;

CREATE FUNCTION pg_temp.scan_delta (p_from text, p_to text, p_rel text, p_kind text) RETURNS bigint LANGUAGE sql AS $$
  SELECT CASE p_kind WHEN 'seq' THEN b.seq - a.seq ELSE b.idx - a.idx END
  FROM scan_marks a
  JOIN scan_marks b ON b.rel = a.rel AND b.label = p_to
  WHERE a.label = p_from AND a.rel = p_rel;
$$;

-- =====================================================================
-- I. The lookups, over 5000 accounts
-- =====================================================================
-- A sign-in link request for a grant holder's address, typed in another case with spaces.
SELECT
  pg_temp.mark ('link-before');

SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.invitation_link_request (test_id ('project_a'), '  ADMIN_A@Test.COM '),
    'admin_a@test.com',
    'ACCOUNT-LOOKUP: a sign-in link request for a grant holder''s address in another case and with spaces is answered with the address'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('link-after');

SELECT
  is (
    pg_temp.scan_delta ('link-before', 'link-after', 'auth.users', 'seq'),
    0::bigint,
    'ACCOUNT-LOOKUP: the grant-holder lookup of a sign-in link request makes no sequential scan of auth.users'
  );

SELECT
  ok (
    pg_temp.scan_delta ('link-before', 'link-after', 'auth.users', 'idx') >= 1,
    'ACCOUNT-LOOKUP: the grant-holder lookup of a sign-in link request scans auth.users by an index'
  );

-- A recovery request for another grant holder's address.
SELECT
  pg_temp.mark ('recovery-before');

SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.recovery_link_request (test_id ('project_a'), ' Super_Admin@TEST.com') ->> 'mail',
    'recovery',
    'ACCOUNT-LOOKUP: a recovery request for a grant holder''s address in another case earns the recovery mail'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('recovery-after');

SELECT
  is (
    pg_temp.scan_delta (
      'recovery-before',
      'recovery-after',
      'auth.users',
      'seq'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: the grant-holder lookup of a recovery request makes no sequential scan of auth.users'
  );

-- The match-value arm of identity_account_find.
SELECT
  pg_temp.mark ('match-before');

SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.identity_account_find ('perf-4000', NULL) ->> 'id',
    '00000000-0000-4000-8000-000000004000',
    'ACCOUNT-LOOKUP: identity_account_find answers the account holding the match value'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('match-after');

SELECT
  is (
    pg_temp.scan_delta (
      'match-before',
      'match-after',
      'auth.users',
      'seq'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: the match-value arm of identity_account_find makes no sequential scan of auth.users'
  );

-- The placeholder-address arm of identity_account_find.
SELECT
  pg_temp.mark ('placeholder-before');

SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.identity_account_find (NULL, 'PERF-4001@LOAD.TEST') ->> 'id',
    '00000000-0000-4000-8000-000000004001',
    'ACCOUNT-LOOKUP: identity_account_find answers the account on the placeholder address given in upper case'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('placeholder-after');

SELECT
  is (
    pg_temp.scan_delta (
      'placeholder-before',
      'placeholder-after',
      'auth.users',
      'seq'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: the placeholder-address arm of identity_account_find makes no sequential scan of auth.users'
  );

-- Which account identity_account_find answers when several match.
SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.identity_account_find ('perf-10', 'perf-20@load.test') ->> 'id',
    '00000000-0000-4000-8000-000000000010',
    'ACCOUNT-LOOKUP: the holder of the match value is answered before another account on the placeholder address'
  );

SELECT
  is (
    public.identity_account_find (NULL, 'Dup-Place@Load.Test') ->> 'id',
    'cccccccc-cccc-cccc-cccc-0000000060c1',
    'ACCOUNT-LOOKUP: of two accounts on one placeholder address, the older is answered'
  );

SELECT
  is (
    public.identity_account_find ('dup-match', NULL) ->> 'id',
    'cccccccc-cccc-cccc-cccc-0000000060b1',
    'ACCOUNT-LOOKUP: of two accounts holding one match value, the older is answered'
  );

SELECT
  reset_role ();

-- The caller's pending address, held by another account.
SELECT
  pg_temp.mark ('pending-before');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    '[]'::jsonb
  );

SELECT
  is (
    private.caller_pending_email_taken (),
    true,
    'ACCOUNT-LOOKUP: a pending address another account holds in another case is answered as taken'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('pending-after');

SELECT
  is (
    pg_temp.scan_delta (
      'pending-before',
      'pending-after',
      'auth.users',
      'seq'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: the pending-address check makes no sequential scan of auth.users'
  );

-- The address helper itself, as postgres: the two holders of one address that differ only by case, asked in a third case with surrounding spaces.
SELECT
  pg_temp.mark ('helper-before');

SELECT
  set_eq (
    $$SELECT private.account_ids_with_email ('  Dup-PLACE@Load.TEST ')$$,
    $$VALUES ('cccccccc-cccc-cccc-cccc-0000000060c1'::uuid), ('cccccccc-cccc-cccc-cccc-0000000060c2'::uuid)$$,
    'ACCOUNT-LOOKUP: private.account_ids_with_email matches an address case- and space-insensitively, every account holding it'
  );

SELECT
  pg_temp.mark ('helper-after');

SELECT
  is (
    pg_temp.scan_delta (
      'helper-before',
      'helper-after',
      'auth.users',
      'seq'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: private.account_ids_with_email makes no sequential scan of auth.users'
  );

SELECT
  is_empty (
    $$SELECT private.account_ids_with_email (NULL)$$,
    'ACCOUNT-LOOKUP: private.account_ids_with_email matches no account for a null address'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'private.account_ids_with_email(text)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'private.account_ids_with_email(text)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'service_role',
      'private.account_ids_with_email(text)',
      'EXECUTE'
    ),
    'ACCOUNT-LOOKUP: no API role can execute private.account_ids_with_email'
  );

-- =====================================================================
-- II. The side table, its index and its trigger exist; no index on auth.users is the project's
-- =====================================================================
SELECT
  has_table (
    'private',
    'identity_match_values',
    'ACCOUNT-LOOKUP: private.identity_match_values exists'
  );

SELECT
  has_index (
    'private',
    'identity_match_values',
    'idx_identity_match_values_match_value',
    'ACCOUNT-LOOKUP: private.identity_match_values is indexed on its match value'
  );

SELECT
  has_function (
    'private',
    'sync_identity_match_value',
    'ACCOUNT-LOOKUP: the trigger function private.sync_identity_match_value exists'
  );

SELECT
  has_trigger (
    'auth',
    'users',
    'sync_identity_match_value',
    'ACCOUNT-LOOKUP: auth.users carries the trigger sync_identity_match_value'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        pg_indexes
      WHERE
        schemaname = 'auth'
        AND tablename = 'users'
        AND indexname LIKE 'idx\_%'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: no index on auth.users is named in the project''s idx_ form'
  );

SELECT
  ok (
    pg_temp.scan_delta (
      'match-before',
      'match-after',
      'private.identity_match_values',
      'idx'
    ) >= 1,
    'ACCOUNT-LOOKUP: the match-value arm of identity_account_find scans private.identity_match_values by an index'
  );

-- =====================================================================
-- III. What the trigger keeps, who reaches the side table, and the negative control
-- =====================================================================
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000060d1',
    '00000000-0000-0000-0000-000000000000',
    'sync@load.test',
    '',
    'authenticated',
    'authenticated',
    '{}'::jsonb,
    '{"provider": "email", "identity_match_value": "sync-1"}'::jsonb,
    now(),
    now()
  );

SELECT
  is (
    (
      SELECT
        string_agg(m.match_value, ', ')
      FROM
        private.identity_match_values m
      WHERE
        m.user_id = 'cccccccc-cccc-cccc-cccc-0000000060d1'
    ),
    'sync-1',
    'ACCOUNT-LOOKUP: an account inserted with a match value gets one row holding it'
  );

UPDATE auth.users
SET
  raw_app_meta_data = raw_app_meta_data || '{"identity_match_value": "sync-2"}'::jsonb
WHERE
  id = 'cccccccc-cccc-cccc-cccc-0000000060d1';

SELECT
  is (
    (
      SELECT
        string_agg(m.match_value, ', ')
      FROM
        private.identity_match_values m
      WHERE
        m.user_id = 'cccccccc-cccc-cccc-cccc-0000000060d1'
    ),
    'sync-2',
    'ACCOUNT-LOOKUP: a new match value replaces the row''s value'
  );

UPDATE auth.users
SET
  raw_app_meta_data = raw_app_meta_data - 'identity_match_value'
WHERE
  id = 'cccccccc-cccc-cccc-cccc-0000000060d1';

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.identity_match_values m
      WHERE
        m.user_id = 'cccccccc-cccc-cccc-cccc-0000000060d1'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: removing the match value removes the row'
  );

UPDATE auth.users
SET
  raw_app_meta_data = '{"identity_match_value": "sync-3"}'::jsonb
WHERE
  id = 'cccccccc-cccc-cccc-cccc-0000000060d1';

SELECT
  lives_ok (
    $$UPDATE auth.users SET raw_app_meta_data = '[1,2]'::jsonb WHERE id = 'cccccccc-cccc-cccc-cccc-0000000060d1'$$,
    'ACCOUNT-LOOKUP: app metadata that is a JSON array is written without an error'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.identity_match_values m
      WHERE
        m.user_id = 'cccccccc-cccc-cccc-cccc-0000000060d1'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: app metadata that is a JSON array leaves no row'
  );

UPDATE auth.users
SET
  raw_app_meta_data = '{"identity_match_value": "sync-4"}'::jsonb
WHERE
  id = 'cccccccc-cccc-cccc-cccc-0000000060d1';

DELETE FROM auth.users
WHERE
  id = 'cccccccc-cccc-cccc-cccc-0000000060d1';

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.identity_match_values m
      WHERE
        m.user_id = 'cccccccc-cccc-cccc-cccc-0000000060d1'
    ),
    0::bigint,
    'ACCOUNT-LOOKUP: deleting the account deletes its row'
  );

SELECT
  is (
    (
      SELECT
        c.relrowsecurity::text || ' ' || (
          SELECT
            count(*)
          FROM
            (
              VALUES
                ('anon'),
                ('authenticated'),
                ('service_role')
            ) AS r (rolname)
          WHERE
            has_table_privilege(
              r.rolname,
              c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
            )
            OR has_any_column_privilege(
              r.rolname,
              c.oid,
              'SELECT, INSERT, UPDATE, REFERENCES'
            )
        )::text
      FROM
        pg_class c
      WHERE
        c.oid = 'private.identity_match_values'::regclass
    ),
    'true 0',
    'ACCOUNT-LOOKUP: private.identity_match_values has row-level security enabled and no privilege for anon, authenticated or service_role'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'private.sync_identity_match_value()',
      'EXECUTE'
    ),
    'ACCOUNT-LOOKUP: anon cannot execute private.sync_identity_match_value'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'authenticated',
      'private.sync_identity_match_value()',
      'EXECUTE'
    ),
    'ACCOUNT-LOOKUP: authenticated cannot execute private.sync_identity_match_value'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'service_role',
      'private.sync_identity_match_value()',
      'EXECUTE'
    ),
    'ACCOUNT-LOOKUP: service_role cannot execute private.sync_identity_match_value'
  );

-- Negative control: without the match-value index the match arm scans the side table sequentially, and the counters see it.
DROP INDEX private.idx_identity_match_values_match_value;

SELECT
  pg_temp.mark ('control-before');

SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.identity_account_find ('perf-4000', NULL) ->> 'id',
    '00000000-0000-4000-8000-000000004000',
    'ACCOUNT-LOOKUP: without the match-value index identity_account_find still answers the holder'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.mark ('control-after');

SELECT
  ok (
    pg_temp.scan_delta (
      'control-before',
      'control-after',
      'private.identity_match_values',
      'seq'
    ) >= 1,
    'ACCOUNT-LOOKUP: without the match-value index the match arm scans private.identity_match_values sequentially'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
