-- 07-rpc-security.test.sql: RPC function security tests
--
-- Verifies security properties of bulk_import, bulk_delete, and resolve_email_variables:
-- - bulk_import/bulk_delete are SECURITY INVOKER (RLS applies to caller)
-- - Candidate cannot insert/delete project data (RLS blocks)
-- - resolve_email_variables is SECURITY DEFINER (can read auth.users)
-- - resolve_email_variables is executable by service_role only (anon and authenticated refused)
-- - account_access_mail_settings is executable by service_role only (anon and authenticated refused); it runs with its caller's rights, so it is outside the SECURITY DEFINER censuses
-- - project_primary_host is executable by service_role only (anon and authenticated refused); it runs with its caller's rights, so it is outside the SECURITY DEFINER censuses
-- - resolve_email_variables resolves entity variables only for the project it was asked for, also for a user who edits entities of two projects, and refuses the call outright when the project is omitted
-- - the SECURITY DEFINER functions in `public` that anon and authenticated can execute are pinned by census, and so are those the service role alone can execute
-- - the auth service's hooks are pinned by census, and the mail hook is executable by supabase_auth_admin and by no API role
-- - get_nominations partitions its result by the required p_project_id rather than merely filtering it, including when two projects share an external_id, and refuses the call outright when the project is omitted
-- - get_questions does the same on both halves of its jsonb payload, categories and questions alike
--
-- The bulk_import and bulk_delete sections assert the SECURITY INVOKER model by running the underlying operations those functions issue, not by calling the functions.
--
-- Depends on: 00-helpers.test.sql (set_test_user, create_test_data, test_id, etc.), 501-bulk-operations.sql (bulk_import, bulk_delete) and 502-email-helpers.sql (resolve_email_variables).
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (62);

-- Create test fixture data
SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: bulk_import is SECURITY INVOKER
-- =====================================================================
SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'bulk_import'
    ),
    'bulk_import is SECURITY INVOKER (not DEFINER)'
  );

-- =====================================================================
-- Section 2: bulk_delete is SECURITY INVOKER
-- =====================================================================
SELECT
  ok (
    NOT (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'bulk_delete'
    ),
    'bulk_delete is SECURITY INVOKER (not DEFINER)'
  );

-- =====================================================================
-- Section 3: Candidate cannot INSERT elections (SECURITY INVOKER means RLS applies)
--
-- This tests the core security model: even though bulk_import calls INSERT, the authenticated candidate's RLS policies block the operation.
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO elections (id, project_id, name, external_id) VALUES (gen_random_uuid(), '%s', '{"en": "Hacked"}'::jsonb, 'hack-1')$$,
      test_id ('project_a')
    ),
    NULL,
    NULL,
    'Candidate cannot INSERT elections directly (RLS blocks -- SECURITY INVOKER basis)'
  );

-- =====================================================================
-- Section 4: Candidate cannot DELETE elections (SECURITY INVOKER basis)
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

-- The DELETE silently affects 0 rows due to RLS (no matching rows visible)
SELECT
  lives_ok (
    format(
      $$DELETE FROM elections WHERE project_id = '%s'$$,
      test_id ('project_a')
    ),
    'Candidate DELETE on elections does not raise error (RLS filters to 0 rows)'
  );

-- Verify elections still exist (RLS prevented deletion)
SELECT
  reset_role ();

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        elections
      WHERE
        project_id = test_id ('project_a')
    )::integer >= 1,
    'Election still exists after candidate delete attempt (SECURITY INVOKER protects)'
  );

-- =====================================================================
-- Section 5: Admin can DELETE app_settings in own project (app_settings has no storage cleanup trigger, suitable for admin DELETE test)
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

-- Delete the existing app_settings record created by create_test_data()
SELECT
  lives_ok (
    format(
      $$DELETE FROM app_settings WHERE id = '%s'$$,
      test_id ('app_settings_a')
    ),
    'admin_a can DELETE app_settings in own project (admin RLS allows)'
  );

-- Verify it was actually deleted
SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        app_settings
      WHERE
        id = test_id ('app_settings_a')
    )::integer,
    0,
    'app_settings record was actually deleted by admin'
  );

-- =====================================================================
-- Section 6: resolve_email_variables is SECURITY DEFINER
-- =====================================================================
SELECT
  ok (
    (
      SELECT
        prosecdef
      FROM
        pg_proc
      WHERE
        proname = 'resolve_email_variables'
    ),
    'resolve_email_variables is SECURITY DEFINER (can read auth.users)'
  );

