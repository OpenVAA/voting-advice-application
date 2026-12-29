-- 95-per-project-settings.test.sql: two projects, each answered its own settings by every reader of them
--
-- WHAT IS PINNED. Project A and project B store different registration modes, mail overrides, app names and branding, and project A alone stores a mail display name, an explicit contact and analytics settings. Each reader answers each project its own: `identity_provider_entity_types` and `private.registration_mode_allowed_in` (bank-ID identification is enabled per project by the stored `registrationModes`, with no key of its own), `account_access_mail_settings` (the overrides, the light theme and logo, the display name and the public contact every account mail reads) and `get_public_app_settings` (the analytics switch and modes, and the branding). The display name is answered only when it passes the rule that keeps it out of a header unharmed: 1 to 64 characters, no control character (C0, DEL or C1), none of `<`, `>`, `"` and backslash, not made of white space alone as JavaScript's `trim` reads it; the vectors are the ones the TypeScript `isMailSenderName` is tested with. The contact is only the project's explicit `admin.email`: a project admin who opted in to support-request notifications is never answered as it, and their address appears nowhere in the mail settings.
--
-- WHY EVERY ASSERTION BELOW IS NON-VACUOUS. Every value project A answers differs from project B's, so an answer read from the wrong project fails. Project B serves candidates with another mode, so its empty identity-provider answer is the mode rule and not an unserved type. Each refused display name is stored in turn on a project whose accepted name has just been answered, and the accepted vectors include 64 two-byte characters, so a byte count would refuse it. The opted-in admin is asserted to be a live recipient of the project before their address is asserted absent from the mail settings.
--
-- Every assertion's description begins with `PER-PROJECT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, reset_role)
-- - 106-app-settings.sql (app_settings, get_public_app_settings)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 301-auth-functions.sql (private.registration_mode_allowed_in, identity_provider_entity_types)
-- - 502-email-helpers.sql (account_access_mail_settings)
-- - 512-project-settings-rpcs.sql (project_admin_contact, private.project_contact_recipients)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (43);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE app_settings
SET
  settings = '{
    "contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["identity_provider", "email"]}}},
    "mail": {"senderName": "Vaalikone A"},
    "admin": {"email": "contact-a@example.org"},
    "analytics": {"enabled": false, "consentMode": "free", "visitIdMode": "none"}
  }'::jsonb,
  customization = '{
    "translationOverrides": {
      "dynamic.appName": {"fi": "Vaalikone A"},
      "accountAccess.signIn.subject": {"fi": "A: kirjaudu"}
    },
    "theme": {"light": {"primary": "#6b2d7a", "secondary": "#333333", "accent": "#444444", "neutral": "#222222", "base-100": "#ffffff", "warning": "#a83232"}},
    "publisherLogo": {"path": "a/logo.png"},
    "publisherName": {"fi": "Julkaisija A"}
  }'::jsonb
WHERE
  project_id = test_id ('project_a');

UPDATE app_settings
SET
  settings = '{
    "contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email"]}}}
  }'::jsonb,
  customization = '{
    "translationOverrides": {
      "dynamic.appName": {"sv": "Valkompass B"},
      "accountAccess.signIn.subject": {"sv": "B: logga in"}
    },
    "theme": {"light": {"primary": "#004d40", "secondary": "#333333", "accent": "#444444", "neutral": "#222222", "base-100": "#ffffff", "warning": "#a83232"}},
    "publisherLogo": {"path": "b/logo.png"},
    "publisherName": {"sv": "Utgivare B"}
  }'::jsonb
WHERE
  project_id = test_id ('project_b');

-- One reader's answer as the service role, the account mails' and the identity callback's caller.
CREATE FUNCTION pg_temp.mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM set_config('role', 'service_role', true);
  v_answer := public.account_access_mail_settings(p_project_id);
  PERFORM set_config('role', 'postgres', true);
  RETURN v_answer;
END;
$fn$;

