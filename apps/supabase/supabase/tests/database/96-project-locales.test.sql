-- 96-project-locales.test.sql: a project's locale subset, its reader, its writer, its audit row and the locale the mail readers choose inside it
--
-- Section 1 asserts the reader, `public.project_locale_settings`: anon, authenticated and the service role read a project's default locale and its stored subset, NULL standing for every supported locale, and an unknown project answers SQL NULL.
--
-- Section 2 asserts the writer's authority, `public.set_project_locales`: a project admin, an admin of the project's account and a global admin change the subset and the default in one write; a project editor, another project's admin, another account's admin and anon are refused with 42501 and change nothing.
--
-- Section 3 asserts the writer's refusals: a NULL project or a NULL default is 22023, a project that does not exist is P0002 for a global admin and 42501 for anyone else, and a list the column's CHECK refuses is 23514; a NULL list offers every locale again.
--
-- Section 4 asserts the audit row: each change of the subset or the default writes one `project.locales` row with the old and the new values, a write that changes nothing writes none, and a direct UPDATE of `default_locale` through the column grant is recorded the same way.
--
-- Section 5 asserts that a change of the subset rewrites no localized value: a question's text in a removed locale is still stored when the locale is offered again.
--
-- Section 6 asserts the two mail readers on two projects with different subsets: `account_access_mail_settings` answers each project's subset beside its default, and `resolve_email_variables` answers a recipient's stored preferred locale only when it is one the project offers, else the project's default.
--
-- Section 7 asserts the localized names `resolve_email_variables` interpolates: each is answered by locale, under project A's subset with only the keys of an offered locale or of its language family and with no text when none is left, and in project B, which stores no subset, with every key.
--
-- Every assertion's description begins with `LOCALES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, test_seed_fixture_grants, set_test_user, reset_role)
-- - 100-tenancy.sql (public.projects.locales, public.projects.default_locale, projects_locales_check)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 307-audit-triggers.sql (record_project_audit)
-- - 502-email-helpers.sql (resolve_email_variables, account_access_mail_settings)
-- - 512-project-settings-rpcs.sql (project_locale_settings, set_project_locales)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (52);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Two identities beside the fixture's: a project editor of project A and an admin of account B.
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
    'cccccccc-cccc-cccc-cccc-000000000951',
    '00000000-0000-0000-0000-000000000000',
    'locales_editor_a@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000952',
    '00000000-0000-0000-0000-000000000000',
    'locales_account_admin_b@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-000000000951',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000952',
    'account',
    NULL,
    test_id ('account_b'),
    'admin'
  );

-- The stored subset and default of project A, read as the owner, as `<locales>/<default>`.
CREATE FUNCTION pg_temp.stored_locales () RETURNS text LANGUAGE sql AS $fn$
  SELECT format('%s/%s', COALESCE(p.locales::text, 'NULL'), p.default_locale)
  FROM public.projects p WHERE p.id = public.test_id('project_a');
$fn$;

-- =====================================================================
-- Section 1: public.project_locale_settings
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  is (
    public.project_locale_settings (test_id ('project_a')),
    '{"defaultLocale": "en", "locales": null}'::jsonb,
    'LOCALES: anon reads the default of project A and no stored subset'
  );

SELECT
  reset_role ();

UPDATE public.projects
SET
  locales = '{fi,en}',
  default_locale = 'fi'
WHERE
  id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    public.project_locale_settings (test_id ('project_a')),
    '{"defaultLocale": "fi", "locales": ["fi", "en"]}'::jsonb,
    'LOCALES: anon reads the stored subset of project A in its stored order'
  );

SELECT
  is (
    public.project_locale_settings ('99990000-0000-4000-8000-000000000095'),
    NULL::jsonb,
    'LOCALES: an unknown project answers NULL'
  );

SELECT
  reset_role ();

SELECT
  ok (
    COALESCE(
      (
        SELECT
          bool_and(
            p.prosecdef
            AND p.proconfig = ARRAY['search_path=""']
          )
          AND count(*) = 2
        FROM
          pg_proc p
        WHERE
          p.oid IN (
            to_regprocedure('public.project_locale_settings(uuid)'),
            to_regprocedure('public.set_project_locales(uuid, text[], text)')
          )
      ),
      false
    ),
    'LOCALES: project_locale_settings and set_project_locales are SECURITY DEFINER and pin an empty search_path'
  );