-- =====================================================================
-- Section 7: resolve_email_variables is callable by service_role and by nothing else
--
-- The function reads auth.users under owner rights and has no authority check of its own, so EXECUTE for anon or authenticated would let either read any user's email address. Its only caller is the send-email Edge Function's service-role client, so the denials are asserted against a project admin, the caller most plausibly entitled, and against anon, and the positive assertion runs as service_role, the role that must keep working.
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    $$SELECT count(*) FROM resolve_email_variables('00000000-0000-0000-0000-000000000001'::uuid, ARRAY['00000000-0000-0000-0000-000000000010'::uuid])$$,
    '42501',
    NULL,
    'resolve_email_variables is NOT executable by an authenticated caller, even a project admin'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT count(*) FROM resolve_email_variables('00000000-0000-0000-0000-000000000001'::uuid, ARRAY['00000000-0000-0000-0000-000000000010'::uuid])$$,
    '42501',
    NULL,
    'resolve_email_variables is NOT executable by anon'
  );

SELECT
  reset_role ();

SELECT
  set_config('role', 'service_role', true);

SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')]
        )
    )::integer = 1,
    'resolve_email_variables returns data for candidate_a user (SECURITY DEFINER reads auth.users)'
  );

-- account_access_mail_settings answers a project's mail customisation to the account-access Edge Function's service-role client and to no API role. Each privilege is read through to_regprocedure, so a missing function fails the assertion rather than raising.
SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'anon',
        to_regprocedure('public.account_access_mail_settings(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'account_access_mail_settings is NOT executable by anon'
  );

SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'authenticated',
        to_regprocedure('public.account_access_mail_settings(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'account_access_mail_settings is NOT executable by authenticated'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'service_role',
        to_regprocedure('public.account_access_mail_settings(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'account_access_mail_settings is executable by service_role'
  );

-- project_primary_host answers a project's verified primary host to the Edge Functions' service-role clients and to no API role, read the same way.
SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'anon',
        to_regprocedure('public.project_primary_host(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'project_primary_host is NOT executable by anon'
  );

SELECT
  ok (
    COALESCE(
      NOT has_function_privilege(
        'authenticated',
        to_regprocedure('public.project_primary_host(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'project_primary_host is NOT executable by authenticated'
  );

SELECT
  ok (
    COALESCE(
      has_function_privilege(
        'service_role',
        to_regprocedure('public.project_primary_host(uuid)'),
        'EXECUTE'
      ),
      false
    ),
    'project_primary_host is executable by service_role'
  );

-- =====================================================================
-- Section 8: resolve_email_variables cannot cross a project boundary
--
-- This function is SECURITY DEFINER and reads three project-scoped tables (candidates, organizations, nominations) for a caller-supplied list of user ids, so its own predicates are the only scoping there is: row-level security does not run for it and the only caller reaches it through a service-role client that bypasses RLS anyway.
-- Positive control first, in section 9's shape, and for the same reason: an empty variables object for the other project would hold identically with and without a project predicate, so the assertion that the SAME user resolves its candidate name for its OWN project is what makes the zero below a measurement rather than an artefact of a fixture that resolves nothing at all.
-- The recipient set is project-bounded as well: a user is returned only when they hold a grant resolving to the requested project, so a cross-project call returns no row rather than a recipient with an empty variables object.
-- =====================================================================
SELECT
  ok (
    (
      SELECT
        r.variables ? 'candidate.first_name'
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
    ),
    'resolve_email_variables asked for project A resolves the candidate variables of project A''s own candidate (control for the project B zero below)'
  );

-- candidate_a holds no grant that resolves to project B, so asked for project B the function returns no row for them, and send-email's dry run cannot read their email address across tenants.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        resolve_email_variables (
          test_id ('project_b'),
          ARRAY[test_user_id ('candidate_a')]
        )
    )::integer,
    0,
    'resolve_email_variables asked for project B returns NO row for a user whose only grant is in project A'
  );

-- The same bound for an admin of the OTHER tenant: admin_b administers project B and is not a recipient of project A.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[
            test_user_id ('admin_b'),
            test_user_id ('candidate_a')
          ]
        )
    )::integer,
    1,
    'resolve_email_variables asked for project A returns project A''s candidate and NOT project B''s admin'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        resolve_email_variables (
          test_id ('project_b'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
      WHERE
        r.variables ? 'candidate.first_name'
        OR r.variables ? 'organization.name'
        OR r.variables ? 'nomination.constituency.name'
        OR r.variables ? 'nomination.election.name'
    )::integer,
    0,
    'resolve_email_variables asked for project B resolves no entity variable for a user whose candidate row belongs to project A'
  );