CREATE FUNCTION pg_temp.idp_types (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer text[];
BEGIN
  PERFORM set_config('role', 'service_role', true);
  v_answer := public.identity_provider_entity_types(p_project_id);
  PERFORM set_config('role', 'postgres', true);
  RETURN v_answer;
END;
$fn$;

-- Store a display name on project A, as the owner, and answer what the mail settings make of it.
CREATE FUNCTION pg_temp.sender_name_of (p_value jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
BEGIN
  UPDATE public.app_settings
  SET settings = jsonb_set(settings, '{mail,senderName}', p_value)
  WHERE project_id = test_id ('project_a');
  RETURN pg_temp.mail_settings (test_id ('project_a')) -> 'senderName';
END;
$fn$;

-- =====================================================================
-- Bank-ID identification: the stored registration modes of each project
-- =====================================================================
SELECT
  is (
    pg_temp.idp_types (test_id ('project_a')),
    ARRAY['candidate'],
    'PER-PROJECT: project A, whose candidates may register with identity_provider, answers candidate to the identity callback'
  );

SELECT
  is (
    pg_temp.idp_types (test_id ('project_b')),
    ARRAY[]::text[],
    'PER-PROJECT: project B, whose candidates may register with email alone, answers no type to the identity callback'
  );

SELECT
  is (
    private.registration_mode_allowed_in (
      (
        SELECT
          settings
        FROM
          app_settings
        WHERE
          project_id = test_id ('project_a')
      ),
      'candidate',
      'identity_provider'
    ),
    true,
    'PER-PROJECT: the registration-mode rule allows identity_provider for a candidate under project A''s stored settings'
  );

SELECT
  is (
    private.registration_mode_allowed_in (
      (
        SELECT
          settings
        FROM
          app_settings
        WHERE
          project_id = test_id ('project_b')
      ),
      'candidate',
      'identity_provider'
    ),
    false,
    'PER-PROJECT: the registration-mode rule refuses identity_provider for a candidate under project B''s stored settings'
  );

-- =====================================================================
-- Message overrides: each project's mails read its own
-- =====================================================================
SELECT
  is (
    pg_temp.mail_settings (test_id ('project_a')) -> 'overrides',
    '{"dynamic.appName": {"fi": "Vaalikone A"}, "accountAccess.signIn.subject": {"fi": "A: kirjaudu"}}'::jsonb,
    'PER-PROJECT: project A''s mail settings hold its own app name and subject override, and none of project B''s'
  );

SELECT
  is (
    pg_temp.mail_settings (test_id ('project_b')) -> 'overrides',
    '{"dynamic.appName": {"sv": "Valkompass B"}, "accountAccess.signIn.subject": {"sv": "B: logga in"}}'::jsonb,
    'PER-PROJECT: project B''s mail settings hold its own app name and subject override, and none of project A''s'
  );

-- =====================================================================
-- The mail display name
-- =====================================================================
SELECT
  is (
    pg_temp.mail_settings (test_id ('project_a')) -> 'senderName',
    '"Vaalikone A"'::jsonb,
    'PER-PROJECT: project A''s mail settings answer its stored display name'
  );

SELECT
  is (
    pg_temp.mail_settings (test_id ('project_b')) -> 'senderName',
    'null'::jsonb,
    'PER-PROJECT: project B, which stores no display name, answers a JSON null'
  );

-- Settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    pg_temp.sender_name_of (to_jsonb(v.value)),
    'null'::jsonb,
    'PER-PROJECT: a display name ' || v.label || ' is answered null'
  )
FROM
  (
    VALUES
      (1, 'that is empty', ''),
      (2, 'that is blank', '   '),
      (3, 'of 65 characters', repeat('a', 65)),
      (4, 'holding CR LF and a header', E'a\r\nBcc: x@y'),
      (5, 'holding LF', E'a\nb'),
      (6, 'holding a tab', E'a\tb'),
      (7, 'holding a double quote', 'a"b'),
      (8, 'holding angle brackets', '<x>'),
      (9, 'holding a backslash', E'a\\b'),
      (10, 'holding DEL', U&'a\007Fb'),
      (11, 'holding the C1 control NEL', U&'a\0085b'),
      (12, 'holding the C1 control CSI', U&'a\009Bb'),
      (13, 'of no-break spaces alone', U&'\00A0\00A0'),
      (14, 'of an ideographic space alone', U&'\3000'),
      (15, 'of a line separator alone', U&'\2028'),
      (
        16,
        'of a byte-order mark and a space',
        U&'\FEFF '
      )
  ) AS v (n, label, value)
ORDER BY
  v.n;

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    pg_temp.sender_name_of (to_jsonb(v.value)),
    to_jsonb(v.value),
    'PER-PROJECT: a display name ' || v.label || ' is answered as stored'
  )
FROM
  (
    VALUES
      (1, 'with a digit and a space', 'Vaalikone 2027'),
      (
        2,
        'with letters outside ASCII and a dash',
        'Äänestäjä – VAA'
      ),
      (3, 'of one character', 'a'),
      (4, 'of 64 characters', repeat('a', 64)),
      (5, 'of 64 two-byte characters', repeat('ä', 64)),
      (
        6,
        'with a no-break space inside',
        U&'Vaali\00A0kone'
      ),
      (
        7,
        'of a zero-width space, which is not white space',
        U&'\200B'
      )
  ) AS v (n, label, value)
ORDER BY
  v.n;

-- Settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    pg_temp.sender_name_of ('42'::jsonb),
    'null'::jsonb,
    'PER-PROJECT: a display name stored as a number is answered null'
  );

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

