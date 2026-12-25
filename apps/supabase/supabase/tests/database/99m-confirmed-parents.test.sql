-- 99m-confirmed-parents.test.sql: a nomination is confirmed only under a confirmed parent
--
-- `enforce_nomination_confirmation` refuses a confirmation under a parent nomination that is not confirmed, or whose entity is not; `unconfirm_nominations_under` takes the confirmation of the nominations below one that loses its own. Every assertion's description begins with `CONFIRMED PARENTS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, test_sqlstate_as, reset_role)
-- - 011-validation-functions.sql, 104-nominations.sql, 301-auth-functions.sql, 503-entity-rpcs.sql, 509-admin-nomination-review-rpcs.sql, 516-admin-nomination-rpcs.sql, 522-official-list-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (30);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.app_settings
SET
  settings = '{"access": {"contestantEditing": "open"}}'
WHERE
  project_id = test_id ('project_a');

-- The fixture's line: alliance_a > org_a > faction_a > candidate_a2, with candidate_a under org_a itself.
UPDATE public.nominations
SET
  parent_nomination_id = test_id ('nomination_alliance_a')
WHERE
  id = test_id ('nomination_org_a');

INSERT INTO
  public.nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    parent_nomination_id,
    confirmed
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000001',
    test_id ('project_a'),
    test_id ('candidate_a2'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    test_id ('nomination_faction_a'),
    true
  );

CREATE FUNCTION pg_temp.id (p_name text) RETURNS uuid LANGUAGE sql AS $fn$
  SELECT CASE p_name WHEN 'nomination_cand_a2' THEN 'ffffffff-0000-0000-0000-000000000001'::uuid ELSE test_id(p_name) END;
$fn$;

-- Which of the line's nominations are confirmed, from the top.
CREATE FUNCTION pg_temp.line () RETURNS text LANGUAGE sql AS $fn$
  SELECT string_agg(CASE WHEN n.confirmed THEN x.letter ELSE '-' END, '' ORDER BY x.position)
  FROM (VALUES ('A', 'nomination_alliance_a', 1), ('O', 'nomination_org_a', 2), ('F', 'nomination_faction_a', 3),
    ('c', 'nomination_cand_a', 4), ('d', 'nomination_cand_a2', 5)) AS x(letter, name, position)
  JOIN public.nominations n ON n.id = pg_temp.id(x.name);
$fn$;

CREATE FUNCTION pg_temp.confirm_line () RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  UPDATE public.alliances SET confirmed = true WHERE id = test_id('alliance_a');
  UPDATE public.organizations SET confirmed = true WHERE id = test_id('org_a');
  UPDATE public.factions SET confirmed = true WHERE id = test_id('faction_a');
  FOR i IN 1..5 LOOP
    UPDATE public.nominations SET confirmed = true
    WHERE id = pg_temp.id((ARRAY['nomination_alliance_a', 'nomination_org_a', 'nomination_faction_a', 'nomination_cand_a', 'nomination_cand_a2'])[i]);
  END LOOP;
END;
$fn$;

CREATE FUNCTION pg_temp.set_confirmed (p_name text, p_confirmed boolean) RETURNS text LANGUAGE sql AS $fn$
  SELECT format('UPDATE public.nominations SET confirmed = %L WHERE id = %L', p_confirmed, pg_temp.id(p_name));
$fn$;

CREATE FUNCTION pg_temp.act (p_action jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_version timestamptz := (SELECT n.updated_at FROM public.nominations n WHERE n.id = (p_action ->> 'id')::uuid);
  v_answer jsonb;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  v_answer := public.admin_nomination_actions(test_id('project_a'), jsonb_build_array(p_action || jsonb_build_object('version', v_version)));
  PERFORM reset_role();
  RETURN v_answer -> 'results' -> 0 -> 'outcome';
END;
$fn$;

CREATE FUNCTION pg_temp.unconfirms (p_name text) RETURNS bigint LANGUAGE sql AS $fn$
  SELECT count(*) FROM public.admin_audit_log l WHERE l.action = 'nomination.unconfirm' AND l.fields = ARRAY[pg_temp.id(p_name)::text];
$fn$;

--------------------------------------------------------------------------------
-- Losing a confirmation
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.line (),
    'AOFcd',
    'CONFIRMED PARENTS: a whole line can be confirmed, from the top'
  );

SELECT
  is (
    private.nominations_confirmed_under (test_id ('nomination_alliance_a')),
    4,
    'CONFIRMED PARENTS: the nominations that would lose their confirmation are counted at every depth'
  );

SELECT
  is (
    private.nominations_confirmed_under (test_id ('nomination_cand_a')),
    0,
    'CONFIRMED PARENTS: a candidate''s nomination has none'
  );