-- One user may edit entities of several projects. candidate_a is given an editor grant on a candidate of project B, then one on project B's organization in its place, so its candidate grant of project A must be passed over in project B whichever kind stands beside it. The rows are written as the owner and taken away again, and the section's role is put back.
SELECT
  reset_role ();

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    '07070707-0707-0707-0707-0000000000b1'::uuid,
    test_id ('project_b'),
    'Alicia',
    'InB'
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'candidate',
    '07070707-0707-0707-0707-0000000000b1'::uuid,
    'editor'
  );

SELECT
  is (
    (
      SELECT
        r.variables ->> 'candidate.first_name'
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
    ),
    'Alice',
    'resolve_email_variables answers project A''s candidate for a user who edits a candidate in each of two projects'
  );

SELECT
  is (
    (
      SELECT
        r.variables ->> 'candidate.first_name'
      FROM
        resolve_email_variables (
          test_id ('project_b'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
    ),
    'Alicia',
    'resolve_email_variables answers project B''s candidate for a user who edits a candidate in each of two projects'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('candidate_a')
  AND target_id = '07070707-0707-0707-0707-0000000000b1'::uuid;

DELETE FROM public.candidates
WHERE
  id = '07070707-0707-0707-0707-0000000000b1'::uuid;

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('candidate_a'),
    'entity',
    'organization',
    test_id ('org_b'),
    'editor'
  );

SELECT
  is (
    (
      SELECT
        r.variables
      FROM
        resolve_email_variables (
          test_id ('project_b'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
    ),
    '{"organization.name": {"en": "Org B"}}'::jsonb,
    'resolve_email_variables answers project B''s organization, and nothing of project A''s candidate, for a user who edits one of each'
  );

SELECT
  is (
    (
      SELECT
        r.variables ->> 'candidate.first_name'
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')]
        ) r
    ),
    'Alice',
    'resolve_email_variables answers project A''s candidate for a user who also edits an organization of project B'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('candidate_a')
  AND target_id = test_id ('org_b');

SELECT
  set_config('role', 'service_role', true);

-- The parameter is genuinely required, not defaulted: with the user-id array alone there is no such function to call.
SELECT
  throws_ok (
    $$SELECT count(*) FROM resolve_email_variables(ARRAY['cccccccc-cccc-cccc-cccc-000000000003'::uuid])$$,
    '42883',
    NULL,
    'resolve_email_variables with the user ids alone raises undefined_function, so p_project_id carries no DEFAULT'
  );

-- =====================================================================
-- Section 8b: the organization and no-entity-grant branches of the entity-context lookup
--
-- Sections 7 and 8 exercise only a candidate-scoped identity, so the organization arm and the arm for an identity with no entity-scope grant are asserted here.
--
-- The organization assertion discriminates on its population: narrowing the entity-kind filter from ('candidate','organization') to ('candidate') fails it. A reversed candidate-before-organization preference order would not, because no identity in the fixture holds both a candidate-kind and an organization-kind entity grant.
-- =====================================================================
SELECT
  ok (
    (
      SELECT
        r.variables ? 'organization.name'
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('organization_a')]
        ) r
    ),
    'resolve_email_variables resolves organization.name for an organization-scoped grantee asked for its own project'
  );

-- An identity holding admin authority and no ENTITY-scope grant at all: the recipient row is still returned, with an empty variables object, rather than raising or being dropped from the result set.
SELECT
  is (
    (
      SELECT
        r.variables::text
      FROM
        resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('admin_a')]
        ) r
    ),
    '{}',
    'resolve_email_variables returns the recipient row with an empty variables object for an identity holding no entity-scope grant'
  );

