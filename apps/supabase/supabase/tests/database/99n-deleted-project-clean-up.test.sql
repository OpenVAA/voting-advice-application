-- 99n-deleted-project-clean-up.test.sql: what deleting a project does to its stored files, and the scheduled jobs
--
-- Requests are read from `net.http_request_queue`, which pg_net fills inside the calling transaction and sends only after COMMIT, so nothing here is sent. Each case counts only the requests after its own mark. Every assertion's description begins with `PROJECT-CLEAN-UP: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 400-storage.sql, 600-scheduled-clean-up.sql
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (11);

SELECT
  create_test_data ();

CREATE TEMP TABLE mark (id bigint NOT NULL);

CREATE FUNCTION pg_temp.mark () RETURNS void LANGUAGE sql AS $fn$
  DELETE FROM mark WHERE true;
  INSERT INTO mark SELECT COALESCE(max(id), 0) FROM net.http_request_queue;
$fn$;

-- The paths asked to be deleted since the mark, after `/storage/v1/object/`.
CREATE FUNCTION pg_temp.asked () RETURNS text[] LANGUAGE sql AS $fn$
  SELECT COALESCE(array_agg(split_part(q.url, '/storage/v1/object/', 2) ORDER BY split_part(q.url, '/storage/v1/object/', 2) COLLATE "C"), '{}')
  FROM net.http_request_queue q
  WHERE q.id > (SELECT m.id FROM mark m) AND q.method::text = 'DELETE';
$fn$;

INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009901',
    test_id ('account_a'),
    'Clean-up'
  );

INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009902',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009901',
    'Clean',
    'Up'
  );

INSERT INTO
  storage.objects (bucket_id, name)
VALUES
  (
    'public-assets',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009901/candidates/aaaaaaaa-aaaa-aaaa-aaaa-000000009902/aaaaaaaa-aaaa-aaaa-aaaa-000000009903.png'
  ),
  (
    'public-assets',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009901/project/My lögo?.png'
  ),
  (
    'private-assets',
    'AAAAAAAA-aaaa-aaaa-aaaa-000000009901/project/notes.txt'
  ),
  (
    'public-assets',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009901/../aaaaaaaa-aaaa-aaaa-aaaa-000000009904/a.png'
  ),
  (
    'public-assets',
    test_id ('project_a')::text || '/project/kept.png'
  ),
  ('public-assets', 'no-project/kept.png');

SELECT
  pg_temp.mark ();

SELECT
  is (
    private.delete_files_of_deleted_projects ('aaaaaaaa-aaaa-aaaa-aaaa-000000009901'),
    0,
    'PROJECT-CLEAN-UP: no file of a project that exists is asked for'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('account_admin_a'),
    test_user_grants ('account_admin_a')
  );

SELECT
  results_eq (
    $$DELETE FROM public.projects WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009901' RETURNING name$$,
    ARRAY['Clean-up'],
    'PROJECT-CLEAN-UP: an account admin deletes a project'
  );

SELECT
  reset_role ();

SELECT
  is (
    pg_temp.asked (),
    ARRAY[
      'private-assets/AAAAAAAA-aaaa-aaaa-aaaa-000000009901/project/notes.txt',
      'public-assets/aaaaaaaa-aaaa-aaaa-aaaa-000000009901/candidates/aaaaaaaa-aaaa-aaaa-aaaa-000000009902/aaaaaaaa-aaaa-aaaa-aaaa-000000009903.png',
      'public-assets/aaaaaaaa-aaaa-aaaa-aaaa-000000009901/project/My%20l%C3%B6go%3F.png'
    ],
    'PROJECT-CLEAN-UP: every file of the deleted project is asked for once, its name encoded, and a path a URL resolves to another is not'
  );

SELECT
  pg_temp.mark ();

SELECT
  ok (
    private.delete_files_of_deleted_projects () >= 3,
    'PROJECT-CLEAN-UP: the daily call asks again for what is left'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(pg_temp.asked ()) AS a (path)
      WHERE
        a.path LIKE '%kept.png'
    ),
    'PROJECT-CLEAN-UP: and for no file of an existing project, nor one outside every project'
  );

-- A row deleted by itself still removes its own files.
INSERT INTO
  public.candidates (id, project_id, first_name, last_name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009905',
    test_id ('project_a'),
    'Alone',
    'Deleted'
  );

INSERT INTO
  storage.objects (bucket_id, name)
VALUES
  (
    'public-assets',
    test_id ('project_a')::text || '/candidates/aaaaaaaa-aaaa-aaaa-aaaa-000000009905/aaaaaaaa-aaaa-aaaa-aaaa-000000009906.png'
  );

SELECT
  pg_temp.mark ();

DELETE FROM public.candidates
WHERE
  id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009905';

SELECT
  is (
    cardinality(pg_temp.asked ()),
    1,
    'PROJECT-CLEAN-UP: a candidate deleted from a project that stays has its file asked for'
  );

-- Without the platform's address nothing is asked for, and the project is deleted all the same.
INSERT INTO
  public.projects (id, account_id, name)
VALUES
  (
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009907',
    test_id ('account_a'),
    'No address'
  );

INSERT INTO
  storage.objects (bucket_id, name)
VALUES
  (
    'public-assets',
    'aaaaaaaa-aaaa-aaaa-aaaa-000000009907/project/a.png'
  );

DELETE FROM public.storage_config
WHERE
  key = 'supabase_url';

SELECT
  pg_temp.mark ();

DELETE FROM public.projects
WHERE
  id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009907';

SELECT
  is (
    pg_temp.asked (),
    '{}',
    'PROJECT-CLEAN-UP: with no address configured nothing is asked for'
  );

SELECT
  is_empty (
    $$SELECT 1 FROM public.projects WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-000000009907'$$,
    'PROJECT-CLEAN-UP: and the project is deleted'
  );

-- The jobs and who may call their functions.
SELECT
  results_eq (
    $$SELECT j.jobname, j.command, j.active FROM cron.job j WHERE j.jobname IN ('openvaa-ask-for-limit-notices', 'openvaa-delete-files-of-deleted-projects', 'openvaa-purge-program-previews', 'openvaa-purge-support-tickets', 'openvaa-remove-left-over-users') ORDER BY 1$$,
    $$VALUES
      ('openvaa-ask-for-limit-notices', 'SELECT private.ask_for_limit_notices()', true),
      ('openvaa-delete-files-of-deleted-projects', 'SELECT private.delete_files_of_deleted_projects()', true),
      ('openvaa-purge-program-previews', 'SELECT private.purge_program_previews()', true),
      ('openvaa-purge-support-tickets', 'SELECT private.purge_support_tickets()', true),
      ('openvaa-remove-left-over-users', 'SELECT private.remove_left_over_users()', true)$$,
    'PROJECT-CLEAN-UP: the five jobs are scheduled'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        has_function_privilege(
          r.name,
          'private.delete_files_of_deleted_projects(uuid)',
          'execute'
        )
        OR has_function_privilege(
          r.name,
          'public.cleanup_project_storage_files()',
          'execute'
        )
    ),
    'PROJECT-CLEAN-UP: no API role may execute either function'
  );

SELECT
  ok (
    NOT EXISTS (
      SELECT
      FROM
        unnest(ARRAY['anon', 'authenticated', 'service_role']) AS r (name)
      WHERE
        has_schema_privilege(r.name, 'cron', 'usage')
    ),
    'PROJECT-CLEAN-UP: no API role reaches the scheduler'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
