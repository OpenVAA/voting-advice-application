-- 89-admin-contact.test.sql: a project admin's opt-in to the project's support notifications, its recipients, and the project's public contact
--
-- Section 1 asserts the opt-in table and its writer: `private.admin_contact_opt_ins` is out of every API role's reach, and `public.set_admin_contact_opt_in` writes only the caller's own row, only for a holder of a direct project-admin grant on the project, whose grant row it locks against a concurrent deletion; a project editor, an account admin, a global admin, an admin of another project and anon are refused with 42501 and write nothing, and a NULL argument is 22023.
--
-- Section 2 asserts the audit row: each opt-in or opt-out that changes the state writes one `contact.opt_in` row naming the caller, with `{opted_in}` in its details and no address anywhere in the rows this file writes.
--
-- Section 3 asserts the recipients, `private.project_contact_recipients`: no API role executes it; it lists the opted-in admins in the order they opted in, then by user id; the explicit contact is not one of them; a project's list is its own; an admin whose last project-admin grant is deleted, or updated into another grant, leaves the list and loses the opt-in, so an admin granted again is listed only after opting in again, while deleting another grant of theirs leaves the opt-in; an unconfirmed or placeholder address is left out.
--
-- Section 4 asserts the public contact, `public.project_admin_contact`: the project's explicit `admin.email` when it passes the zod address rule, else NULL, a value that would inject mailto: parameters included, whoever has opted in; an unknown and a NULL id answer NULL; the service role reads it.
--
-- Section 5 is the leak test: with two admins opted in, nothing anon or a project editor reads (the settings rows, get_public_app_settings, project_admin_contact with and without an explicit contact) holds either address, and both are refused the recipients and admin_project_people.
--
-- Every assertion's description begins with `CONTACT: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 110-admin-audit-log.sql (public.admin_audit_log)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 106-app-settings.sql (public.app_settings, get_public_app_settings)
-- - 511-access-rpcs.sql (admin_project_people)
-- - 512-project-settings-rpcs.sql (set_admin_contact_opt_in, private.project_contact_recipients, project_admin_contact, end_admin_contact_opt_in)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (102);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Two identities beside the fixture's, both with confirmed addresses: a second project admin of project A and a project editor of project A.
CREATE FUNCTION pg_temp.uid (p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE p_name
    WHEN 'admin_a2' THEN 'cccccccc-cccc-cccc-cccc-000000000891'::uuid
    WHEN 'project_editor_a' THEN 'cccccccc-cccc-cccc-cccc-000000000892'::uuid
    ELSE test_user_id (p_name)
  END;
$fn$;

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
SELECT
  pg_temp.uid (u.n),
  '00000000-0000-0000-0000-000000000000',
  u.e,
  '',
  'authenticated',
  'authenticated',
  now(),
  '{}'::jsonb,
  '{}'::jsonb,
  now(),
  now()
FROM
  (
    VALUES
      ('admin_a2', 'contact_admin_a2@test.com'),
      ('project_editor_a', 'contact_editor_a@test.com')
  ) AS u (n, e);

INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    pg_temp.uid ('admin_a2'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  ),
  (
    pg_temp.uid ('project_editor_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

UPDATE auth.users
SET
  email_confirmed_at = now()
WHERE
  id IN (
    test_user_id ('admin_a'),
    pg_temp.uid ('admin_a2')
  );

-- The opt-in rows of a project, read as the owner.
CREATE FUNCTION pg_temp.opt_ins (p_project_id uuid, p_user_id uuid) RETURNS bigint LANGUAGE sql AS $fn$
  SELECT count(*) FROM private.admin_contact_opt_ins o WHERE o.project_id = p_project_id AND o.user_id = p_user_id;
$fn$;

-- =====================================================================
-- Section 1: the opt-in table and its writer
-- =====================================================================
SELECT
  has_table (
    'private',
    'admin_contact_opt_ins',
    'CONTACT: private.admin_contact_opt_ins exists'
  );

SELECT
  is (
    has_table_privilege(r.role, 'private.admin_contact_opt_ins', p.priv),
    false,
    format(
      'CONTACT: %s holds no %s on private.admin_contact_opt_ins',
      r.role,
      p.priv
    )
  )
FROM
  (
    VALUES
      (1, 'anon'),
      (2, 'authenticated'),
      (3, 'service_role')
  ) AS r (n, role)
  CROSS JOIN (
    VALUES
      (1, 'SELECT'),
      (2, 'INSERT'),
      (3, 'UPDATE'),
      (4, 'DELETE')
  ) AS p (n, priv)
ORDER BY
  r.n,
  p.n;

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    'CONTACT: a project admin of project A opts in'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    1::bigint,
    'CONTACT: the opt-in is one row of project A for that admin'
  );

-- Moved into the past, so a second opt-in that rewrote the time would show.
UPDATE private.admin_contact_opt_ins
SET
  opted_in_at = '2020-01-01T00:00:00Z'
WHERE
  project_id = test_id ('project_a')
  AND user_id = test_user_id ('admin_a');

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    'CONTACT: opting in again lives'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        array_agg(o.opted_in_at)
      FROM
        private.admin_contact_opt_ins o
      WHERE
        o.project_id = test_id ('project_a')
        AND o.user_id = test_user_id ('admin_a')
    ),
    ARRAY['2020-01-01T00:00:00Z'::timestamptz],
    'CONTACT: opting in again leaves one row with the first opt-in time'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, false)$$,
      test_id ('project_a')
    ),
    'CONTACT: the project admin opts out'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: opting out deletes the row'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  lives_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, false)$$,
      test_id ('project_a')
    ),
    'CONTACT: opting out again lives'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: opting out again changes nothing'
  );