-- =====================================================================
-- Section 8c: the SECURITY DEFINER surface PostgREST publishes
--
-- Every SECURITY DEFINER function in `public` that an API role can EXECUTE is an `/rest/v1/rpc/<name>` endpoint that runs with owner rights, so a policy-only hierarchy or visibility helper there would be a cross-tenant oracle; those helpers live in `private`, which PostgREST does not expose. These censuses pin the public surface, so a new definer function in `public` fails here and has to be added on purpose: one an API role can execute fails the first two, and one revoked from both API roles and left to the service role fails the third. Trigger functions are excluded (they cannot be called as RPCs), as are the `test_*` fixtures 00-helpers.test.sql installs.
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype <> 'trigger'::regtype
        AND p.proname NOT LIKE 'test\_%'
        AND has_function_privilege('anon', p.oid, 'EXECUTE')
    ),
    'effective_contestant_editing,file_support_ticket,get_public_app_branding,get_public_app_settings,project_admin_contact,project_default_locale,project_for_host,project_locale_settings,project_open_for_voters,storage_path_can,storage_path_is_public,user_can,user_has_account_grant',
    'census: the SECURITY DEFINER functions in public that anon can execute are exactly the thirteen allow-listed ones, effective_contestant_editing, get_public_app_branding, project_for_host, project_admin_contact, project_locale_settings and file_support_ticket among them'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype <> 'trigger'::regtype
        AND p.proname NOT LIKE 'test\_%'
        AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ),
    'admin_delete_support_tickets,admin_detach_entity_editor,admin_get_nomination_panel,admin_pending_tasks,admin_pending_tasks_across,admin_project_host,admin_project_people,admin_resolve_support_tickets,admin_revoke_grant,admin_support_tickets,admin_support_tickets_across,claim_admin_invitations,claim_invitations,create_project,dismiss_contestant_notice,effective_contestant_editing,file_support_ticket,get_entity_basic_data,get_entity_nominations,get_nomination_parent_options,get_public_app_branding,get_public_app_settings,get_user_project_grants,get_user_projects,project_admin_contact,project_default_locale,project_features,project_for_host,project_locale_settings,project_open_for_voters,request_entity_name_change,set_admin_contact_opt_in,set_project_features,set_project_locales,set_project_status,storage_path_can,storage_path_is_public,user_can,user_has_account_grant',
    'census: the SECURITY DEFINER functions in public that authenticated can execute are the same thirteen plus admin_delete_support_tickets, admin_detach_entity_editor, admin_get_nomination_panel, admin_pending_tasks, admin_pending_tasks_across, admin_project_host, admin_project_people, admin_resolve_support_tickets, admin_revoke_grant, admin_support_tickets, admin_support_tickets_across, claim_admin_invitations, claim_invitations, create_project, dismiss_contestant_notice, get_entity_basic_data, get_entity_nominations, get_nomination_parent_options, get_user_project_grants, get_user_projects, project_features, request_entity_name_change, set_admin_contact_opt_in, set_project_features, set_project_locales and set_project_status'
  );

-- The definer functions that are RPC endpoints for the service role alone: each reads or writes what no API role may, and checks nothing about its caller, so each is safe only while both API roles stay refused.
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prosecdef
        AND p.prorettype <> 'trigger'::regtype
        AND p.proname NOT LIKE 'test\_%'
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ),
    'access_caller_take,access_caller_take_central,admin_address_change_check,admin_audit_record,admin_contestant_account,admin_contestant_page,admin_identifier_reveal,admin_link_request,admin_recovery_link_release,admin_recovery_link_request,admin_request_notice_claim,delete_storage_object,email_confirmation_release,email_confirmation_request,email_invitation_hold,identity_account_find,identity_entity_find_or_create,identity_provider_entity_types,invitation_code_claimant_email,invitation_code_status,invitation_link_release,invitation_link_request,invitation_link_witness,invitation_link_witness_open,purge_support_tickets,recovery_link_request,resolve_email_variables,support_ticket_claim_notification,support_ticket_notification_failed,support_ticket_notification_sent',
    'census: the SECURITY DEFINER functions in public that service_role can execute and neither anon nor authenticated can are exactly the thirty listed: the two witness functions among them, which the test setup installs'
  );

-- The private definer functions that answer what an API role must not ask directly: they sit outside the public census above and outside 60-function-hardening.test.sql, which reads only `public`, so their hardening is pinned here.
SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
      WHERE
        p.oid = 'private.nomination_is_provisional(public.nominations)'::regprocedure
    ),
    'private.nomination_is_provisional is SECURITY DEFINER with an empty search_path, and no API role can execute it'
  );

-- private.question_is_draft is called by validate_answers_jsonb, a trigger that runs as the writer, so every API role keeps EXECUTE on it; it answers only whether a known question of a known project is a draft. Looked up by name, so the assertion fails rather than aborts where the function is absent.
SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND has_function_privilege('anon', p.oid, 'EXECUTE')
        AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'private'
        AND p.proname = 'question_is_draft'
        AND pg_get_function_identity_arguments(p.oid) = 'p_question_id uuid, p_project_id uuid'
    ),
    'private.question_is_draft is SECURITY DEFINER with an empty search_path, and the API roles keep EXECUTE for the answer trigger'
  );

-- The audit of an administrator's write through the three entity writers runs as its definer, so the writer's caller need not insert into the log; only authenticated, the writers' caller, executes it.
SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
      WHERE
        p.oid = 'private.audit_acting_write(uuid, public.entity_type, uuid, text, text[])'::regprocedure
    ),
    'private.audit_acting_write is SECURITY DEFINER with an empty search_path, and only authenticated can execute it'
  );

