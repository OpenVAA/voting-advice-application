-- 63-candidate-mail-locale.test.sql: the locale a candidate's mail is written in, and the settings the account-access mails read
--
-- `resolve_email_variables` answers a recipient's stored `preferred_locale` only when it is a well-formed locale code (`^[a-z]{2,3}(-[A-Z]{2})?$`): any signed-in user can write their own user metadata through the auth API, so the stored value is not trusted. When none is stored, the stored value is empty or it is malformed, the project's `default_locale` is answered instead, never a hard-coded `en`. The project's default locale is also returned as a column of its own, and every localized name falls back to it. To tell the project default apart from `en`, project A's default locale is set to `fi` and the candidate's constituency and election names are given `en` and `fi` entries only.
--
-- `account_access_mail_settings` answers a project's default locale and only the translation overrides the account-access mails read (`dynamic.appName` and the keys starting `accountAccess.`), each an object of locale to text with non-string members dropped and an emptied object dropped; beside them it answers a `branding` object, which 78-account-mail-branding.test.sql pins, and nothing else of the customisation. It answers NULL for an unknown project and an empty `overrides` object for a project with no settings row or no overrides. It is executable by service_role alone.
--
-- Section III calls the new function and reads the new column directly; on a schema without them the file stops there, after Sections I and II have reported. Every assertion's description begins with `CANDIDATE-MAIL: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, reset_role)
-- - 010-utility-functions.sql (get_localized)
-- - 100-tenancy.sql (projects.default_locale)
-- - 106-app-settings.sql (app_settings.customization)
-- - 502-email-helpers.sql (resolve_email_variables, account_access_mail_settings)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (30);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE public.projects
SET
  default_locale = 'fi'
WHERE
  id = test_id ('project_a');

UPDATE public.projects
SET
  default_locale = 'sv'
WHERE
  id = test_id ('project_b');

UPDATE public.constituencies
SET
  name = '{"en": "Constituency A", "fi": "Vaalipiiri A"}'::jsonb
WHERE
  id = test_id ('constituency_a');

UPDATE public.elections
SET
  name = '{"en": "Election A", "fi": "Vaali A"}'::jsonb
WHERE
  id = test_id ('election_a');

-- =====================================================================
-- Section I: the recipient's locale and the names' fallback
-- =====================================================================
UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "sv"}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'sv',
    'CANDIDATE-MAIL: a stored, well-formed preferred_locale is answered as stored'
  );

SELECT
  is (
    (
      SELECT
        variables ->> 'nomination.constituency.name'
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'Vaalipiiri A',
    'CANDIDATE-MAIL: a constituency name lacking the recipient''s locale falls back to the project''s default locale'
  );

SELECT
  is (
    (
      SELECT
        variables ->> 'nomination.election.name'
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'Vaali A',
    'CANDIDATE-MAIL: an election name lacking the recipient''s locale falls back to the project''s default locale'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "sv-FI"}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'sv-FI',
    'CANDIDATE-MAIL: a stored locale with a region is answered as stored'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: with no preferred_locale stored, the project''s default locale is answered'
  );

SELECT
  is (
    (
      SELECT
        variables ->> 'nomination.constituency.name'
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'Vaalipiiri A',
    'CANDIDATE-MAIL: with no preferred_locale stored, names are in the project''s default locale'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": ""}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: an empty stored preferred_locale gives the project''s default locale'
  );

UPDATE auth.users
SET
  raw_user_meta_data = jsonb_build_object('preferred_locale', 'x'' OR 1=1')
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: a stored preferred_locale carrying SQL text gives the project''s default locale'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "FI_fi_toolong"}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: a malformed stored preferred_locale gives the project''s default locale'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": 7}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    (
      SELECT
        preferred_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: a stored preferred_locale that is not a string gives the project''s default locale'
  );

-- admin_b holds a grant in project B only, so it is no recipient of project A.
UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "sv"}'::jsonb
WHERE
  id = test_user_id ('admin_b');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('admin_b')],
          '',
          ''
        )
    )::integer,
    0,
    'CANDIDATE-MAIL: a user with no grant reaching the project is still skipped'
  );

-- =====================================================================
-- Section II: the shapes, read without calling anything that may be missing
-- =====================================================================
SELECT
  has_function (
    'public',
    'account_access_mail_settings',
    ARRAY['uuid'],
    'CANDIDATE-MAIL: public.account_access_mail_settings(uuid) exists'
  );

SELECT
  ok (
    COALESCE(
      pg_get_function_result(
        to_regprocedure(
          'public.resolve_email_variables(uuid, uuid[], text, text)'
        )
      ) LIKE '%default_locale text%',
      false
    ),
    'CANDIDATE-MAIL: resolve_email_variables returns the project''s default locale as a column'
  );