SELECT
  is (
    (
      SELECT
        string_agg(
          format(
            '%s anon=%s authenticated=%s service_role=%s',
            f.name,
            has_function_privilege('anon', to_regprocedure(f.name), 'EXECUTE'),
            has_function_privilege(
              'authenticated',
              to_regprocedure(f.name),
              'EXECUTE'
            ),
            has_function_privilege(
              'service_role',
              to_regprocedure(f.name),
              'EXECUTE'
            )
          ),
          '; '
          ORDER BY
            f.name
        )
      FROM
        (
          VALUES
            ('public.project_locale_settings(uuid)'),
            ('public.set_project_locales(uuid, text[], text)')
        ) AS f (name)
    ),
    'public.project_locale_settings(uuid) anon=t authenticated=t service_role=t; public.set_project_locales(uuid, text[], text) anon=f authenticated=t service_role=f',
    'LOCALES: the three API roles read the settings and authenticated alone executes the writer'
  );

UPDATE public.projects
SET
  locales = NULL,
  default_locale = 'en'
WHERE
  id = test_id ('project_a');

-- =====================================================================
-- Section 2: the writer's authority
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, '{fi,sv}', 'fi')$$,
      test_id ('project_a')
    ),
    'LOCALES: an admin of project A sets {fi,sv} with the default fi'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.stored_locales (),
    '{fi,sv}/fi',
    'LOCALES: project A stores {fi,sv} and the default fi'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, '{en,fi}', 'en')$$,
      test_id ('project_a')
    ),
    'LOCALES: an admin of account A sets {en,fi} on project A'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, '{fi,en,sv}', 'sv')$$,
      test_id ('project_a')
    ),
    'LOCALES: a global admin sets {fi,en,sv} with the default sv on project A'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.stored_locales (),
    '{fi,en,sv}/sv',
    'LOCALES: project A stores {fi,en,sv} and the default sv'
  );

-- One refused caller: the call raises 42501 and the subset of project A is unchanged after it.
CREATE FUNCTION pg_temp.refused_writer (p_user_id uuid, p_who text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
BEGIN
  IF p_user_id IS NULL THEN
    PERFORM public.set_test_user('anon');
  ELSE
    PERFORM public.set_test_user('authenticated', p_user_id);
  END IF;

  RETURN NEXT throws_ok(
    format($sql$SELECT public.set_project_locales (%L, '{en}', 'en')$sql$, public.test_id('project_a')),
    '42501',
    NULL,
    format('LOCALES: %s is refused the writer on project A', p_who)
  );

  PERFORM public.reset_role();

  RETURN NEXT is(
    pg_temp.stored_locales(),
    '{fi,en,sv}/sv',
    format('LOCALES: project A is unchanged after %s is refused', p_who)
  );
END;
$fn$;

SELECT
  pg_temp.refused_writer (
    'cccccccc-cccc-cccc-cccc-000000000951',
    'an editor of project A'
  );

SELECT
  pg_temp.refused_writer (test_user_id ('admin_b'), 'an admin of project B');

SELECT
  pg_temp.refused_writer (
    'cccccccc-cccc-cccc-cccc-000000000952',
    'an admin of account B'
  );

SELECT
  pg_temp.refused_writer (NULL, 'anon');

-- =====================================================================
-- Section 3: the writer's refusals
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    $$SELECT public.set_project_locales (NULL, '{en}', 'en')$$,
    '22023',
    NULL,
    'LOCALES: a NULL project is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_project_locales (%L, '{en}', NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'LOCALES: a NULL default is refused with 22023'
  );

SELECT
  throws_ok (
    $$SELECT public.set_project_locales ('99990000-0000-4000-8000-000000000095', '{en}', 'en')$$,
    '42501',
    NULL,
    'LOCALES: an unknown project is refused with 42501 to an admin of project A'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  throws_ok (
    $$SELECT public.set_project_locales ('99990000-0000-4000-8000-000000000095', '{en}', 'en')$$,
    'P0002',
    NULL,
    'LOCALES: an unknown project is reported with P0002 to a global admin'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_project_locales (%L, %s, %L)$$,
      test_id ('project_a'),
      v.list,
      v.default_locale
    ),
    '23514',
    NULL,
    format('LOCALES: %s is refused with 23514', v.what)
  )
FROM
  (
    VALUES
      (1, '''{}''::text[]', 'en', 'an empty list'),
      (
        2,
        '''{fi,fi}''::text[]',
        'fi',
        'a repeated locale'
      ),
      (3, '''{FI}''::text[]', 'FI', 'a malformed locale'),
      (4, 'ARRAY[NULL]::text[]', 'en', 'a NULL entry'),
      (
        5,
        '''{fi,sv}''::text[]',
        'en',
        'a default outside the list'
      )
  ) AS v (n, list, default_locale, what)
ORDER BY
  v.n;

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, NULL, 'en')$$,
      test_id ('project_a')
    ),
    'LOCALES: a NULL list offers every locale again'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.stored_locales (),
    'NULL/en',
    'LOCALES: project A stores no subset and the default en'
  );