-- The private definer helpers admin_nomination_actions calls as its caller: each asks the permission of its own action on the project itself, so authenticated and service_role execute them and anon does not.
SELECT
  ok (
    (
      SELECT
        bool_and(
          p.prosecdef
          AND p.proconfig @> ARRAY['search_path=""']
          AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
          AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
          AND has_function_privilege('service_role', p.oid, 'EXECUTE')
        )
        AND count(*) = 3
      FROM
        pg_proc p
      WHERE
        p.oid IN (
          'private.contestant_notice_record(uuid, public.entity_type, uuid, uuid, text, jsonb, text, uuid)'::regprocedure,
          'private.name_request_decided(uuid, uuid, timestamptz, text, text, uuid)'::regprocedure,
          'private.nomination_provisional_checked(uuid, uuid)'::regprocedure
        )
    ),
    'private.contestant_notice_record, private.name_request_decided and private.nomination_provisional_checked are SECURITY DEFINER with an empty search_path, executable by authenticated and service_role and not by anon'
  );

-- The retention purge of the support tickets runs only from the owner's definer functions, file_support_ticket and public.purge_support_tickets, so no API role executes it.
SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
      WHERE
        p.oid = 'private.purge_support_tickets()'::regprocedure
    ),
    'private.purge_support_tickets is SECURITY DEFINER with an empty search_path, and neither PUBLIC nor any API role can execute it'
  );

-- The notification request of a filed ticket carries the service role's secret key, so only the owner's trigger on public.support_tickets calls it.
SELECT
  ok (
    (
      SELECT
        p.prosecdef
        AND p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'private'
        AND p.proname = 'support_notify_enqueue'
        AND pg_get_function_identity_arguments(p.oid) = 'p_ticket_id uuid'
    ),
    'private.support_notify_enqueue is SECURITY DEFINER with an empty search_path, and neither PUBLIC nor any API role can execute it'
  );

-- The answer of private.platform_request holds the service role's secret key, so only the owner's definer functions call it.
SELECT
  ok (
    (
      SELECT
        p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
      FROM
        pg_proc p
      WHERE
        p.oid = 'private.platform_request()'::regprocedure
    ),
    'private.platform_request has an empty search_path, and neither PUBLIC nor any API role can execute it'
  );

-- private.pending_tasks_page asks no authority of its own, and the two throttle functions write the counters, so only the owner's definer functions call them.
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'private'
        AND p.proname IN (
          'access_caller_take_in',
          'access_throttle_take_swept',
          'pending_tasks_page'
        )
        AND p.proconfig @> ARRAY['search_path=""']
        AND NOT has_function_privilege('public', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
    ),
    'access_caller_take_in,access_throttle_take_swept,pending_tasks_page',
    'private.access_caller_take_in, private.access_throttle_take_swept and private.pending_tasks_page have an empty search_path, and neither PUBLIC nor any API role can execute them'
  );

-- =====================================================================
-- Section 8d: the auth service's hooks
--
-- A hook is a function of `public` that the auth service calls under its own role, supabase_auth_admin. Neither is a definer function, so the censuses above do not list them. The mail hook takes every mail the auth service would send and sends none; it is called with an event that holds an address and a token, so no API role may execute it. Each assertion reads the function by name from pg_proc, so a missing function fails rather than raises.
-- =====================================================================
SELECT
  is (
    (
      SELECT
        string_agg(
          p.proname,
          ','
          ORDER BY
            p.proname
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        n.nspname = 'public'
        AND p.prorettype <> 'trigger'::regtype
        AND p.proname NOT LIKE 'test\_%'
        AND has_function_privilege('supabase_auth_admin', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ),
    'custom_access_token_hook,send_email_hook',
    'census: the functions in public that supabase_auth_admin can execute and neither anon nor authenticated can are exactly the two hooks'
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          bool_and(
            has_function_privilege('supabase_auth_admin', p.oid, 'EXECUTE')
          )
        FROM
          pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE
          n.nspname = 'public'
          AND p.proname = 'send_email_hook'
      ),
      FALSE
    ),
    'send_email_hook is executable by supabase_auth_admin'
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          bool_and(
            NOT has_function_privilege('anon', p.oid, 'EXECUTE')
            AND NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
          )
        FROM
          pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE
          n.nspname = 'public'
          AND p.proname = 'send_email_hook'
      ),
      FALSE
    ),
    'send_email_hook is executable by neither anon nor authenticated'
  );

SELECT
  ok (
    COALESCE(
      (
        SELECT
          bool_and(
            NOT has_function_privilege('service_role', p.oid, 'EXECUTE')
          )
        FROM
          pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE
          n.nspname = 'public'
          AND p.proname = 'send_email_hook'
      ),
      FALSE
    ),
    'send_email_hook is not executable by service_role'
  );

