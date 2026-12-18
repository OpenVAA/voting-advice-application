-- 97-project-primary-host.test.sql: public.project_primary_host, the host a project's own links use
--
-- Section 1 asserts the function's properties: it exists, is STABLE, runs with its caller's rights and answers text.
--
-- Section 2 asserts what the service role reads: a project's verified primary host and not its second host; NULL for an unverified primary, a project with no host, an archived project, an unknown project and a NULL argument; a suspended project's host; and an unverified primary's host once the owner has verified it.
--
-- Section 3 asserts that anon and a project admin cannot execute it.
--
-- `private.deployment_settings` is closed to every API role, so the file writes the tenant zone as the owner, inside its transaction, and writes the hosts and the project statuses as the owner too. Every assertion's description begins with `PROJECT-PRIMARY-HOST: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 109-deployment-settings.sql (tenant_zone)
-- - 306-project-domains.sql (public.project_domains, its triggers, and public.project_primary_host)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (14);

SELECT
  create_test_data ();

-- =====================================================================
-- Section 1: the function's properties
-- =====================================================================
SELECT
  has_function (
    'public',
    'project_primary_host',
    ARRAY['uuid'],
    'PROJECT-PRIMARY-HOST: project_primary_host(uuid) exists'
  );

SELECT
  volatility_is (
    'public',
    'project_primary_host',
    ARRAY['uuid'],
    'stable',
    'PROJECT-PRIMARY-HOST: project_primary_host is STABLE'
  );

SELECT
  isnt_definer (
    'public',
    'project_primary_host',
    ARRAY['uuid'],
    'PROJECT-PRIMARY-HOST: project_primary_host runs with its caller''s rights'
  );

SELECT
  function_returns (
    'public',
    'project_primary_host',
    ARRAY['uuid'],
    'text',
    'PROJECT-PRIMARY-HOST: project_primary_host answers text'
  );

-- =====================================================================
-- Section 2: what the service role reads
--
-- Project A has a verified primary subdomain host and a second, verified, non-primary host. Project B has one custom host, which is its primary and unverified on insert. Project C has no host. Project D has a verified primary host and is archived; project E has one and is suspended.
-- =====================================================================
UPDATE private.deployment_settings
SET
  tenant_zone = 'vaa.example.org';

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'dddddddd-0000-4000-8000-00000000970c',
    test_id ('account_a'),
    'Project C'
  ),
  (
    'dddddddd-0000-4000-8000-00000000970d',
    test_id ('account_a'),
    'Project D'
  ),
  (
    'dddddddd-0000-4000-8000-00000000970e',
    test_id ('account_a'),
    'Project E'
  );

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'alpha.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  );

INSERT INTO
  public.project_domains (host, project_id, kind)
VALUES
  (
    'alpha-second.vaa.example.org',
    test_id ('project_a'),
    'subdomain'
  ),
  (
    'vaa.example.net',
    test_id ('project_b'),
    'custom'
  ),
  (
    'delta.vaa.example.org',
    'dddddddd-0000-4000-8000-00000000970d',
    'subdomain'
  ),
  (
    'echo.vaa.example.org',
    'dddddddd-0000-4000-8000-00000000970e',
    'subdomain'
  );

UPDATE public.projects
SET
  status = 'archived'
WHERE
  id = 'dddddddd-0000-4000-8000-00000000970d';

UPDATE public.projects
SET
  status = 'suspended'
WHERE
  id = 'dddddddd-0000-4000-8000-00000000970e';

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.project_primary_host (test_id ('project_a')),
    'alpha.vaa.example.org',
    'PROJECT-PRIMARY-HOST: project A answers its primary host, not its second host'
  );

SELECT
  is (
    public.project_primary_host (test_id ('project_b')),
    NULL::text,
    'PROJECT-PRIMARY-HOST: project B, whose primary host is unverified, answers NULL'
  );

SELECT
  is (
    public.project_primary_host ('dddddddd-0000-4000-8000-00000000970c'),
    NULL::text,
    'PROJECT-PRIMARY-HOST: project C, with no host, answers NULL'
  );

SELECT
  is (
    public.project_primary_host ('dddddddd-0000-4000-8000-00000000970d'),
    NULL::text,
    'PROJECT-PRIMARY-HOST: project D, archived, answers NULL'
  );

SELECT
  is (
    public.project_primary_host ('dddddddd-0000-4000-8000-00000000970e'),
    'echo.vaa.example.org',
    'PROJECT-PRIMARY-HOST: project E, suspended, answers its primary host'
  );

SELECT
  is (
    public.project_primary_host ('dddddddd-0000-4000-8000-0000000097ff'),
    NULL::text,
    'PROJECT-PRIMARY-HOST: an unknown project answers NULL'
  );

SELECT
  is (
    public.project_primary_host (NULL),
    NULL::text,
    'PROJECT-PRIMARY-HOST: a NULL argument answers NULL'
  );

SELECT
  reset_role ();

UPDATE public.project_domains
SET
  verified_at = now()
WHERE
  host = 'vaa.example.net';

SELECT
  set_config('role', 'service_role', true);

SELECT
  is (
    public.project_primary_host (test_id ('project_b')),
    'vaa.example.net',
    'PROJECT-PRIMARY-HOST: project B answers its custom host once the owner has verified it'
  );

SELECT
  reset_role ();

-- =====================================================================
-- Section 3: no API role but the service role executes it
-- =====================================================================
SELECT
  set_test_user ('anon');

SELECT
  throws_ok (
    format(
      $$SELECT public.project_primary_host (%L)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROJECT-PRIMARY-HOST: anon cannot execute project_primary_host'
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
      $$SELECT public.project_primary_host (%L)$$,
      test_id ('project_a')
    ),
    '42501',
    NULL,
    'PROJECT-PRIMARY-HOST: a project admin of project A cannot execute project_primary_host'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