-- =====================================================================
-- The public contact
-- =====================================================================
SELECT
  is (
    pg_temp.mail_settings (test_id ('project_a')) -> 'adminContact',
    '{"email": "contact-a@example.org"}'::jsonb,
    'PER-PROJECT: project A''s mail settings answer its explicit contact, exactly'
  );

SELECT
  is (
    pg_temp.mail_settings (test_id ('project_b')) -> 'adminContact',
    'null'::jsonb,
    'PER-PROJECT: project B, which stores no contact, answers a JSON null, so the mail falls back to the deployment''s contact'
  );

-- Project A loses its explicit contact, and its admin opts in to support-request notifications with a confirmed address.
UPDATE app_settings
SET
  settings = settings #- '{admin,email}'
WHERE
  project_id = test_id ('project_a');

UPDATE auth.users
SET
  email_confirmed_at = now()
WHERE
  id = test_user_id ('admin_a');

INSERT INTO
  private.admin_contact_opt_ins (project_id, user_id)
VALUES
  (test_id ('project_a'), test_user_id ('admin_a'));

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com'],
    'PER-PROJECT: project A''s admin who opted in is a recipient of its support requests'
  );

SELECT
  is (
    pg_temp.mail_settings (test_id ('project_a')) -> 'adminContact',
    'null'::jsonb,
    'PER-PROJECT: with no explicit contact, project A answers a JSON null and not the admin who opted in'
  );

SELECT
  ok (
    pg_temp.mail_settings (test_id ('project_a'))::text NOT LIKE '%admin_a@test.com%',
    'PER-PROJECT: the address of the admin who opted in appears nowhere in project A''s mail settings'
  );

-- =====================================================================
-- The analytics switch and modes
-- =====================================================================
SELECT
  set_config('role', 'anon', true);

SELECT
  is (
    get_public_app_settings (test_id ('project_a')) -> 'analytics',
    '{"trackEvents": null, "enabled": false, "consentMode": "free", "visitIdMode": "none"}'::jsonb,
    'PER-PROJECT: project A''s public settings answer its stored analytics switch and modes'
  );

SELECT
  is (
    get_public_app_settings (test_id ('project_b')) -> 'analytics',
    '{"trackEvents": null, "enabled": null, "consentMode": null, "visitIdMode": null}'::jsonb,
    'PER-PROJECT: project B, which stores no analytics settings, answers each of them null'
  );

SELECT
  reset_role ();

-- =====================================================================
-- The branding of the mails and of the entry screens
-- =====================================================================
SELECT
  is (
    pg_temp.mail_settings (test_id ('project_a')) -> 'branding',
    '{"lightTheme": {"primary": "#6b2d7a", "secondary": "#333333", "accent": "#444444", "neutral": "#222222", "base-100": "#ffffff", "warning": "#a83232"}, "lightLogoPath": "a/logo.png", "lightLogoPathByLocale": {}}'::jsonb,
    'PER-PROJECT: project A''s mails are drawn in project A''s light theme and logo'
  );

SELECT
  is (
    pg_temp.mail_settings (test_id ('project_b')) -> 'branding',
    '{"lightTheme": {"primary": "#004d40", "secondary": "#333333", "accent": "#444444", "neutral": "#222222", "base-100": "#ffffff", "warning": "#a83232"}, "lightLogoPath": "b/logo.png", "lightLogoPathByLocale": {}}'::jsonb,
    'PER-PROJECT: project B''s mails are drawn in project B''s light theme and logo'
  );

SELECT
  is (
    ARRAY(
      SELECT
        jsonb_build_array(
          s.answer #> '{theme,light,primary}',
          s.answer #> '{publisherLogo,path}',
          s.answer -> 'publisherName'
        )
      FROM
        unnest(
          ARRAY[test_id ('project_a'), test_id ('project_b')]
        ) WITH ORDINALITY AS p (id, n),
        LATERAL (
          SELECT
            public.get_public_app_settings (p.id) -> 'customization' AS answer
        ) s
      ORDER BY
        p.n
    ),
    ARRAY[
      '["#6b2d7a", "a/logo.png", {"fi": "Julkaisija A"}]'::jsonb,
      '["#004d40", "b/logo.png", {"sv": "Utgivare B"}]'::jsonb
    ],
    'PER-PROJECT: get_public_app_settings answers each project its own theme, logo and publisher name'
  );

-- =====================================================================
-- An unknown project
-- =====================================================================
SELECT
  is (
    pg_temp.mail_settings ('0badc0de-0000-4000-8000-000000000090'::uuid),
    NULL::jsonb,
    'PER-PROJECT: an id that names no project answers no mail settings'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