-- The eleven policy-only helpers live where policies can still reach them: present in `private`, absent from `public`, and executable by both API roles (a policy runs as its caller).
SELECT
  is (
    (
      SELECT
        count(*) FILTER (
          WHERE
            n.nspname = 'private'
        ) || '/' || count(*) FILTER (
          WHERE
            n.nspname = 'public'
        ) || '/' || count(*) FILTER (
          WHERE
            n.nspname = 'private'
            AND has_function_privilege('anon', p.oid, 'EXECUTE')
            AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
        )
      FROM
        pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE
        p.proname IN (
          'entity_project_id',
          'is_child_nominee',
          'nomination_exists_in_contest',
          'entity_has_confirmed_nomination',
          'nomination_entities_confirmed',
          'project_contestant_editing',
          'election_project_id',
          'constituency_group_project_id',
          'caller_unconfirmed_originated_count',
          'caller_nominated_in_contest',
          'question_category_is_draft'
        )
    ),
    '11/0/11',
    'the eleven policy-only helpers live in private (not public) and stay executable by anon and authenticated for policy evaluation'
  );

-- =====================================================================
-- Section 9: get_nominations cannot cross a project boundary
--
-- The fixture ships project B CLOSED to voters and every entity it owns unconfirmed, so an anon caller cannot see any of it. Asserting a zero for project B in that state would be a zero from an empty instrument: it would hold with or without a project predicate in the function. Project B is therefore OPENED and all four of its entity tables CONFIRMED first, which leaves the project predicate as the ONLY thing separating the two projects, and the two "returns at least one row" assertions below are the positive control that says so.
--
-- One nomination in each project is given the SAME external_id. The unique index on nominations is (project_id, external_id), so an identifier that collides across projects is a legal state that a real import produces; the adjacency assertion is that the collision neither merges the two rows nor leaks the other project's.
-- =====================================================================
SELECT
  reset_role ();

UPDATE projects
SET
  open_for_voters = true
WHERE
  id = test_id ('project_b');

UPDATE organizations
SET
  confirmed = true
WHERE
  project_id = test_id ('project_b');

UPDATE candidates
SET
  confirmed = true
WHERE
  project_id = test_id ('project_b');

UPDATE factions
SET
  confirmed = true
WHERE
  project_id = test_id ('project_b');

UPDATE alliances
SET
  confirmed = true
WHERE
  project_id = test_id ('project_b');

-- The nominations too: the shared fixture leaves project B's nominations unconfirmed, so they are confirmed here along with the four entity tables.
UPDATE nominations
SET
  confirmed = true
WHERE
  project_id = test_id ('project_b');

UPDATE nominations
SET
  external_id = 'shared-across-projects'
WHERE
  id IN (
    test_id ('nomination_org_a'),
    test_id ('nomination_org_b')
  );

-- The illegal state this section exists to detect, created deliberately: a nomination that BELONGS to project A whose entity is project B's candidate. Nothing in the schema forbids it -- the nominations table has separate foreign keys to project and to entity with no composite constraint between them, and `validate_nomination` reads the type hierarchy and the shared election/constituency without ever looking at project_id. So this is a state a real import can reach, not a state contrived by disabling something.
-- Without this row every entity assertion below would be a zero from an empty instrument: it would hold identically with and without a project term on the entity joins, and would therefore say nothing about them. With it, those joins are the only thing standing between project A's ballot and project B's candidate.
INSERT INTO
  nominations (
    id,
    project_id,
    candidate_id,
    election_id,
    constituency_id,
    election_round,
    confirmed
  )
VALUES
  (
    'dddddddd-dddd-dddd-dddd-0000000000f1'::uuid,
    test_id ('project_a'),
    test_id ('candidate_b'),
    test_id ('election_a'),
    test_id ('constituency_a'),
    1,
    true
  );

SELECT
  set_test_user ('anon');

-- Positive control for project A: the call returns rows at all.
SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a'))
    )::integer >= 1,
    'get_nominations for project A returns rows (control for the project B exclusion below)'
  );

-- Positive control for project B, and the reason project A's zero below is a measurement rather than an artefact of RLS.
SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_b'))
    )::integer >= 1,
    'get_nominations for project B returns rows, so project B is anon-visible and its exclusion from project A is the predicate at work'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a')) g
      WHERE
        g.id IN (
          SELECT
            n.id
          FROM
            nominations n
          WHERE
            n.project_id = test_id ('project_b')
        )
    )::integer,
    0,
    'get_nominations for project A returns no nomination belonging to project B'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_b')) g
      WHERE
        g.id IN (
          SELECT
            n.id
          FROM
            nominations n
          WHERE
            n.project_id = test_id ('project_a')
        )
    )::integer,
    0,
    'get_nominations for project B returns no nomination belonging to project A'
  );

