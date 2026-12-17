-- 78-account-mail-branding.test.sql: the branding the account-access mails read, and who may write a project's branding
--
-- `account_access_mail_settings` answers, beside `defaultLocale` and `overrides`, a `branding` object with exactly two members: `theme`, the stored `customization.theme.light` object, and `logo`, the stored `customization.publisherLogo.path` string. Each is JSON null when it is absent or of another JSON type, and the other member is still answered. Nothing else of the customisation reaches the answer, so the fixture stores every other branding value (the dark theme, the font, the favicon, the dark logo, both posters, the publisher name, an unread translation override and an unknown root member) beside the answered ones, each carrying a marker the answer's text is searched for.
--
-- A project's branding is written through two doors: an UPDATE of `app_settings.customization`, which `admin_update_app_settings` admits for holders of `project.edit_app_settings`, and an upload under `<project>/project/` in `public-assets`, which `storage_path_can` maps to the same permission. Three non-holders are refused at both doors (an entity editor of the same project, a signed-in user with no grant, and the project admin of another project) and two holders are admitted (the project's admin and a project editor). An UPDATE refused by row-level security affects no row silently, so the refusal is asserted by its affected-row count and by the column read back as `postgres`.
--
-- The no-grant user and the project editor are an `auth.users` row each, plus one `grants` row for the editor, inserted as `postgres` inside this transaction and rolled back with it, as in 22-content-policies.test.sql. Both are impersonated with an empty grant array, which skips the fixture-agreement check of `set_test_user`.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, set_test_user, reset_role, test_id, test_user_id, test_user_grants)
-- - 106-app-settings.sql (app_settings.customization)
-- - 302-rls.sql (admin_update_app_settings)
-- - 400-storage.sql (project_insert_public_assets, storage_path_can)
-- - 502-email-helpers.sql (account_access_mail_settings)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (39);

SELECT
  create_test_data ();

CREATE OR REPLACE FUNCTION t78_affected (p_sql text) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  n integer;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

-- =====================================================================
-- Section I: the answered subset, and nothing else
-- =====================================================================
UPDATE public.app_settings
SET
  customization = '{
    "theme": {
      "light": {
        "primary": "#1a4b8c",
        "base-100": "#ffffff",
        "tint": "#e0ecf8",
        "overrides": {"primary-content": "#ffffff"}
      },
      "dark": {"primary": "#0dd0dd", "base-100": "#000000"}
    },
    "font": {"name": "Leakface Sans", "style": "sans"},
    "favicon": {"path": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/favicon-leak.png"},
    "publisherLogo": {
      "path": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/logo-light.png",
      "pathDark": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/logo-dark-leak.png"
    },
    "poster": {"path": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/voter-poster-leak.jpg"},
    "contestantPoster": {"path": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/contestant-poster-leak.jpg"},
    "publisherName": {"fi": "Julkaisija"},
    "translationOverrides": {
      "dynamic.appName": {"fi": "Nimi"},
      "accountAccess.signIn.subject": {"fi": "Aihe"},
      "other.key": {"fi": "Muu"}
    },
    "unknownRootMember": {"value": "unknown-root-leak"}
  }'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  set_config('role', 'service_role', true);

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
    'MAIL-BRANDING: the answer has exactly the keys branding, defaultLocale and overrides'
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
          public.account_access_mail_settings (test_id ('project_a')) -> 'branding'
        ) k
    ),
    ARRAY['logo', 'theme'],
    'MAIL-BRANDING: branding has exactly the keys logo and theme'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) #> '{branding,theme}',
    '{"primary": "#1a4b8c", "base-100": "#ffffff", "tint": "#e0ecf8", "overrides": {"primary-content": "#ffffff"}}'::jsonb,
    'MAIL-BRANDING: branding.theme is the stored light theme, its tint and overrides included'
  );

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) #> '{branding,logo}',
    '"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/logo-light.png"'::jsonb,
    'MAIL-BRANDING: branding.logo is the stored light logo path'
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
    'MAIL-BRANDING: the overrides beside the branding are still the app name and account-access keys'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%#0dd0dd%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%"dark"%',
    'MAIL-BRANDING: the dark theme does not reach the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%logo-dark-leak%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%pathDark%',
    'MAIL-BRANDING: the dark logo does not reach the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%Leakface%',
    'MAIL-BRANDING: the font does not reach the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%favicon-leak%',
    'MAIL-BRANDING: the favicon does not reach the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%voter-poster-leak%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%contestant-poster-leak%',
    'MAIL-BRANDING: neither poster reaches the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%Julkaisija%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%publisherName%',
    'MAIL-BRANDING: the publisher name does not reach the answer'
  );