SELECT
  is (
    pg_temp.act (
      jsonb_build_object(
        'action',
        'unconfirm',
        'id',
        test_id ('nomination_org_a')
      )
    ),
    '"done"'::jsonb,
    'CONFIRMED PARENTS: an admin unconfirms a party''s nomination'
  );

SELECT
  is (
    pg_temp.line (),
    'A----',
    'CONFIRMED PARENTS: which unconfirms the nominations under it at every depth, and none above'
  );

SELECT
  is (
    ARRAY[
      pg_temp.unconfirms ('nomination_org_a'),
      pg_temp.unconfirms ('nomination_faction_a'),
      pg_temp.unconfirms ('nomination_cand_a'),
      pg_temp.unconfirms ('nomination_cand_a2')
    ],
    ARRAY[1, 1, 1, 1]::bigint[],
    'CONFIRMED PARENTS: each lost confirmation is recorded once'
  );

SELECT
  pg_temp.confirm_line ();

UPDATE public.organizations
SET
  confirmed = false
WHERE
  id = test_id ('org_a');

SELECT
  is (
    pg_temp.line (),
    'AO---',
    'CONFIRMED PARENTS: a party that is unconfirmed itself unconfirms the nominations under its own, which keeps its confirmation'
  );

SELECT
  pg_temp.confirm_line ();

UPDATE public.factions
SET
  confirmed = false
WHERE
  id = test_id ('faction_a');

SELECT
  is (
    pg_temp.line (),
    'AOFc-',
    'CONFIRMED PARENTS: so does a faction'
  );

SELECT
  pg_temp.confirm_line ();

UPDATE public.alliances
SET
  confirmed = false
WHERE
  id = test_id ('alliance_a');

SELECT
  is (
    pg_temp.line (),
    'A----',
    'CONFIRMED PARENTS: and an alliance'
  );

SELECT
  pg_temp.confirm_line ();

UPDATE public.organizations
SET
  name = '{"en": "Renamed"}'
WHERE
  id = test_id ('org_a');

SELECT
  is (
    pg_temp.line (),
    'AOFcd',
    'CONFIRMED PARENTS: another change of a party leaves the confirmations'
  );

--------------------------------------------------------------------------------
-- The party's own editor
--------------------------------------------------------------------------------
SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      format(
        'UPDATE public.nominations SET election_symbol = %L WHERE id = %L',
        '9',
        test_id ('nomination_org_a')
      )
    ),
    'OV019',
    'CONFIRMED PARENTS: a party''s editor does not edit its confirmed nomination while others are confirmed under it'
  );

SELECT
  is (
    pg_temp.line (),
    'AOFcd',
    'CONFIRMED PARENTS: and every confirmation stays'
  );

UPDATE public.nominations
SET
  confirmed = false
WHERE
  id IN (
    test_id ('nomination_faction_a'),
    test_id ('nomination_cand_a')
  );

SELECT
  is (
    test_sqlstate_as (
      'organization_a',
      format(
        'UPDATE public.nominations SET election_symbol = %L WHERE id = %L',
        '9',
        test_id ('nomination_org_a')
      )
    ),
    '00000',
    'CONFIRMED PARENTS: with none confirmed under it the editor edits it'
  );

SELECT
  is (
    pg_temp.line (),
    'A----',
    'CONFIRMED PARENTS: which unconfirms it, as any edit does'
  );

--------------------------------------------------------------------------------
-- Confirming
--------------------------------------------------------------------------------
SELECT
  throws_ok (
    pg_temp.set_confirmed ('nomination_cand_a', true),
    'OV018',
    NULL,
    'CONFIRMED PARENTS: the database''s owner cannot confirm under an unconfirmed parent either'
  );

SELECT
  is (
    pg_temp.act (
      jsonb_build_object(
        'action',
        'confirm',
        'id',
        test_id ('nomination_cand_a')
      )
    ),
    '"parent-unconfirmed"'::jsonb,
    'CONFIRMED PARENTS: an admin is told the parent is not confirmed'
  );

UPDATE public.organizations
SET
  confirmed = false
WHERE
  id = test_id ('org_a');

SELECT
  lives_ok (
    pg_temp.set_confirmed ('nomination_org_a', true),
    'CONFIRMED PARENTS: a nomination can be confirmed before its own entity'
  );

SELECT
  throws_ok (
    pg_temp.set_confirmed ('nomination_cand_a', true),
    'OV018',
    NULL,
    'CONFIRMED PARENTS: a confirmed parent nomination is not enough when its party is not confirmed'
  );

SELECT
  is (
    pg_temp.act (
      jsonb_build_object(
        'action',
        'confirm',
        'id',
        pg_temp.id ('nomination_cand_a2'),
        'with_parents',
        true
      )
    ),
    '"done"'::jsonb,
    'CONFIRMED PARENTS: an admin confirms a nomination with its parents'
  );