-- Partition rather than mere filtering: the two project-scoped results add up to every confirmed nomination this fixture owns and the anon caller can see, with none dropped and none counted twice.
--
-- The right-hand side is restricted to the fixture's own two projects, so the assertion does not depend on dev-seed or E2E data committed outside this transaction; the suite must pass on a seeded database without a reset.
-- Scoping the count is not a weakening. The claim under test is that the two project-scoped calls PARTITION the fixture's nominations — each row appearing exactly once across the two results — and every way that claim can break still fails here: dropping the project predicate makes each call return both projects and the sum overshoot, dropping a row makes it undershoot, and double-counting overshoots.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a'))
    )::integer + (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_b'))
    )::integer,
    (
      SELECT
        count(*)
      FROM
        nominations n
      WHERE
        n.project_id IN (test_id ('project_a'), test_id ('project_b'))
        AND n.confirmed
        -- The cross-project probe is excluded because it is CORRECTLY absent from both results. Its entity belongs to project B, so project A's call resolves every entity-side column to NULL and the function's trailing `COALESCE(c.id, o.id, f.id, a.id) IS NOT NULL` filter drops the row; project B's call never sees it, because the nomination itself belongs to project A. A row both calls rightly decline to return is not part of the partition, and counting it here would make this assertion demand the leak back.
        AND n.id <> 'dddddddd-dddd-dddd-dddd-0000000000f1'::uuid
    )::integer,
    'the two project-scoped counts partition this fixture''s anon-visible confirmed nominations rather than merely filtering them'
  );

-- Adjacency: an external_id collision across projects does not merge or leak rows.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a')) g
      WHERE
        g.id IN (
          SELECT
            n.id
          FROM
            nominations n
          WHERE
            n.external_id = 'shared-across-projects'
        )
    )::integer,
    1,
    'an external_id shared by two projects yields exactly one row for project A, not both projects rows'
  );

-- The ENTITY side of the boundary, which every assertion above is blind to. They all compare nomination ids, and a nomination correctly scoped to project A that carries project B's candidate data passes every one of them: the row belongs to project A, it is counted once, and its id appears in no project-B set. What leaks is the entity, so the entity is what these assert on.
-- Control first: the illegal nomination is visible to this anon caller. Without it a zero below could mean the entity joins are scoped, or it could mean row-level security hid the nomination and nothing was tested at all.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        nominations n
      WHERE
        n.id = 'dddddddd-dddd-dddd-dddd-0000000000f1'::uuid
    )::integer,
    1,
    'the cross-project nomination is visible to the anon caller, so the entity assertions below measure the joins rather than row-level security'
  );

-- Second control: project B owns at least one entity this anon caller can see, so the set the next assertion tests membership of is not an empty one.
SELECT
  ok (
    (
      SELECT
        count(*)
      FROM
        candidates c
      WHERE
        c.project_id = test_id ('project_b')
    )::integer >= 1,
    'project B has an anon-visible entity, so the entity-id set the next assertion excludes is a real set'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a')) g
      WHERE
        g.entity_id IN (
          SELECT
            c.id
          FROM
            candidates c
          WHERE
            c.project_id = test_id ('project_b')
          UNION ALL
          SELECT
            o.id
          FROM
            organizations o
          WHERE
            o.project_id = test_id ('project_b')
          UNION ALL
          SELECT
            f.id
          FROM
            factions f
          WHERE
            f.project_id = test_id ('project_b')
          UNION ALL
          SELECT
            a.id
          FROM
            alliances a
          WHERE
            a.project_id = test_id ('project_b')
        )
    )::integer,
    0,
    'get_nominations for project A returns no row whose entity belongs to project B'
  );

-- The row is absent ENTIRELY rather than returned with its entity columns blanked. Once the joins carry the project predicate, every entity-side column of a cross-project nomination resolves to NULL, and the function's existing `COALESCE(c.id, o.id, f.id, a.id) IS NOT NULL` filter then drops the row. A half-populated nomination would be worse than either outcome, so this asserts which of the two happens.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        get_nominations (p_project_id => test_id ('project_a')) g
      WHERE
        g.id = 'dddddddd-dddd-dddd-dddd-0000000000f1'::uuid
    )::integer,
    0,
    'a nomination whose entity belongs to another project is dropped entirely rather than returned with null entity columns'
  );

-- The parameter is genuinely required, not defaulted: with no argument there is no such function to call.
SELECT
  throws_ok (
    $$SELECT count(*) FROM get_nominations()$$,
    '42883',
    NULL,
    'get_nominations with no arguments raises undefined_function, so p_project_id carries no DEFAULT'
  );

