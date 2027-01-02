-- 99n-anon-executable-functions.test.sql: the functions an anonymous caller may run are a fixed list
--
-- Supabase's default privileges grant EXECUTE on every new public function to anon, so a function is open to everyone unless its file revokes it. This test fails when a function joins or leaves the list, which makes opening one a decision. Trigger functions are left out, because the API does not serve them, and so are the helpers of 00-helpers.test.sql, which exist only while the tests run.
--
-- Depends on:
-- - every schema file that creates a public function
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (2);

SELECT
  set_eq (
    $$
      SELECT DISTINCT p.proname::text
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.prokind = 'f'
        AND p.prorettype <> 'trigger'::regtype
        AND p.proname NOT LIKE 'test\_%'
        AND p.proname NOT IN ('create_test_data', 'reset_role', 'set_test_grants', 'set_test_retired_claim', 'set_test_user')
        AND has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
    $$,
    ARRAY[
      'effective_contestant_editing',
      'effective_selection_bounds',
      'file_support_ticket',
      'get_localized',
      'get_nominations',
      'get_public_app_settings',
      'get_questions',
      'grant_role_permissions',
      'is_image',
      'is_localized_string',
      'is_valid_choice_id',
      'jsonb_recursive_merge',
      'nomination_requests_parent',
      'nomination_shape_rule',
      'open_preview_link',
      'preview_link_project',
      'project_admin_contact',
      'project_allowed_features',
      'project_default_locale',
      'project_for_host',
      'project_locale_settings',
      'project_open_for_voters',
      'project_open_without_preview',
      'storage_path_can',
      'storage_path_is_public',
      'user_can',
      'user_has_account_grant',
      'validate_answer_value',
      'validate_image'
    ],
    'census: anon may run exactly the listed public functions. Revoke EXECUTE from PUBLIC and anon in the schema file and the migration of a new function, or add it here only when the Voter App, a policy or a constraint calls it'
  );

SELECT
  ok (
    has_function_privilege(
      'authenticated',
      'public.bulk_import(jsonb)',
      'EXECUTE'
    )
    AND has_function_privilege(
      'authenticated',
      'public._bulk_upsert_record(text, jsonb, uuid)',
      'EXECUTE'
    ),
    'a signed-in caller keeps bulk_import and the helper it calls'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