-- The grant the check relies on is locked against deletion until the caller's transaction ends, so a grant deleted concurrently cannot leave behind an opt-in its deletion trigger did not see. A row lock taken by this transaction shows as its id in the row's xmax.
CREATE FUNCTION pg_temp.grant_xmax_is_ours (p_user_id uuid) RETURNS boolean LANGUAGE sql AS $fn$
  SELECT g.xmax = pg_current_xact_id()::text::xid
  FROM public.grants g
  WHERE g.user_id = p_user_id AND g.scope = 'project' AND g.role = 'admin' AND g.target_id = test_id ('project_a');
$fn$;

SELECT
  is (
    pg_temp.grant_xmax_is_ours (pg_temp.uid ('admin_a2')),
    false,
    'CONTACT: before the call, the second admin''s grant on project A carries no lock of this transaction'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('admin_a2'));

SELECT
  public.set_admin_contact_opt_in (test_id ('project_a'), false);

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.grant_xmax_is_ours (pg_temp.uid ('admin_a2')),
    true,
    'CONTACT: the call locks the project-admin grant it checked, even when it changes nothing'
  );

-- The callers who hold no direct project-admin grant on project A, though each reaches it.
SELECT
  set_test_user ('authenticated', pg_temp.uid ('project_editor_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: a project editor of project A cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('account_admin_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: an admin of project A''s account cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('super_admin'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: a global admin cannot opt in'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_b')
    ),
    '42501',
    NULL,
    'CONTACT: a project admin of project A cannot opt in for project B'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (NULL, true)$$
    ),
    '22023',
    NULL,
    'CONTACT: a NULL project is refused with 22023'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, NULL)$$,
      test_id ('project_a')
    ),
    '22023',
    NULL,
    'CONTACT: a NULL choice is refused with 22023'
  );

SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.set_admin_contact_opt_in (%L, true)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'CONTACT: anon cannot opt in'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.admin_contact_opt_ins
    ),
    0::bigint,
    'CONTACT: no refused call wrote a row'
  );

