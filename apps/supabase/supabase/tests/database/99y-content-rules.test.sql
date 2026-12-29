-- 99y-content-rules.test.sql: what a signed-in user's write must satisfy beside the caller's permission
--
-- Every write is a direct one of the project admin `admin_a`, who holds the permission, so each refusal is the rule's own and is made with no page or server in between. The project offers English and Finnish.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, test_sqlstate_as, reset_role)
-- - 532-content-rules.sql, 514-structure-rpcs.sql (admin_delete_structure_row)
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  no_plan ();

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

UPDATE private.deployment_settings
SET
  supported_locales = '{en,fi,sv}';

UPDATE public.projects
SET
  locales = '{fi,en}'
WHERE
  id = test_id ('project_a');

-- Whether the statement's reasons are the ones given; NULL when it is not refused.
CREATE FUNCTION pg_temp.reasons (p_sql text) RETURNS jsonb LANGUAGE plpgsql AS $fn$
DECLARE
  v_detail text;
BEGIN
  PERFORM set_test_user('authenticated', test_user_id('admin_a'), test_user_grants('admin_a'));
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN SQLSTATE 'OV021' THEN
    GET STACKED DIAGNOSTICS v_detail = PG_EXCEPTION_DETAIL;
  END;
  PERFORM reset_role();
  RETURN v_detail::jsonb;
END;
$fn$;

CREATE FUNCTION pg_temp.confirm (p_confirmed boolean) RETURNS void LANGUAGE sql AS $fn$
  SELECT set_config('request.headers', CASE WHEN p_confirmed THEN '{"x-openvaa-confirm": "answers"}' ELSE '{}' END, true);
$fn$;

INSERT INTO
  public.question_categories (id, project_id, name, draft)
VALUES
  (
    'ffffffff-0000-0000-0000-000000000001',
    test_id ('project_a'),
    '{"en": "Complete", "fi": "Valmis"}',
    true
  );

INSERT INTO
  public.question_categories (id, project_id, category_type, name)
VALUES
  (
    'ffffffff-0000-0000-0000-000000000002',
    test_id ('project_a'),
    'info',
    '{"en": "Details", "fi": "Tiedot"}'
  );

INSERT INTO
  public.questions (
    id,
    project_id,
    category_id,
    type,
    name,
    short_name,
    choices,
    draft
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000011',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000001',
    'singleChoiceCategorical',
    '{"en": "Q"}',
    '{"fi": "K"}',
    '[{"id": "a", "label": {"en": "A", "fi": " "}}, {"id": "b", "label": "B"}]',
    true
  ),
  (
    'ffffffff-0000-0000-0000-000000000012',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000001',
    'text',
    '{"en": "Published"}',
    NULL,
    NULL,
    false
  );

--------------------------------------------------------------------------------
-- Completeness
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.reasons (
      $$UPDATE public.questions SET draft = false WHERE id = 'ffffffff-0000-0000-0000-000000000011'$$
    ),
    '[{"code": "nameMissing", "locales": ["fi"]}, {"code": "fieldMissing", "field": "short_name", "locales": ["en"]}, {"code": "choiceLabelsMissing", "locales": ["fi"]}]'::jsonb,
    'RULES: publishing an incomplete question is refused with everything it lacks'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET info = '{"en": "x"}' WHERE id = 'ffffffff-0000-0000-0000-000000000011'$$
    ),
    '00000',
    'RULES: a draft may lack anything'
  );

SELECT
  is (
    pg_temp.reasons (
      $$UPDATE public.question_categories SET draft = false WHERE id = 'ffffffff-0000-0000-0000-000000000001'$$
    ),
    '[{"code": "questionsNotReady", "questionIds": ["ffffffff-0000-0000-0000-000000000012"]}]'::jsonb,
    'RULES: publishing a category names its published questions that are incomplete, and no draft'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET name = '{"en": "Published, corrected"}' WHERE id = 'ffffffff-0000-0000-0000-000000000012'$$
    ),
    '00000',
    'RULES: a published question keeps a lack it already has'
  );

SELECT
  is (
    pg_temp.reasons (
      $$UPDATE public.questions SET info = '{"en": "More"}' WHERE id = 'ffffffff-0000-0000-0000-000000000012'$$
    ),
    '[{"code": "nameMissing", "locales": ["fi"]}, {"code": "fieldMissing", "field": "info", "locales": ["fi"]}]'::jsonb,
    'RULES: a published question may gain no new one'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET name = '{"en": "Q", "fi": "K"}' WHERE id = 'ffffffff-0000-0000-0000-000000000012'$$
    ),
    '00000',
    'RULES: it may be completed'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.question_categories SET draft = false WHERE id = 'ffffffff-0000-0000-0000-000000000001'$$
    ),
    '00000',
    'RULES: a category whose published questions are complete is published'
  );