-- =====================================================================
-- Section 4: the project.locales audit row
-- =====================================================================
-- The last audit row's id before an action, so that only the rows the action wrote are read.
CREATE FUNCTION pg_temp.mark () RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('test.audit_mark', COALESCE((SELECT max(l.id) FROM public.admin_audit_log l), 0)::text, true);
$fn$;

-- The `project.locales` rows of project A written since the mark, without their ids and times.
CREATE FUNCTION pg_temp.locale_rows_since () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'actor_id', l.actor_id,
        'account_id', l.account_id,
        'fields', to_jsonb(l.fields),
        'details', l.details
      )
      ORDER BY l.id
    ),
    '[]'::jsonb
  )
  FROM public.admin_audit_log l
  WHERE l.project_id = public.test_id('project_a')
    AND l.action = 'project.locales'
    AND l.id > current_setting('test.audit_mark')::bigint;
$fn$;

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  public.set_project_locales (test_id ('project_a'), '{en,fi}', 'en');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.locale_rows_since (),
    jsonb_build_array(
      jsonb_build_object(
        'actor_id',
        test_user_id ('admin_a'),
        'account_id',
        NULL,
        'fields',
        '["locales"]'::jsonb,
        'details',
        '{"from": {"locales": null, "default_locale": "en"}, "to": {"locales": ["en", "fi"], "default_locale": "en"}}'::jsonb
      )
    ),
    'LOCALES: a change of the subset writes one project.locales row with the old and the new values'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  public.set_project_locales (test_id ('project_a'), '{en,fi}', 'en');

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.locale_rows_since (),
    '[]'::jsonb,
    'LOCALES: a write that changes nothing writes no project.locales row'
  );

SELECT
  pg_temp.mark ();

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.projects SET default_locale = 'fi' WHERE id = %L$$,
      test_id ('project_a')
    ),
    'LOCALES: an admin of project A updates the default inside the subset through the table'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.locale_rows_since (),
    jsonb_build_array(
      jsonb_build_object(
        'actor_id',
        test_user_id ('admin_a'),
        'account_id',
        NULL,
        'fields',
        '["default_locale"]'::jsonb,
        'details',
        '{"from": {"locales": ["en", "fi"], "default_locale": "en"}, "to": {"locales": ["en", "fi"], "default_locale": "fi"}}'::jsonb
      )
    ),
    'LOCALES: a direct update of the default writes one project.locales row naming default_locale'
  );

-- =====================================================================
-- Section 5: hide, never delete
-- =====================================================================
UPDATE public.questions
SET
  name = '{"en":"E","fi":"F","sv":"S"}'::jsonb
WHERE
  id = test_id ('question_a');

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, '{en,fi}', 'en')$$,
      test_id ('project_a')
    ),
    'LOCALES: Hide, never delete: an admin of project A removes sv'
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.set_project_locales (%L, NULL, 'en')$$,
      test_id ('project_a')
    ),
    'LOCALES: Hide, never delete: an admin of project A offers every locale again'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        q.name::text
      FROM
        public.questions q
      WHERE
        q.id = test_id ('question_a')
    ),
    '{"en":"E","fi":"F","sv":"S"}'::jsonb::text,
    'LOCALES: Hide, never delete: the question''s text in every locale is stored unchanged'
  );

-- =====================================================================
-- Section 6: the mail readers choose a locale inside the subset
--
-- Project A offers {fi,en} with the default fi; project B stores no subset and has the default en. One user is granted in both.
-- =====================================================================
UPDATE public.projects
SET
  locales = '{fi,en}',
  default_locale = 'fi'
WHERE
  id = test_id ('project_a');

UPDATE public.projects
SET
  locales = NULL,
  default_locale = 'en'
WHERE
  id = test_id ('project_b');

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
    'cccccccc-cccc-cccc-cccc-000000000953',
    '00000000-0000-0000-0000-000000000000',
    'locales_mail_recipient@test.com',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{"preferred_locale": "sv"}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-000000000953',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  ),
  (
    'cccccccc-cccc-cccc-cccc-000000000953',
    'project',
    NULL,
    test_id ('project_b'),
    'editor'
  );

-- The locale resolve_email_variables answers for the recipient in a project.
CREATE FUNCTION pg_temp.mail_locale (p_project_id uuid) RETURNS text LANGUAGE sql AS $fn$
  SELECT r.preferred_locale
  FROM public.resolve_email_variables(p_project_id, ARRAY['cccccccc-cccc-cccc-cccc-000000000953'::uuid], '', '') r;
