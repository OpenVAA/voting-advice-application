-- 99zf-contestant-second-factor.test.sql: a project chooses whether its contestants give a second factor at sign-in
--
-- The app setting `access.contestantSecondFactor` is `off`, `optional` or `required`, and the deployment's `contestant_second_factor` is the least any project may ask. A session that owes the factor has none of its entity grants counted in that project: user_can denies, private.caller_entity_ids names no entity, and a write of the contestant's own row changes nothing. The same account's entity grant in a project that asks nothing still counts.
--
-- Depends on: 00-helpers.test.sql (set_test_user, test_set_aal, reset_role, create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (33);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- One account that is a candidate of project A and edits an organization of project B. The token is built from the stored grants, so set_test_user is handed no fixture array to compare.
INSERT INTO
  public.grants (user_id, scope, role, target_type, target_id)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'editor',
    'organization',
    test_id ('org_b')
  );

CREATE FUNCTION pg_temp.ask_of_project_a (p_value jsonb) RETURNS void LANGUAGE sql AS $$
  UPDATE public.app_settings
  SET settings = CASE
    WHEN p_value IS NULL THEN settings - 'access'
    ELSE jsonb_set(settings - 'access', '{access}', jsonb_build_object('contestantSecondFactor', p_value))
  END
  WHERE project_id = test_id('project_a');
$$;

CREATE FUNCTION pg_temp.edits_own (p_entity text) RETURNS boolean LANGUAGE sql AS $$
  SELECT public.user_can(
    'entity',
    test_id(p_entity),
    'entity.edit_answers',
    CASE p_entity WHEN 'org_b' THEN 'organization' ELSE 'candidate' END::public.entity_type
  );
$$;

CREATE FUNCTION pg_temp.as_candidate (p_aal text) RETURNS void LANGUAGE sql AS $$
  SELECT set_test_user('authenticated', test_user_id('candidate_a'));
  SELECT test_set_aal(p_aal);
$$;

-- Nothing asked
SELECT
  is (
    private.contestant_second_factor (test_id ('project_a')),
    'off',
    'a project with no setting under a deployment that asks nothing asks nothing'
  );

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    pg_temp.edits_own ('candidate_a'),
    'with nothing asked, a contestant with one factor edits their own entity'
  );

SELECT
  is (
    get_caller_second_factor (test_id ('project_a')) -> 'contestant',
    '{"mode": "off", "owed": false}'::jsonb,
    'with nothing asked, the contestant owes nothing'
  );

SELECT
  ok (
    NOT get_caller_second_factor () ? 'contestant',
    'asked without a project, the answer names no contestant rule'
  );

-- Required by the project
SELECT
  reset_role ();

SELECT
  pg_temp.ask_of_project_a ('"required"');

SELECT
  is (
    private.contestant_second_factor (test_id ('project_a')),
    'required',
    'the project''s own setting is what it asks'
  );

SELECT
  is (
    private.contestant_second_factor (test_id ('project_b')),
    'off',
    'another project asks nothing'
  );

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    NOT pg_temp.edits_own ('candidate_a'),
    'under required, a contestant with one factor does not edit their own entity'
  );

SELECT
  ok (
    NOT user_can (
      'entity',
      test_id ('candidate_a'),
      'entity.read_answers',
      'candidate'
    ),
    'under required, a contestant with one factor does not read their own entity''s answers'
  );

SELECT
  ok (
    NOT user_can (
      'project',
      test_id ('project_a'),
      'project.read_structure'
    ),
    'under required, a contestant with one factor does not read the project''s structure'
  );

SELECT
  ok (
    pg_temp.edits_own ('org_b'),
    'the same account still edits its entity in a project that asks nothing'
  );

SELECT
  is_empty (
    $$SELECT private.caller_entity_ids(test_id('project_a'), 'candidate')$$,
    'under required, a contestant with one factor is told of no entity of theirs'
  );

SELECT
  is_empty (
    $$UPDATE public.candidates SET subtype = 'changed' WHERE id = test_id('candidate_a') RETURNING id$$,
    'under required, a contestant with one factor changes nothing of their own row'
  );

SELECT
  is (
    get_caller_second_factor (test_id ('project_a')) -> 'contestant',
    '{"mode": "required", "owed": true}'::jsonb,
    'under required, a contestant with one factor owes the second'
  );

SELECT
  pg_temp.as_candidate ('aal2');

SELECT
  ok (
    pg_temp.edits_own ('candidate_a'),
    'under required, a contestant who gave the second factor edits their own entity'
  );

