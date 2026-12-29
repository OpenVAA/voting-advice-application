-- 63-candidate-mail-locale.test.sql: the locale a candidate's mail is written in, and the settings the account-access mails read
--
-- A mass mail (521-admin-mailing-rpcs.sql) is written in a recipient's stored `preferred_locale` only when it is a well-formed locale code (`^[a-z]{2,3}(-[A-Z]{2})?$`): any signed-in user can write their own user metadata through the auth API, so the stored value is not trusted. When none is stored, the stored value is empty or it is malformed, the project's `default_locale` is taken instead, never a hard-coded `en`. A localized name is answered by locale with no fallback between locales, whatever the recipient's own, because the sender of the mail chooses its one language. To tell the project default apart from `en`, project A's default locale is set to `fi` and the candidate's constituency and election names are given `en` and `fi` entries only.
--
-- `account_access_mail_settings` answers a project's default locale, its stored locale subset and only the translation overrides the account-access mails read (`dynamic.appName` and the keys starting `accountAccess.`), each an object of locale to text with non-string members dropped and an emptied object dropped; beside them it answers a `branding` object, which 78-account-mail-branding.test.sql pins, and the sender's name and public contact, which 95-per-project-settings.test.sql pins, and nothing else of the customisation. It answers NULL for an unknown project and an empty `overrides` object for a project with no settings row or no overrides.
--
-- Section III calls the settings reader directly; on a schema without it the file stops there, after Sections I and II have reported. Every assertion's description begins with `CANDIDATE-MAIL: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, reset_role)
-- - 100-tenancy.sql (projects.default_locale)
-- - 106-app-settings.sql (app_settings.customization)
-- - 502-email-helpers.sql (account_access_mail_settings)
-- - 521-admin-mailing-rpcs.sql (private.mailing_addresses, private.mailing_locale, private.mailing_variables)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (22);

SELECT
  create_test_data ();

-- The file stores settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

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
-- Section I: the recipient's locale, and the names by locale
-- =====================================================================
-- The language a mail to candidate_a is written in.
CREATE FUNCTION pg_temp.mail_locale () RETURNS text LANGUAGE sql AS $fn$
  SELECT private.mailing_locale(test_id('project_a'), a.preferred_locale)
  FROM private.mailing_addresses(test_id('project_a'), 'message', 'candidate', ARRAY[test_id('candidate_a')]) a;
$fn$;

-- One localized name a mail to candidate_a can hold.
CREATE FUNCTION pg_temp.mail_name (p_key text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT v.variables -> p_key
  FROM private.mailing_variables(test_id('project_a'), 'candidate', ARRAY[test_id('candidate_a')]) v;
$fn$;

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "sv"}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    pg_temp.mail_locale (),
    'sv',
    'CANDIDATE-MAIL: a stored, well-formed preferred_locale is answered as stored'
  );

SELECT
  is (
    pg_temp.mail_name ('nomination.constituency.name'),
    '{"en": "Constituency A", "fi": "Vaalipiiri A"}'::jsonb,
    'CANDIDATE-MAIL: a constituency name lacking the recipient''s locale is answered by locale, with no text in another language put in its place'
  );

SELECT
  is (
    pg_temp.mail_name ('nomination.election.name'),
    '{"en": "Election A", "fi": "Vaali A"}'::jsonb,
    'CANDIDATE-MAIL: an election name lacking the recipient''s locale is answered by locale, with no text in another language put in its place'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": "sv-FI"}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    pg_temp.mail_locale (),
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
    pg_temp.mail_locale (),
    'fi',
    'CANDIDATE-MAIL: with no preferred_locale stored, the project''s default locale is answered'
  );

UPDATE auth.users
SET
  raw_user_meta_data = '{"preferred_locale": ""}'::jsonb
WHERE
  id = test_user_id ('candidate_a');

SELECT
  is (
    pg_temp.mail_locale (),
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
    pg_temp.mail_locale (),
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
    pg_temp.mail_locale (),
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
    pg_temp.mail_locale (),
    'fi',
    'CANDIDATE-MAIL: a stored preferred_locale that is not a string gives the project''s default locale'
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

-- =====================================================================
-- Section III: the mail settings reader and its privileges
-- =====================================================================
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
    ARRAY[
      'adminContact',
      'branding',
      'defaultLocale',
      'locales',
      'overrides',
      'senderName'
    ],
    'CANDIDATE-MAIL: the answer has exactly the keys adminContact, branding, defaultLocale, locales, overrides and senderName'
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
    '{"defaultLocale": "sv", "locales": null, "overrides": {}, "branding": {"lightTheme": null, "lightLogoPath": null, "lightLogoPathByLocale": {}}, "senderName": null, "adminContact": null}'::jsonb,
    'CANDIDATE-MAIL: a project with no settings row answers its own default locale, no locale subset, empty overrides, null branding, and no display name or contact'
  );

SELECT
  is (
    public.account_access_mail_settings ('00000000-0000-0000-0000-00000000dead'::uuid),
    NULL::jsonb,
    'CANDIDATE-MAIL: an unknown project answers NULL'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