SELECT
  is (
    pg_temp.reasons (
      $$UPDATE public.question_categories SET name = '{"en": "Complete"}' WHERE id = 'ffffffff-0000-0000-0000-000000000001'$$
    ),
    '[{"code": "nameMissing", "locales": ["fi"]}]'::jsonb,
    'RULES: a published category may lose no translation'
  );

SELECT
  is (
    pg_temp.reasons (
      format(
        $$INSERT INTO public.questions (project_id, category_id, type, name) VALUES (%L, 'ffffffff-0000-0000-0000-000000000001', 'text', '{"en": "New"}')$$,
        test_id ('project_a')
      )
    ),
    '[{"code": "nameMissing", "locales": ["fi"]}]'::jsonb,
    'RULES: a question created published must be complete'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_b',
      format(
        $$INSERT INTO public.questions (project_id, category_id, type) VALUES (%L, 'ffffffff-0000-0000-0000-000000000001', 'text')$$,
        test_id ('project_a')
      )
    ),
    '42501',
    'RULES: a caller without the permission is told that and nothing of the content'
  );

SELECT
  is (
    private.publish_lacks (
      '{"type": "preferenceOrder", "name": {"en": "Q"}, "info": {"en": " "}, "choices": [{"id": "a", "label": {"en": "A"}}]}',
      '{en}'
    ),
    '[{"code": "choicesTooFew"}]'::jsonb,
    'RULES: one choice is too few, and a blank description is none'
  );

--------------------------------------------------------------------------------
-- A change of what stored answers mean
--------------------------------------------------------------------------------
INSERT INTO
  public.questions (
    id,
    project_id,
    category_id,
    type,
    name,
    info,
    choices,
    custom_data,
    election_ids
  )
VALUES
  (
    'ffffffff-0000-0000-0000-000000000021',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000001',
    'singleChoiceOrdinal',
    '{"en": "Q", "fi": "K"}',
    NULL,
    '[{"id": "a", "label": "Yksi", "normalizableValue": 1}, {"id": "b", "label": {"en": "Two", "fi": "Kaksi"}, "normalizableValue": 2}]',
    '{"info": "x"}',
    NULL
  ),
  (
    'ffffffff-0000-0000-0000-000000000022',
    test_id ('project_a'),
    'ffffffff-0000-0000-0000-000000000001',
    'number',
    '{"en": "Q", "fi": "K"}',
    '{"en": "Background"}',
    NULL,
    '{"min": 0, "max": 10}',
    jsonb_build_array(test_id ('election_a'), 'other')
  );

UPDATE public.projects
SET
  default_locale = 'fi'
WHERE
  id = test_id ('project_a');

UPDATE public.candidates
SET
  answers = '{"ffffffff-0000-0000-0000-000000000021": {"value": "a"}, "ffffffff-0000-0000-0000-000000000022": {"value": 5}}'
WHERE
  id = test_id ('candidate_a');

CREATE TEMP TABLE changes (
  position integer,
  question integer,
  assignment text,
  asks boolean,
  what text
);

INSERT INTO
  changes
VALUES
  (
    1,
    21,
    $$short_name = '{"en": "Other", "fi": "Muu"}', custom_data = '{"info": "y"}', required = false$$,
    false,
    'its short name and entry settings'
  ),
  (
    2,
    21,
    $$choices = '[{"id": "b", "label": {"en": "Two", "fi": "Kaksi"}, "normalizableValue": 2}, {"id": "a", "label": {"fi": "Yksi ", "en": "One"}, "normalizableValue": 1}]'$$,
    false,
    'moved choices and an added translation'
  ),
  (
    3,
    21,
    $$election_ids = '[]', entity_type = NULL$$,
    false,
    'an empty scope for none'
  ),
  (
    4,
    21,
    $$choices = jsonb_set(choices, '{0,label}', '"Eka"')$$,
    true,
    'a choice''s text'
  ),
  (
    5,
    21,
    $$choices = jsonb_set(choices, '{0,label}', '{"en": "One"}'), draft = true$$,
    true,
    'a choice''s text cleared in one locale'
  ),
  (
    6,
    21,
    $$choices = jsonb_set(choices, '{1,normalizableValue}', '3')$$,
    true,
    'a choice''s value'
  ),
  (
    7,
    21,
    $$choices = choices || '[{"id": "c", "label": "Kolme", "normalizableValue": 3}]'$$,
    true,
    'an added choice'
  ),
  (
    8,
    21,
    $$type = 'singleChoiceCategorical'$$,
    true,
    'its type'
  ),
  (
    9,
    21,
    $$entity_type = '["candidate"]'$$,
    true,
    'who answers it'
  ),
  (
    10,
    22,
    $$custom_data = '{"min": 0, "max": 20}'$$,
    true,
    'its limits'
  ),
  (
    11,
    22,
    $$custom_data = '{"min": "0", "max": 10, "other": 1}'$$,
    false,
    'the same limits written otherwise'
  ),
  (
    12,
    22,
    $$election_ids = jsonb_build_array('other', election_ids -> 0)$$,
    false,
    'the same scope in another order'
  ),
  (
    13,
    21,
    $$category_id = 'ffffffff-0000-0000-0000-000000000002'$$,
    true,
    'a move to a category of another type'
  ),
  (
    14,
    21,
    $$name = '{"en": "Other", "fi": "Muu"}'$$,
    true,
    'a new wording'
  ),
  (
    15,
    21,
    $$info = '{"en": "Background", "fi": "Tausta"}'$$,
    false,
    'a background where there was none'
  ),
  (
    16,
    22,
    $$info = '{"en": "Other"}'$$,
    true,
    'a new wording of its background'
  ),
  (
    17,
    22,
    $$info = '{"en": "Background", "fi": "Tausta"}'$$,
    false,
    'an added translation of its background'
  );