SELECT
  ok (
    public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%other.key%'
    AND public.account_access_mail_settings (test_id ('project_a'))::text NOT LIKE '%unknown-root-leak%',
    'MAIL-BRANDING: an unread override and an unknown root member do not reach the answer'
  );

-- =====================================================================
-- Section II: a member of another JSON type is answered as null
-- =====================================================================
SELECT
  reset_role ();

UPDATE public.app_settings
SET
  customization = '{"theme": "#1a4b8c", "publisherLogo": {"path": "p/logo.png"}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": null, "logo": "p/logo.png"}'::jsonb,
    'MAIL-BRANDING: a theme stored as a string answers a null theme beside the logo'
  );

UPDATE public.app_settings
SET
  customization = '{"theme": {"light": ["#1a4b8c"]}, "publisherLogo": {"path": "p/logo.png"}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": null, "logo": "p/logo.png"}'::jsonb,
    'MAIL-BRANDING: a light theme stored as an array answers a null theme beside the logo'
  );

UPDATE public.app_settings
SET
  customization = '{"theme": {"light": {"primary": "#1a4b8c"}}, "publisherLogo": {"path": 7}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": {"primary": "#1a4b8c"}, "logo": null}'::jsonb,
    'MAIL-BRANDING: a logo path stored as a number answers a null logo beside the theme'
  );

UPDATE public.app_settings
SET
  customization = '{"theme": {"light": {"primary": "#1a4b8c"}}, "publisherLogo": null}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": {"primary": "#1a4b8c"}, "logo": null}'::jsonb,
    'MAIL-BRANDING: a publisher logo stored as JSON null answers a null logo beside the theme'
  );

UPDATE public.app_settings
SET
  customization = '"not an object"'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": null, "logo": null}'::jsonb,
    'MAIL-BRANDING: a customisation that is not an object answers a null theme and logo'
  );

-- =====================================================================
-- Section III: no branding stored, and no project
-- =====================================================================
UPDATE public.app_settings
SET
  customization = '{}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": null, "logo": null}'::jsonb,
    'MAIL-BRANDING: an empty customisation answers a null theme and logo'
  );

UPDATE public.app_settings
SET
  customization = NULL
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_a')) -> 'branding',
    '{"theme": null, "logo": null}'::jsonb,
    'MAIL-BRANDING: a NULL customisation answers a null theme and logo'
  );

DELETE FROM public.app_settings
WHERE
  project_id = test_id ('project_b');

SELECT
  is (
    public.account_access_mail_settings (test_id ('project_b')) -> 'branding',
    '{"theme": null, "logo": null}'::jsonb,
    'MAIL-BRANDING: a project with no settings row answers a null theme and logo'
  );

SELECT
  is (
    public.account_access_mail_settings ('00000000-0000-0000-0000-00000000dead'::uuid),
    NULL::jsonb,
    'MAIL-BRANDING: an unknown project still answers NULL'
  );

-- =====================================================================
-- Section IV: only the service role may call it
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    $$SELECT public.account_access_mail_settings ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid)$$,
    '42501',
    NULL,
    'MAIL-BRANDING: anon cannot call account_access_mail_settings'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    $$SELECT public.account_access_mail_settings ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid)$$,
    '42501',
    NULL,
    'MAIL-BRANDING: authenticated, even the project''s admin, cannot call account_access_mail_settings'
  );

-- =====================================================================
-- Section V: who may write a project's branding
--
-- Project A's customisation is reset to a known value; each non-holder's UPDATE would replace it with a `hijack` theme. The storage INSERT names a branding upload under project A's project-level path.
-- =====================================================================
SELECT
  reset_role ();

UPDATE public.app_settings
SET
  customization = '{"theme": {"light": {"primary": "#1a4b8c"}}}'::jsonb
WHERE
  project_id = test_id ('project_a');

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
    'cccccccc-cccc-cccc-cccc-0000000078a1',
    '00000000-0000-0000-0000-000000000000',
    'branding_nogrant@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  ),
  (
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    '00000000-0000-0000-0000-000000000000',
    'branding_editor_a@test.com',
    crypt ('testpass', gen_salt ('bf')),
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  );