-- =====================================================================
-- Section 10: get_questions cannot cross a project boundary
--
-- The same proof as section 9, on the other read RPC the voter app calls, and built the same way for the same reason. The fixture ships project B CLOSED to voters, so an anon caller cannot see its question category or its question at all. Asserting a zero for project B's rows in that state would be a zero from an empty instrument — it would hold identically with and without a project predicate in the function, and would therefore prove nothing about the predicate. Project B is OPENED FIRST, which leaves the project predicate as the only thing separating the two projects, and the two "returns rows at all" controls below are what say so.
-- Both halves of the payload are asserted separately, because get_questions filters categories and questions in two independent subqueries: a project predicate present on one and missing from the other is a real and silent failure mode.
-- One category in each project is given the SAME external_id. The unique index on question_categories is (project_id, external_id), so a cross-project collision is a legal state a real import produces; the adjacency assertion is that it neither merges the two rows nor leaks the other project's.
-- =====================================================================
SELECT
  reset_role ();

UPDATE projects
SET
  open_for_voters = true
WHERE
  id = test_id ('project_b');

UPDATE question_categories
SET
  external_id = 'shared-across-projects'
WHERE
  id IN (
    test_id ('question_category_a'),
    test_id ('question_category_b')
  );

SELECT
  set_test_user ('anon');

-- Positive control for project A: both halves of the payload carry rows at all.
SELECT
  ok (
    jsonb_array_length(
      get_questions (test_id ('project_a')) -> 'categories'
    ) >= 1
    AND jsonb_array_length(
      get_questions (test_id ('project_a')) -> 'questions'
    ) >= 1,
    'get_questions for project A returns both a category and a question (control for the project B exclusion below)'
  );

-- Positive control for project B, and the reason project A's zeros below are a measurement rather than an artefact of RLS hiding project B entirely.
SELECT
  ok (
    jsonb_array_length(
      get_questions (test_id ('project_b')) -> 'categories'
    ) >= 1
    AND jsonb_array_length(
      get_questions (test_id ('project_b')) -> 'questions'
    ) >= 1,
    'get_questions for project B returns both a category and a question, so project B is anon-visible and its exclusion from project A is the predicate at work'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          get_questions (test_id ('project_a')) -> 'categories'
        ) AS e
      WHERE
        e ->> 'id' = test_id ('question_category_b')::text
    ) + (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          get_questions (test_id ('project_a')) -> 'questions'
        ) AS e
      WHERE
        e ->> 'id' = test_id ('question_b')::text
    ),
    0,
    'get_questions for project A returns neither the category nor the question belonging to project B'
  );

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          get_questions (test_id ('project_b')) -> 'categories'
        ) AS e
      WHERE
        e ->> 'id' = test_id ('question_category_a')::text
    ) + (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          get_questions (test_id ('project_b')) -> 'questions'
        ) AS e
      WHERE
        e ->> 'id' = test_id ('question_a')::text
    ),
    0,
    'get_questions for project B returns neither the category nor the question belonging to project A'
  );

-- Partition rather than mere filtering: the two project-scoped payloads add up to every question category and question these two projects own that the anon caller can see, with none dropped and none counted twice. Both table counts are restricted to the fixture's own projects, so the assertion does not depend on what dev-seed or E2E data the database happens to be carrying.
SELECT
  is (
    jsonb_array_length(
      get_questions (test_id ('project_a')) -> 'categories'
    ) + jsonb_array_length(
      get_questions (test_id ('project_b')) -> 'categories'
    ) + jsonb_array_length(
      get_questions (test_id ('project_a')) -> 'questions'
    ) + jsonb_array_length(
      get_questions (test_id ('project_b')) -> 'questions'
    ),
    (
      SELECT
        count(*)::integer
      FROM
        question_categories qc
      WHERE
        qc.project_id IN (test_id ('project_a'), test_id ('project_b'))
    ) + (
      SELECT
        count(*)::integer
      FROM
        questions q
      WHERE
        q.project_id IN (test_id ('project_a'), test_id ('project_b'))
    ),
    'the two project-scoped payloads partition this fixture''s anon-visible categories and questions rather than merely filtering them'
  );

-- Adjacency: an external_id collision across projects does not merge or leak rows.
SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        jsonb_array_elements(
          get_questions (test_id ('project_a')) -> 'categories'
        ) AS e
      WHERE
        e ->> 'external_id' = 'shared-across-projects'
    ),
    1,
    'an external_id shared by two projects yields exactly one category for project A, not both projects categories'
  );

-- The parameter is genuinely required, not defaulted: with no argument there is no such function to call.
SELECT
  throws_ok (
    $$SELECT get_questions()$$,
    '42883',
    NULL,
    'get_questions with no arguments raises undefined_function, so p_project_id carries no DEFAULT'
  );

-- =====================================================================
-- Cleanup
-- =====================================================================
SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
