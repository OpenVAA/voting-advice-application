-- 75-name-request-clear-short-name.test.sql: an organization asks for its short name to be cleared
--
-- An organization's name request may carry `"short_name": null`, which asks for the short name to be cleared. `request_entity_name_change` stores it as a JSON null, and `approve-name` in `admin_nomination_actions` then clears `organizations.short_name`. A short name that is neither a localized string nor null is still refused 22023. Every assertion's description begins with `CLEAR: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 509-admin-nomination-review-rpcs.sql (request_entity_name_change, admin_nomination_actions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (6);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.organizations
SET
  short_name = '{"en": "OA"}'::jsonb
WHERE
  id = test_id ('org_a');

-- Signs in one of the fixture's users. Every grant is already in the table.
CREATE FUNCTION pg_temp.as_user (p_who text) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_test_user ('authenticated', test_user_id (p_who), '[]'::jsonb);
$fn$;

-- The pending name request of org_a, as the owner reads it.
CREATE FUNCTION pg_temp.pending () RETURNS public.contestant_requests LANGUAGE sql STABLE AS $fn$
  SELECT r.*
  FROM public.contestant_requests r
  WHERE r.organization_id = public.test_id ('org_a') AND r.kind = 'name' AND r.status = 'pending';
$fn$;

SELECT
  pg_temp.as_user ('organization_a');

SELECT
  throws_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'organization', %L, '{"name": {"en": "Org A"}, "short_name": "OA"}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('org_a')
    ),
    '22023',
    NULL,
    'CLEAR: a short name that is a plain string is refused 22023'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.request_entity_name_change (%L, 'organization', %L, '{"name": {"en": "Org A"}, "short_name": null}'::jsonb)$$,
      test_id ('project_a'),
      test_id ('org_a')
    ),
    'CLEAR: an organization''s editor asks for its short name to be cleared'
  );

SELECT
  reset_role ();

SELECT
  is (
    (pg_temp.pending ()).details,
    '{"name": {"en": "Org A"}, "short_name": null}'::jsonb,
    'CLEAR: the request stores the short name as a JSON null'
  );

-- Approves org_a's pending request as admin_a at the versions the owner reads, and answers the action's outcome.
CREATE FUNCTION pg_temp.approve () RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_action jsonb := jsonb_build_object(
    'action', 'approve-name',
    'request_id', (pg_temp.pending ()).id,
    'request_version', to_jsonb((pg_temp.pending ()).updated_at) #>> '{}',
    'entity_version', (SELECT to_jsonb(o.updated_at) #>> '{}' FROM public.organizations o WHERE o.id = public.test_id ('org_a')));
  v_answer jsonb;
BEGIN
  PERFORM pg_temp.as_user ('admin_a');
  EXECUTE format('SELECT public.admin_nomination_actions (%L, %L::jsonb)', public.test_id ('project_a'), jsonb_build_array(v_action))
    INTO v_answer;
  PERFORM reset_role ();
  RETURN v_answer -> 'results' -> 0 ->> 'outcome';
END;
$fn$;

SELECT
  is (
    pg_temp.approve (),
    'done',
    'CLEAR: an administrator approves the request'
  );

SELECT
  ok (
    (
      SELECT
        o.short_name IS NULL
      FROM
        public.organizations o
      WHERE
        o.id = test_id ('org_a')
    ),
    'CLEAR: the approval clears the organization''s short name'
  );

SELECT
  is (
    (
      SELECT
        o.name
      FROM
        public.organizations o
      WHERE
        o.id = test_id ('org_a')
    ),
    '{"en": "Org A"}'::jsonb,
    'CLEAR: the approval writes the requested name'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