-- =====================================================================
-- Section 2: the audit row
-- =====================================================================
-- Section 1 opted admin_a in, repeated it, opted out and repeated that: two changes of the state.
SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
    ),
    2::bigint,
    'CONTACT: the two changes wrote two contact.opt_in rows, the repeats and the refusals none'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
        AND l.project_id = test_id ('project_a')
        AND l.subject_user_id = test_user_id ('admin_a')
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'::text[]
        AND l.account_id IS NULL
        AND l.entity_id IS NULL
        AND l.details = '{"opted_in": true}'::jsonb
    ),
    1::bigint,
    'CONTACT: the opt-in wrote one row of project A naming the admin as actor and subject, with details {"opted_in": true}'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.action = 'contact.opt_in'
        AND l.project_id = test_id ('project_a')
        AND l.subject_user_id = test_user_id ('admin_a')
        AND l.actor_id = test_user_id ('admin_a')
        AND l.fields = '{}'::text[]
        AND l.details = '{"opted_in": false}'::jsonb
    ),
    1::bigint,
    'CONTACT: the opt-out wrote one row with details {"opted_in": false}'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        public.admin_audit_log l
      WHERE
        l.created_at = now()
        AND (
          l.details::text LIKE '%@%'
          OR array_to_string(l.fields, ',') LIKE '%@%'
        )
    ),
    0::bigint,
    'CONTACT: no row of the log this file wrote holds an address'
  );

-- =====================================================================
-- Section 3: the recipients of the project's support notifications
-- =====================================================================
SELECT
  is (
    has_function_privilege(
      r.role,
      'private.project_contact_recipients(uuid)',
      'EXECUTE'
    ),
    false,
    format(
      'CONTACT: %s cannot execute private.project_contact_recipients',
      r.role
    )
  )
FROM
  (
    VALUES
      (1, 'anon'),
      (2, 'authenticated'),
      (3, 'service_role')
  ) AS r (n, role)
ORDER BY
  r.n;

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    '{}'::text[],
    'CONTACT: with nobody opted in, project A has no recipient'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  public.set_admin_contact_opt_in (test_id ('project_a'), true);

SELECT
  reset_role ();

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com'],
    'CONTACT: the opted-in project admin is project A''s one recipient'
  );

SELECT
  set_test_user ('authenticated', pg_temp.uid ('admin_a2'));

SELECT
  public.set_admin_contact_opt_in (test_id ('project_a'), true);

SELECT
  reset_role ();

-- One transaction has one now(), so the opt-in times are set by hand: the first admin opted in first.
CREATE FUNCTION pg_temp.opted_in_at (p_user_id uuid, p_at timestamptz) RETURNS void LANGUAGE sql AS $fn$
  UPDATE private.admin_contact_opt_ins SET opted_in_at = p_at WHERE project_id = test_id ('project_a') AND user_id = p_user_id;
$fn$;

SELECT
  pg_temp.opted_in_at (test_user_id ('admin_a'), '2020-01-01T00:00:00Z'),
  pg_temp.opted_in_at (pg_temp.uid ('admin_a2'), '2020-01-02T00:00:00Z');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com', 'contact_admin_a2@test.com'],
    'CONTACT: the recipients are listed in the order they opted in'
  );

SELECT
  pg_temp.opted_in_at (test_user_id ('admin_a'), '2020-01-03T00:00:00Z');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['contact_admin_a2@test.com', 'admin_a@test.com'],
    'CONTACT: the opt-in time orders the recipients before the user id does'
  );

SELECT
  pg_temp.opted_in_at (test_user_id ('admin_a'), '2020-01-02T00:00:00Z');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com', 'contact_admin_a2@test.com'],
    'CONTACT: recipients who opted in at the same time are listed by user id'
  );

SELECT
  pg_temp.opted_in_at (pg_temp.uid ('admin_a2'), '2020-01-03T00:00:00Z');

UPDATE app_settings
SET
  settings = settings || '{"admin": {"email": "contact@example.org"}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com', 'contact_admin_a2@test.com'],
    'CONTACT: the project''s explicit contact is not a recipient'
  );

UPDATE app_settings
SET
  settings = settings - 'admin'
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    private.project_contact_recipients (NULL),
    '{}'::text[],
    'CONTACT: a NULL project has no recipient'
  );

SELECT
  is (
    private.project_contact_recipients (test_id ('project_b')),
    '{}'::text[],
    'CONTACT: project B''s recipients are its own, not project A''s'
  );

-- A grant of admin_a on project A that is not a project-admin grant: deleting it leaves the opt-in.
INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('admin_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'editor'
  );