INSERT INTO
  grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

-- V.1 candidate_a: an entity editor in project A
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  is (
    t78_affected (
      $$UPDATE public.app_settings SET customization = '{"theme": {"light": {"primary": "#hijack"}}}'::jsonb WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$
    ),
    0,
    'MAIL-BRANDING: candidate_a, an entity editor of the project, updates no app_settings row'
  );

SELECT
  throws_ok (
    $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/00000000-0000-0000-0000-0000000078c1.png')$$,
    '42501',
    NULL,
    'MAIL-BRANDING: candidate_a cannot upload under the project''s branding path'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"theme": {"light": {"primary": "#1a4b8c"}}}'::jsonb,
    'MAIL-BRANDING: the customisation is unchanged after candidate_a''s update'
  );

-- V.2 a signed-in user with no grant
SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000078a1',
    '[]'::jsonb
  );

SELECT
  is (
    t78_affected (
      $$UPDATE public.app_settings SET customization = '{"theme": {"light": {"primary": "#hijack"}}}'::jsonb WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$
    ),
    0,
    'MAIL-BRANDING: a user with no grant updates no app_settings row'
  );

SELECT
  throws_ok (
    $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/00000000-0000-0000-0000-0000000078c2.png')$$,
    '42501',
    NULL,
    'MAIL-BRANDING: a user with no grant cannot upload under the project''s branding path'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"theme": {"light": {"primary": "#1a4b8c"}}}'::jsonb,
    'MAIL-BRANDING: the customisation is unchanged after the no-grant user''s update'
  );

-- V.3 admin_b: the project admin of project B, on project A
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_b'),
    test_user_grants ('admin_b')
  );

SELECT
  is (
    t78_affected (
      $$UPDATE public.app_settings SET customization = '{"theme": {"light": {"primary": "#hijack"}}}'::jsonb WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$
    ),
    0,
    'MAIL-BRANDING: admin_b, the admin of another project, updates no app_settings row of project A'
  );

SELECT
  throws_ok (
    $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/00000000-0000-0000-0000-0000000078c3.png')$$,
    '42501',
    NULL,
    'MAIL-BRANDING: admin_b cannot upload under project A''s branding path'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"theme": {"light": {"primary": "#1a4b8c"}}}'::jsonb,
    'MAIL-BRANDING: the customisation is unchanged after admin_b''s update'
  );

-- V.4 admin_a: the project admin of project A
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    t78_affected (
      $$UPDATE public.app_settings SET customization = '{"theme": {"light": {"primary": "#2a5b9c"}}}'::jsonb WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$
    ),
    1,
    'MAIL-BRANDING: admin_a, the project''s admin, updates its app_settings row'
  );

SELECT
  lives_ok (
    $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/00000000-0000-0000-0000-0000000078c4.png')$$,
    'MAIL-BRANDING: admin_a uploads under the project''s branding path'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"theme": {"light": {"primary": "#2a5b9c"}}}'::jsonb,
    'MAIL-BRANDING: admin_a''s update is stored'
  );

-- V.5 a project editor of project A
SELECT
  set_test_user (
    'authenticated',
    'cccccccc-cccc-cccc-cccc-0000000078e1',
    '[]'::jsonb
  );

SELECT
  is (
    t78_affected (
      $$UPDATE public.app_settings SET customization = '{"theme": {"light": {"primary": "#3a6bac"}}}'::jsonb WHERE project_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$
    ),
    1,
    'MAIL-BRANDING: a project editor updates its project''s app_settings row'
  );

SELECT
  lives_ok (
    $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/00000000-0000-0000-0000-0000000078c5.png')$$,
    'MAIL-BRANDING: a project editor uploads under its project''s branding path'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        customization
      FROM
        public.app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"theme": {"light": {"primary": "#3a6bac"}}}'::jsonb,
    'MAIL-BRANDING: the project editor''s update is stored'
  );

-- The uploads the holders made are the two rows under the branding path, so a refused INSERT left nothing behind.
SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        storage.objects
      WHERE
        bucket_id = 'public-assets'
        AND name LIKE 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/project/branding/%'
    ),
    2,
    'MAIL-BRANDING: only the two holders'' uploads exist under the branding path'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