SELECT
  results_eq (
    $$SELECT private.caller_entity_ids(test_id('project_a'), 'candidate')$$,
    $$SELECT test_id('candidate_a')$$,
    'under required, a contestant who gave the second factor is told of their entity'
  );

SELECT
  is (
    get_caller_second_factor (test_id ('project_a')) -> 'contestant',
    '{"mode": "required", "owed": false}'::jsonb,
    'under required, a contestant who gave the second factor owes nothing'
  );

-- Optional
SELECT
  reset_role ();

SELECT
  pg_temp.ask_of_project_a ('"optional"');

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    pg_temp.edits_own ('candidate_a'),
    'under optional, a contestant without a factor edits their own entity with one'
  );

SELECT
  reset_role ();

INSERT INTO
  auth.mfa_factors (
    id,
    user_id,
    friendly_name,
    factor_type,
    status,
    created_at,
    updated_at,
    secret
  )
VALUES
  (
    gen_random_uuid(),
    test_user_id ('candidate_a'),
    'unverified',
    'totp',
    'unverified',
    now(),
    now(),
    'secret'
  );

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    pg_temp.edits_own ('candidate_a'),
    'under optional, a factor that is not verified is not asked'
  );

SELECT
  reset_role ();

UPDATE auth.mfa_factors
SET
  status = 'verified'
WHERE
  user_id = test_user_id ('candidate_a');

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    NOT pg_temp.edits_own ('candidate_a'),
    'under optional, a contestant with a verified factor must give it'
  );

SELECT
  ok (
    pg_temp.edits_own ('org_b'),
    'a verified factor is not asked in a project that asks nothing'
  );

SELECT
  pg_temp.as_candidate ('aal2');

SELECT
  ok (
    pg_temp.edits_own ('candidate_a'),
    'under optional, a contestant who gave their factor edits their own entity'
  );

-- The deployment's floor
SELECT
  reset_role ();

SELECT
  pg_temp.ask_of_project_a ('"off"');

UPDATE private.deployment_settings
SET
  contestant_second_factor = 'optional';

SELECT
  is (
    private.contestant_second_factor (test_id ('project_a')),
    'optional',
    'a project that asks less than the deployment is held to the deployment''s value'
  );

SELECT
  is (
    private.contestant_second_factor (test_id ('project_b')),
    'optional',
    'a project with no setting is held to the deployment''s value'
  );

SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  ok (
    NOT pg_temp.edits_own ('org_b'),
    'under the deployment''s optional, a verified factor is asked in every project'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.ask_of_project_a ('"required"');

SELECT
  is (
    private.contestant_second_factor (test_id ('project_a')),
    'required',
    'a project may ask more than the deployment'
  );

SELECT
  throws_ok (
    $$SELECT pg_temp.ask_of_project_a('"sometimes"')$$,
    '23514',
    NULL,
    'a project''s setting is one of the three words'
  );

SELECT
  is (
    private.contestant_second_factor (NULL),
    'optional',
    'no project reads as the deployment''s value'
  );

SELECT
  throws_ok (
    $$UPDATE private.deployment_settings SET contestant_second_factor = 'none'$$,
    '23514',
    NULL,
    'the deployment''s value is one of the three words'
  );

-- Callers the rule does not bind
UPDATE private.deployment_settings
SET
  contestant_second_factor = 'required';

SELECT
  set_test_user ('anon');

SELECT
  ok (
    NOT private.contestant_second_factor_owed (test_id ('project_a')),
    'a visitor who is not signed in owes nothing'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  ok (
    user_can (
      'entity',
      test_id ('candidate_a'),
      'entity.edit_answers',
      'candidate'
    ),
    'a project admin who gave a second factor edits the entity under any contestant rule'
  );

-- The predicate that takes any account's id
SELECT
  reset_role ();

SELECT
  is_empty (
    $$SELECT r FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE has_function_privilege(r, 'private.user_has_second_factor(uuid)', 'EXECUTE')$$,
    'no API role asks whether an account has a second factor'
  );

-- The deletion of the account
SELECT
  pg_temp.as_candidate ('aal1');

SELECT
  throws_ok (
    $$SELECT public.delete_own_account()$$,
    '42501',
    'delete_own_account: the session owes a second factor',
    'under required, a contestant with one factor does not delete their account'
  );

SELECT
  pg_temp.as_candidate ('aal2');

SELECT
  lives_ok (
    $$SELECT public.delete_own_account()$$,
    'a contestant who gave the second factor deletes their account'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