DELETE FROM public.grants
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'project'
  AND target_id = test_id ('project_a')
  AND role = 'editor';

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    1::bigint,
    'CONTACT: deleting a project admin''s editor grant on the project leaves the opt-in'
  );

-- The project-admin grant revoked.
DELETE FROM public.grants
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'project'
  AND target_id = test_id ('project_a')
  AND role = 'admin';

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['contact_admin_a2@test.com'],
    'CONTACT: a project admin whose grant is revoked is no longer a recipient'
  );

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: the opt-in ends with the last project-admin grant on the project'
  );

-- The grant given again.
INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  (
    test_user_id ('admin_a'),
    'project',
    NULL,
    test_id ('project_a'),
    'admin'
  );

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['contact_admin_a2@test.com'],
    'CONTACT: a project admin granted again is not a recipient until they opt in again'
  );

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  public.set_admin_contact_opt_in (test_id ('project_a'), true);

SELECT
  reset_role ();

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['contact_admin_a2@test.com', 'admin_a@test.com'],
    'CONTACT: after opting in again, the project admin is a recipient again'
  );

-- A grant updated in place: an update that leaves it a project-admin grant on the project keeps the opt-in, one that turns it into another grant ends it.
UPDATE public.grants
SET
  role = 'admin'
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'project'
  AND target_id = test_id ('project_a')
  AND role = 'admin';

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    1::bigint,
    'CONTACT: an update that leaves the grant a project-admin grant on the project keeps the opt-in'
  );

UPDATE public.grants
SET
  role = 'editor'
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'project'
  AND target_id = test_id ('project_a')
  AND role = 'admin';

SELECT
  is (
    pg_temp.opt_ins (test_id ('project_a'), test_user_id ('admin_a')),
    0::bigint,
    'CONTACT: an update that turns the last project-admin grant into an editor grant ends the opt-in'
  );

UPDATE public.grants
SET
  role = 'admin'
WHERE
  user_id = test_user_id ('admin_a')
  AND scope = 'project'
  AND target_id = test_id ('project_a')
  AND role = 'editor';

SELECT
  set_test_user ('authenticated', test_user_id ('admin_a'));

SELECT
  public.set_admin_contact_opt_in (test_id ('project_a'), true);

SELECT
  reset_role ();

-- The second admin's address unconfirmed, then on the placeholder domain.
UPDATE auth.users
SET
  email_confirmed_at = NULL
WHERE
  id = pg_temp.uid ('admin_a2');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com'],
    'CONTACT: an opted-in admin whose address is unconfirmed is not a recipient'
  );

UPDATE auth.users
SET
  email = '010190-123x@bank-auth.placeholder',
  email_confirmed_at = now()
WHERE
  id = pg_temp.uid ('admin_a2');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['admin_a@test.com'],
    'CONTACT: an opted-in admin whose address is on the placeholder domain is not a recipient'
  );

UPDATE auth.users
SET
  email = 'contact_admin_a2@test.com'
WHERE
  id = pg_temp.uid ('admin_a2');

SELECT
  is (
    private.project_contact_recipients (test_id ('project_a')),
    ARRAY['contact_admin_a2@test.com', 'admin_a@test.com'],
    'CONTACT: both project admins are recipients for the sections below'
  );

-- =====================================================================
-- Section 4: the public contact
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  is (
    public.project_admin_contact (test_id ('project_a')),
    NULL::jsonb,
    'CONTACT: with two admins opted in and no explicit contact, project A answers NULL'
  );

SELECT
  is (
    public.project_admin_contact ('00000000-0000-0000-0000-00000000dead'),
    NULL::jsonb,
    'CONTACT: an id that names no project answers NULL'
  );

SELECT
  is (
    public.project_admin_contact (NULL),
    NULL::jsonb,
    'CONTACT: a NULL id answers NULL'
  );

SELECT
  reset_role ();

UPDATE app_settings
SET
  settings = settings || '{"admin": {"email": "contact@example.org"}}'::jsonb
WHERE
  project_id = test_id ('project_a');