-- =====================================================================
-- Section III: the default-locale column, the mail settings reader and its privileges
-- =====================================================================
SELECT
  is (
    (
      SELECT
        default_locale
      FROM
        public.resolve_email_variables (
          test_id ('project_a'),
          ARRAY[test_user_id ('candidate_a')],
          '',
          ''
        )
    ),
    'fi',
    'CANDIDATE-MAIL: the default_locale column carries the project''s default locale'
  );

UPDATE public.app_settings
SET
  customization = '{
    "translationOverrides": {
      "dynamic.appName": {"fi": "Nimi", "sv": "Namn"},
      "accountAccess.signIn.subject": {"fi": "{appName}: kirjaudu"},
      "common.closeDialog": {"fi": "Sulje"},
      "accountAccess.recovery.intro": "not an object",
      "accountAccess.recovery.once": {"fi": 7}
    },
    "publisherName": {"fi": "Julkaisija"}
  }'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) ->> 'defaultLocale',
    'fi',
    'CANDIDATE-MAIL: the mail settings answer the project''s default locale'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          k
          ORDER BY
            k
        )
      FROM
        jsonb_object_keys(
          public.account_access_mail_settings (test_id ('project_a')) -> 'overrides'
        ) k
    ),
    ARRAY['accountAccess.signIn.subject', 'dynamic.appName'],
    'CANDIDATE-MAIL: only the app name and account-access overrides with object values and string members are answered'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'overrides' -> 'dynamic.appName',
    '{"fi": "Nimi", "sv": "Namn"}'::jsonb,
    'CANDIDATE-MAIL: an override is answered with every string member it has'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'overrides' -> 'accountAccess.signIn.subject',
    '{"fi": "{appName}: kirjaudu"}'::jsonb,
    'CANDIDATE-MAIL: an account-access override is answered as stored'
  );

SELECT
  ok (
    NOT (
      (
        public.account_access_mail_settings (test_id ('project_a')) -> 'overrides'
      ) ? 'accountAccess.recovery.once'
    ),
    'CANDIDATE-MAIL: an override whose members are all non-strings is dropped'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%Julkaisija%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%publisherName%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%Sulje%',
    'CANDIDATE-MAIL: no other customisation reaches the answer'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          k
          ORDER BY
            k
        )
      FROM
        jsonb_object_keys(
          public.account_access_mail_settings (test_id ('project_a'))
        ) k
    ),
    ARRAY['branding', 'defaultLocale', 'overrides'],
    'CANDIDATE-MAIL: the answer has exactly the keys branding, defaultLocale and overrides'
  );

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'overrides' -> 'dynamic.appName' ->> 'sv',
    'Namn',
    'CANDIDATE-MAIL: service_role reads the mail settings'
  );

SELECT
  reset_role ();

UPDATE public.app_settings
SET
  customization = '{"translationOverrides": "not an object"}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'overrides',
    '{}'::jsonb,
    'CANDIDATE-MAIL: translationOverrides that is not an object gives an empty overrides object'
  );

UPDATE public.app_settings
SET
  customization = NULL
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'overrides',
    '{}'::jsonb,
    'CANDIDATE-MAIL: a NULL customisation gives an empty overrides object'
  );

DELETE FROM public.app_settings
WHERE
  project_id = test_id ('project_b');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_b')),
    '{"defaultLocale": "sv", "overrides": {}, "branding": {"theme": null, "logo": null}}'::jsonb,
    'CANDIDATE-MAIL: a project with no settings row answers its own default locale, empty overrides and null branding'
  );

SELECT
  is (
    public.account_access_mail_settings ('00000000-0000-0000-0000-00000000dead'::uuid),
    NULL::jsonb,
    'CANDIDATE-MAIL: an unknown project answers NULL'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.account_access_mail_settings(uuid)',
      'EXECUTE'
    ),
    'CANDIDATE-MAIL: anon cannot execute account_access_mail_settings'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'authenticated',
      'public.account_access_mail_settings(uuid)',
      'EXECUTE'
    ),
    'CANDIDATE-MAIL: authenticated cannot execute account_access_mail_settings'
  );

SELECT
  ok (
    has_function_privilege(
      'service_role',
      'public.account_access_mail_settings(uuid)',
      'EXECUTE'
    ),
    'CANDIDATE-MAIL: service_role can execute account_access_mail_settings'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.resolve_email_variables(uuid, uuid[], text, text)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'authenticated',
      'public.resolve_email_variables(uuid, uuid[], text, text)',
      'EXECUTE'
    )
    AND has_function_privilege(
      'service_role',
      'public.resolve_email_variables(uuid, uuid[], text, text)',
      'EXECUTE'
    ),
    'CANDIDATE-MAIL: resolve_email_variables stays executable by service_role alone'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