SELECT
  is (
    pg_temp.line (),
    'AOF-d',
    'CONFIRMED PARENTS: which confirms those above it and no other'
  );

SELECT
  ok (
    (
      SELECT
        o.confirmed
      FROM
        public.organizations o
      WHERE
        o.id = test_id ('org_a')
    ),
    'CONFIRMED PARENTS: and the party'
  );

--------------------------------------------------------------------------------
-- A parent that waits for one of its own
--------------------------------------------------------------------------------
UPDATE public.nominations
SET
  confirmed = false,
  parent_nomination_id = NULL,
  custom_data = '{"requestedParentOrganization": "New Alliance"}'
WHERE
  id = test_id ('nomination_org_a');

SELECT
  is (
    pg_temp.act (
      jsonb_build_object(
        'action',
        'confirm',
        'id',
        pg_temp.id ('nomination_cand_a2'),
        'with_parents',
        true
      )
    ),
    '"parent-unconfirmed"'::jsonb,
    'CONFIRMED PARENTS: one is not confirmed with a parent that waits for a parent of its own'
  );

SELECT
  is (
    pg_temp.line (),
    'A----',
    'CONFIRMED PARENTS: and nothing on the way is'
  );

UPDATE public.nominations
SET
  custom_data = NULL,
  parent_nomination_id = test_id ('nomination_alliance_a')
WHERE
  id = test_id ('nomination_org_a');

--------------------------------------------------------------------------------
-- Moving and adding
--------------------------------------------------------------------------------
SELECT
  pg_temp.confirm_line ();

INSERT INTO
  public.organizations (id, project_id, name, confirmed)
VALUES
  (
    'ffffffff-0000-0000-0000-000000000002',
    test_id ('project_a'),
    '{"en": "Second Party"}',
    true
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    organization_id,
    election_id,
    constituency_id,
    election_round,
    confirmed
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000003',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000002',
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    false
  );

UPDATE public.nominations
SET
  parent_nomination_id = 'ffffffff-0000-0000-0000-000000000003'
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  is (
    pg_temp.line (),
    'AOF-d',
    'CONFIRMED PARENTS: a nomination moved under an unconfirmed one loses its confirmation'
  );

UPDATE public.nominations
SET
  parent_nomination_id = NULL
WHERE
  id = test_id ('nomination_cand_a');

SELECT
  lives_ok (
    pg_temp.set_confirmed ('nomination_cand_a', true),
    'CONFIRMED PARENTS: one that stands on its own is confirmed alone'
  );

SELECT
  throws_ok (
    format(
      'INSERT INTO public.nominations (project_id, candidate_id, election_id, constituency_id, election_round, parent_nomination_id, confirmed) VALUES (%L, %L, %L, %L, 1, %L, true)',
      test_id ('project_a'),
      test_id ('candidate_a2'),
      test_id ('election_a'),
      test_id ('constituency_a'),
      'ffffffff-0000-0000-0000-000000000003'
    ),
    'OV018',
    NULL,
    'CONFIRMED PARENTS: none is added confirmed under an unconfirmed parent'
  );

--------------------------------------------------------------------------------
-- What the entity and the queue are told
--------------------------------------------------------------------------------
SELECT
  is (
    (
      SELECT
        (e.value ->> 'confirmed_under')::integer
      FROM
        jsonb_array_elements(
          private.entity_nominations (
            test_id ('project_a'),
            'organization',
            test_id ('org_a')
          )
        ) AS e (value)
      WHERE
        (e.value ->> 'id')::uuid = test_id ('nomination_org_a')
    ),
    2,
    'CONFIRMED PARENTS: a party is told how many are confirmed under its nomination'
  );

UPDATE public.nominations
SET
  confirmed = false
WHERE
  id = test_id ('nomination_org_a');

SELECT
  is (
    pg_temp.line (),
    'A--c-',
    'CONFIRMED PARENTS: one that stands on its own keeps its confirmation'
  );

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'private.nomination_ready(uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'private.nomination_ready(uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'private.nominations_confirmed_under(uuid)',
      'EXECUTE'
    ),
    'CONFIRMED PARENTS: an anonymous caller asks nothing about a parent'
  );

SELECT
  ok (
    private.nomination_ready (NULL) IS NULL
    AND private.nomination_ready ('00000000-0000-0000-0000-00000000dead') IS NULL
    AND private.nomination_ready (test_id ('nomination_alliance_a'))
    AND NOT private.nomination_ready (test_id ('nomination_org_a')),
    'CONFIRMED PARENTS: a parent is ready when it and its entity are confirmed, and none is no parent'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