SELECT
  set_test_user ('anon');

SELECT
  is (
    public.project_admin_contact (test_id ('project_a')),
    '{"email": "contact@example.org"}'::jsonb,
    'CONTACT: anon reads project A''s explicit contact, and nothing else'
  );

SELECT
  is (
    public.project_admin_contact (test_id ('project_b')),
    NULL::jsonb,
    'CONTACT: project B, with no explicit contact, answers NULL'
  );

SELECT
  reset_role ();

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.project_admin_contact (test_id ('project_a')),
    '{"email": "contact@example.org"}'::jsonb,
    'CONTACT: the service role reads project A''s explicit contact'
  );

SELECT
  reset_role ();

-- Values the address rule refuses: no domain dot, whitespace, two @, more than 254 characters, and every character that would add a parameter, a recipient or a fragment to a mailto: link or step outside the zod address rule.
CREATE FUNCTION pg_temp.contact_of (p_value jsonb) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_answer jsonb;
BEGIN
  UPDATE public.app_settings SET settings = jsonb_set(settings, '{admin}', jsonb_build_object('email', p_value)) WHERE project_id = test_id ('project_a');
  PERFORM set_test_user ('anon');
  v_answer := public.project_admin_contact (test_id ('project_a'));
  PERFORM reset_role ();
  RETURN v_answer;
END;
$fn$;

SELECT
  is (
    pg_temp.contact_of (v.value),
    NULL::jsonb,
    format(
      'CONTACT: a stored contact %s answers NULL',
      v.what
    )
  )
FROM
  (
    VALUES
      (
        1,
        '"not an address"'::jsonb,
        'that is not an address'
      ),
      (
        2,
        '"contact@example"'::jsonb,
        'without a dot in its domain'
      ),
      (
        3,
        '"contact @example.org"'::jsonb,
        'with a space'
      ),
      (4, '"a@b@example.org"'::jsonb, 'with two @ signs'),
      (
        5,
        to_jsonb(repeat('a', 243) || '@example.org'),
        'longer than 254 characters'
      ),
      (6, '42'::jsonb, 'that is a number'),
      (
        7,
        '"help@example.org?bcc=collector%40evil.example&x="'::jsonb,
        'carrying mailto query parameters'
      ),
      (
        8,
        '"help@example.org,other@example.com"'::jsonb,
        'naming a second recipient'
      ),
      (
        9,
        '"help@example.org#x"'::jsonb,
        'with a fragment'
      ),
      (
        10,
        '"<help@example.org>"'::jsonb,
        'in angle brackets'
      ),
      (
        11,
        '"\"help\"@example.org"'::jsonb,
        'with a double quote'
      ),
      (
        12,
        '"help%40x@example.org"'::jsonb,
        'with a percent sign'
      ),
      (
        13,
        '"hélp@example.org"'::jsonb,
        'with a non-ASCII local part'
      ),
      (
        14,
        '"help@example.c"'::jsonb,
        'with a one-letter top-level domain'
      ),
      (
        15,
        '"help.@example.org"'::jsonb,
        'whose local part ends with a dot'
      )
  ) AS v (n, value, what)
ORDER BY
  v.n;

SELECT
  is (
    pg_temp.contact_of ('"o''brien+vaa_1@mail.example.org"'::jsonb),
    '{"email": "o''brien+vaa_1@mail.example.org"}'::jsonb,
    'CONTACT: a stored contact with an apostrophe, a plus, an underscore and a subdomain is answered'
  );

SELECT
  is (
    pg_temp.contact_of (to_jsonb(repeat('a', 242) || '@example.org')),
    jsonb_build_object('email', repeat('a', 242) || '@example.org'),
    'CONTACT: a stored contact of 254 characters is answered'
  );

UPDATE app_settings
SET
  settings = settings - 'admin'
WHERE
  project_id = test_id ('project_a');

-- =====================================================================
-- Section 5: no public answer holds an opted-in admin's address
-- =====================================================================
-- The two opted-in admins' addresses, readable by both API roles so that reading them is never what fails.
CREATE TEMP TABLE leak_addr (addr text) ON
COMMIT
DROP;