$fn$;

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'locales',
    '["fi", "en"]'::jsonb,
    'LOCALES: the account-access mail settings of project A answer its subset'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) ->> 'defaultLocale',
    'fi',
    'LOCALES: the account-access mail settings of project A answer its default fi'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_b')) -> 'locales',
    'null'::jsonb,
    'LOCALES: the account-access mail settings of project B answer a JSON null subset'
  );

SELECT
  is (
    pg_temp.mail_locale (test_id ('project_a')),
    'fi',
    'LOCALES: a stored sv outside the subset of project A answers its default fi'
  );

SELECT
  is (
    pg_temp.mail_locale (test_id ('project_b')),
    'sv',
    'LOCALES: a stored sv answers sv in project B, which stores no subset'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "en"}'::jsonb
WHERE
  id = 'cccccccc-cccc-cccc-cccc-000000000953';

SELECT
  is (
    pg_temp.mail_locale (test_id ('project_a')),
    'en',
    'LOCALES: a stored en inside the subset of project A answers en'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "EN_us"}'::jsonb
WHERE
  id = 'cccccccc-cccc-cccc-cccc-000000000953';

SELECT
  is (
    pg_temp.mail_locale (test_id ('project_a')),
    'fi',
    'LOCALES: a malformed stored locale answers the default fi of project A'
  );

SELECT
  is (
    pg_temp.mail_locale (test_id ('project_b')),
    'en',
    'LOCALES: a malformed stored locale answers the default en of project B'
  );

-- =====================================================================
-- Section 7: the localized names a mail interpolates are read inside the subset
--
-- Project A still offers {fi,en} with the default fi, project B no subset with the default en. organization_a's user holds the entity grant on org_a, candidate_a's user reaches org_a, constituency_a and election_a through its nomination, and candidate_b's user reaches org_b through its own; none stores a preferred locale.
-- =====================================================================
-- One variable resolve_email_variables answers for a user in a project.
CREATE FUNCTION pg_temp.mail_variable (p_project_id uuid, p_user_id uuid, p_key text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT r.variables -> p_key
  FROM public.resolve_email_variables(p_project_id, ARRAY[p_user_id], '', '') r;
$fn$;

UPDATE public.organizations
SET
  name = '{"sv": "Partiet"}'::jsonb
WHERE
  id = test_id ('org_a');

UPDATE public.constituencies
SET
  name = '{"sv": "Valkretsen"}'::jsonb
WHERE
  id = test_id ('constituency_a');

UPDATE public.organizations
SET
  name = '{"sv": "Partiet B"}'::jsonb
WHERE
  id = test_id ('org_b');

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('organization_a'),
      'organization.name'
    ),
    '{}'::jsonb,
    'LOCALES: an organization name stored only in sv, outside the subset of project A, is answered with no text for its organization user'
  );

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('candidate_a'),
      'organization.name'
    ),
    '{}'::jsonb,
    'LOCALES: the nominating organization''s name stored only in sv is answered with no text for a candidate of project A'
  );

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('candidate_a'),
      'nomination.constituency.name'
    ),
    '{}'::jsonb,
    'LOCALES: a constituency name stored only in sv is answered with no text in project A'
  );

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_b'),
      test_user_id ('candidate_b'),
      'organization.name'
    ),
    '{"sv": "Partiet B"}'::jsonb,
    'LOCALES: an organization name stored only in sv is answered in sv in project B, which stores no subset'
  );

UPDATE public.organizations
SET
  name = '{"sv": "Partiet", "en": "The Party"}'::jsonb
WHERE
  id = test_id ('org_a');

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('organization_a'),
      'organization.name'
    ),
    '{"en": "The Party"}'::jsonb,
    'LOCALES: a name keeps its offered locales alone, and no text stands in for the missing default'
  );

UPDATE public.organizations
SET
  name = '{"sv": "Partiet", "fi-FI": "Puolue"}'::jsonb
WHERE
  id = test_id ('org_a');

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('organization_a'),
      'organization.name'
    ),
    '{"fi-FI": "Puolue"}'::jsonb,
    'LOCALES: a name stored under a regional key of an offered locale''s language family is kept'
  );

UPDATE public.elections
SET
  name = '{"fi": "Vaalit", "sv": "Valet"}'::jsonb
WHERE
  id = test_id ('election_a');

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('candidate_a'),
      'nomination.election.name'
    ),
    '{"fi": "Vaalit"}'::jsonb,
    'LOCALES: an election name loses its sv text in project A and keeps its fi text'
  );

UPDATE public.organizations
SET
  name = NULL
WHERE
  id = test_id ('org_a');

SELECT
  is (
    pg_temp.mail_variable (
      test_id ('project_a'),
      test_user_id ('organization_a'),
      'organization.name'
    ),
    'null'::jsonb,
    'LOCALES: an organization with no name is answered with a null name, so it is told apart from no organization'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