SELECT
  is (
    (
      SELECT
        test_sqlstate_as (
          'admin_a',
          -- The write is undone, so each change meets the question as it was.
          format(
            $sql$DO $do$ BEGIN UPDATE public.questions SET %s WHERE id = 'ffffffff-0000-0000-0000-0000000000%s'; RAISE EXCEPTION USING ERRCODE = 'ZZ000'; END $do$$sql$,
            c.assignment,
            c.question
          )
        )
    ),
    CASE
      WHEN c.asks THEN 'OV020'
      ELSE 'ZZ000'
    END,
    format(
      'RULES: %s of an answered question %s',
      c.what,
      CASE
        WHEN c.asks THEN 'must be confirmed'
        ELSE 'needs no confirmation'
      END
    )
  )
FROM
  changes c
ORDER BY
  c.position;

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.question_categories SET category_type = 'info' WHERE id = 'ffffffff-0000-0000-0000-000000000001'$$
    ),
    'OV020',
    'RULES: the type of a category that holds an answered question must be confirmed'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET entity_type = '["candidate"]' WHERE id = 'ffffffff-0000-0000-0000-000000000012'$$
    ),
    '00000',
    'RULES: a question without answers may be changed freely'
  );

SELECT
  pg_temp.confirm (true);

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET entity_type = '["candidate"]' WHERE id = 'ffffffff-0000-0000-0000-000000000021'$$
    ),
    '00000',
    'RULES: a confirmed change is written'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  set_config(
    'request.jwt.claims',
    (
      current_setting('request.jwt.claims')::jsonb || '{"client_id": "ffffffff-0000-0000-0000-0000000000f1"}'
    )::text,
    true
  );

SELECT
  throws_ok (
    'SELECT private.require_answer_change_confirmed(true)',
    '42501',
    NULL,
    'RULES: the confirmation is not the caller''s to ask about'
  );

SELECT
  set_config('role', 'postgres', true);

SELECT
  throws_ok (
    'SELECT private.require_answer_change_confirmed(true)',
    'OV020',
    NULL,
    'RULES: a connected program cannot confirm for its user'
  );

SELECT
  pg_temp.confirm (false);

SELECT
  lives_ok (
    'SELECT private.require_answer_change_confirmed(false)',
    'RULES: a connected program needs no confirmation for a new wording, which its preview warned of'
  );

SELECT
  reset_role ();

SELECT
  pg_temp.confirm (false);

SELECT
  is (
    test_sqlstate_as (
      NULL,
      $$UPDATE public.questions SET entity_type = '["organization"]', name = NULL WHERE id = 'ffffffff-0000-0000-0000-000000000021'$$
    ),
    '00000',
    'RULES: the owner''s own write is not asked'
  );

--------------------------------------------------------------------------------
-- A scope names what the project has
--------------------------------------------------------------------------------
SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$UPDATE public.%s SET %s = jsonb_build_array(%L) WHERE id = %L$$,
        s.collection,
        s.field,
        s.id,
        s.row
      )
    ),
    s.answer,
    format(
      'RULES: %s of %s in %s',
      s.what,
      s.collection,
      s.field
    )
  )