GRANT
SELECT
  ON leak_addr TO anon,
  authenticated;

INSERT INTO
  leak_addr (addr)
SELECT
  u.email
FROM
  auth.users u
  JOIN private.admin_contact_opt_ins o ON o.user_id = u.id
WHERE
  o.project_id = test_id ('project_a');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        leak_addr
    ),
    2::bigint,
    'CONTACT: two opted-in admins of project A are under test'
  );

-- The checks of one reader, one line per assertion: the settings rows it reads, get_public_app_settings and project_admin_contact for each address, then the two refusals.
CREATE FUNCTION pg_temp.leak_checks (p_user_id uuid, p_who text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_addr text;
BEGIN
  IF p_user_id IS NULL THEN
    PERFORM set_test_user ('anon');
  ELSE
    PERFORM set_test_user ('authenticated', p_user_id);
  END IF;

  RETURN NEXT ok (
    (SELECT count(*) FROM public.app_settings s WHERE s.project_id = test_id ('project_a')) = 1,
    format('CONTACT: %s reads project A''s settings row, so the scan below reads something', p_who)
  );

  FOR v_addr IN SELECT a.addr FROM leak_addr a ORDER BY a.addr LOOP
    RETURN NEXT is (
      (
        SELECT count(*)
        FROM public.app_settings s
        WHERE s.settings::text ILIKE '%' || v_addr || '%'
          OR s.customization::text ILIKE '%' || v_addr || '%'
      ),
      0::bigint,
      format('CONTACT: no settings row %s reads holds %s', p_who, v_addr)
    );
    RETURN NEXT ok (
      strpos(public.get_public_app_settings (test_id ('project_a'))::text, v_addr) = 0,
      format('CONTACT: get_public_app_settings read by %s does not hold %s', p_who, v_addr)
    );
    RETURN NEXT ok (
      strpos(COALESCE(public.project_admin_contact (test_id ('project_a'))::text, ''), v_addr) = 0,
      format('CONTACT: project_admin_contact read by %s does not hold %s', p_who, v_addr)
    );
  END LOOP;

  RETURN NEXT throws_ok (
    format($$SELECT private.project_contact_recipients (%L)$$, test_id ('project_a')),
    '42501',
    NULL,
    format('CONTACT: %s is refused private.project_contact_recipients', p_who)
  );
  RETURN NEXT throws_ok (
    format($$SELECT public.admin_project_people (%L)$$, test_id ('project_a')),
    '42501',
    NULL,
    format('CONTACT: %s is refused admin_project_people', p_who)
  );

  PERFORM reset_role ();
END;
$fn$;

SELECT
  pg_temp.leak_checks (NULL, 'anon');

SELECT
  pg_temp.leak_checks (
    pg_temp.uid ('project_editor_a'),
    'a project editor of project A'
  );

-- With an explicit contact stored, the public contact answers it and still no opted-in admin.
UPDATE app_settings
SET
  settings = settings || '{"admin": {"email": "contact@example.org"}}'::jsonb
WHERE
  project_id = test_id ('project_a');

CREATE FUNCTION pg_temp.contact_checks (p_user_id uuid, p_who text) RETURNS SETOF text LANGUAGE plpgsql AS $fn$
DECLARE
  v_addr text;
BEGIN
  IF p_user_id IS NULL THEN
    PERFORM set_test_user ('anon');
  ELSE
    PERFORM set_test_user ('authenticated', p_user_id);
  END IF;

  FOR v_addr IN SELECT a.addr FROM leak_addr a ORDER BY a.addr LOOP
    RETURN NEXT ok (
      strpos(COALESCE(public.project_admin_contact (test_id ('project_a'))::text, ''), v_addr) = 0,
      format('CONTACT: with an explicit contact, project_admin_contact read by %s does not hold %s', p_who, v_addr)
    );
  END LOOP;

  PERFORM reset_role ();
END;
$fn$;

SELECT
  pg_temp.contact_checks (NULL, 'anon');

SELECT
  pg_temp.contact_checks (
    pg_temp.uid ('project_editor_a'),
    'a project editor of project A'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