FROM
  (
    VALUES
      (
        'questions',
        'election_ids',
        test_id ('election_a')::text,
        'ffffffff-0000-0000-0000-000000000012',
        '00000',
        'an own id'
      ),
      (
        'questions',
        'election_ids',
        test_id ('election_b')::text,
        'ffffffff-0000-0000-0000-000000000012',
        '23503',
        'the id of another project'
      ),
      (
        'questions',
        'constituency_ids',
        'none',
        'ffffffff-0000-0000-0000-000000000012',
        '23503',
        'an unknown id'
      ),
      (
        'question_categories',
        'election_ids',
        'none',
        'ffffffff-0000-0000-0000-000000000001',
        '23503',
        'an unknown id'
      ),
      (
        'question_categories',
        'constituency_ids',
        test_id ('constituency_a')::text,
        'ffffffff-0000-0000-0000-000000000001',
        '00000',
        'an own id'
      )
  ) AS s (collection, field, id, row, answer, what);

--------------------------------------------------------------------------------
-- A scope shortened by a delete
--------------------------------------------------------------------------------
INSERT INTO
  public.elections (id, project_id, name)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000e1',
    test_id ('project_a'),
    '{"en": "Gone"}'
  );

UPDATE public.questions
SET
  election_ids = jsonb_build_array(
    test_id ('election_a'),
    'ffffffff-0000-0000-0000-0000000000e1'
  )
WHERE
  id = 'ffffffff-0000-0000-0000-000000000022';

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$SELECT public.admin_delete_structure_row(%1$L, 'elections', 'ffffffff-0000-0000-0000-0000000000e1', public.admin_structure_deletion(%1$L, 'elections', 'ffffffff-0000-0000-0000-0000000000e1'))$$,
        test_id ('project_a')
      )
    ),
    '00000',
    'RULES: deleting an election shortens the scope of an answered question without another confirmation'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.questions SET election_ids = NULL WHERE id = 'ffffffff-0000-0000-0000-000000000022'$$
    ),
    'OV020',
    'RULES: and leaves the rule in force'
  );

--------------------------------------------------------------------------------
-- Jobs and locales
--------------------------------------------------------------------------------
UPDATE public.projects
SET
  features = '{}'
WHERE
  id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$INSERT INTO public.admin_jobs (project_id, job_id, job_type, author, end_status) VALUES (%L, 'j1', 'ArgumentCondensation', 'a@example.com', 'running')$$,
        test_id ('project_a')
      )
    ),
    'OV022',
    'RULES: a job is refused where the feature is off'
  );

UPDATE public.projects
SET
  features = '{llm}'
WHERE
  id = test_id ('project_a');

INSERT INTO
  private.project_entitlements (project_id, plan_key, plan_name, limits, features)
VALUES
  (
    test_id ('project_a'),
    'small',
    'Small',
    '{}',
    '{}'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$INSERT INTO public.admin_jobs (project_id, job_id, job_type, author, end_status) VALUES (%L, 'j1', 'ArgumentCondensation', 'a@example.com', 'running')$$,
        test_id ('project_a')
      )
    ),
    'OV022',
    'RULES: and where the project''s plan leaves the feature out'
  );

DELETE FROM private.project_entitlements
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        $$INSERT INTO public.admin_jobs (project_id, job_id, job_type, author, end_status) VALUES (%L, 'j1', 'ArgumentCondensation', 'a@example.com', 'running')$$,
        test_id ('project_a')
      )
    ),
    '00000',
    'RULES: and starts where it is on'
  );

SELECT
  is (
    (
      SELECT
        j.author
      FROM
        public.admin_jobs j
      WHERE
        j.job_id = 'j1'
    ),
    (
      SELECT
        u.email::text
      FROM
        auth.users u
      WHERE
        u.id = test_user_id ('admin_a')
    ),
    'RULES: a job carries the address of the user who started it, whatever the insert says'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      $$UPDATE public.admin_jobs SET author = 'other@example.com', progress = 0.5 WHERE job_id = 'j1'$$
    ),
    '00000',
    'RULES: an update of a started job that names another author is accepted'
  );

SELECT
  is (
    (
      SELECT
        j.progress
      FROM
        public.admin_jobs j
      WHERE
        j.job_id = 'j1'
    ),
    0.5::real,
    'RULES: and is written'
  );

SELECT
  is (
    (
      SELECT
        j.author
      FROM
        public.admin_jobs j
      WHERE
        j.job_id = 'j1'
    ),
    (
      SELECT
        u.email::text
      FROM
        auth.users u
      WHERE
        u.id = test_user_id ('admin_a')
    ),
    'RULES: and no update changes it'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.set_project_locales(%L, %L, %L)',
        test_id ('project_a'),
        '{fi,da}',
        'fi'
      )
    ),
    'OV023',
    'RULES: a locale the deployment does not support is refused'
  );

SELECT
  is (
    test_sqlstate_as (
      'admin_a',
      format(
        'SELECT public.set_project_locales(%L, %L, %L)',
        test_id ('project_a'),
        '{fi,sv}',
        'fi'
      )
    ),
    '00000',
    'RULES: and one it supports is stored'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
