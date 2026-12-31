-- 99z-program-changes.test.sql: what a connected program may change, and only as it was previewed
--
-- `account_admin_a` allows a program to change project_a. The file asks that a preview changes nothing and that applying it does, once; what is refused; and how the program's calls are counted. Every assertion's description begins with `CHANGES: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants, set_test_user, reset_role)
-- - 115-connected-programs.sql, 531-connected-program-rpcs.sql, 533-program-changes.sql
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

INSERT INTO
  auth.oauth_clients (
    id,
    registration_type,
    redirect_uris,
    grant_types,
    client_name,
    token_endpoint_auth_method
  )
SELECT
  id,
  'dynamic',
  'https://program.example.com',
  'authorization_code',
  'Helper',
  'none'
FROM
  unnest(
    ARRAY[
      'ffffffff-0000-0000-0000-0000000000f1',
      'ffffffff-0000-0000-0000-0000000000f2'
    ]::uuid[]
  ) AS c (id);

CREATE TEMP TABLE noted (what text PRIMARY KEY, value text);

GRANT ALL ON noted TO authenticated;

-- Goes on as a user, or as a program of theirs, whose requests run with the role `authenticated` once they are admitted.
CREATE FUNCTION pg_temp.act_as (
  p_user text,
  p_program uuid DEFAULT 'ffffffff-0000-0000-0000-0000000000f1'
) RETURNS void LANGUAGE plpgsql AS $fn$
BEGIN
  PERFORM reset_role();
  PERFORM set_test_user('authenticated', test_user_id(p_user));
  IF p_program IS NOT NULL THEN
    PERFORM set_config(
      'request.jwt.claims',
      (current_setting('request.jwt.claims')::jsonb || jsonb_build_object('client_id', p_program))::text,
      true
    );
  END IF;
END;
$fn$;

-- The import of one new election, whose external id is given.
CREATE FUNCTION pg_temp.new_election (p_external_id text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object(
    'p_data', jsonb_build_object('elections', jsonb_build_array(jsonb_build_object('external_id', p_external_id, 'name', '{"en": "New"}'::jsonb))),
    'p_versions', jsonb_build_array(jsonb_build_object('kind', 'election', 'external_id', p_external_id, 'updated_at', NULL))
  );
$fn$;

CREATE FUNCTION pg_temp.elections (p_external_id text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT count(*) FROM public.elections WHERE external_id = p_external_id;
$fn$;

-- The SQLSTATE of a call as the current user, or `none`.
CREATE FUNCTION pg_temp.refusal (p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  EXECUTE p_sql;
  RETURN 'none';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$fn$;

CREATE FUNCTION pg_temp.preview (
  p_change text,
  p_arguments jsonb,
  p_project text DEFAULT 'project_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT pg_temp.refusal(format('SELECT public.save_program_preview(%L, %L, %L)', test_id(p_project), p_change, p_arguments));
$fn$;

CREATE FUNCTION pg_temp.apply (p_what text) RETURNS text LANGUAGE sql AS $fn$
  SELECT pg_temp.refusal(format('SELECT public.apply_program_preview(%L, %L)', test_id('project_a'), (SELECT value FROM noted WHERE what = p_what)));
$fn$;

-- Previews a change and notes the preview's id.
CREATE FUNCTION pg_temp.note_preview (p_what text, p_change text, p_arguments jsonb) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO noted SELECT p_what, public.save_program_preview(test_id('project_a'), p_change, p_arguments) ->> 'id';
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  public.allow_program (id, ARRAY[test_id ('project_a')], true)
FROM
  unnest(
    ARRAY[
      'ffffffff-0000-0000-0000-0000000000f1',
      'ffffffff-0000-0000-0000-0000000000f2'
    ]::uuid[]
  ) AS c (id);

-- =====================================================================
-- Section 1: a preview changes nothing, and applying it makes the change once
-- =====================================================================
SELECT
  is (
    pg_temp.preview (
      'admin_import_project',
      pg_temp.new_election ('e_new')
    ),
    '42501',
    'CHANGES: the user themselves have no use for a preview'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

INSERT INTO
  noted
SELECT
  'answer',
  public.save_program_preview (
    test_id ('project_a'),
    'admin_import_project',
    pg_temp.new_election ('e_new')
  )::text;

INSERT INTO
  noted
SELECT
  'e_new',
  value::jsonb ->> 'id'
FROM
  noted
WHERE
  what = 'answer';

SELECT
  is (
    (
      SELECT
        value::jsonb -> 'result' ->> 'created'
      FROM
        noted
      WHERE
        what = 'answer'
    ),
    '1',
    'CHANGES: a preview answers what the change would do'
  );

SELECT
  is (
    pg_temp.elections ('e_new'),
    0::bigint,
    'CHANGES: and has changed nothing'
  );

SELECT
  pg_temp.act_as (
    'account_admin_a',
    'ffffffff-0000-0000-0000-0000000000f2'
  );

SELECT
  is (
    pg_temp.apply ('e_new'),
    'P0002',
    'CHANGES: another program of the user cannot apply it'
  );

SELECT
  pg_temp.act_as ('admin_a');

SELECT
  is (
    pg_temp.apply ('e_new'),
    'P0002',
    'CHANGES: nor can the same program for another user'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.refusal (
      format(
        'SELECT public.apply_program_preview(%L, %L)',
        test_id ('project_b'),
        (
          SELECT
            value
          FROM
            noted
          WHERE
            what = 'e_new'
        )
      )
    ),
    'P0002',
    'CHANGES: nor can it be applied in another project'
  );

SELECT
  is (
    pg_temp.apply ('e_new'),
    'none',
    'CHANGES: the program applies its preview'
  );

SELECT
  is (
    pg_temp.elections ('e_new'),
    1::bigint,
    'CHANGES: and the change is made'
  );

SELECT
  is (
    pg_temp.apply ('e_new'),
    'P0002',
    'CHANGES: a preview is used once'
  );

SELECT
  reset_role ();

SELECT
  results_eq (
    $$SELECT actor_id, program_name, details ->> 'change' FROM public.admin_audit_log WHERE action = 'program.change'$$,
    $$SELECT test_user_id('account_admin_a'), 'Helper'::text, 'admin_import_project'::text$$,
    'CHANGES: the log names the user and the program once, for the change that was made'
  );

-- =====================================================================
-- Section 2: what becomes of a preview
-- =====================================================================
SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  pg_temp.note_preview (
    'first',
    'admin_import_project',
    pg_temp.new_election ('e_first')
  );

SELECT
  pg_temp.note_preview (
    'second',
    'admin_import_project',
    pg_temp.new_election ('e_second')
  );

SELECT
  is (
    pg_temp.apply ('first'),
    'P0002',
    'CHANGES: a newer preview replaces the one before it'
  );

SELECT
  reset_role ();

INSERT INTO
  public.elections (project_id, external_id, name)
VALUES
  (
    test_id ('project_a'),
    'e_second',
    '{"en": "Somebody else''s"}'
  );

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.apply ('second'),
    'OV007',
    'CHANGES: a preview is refused when what it touches has changed since'
  );

SELECT
  pg_temp.note_preview (
    'old',
    'admin_import_project',
    pg_temp.new_election ('e_old')
  );

SELECT
  reset_role ();

UPDATE private.program_previews
SET
  created_at = now() - interval '61 minutes';

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.apply ('old'),
    'P0002',
    'CHANGES: a preview is good for an hour'
  );

SELECT
  pg_temp.act_as (
    'account_admin_a',
    'ffffffff-0000-0000-0000-0000000000f2'
  );

SELECT
  pg_temp.note_preview (
    'other',
    'admin_import_project',
    pg_temp.new_election ('e_other')
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.program_previews
    ),
    1::bigint,
    'CHANGES: a preview that is too old is deleted when any program stores one'
  );

INSERT INTO
  private.program_previews (
    user_id,
    client_id,
    project_id,
    change,
    arguments,
    created_at
  )
VALUES
  (
    test_user_id ('account_admin_a'),
    'ffffffff-0000-0000-0000-0000000000f1',
    test_id ('project_a'),
    'admin_import_project',
    '{}',
    now() - interval '1 hour'
  );

SELECT
  private.purge_program_previews ();

SELECT
  is (
    (
      SELECT
        array_agg(client_id)
      FROM
        private.program_previews
    ),
    ARRAY['ffffffff-0000-0000-0000-0000000000f2'::uuid],
    'CHANGES: the hourly job deletes one that is too old and keeps a fresh one'
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  public.remove_allowed_program ('ffffffff-0000-0000-0000-0000000000f2');

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.program_previews
    ),
    0::bigint,
    'CHANGES: and a removed program''s with its access'
  );

-- =====================================================================
-- Section 3: what a program cannot change
-- =====================================================================
UPDATE public.app_settings
SET
  settings = '{"access": {"contestantApp": true}, "matching": {"minimumAnswers": 5}}'
WHERE
  project_id = test_id ('project_a');

UPDATE public.projects
SET
  open_for_voters = false,
  locales = '{en,fi}',
  default_locale = 'en'
WHERE
  id = test_id ('project_a');

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.preview (p_change, p_arguments::jsonb, p_project),
    p_expected,
    'CHANGES: ' || p_what
  )
FROM
  (
    VALUES
      (
        'admin_save_app_settings',
        '{"p_expected": [{"path": ["matching", "minimumAnswers"], "value": 5}], "p_changes": [{"path": ["matching", "minimumAnswers"], "value": 7}]}',
        'project_a',
        'none',
        'a setting of the matching can be changed'
      ),
      (
        'admin_save_app_settings',
        '{"p_expected": [{"path": ["answerEditing", "inEntityDetails"]}, {"path": ["bookmarks", "enabled"]}], "p_changes": [{"path": ["answerEditing", "inEntityDetails"], "value": false}, {"path": ["bookmarks", "enabled"], "value": false}]}',
        'project_a',
        'none',
        'so can where answers are changed and whether there are bookmarks'
      ),
      (
        'admin_save_app_settings',
        '{"p_expected": [{"path": ["access", "contestantApp"], "value": true}], "p_changes": [{"path": ["access", "contestantApp"], "value": false}]}',
        'project_a',
        '42501',
        'the access settings cannot'
      ),
      (
        'admin_save_app_settings',
        '{"p_expected": [{"path": ["survey", "linkTemplate"]}], "p_changes": [{"path": ["survey", "linkTemplate"], "value": "https://example.com"}]}',
        'project_a',
        '42501',
        'nor a link the voters are sent to'
      ),
      (
        'admin_save_project_settings',
        '{"p_expected": {"locales": ["en", "fi"], "default_locale": "en"}, "p_changes": {"default_locale": "fi"}}',
        'project_a',
        'none',
        'the languages can be changed'
      ),
      (
        'admin_save_project_settings',
        '{"p_expected": {"open_for_voters": false}, "p_changes": {"open_for_voters": true}}',
        'project_a',
        '42501',
        'the site is not opened by a program'
      ),
      (
        'admin_save_project_settings',
        '{"p_expected": {"name": "Project A"}, "p_changes": {"name": "Renamed"}}',
        'project_a',
        '42501',
        'nor is the project renamed'
      ),
      (
        'set_project_status',
        '{}',
        'project_a',
        '22023',
        'no other function can be previewed'
      ),
      (
        'admin_save_app_settings',
        '{"p_expected": [], "p_changes": []}',
        'project_b',
        '42501',
        'a project that was not chosen is out of reach'
      )
  ) AS c (
    p_change,
    p_arguments,
    p_project,
    p_expected,
    p_what
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  lives_ok (
    format(
      $$SELECT public.admin_save_app_settings(%L, '[{"path": ["access", "contestantApp"], "value": true}]', '[{"path": ["access", "contestantApp"], "value": false}]')$$,
      test_id ('project_a')
    ),
    'CHANGES: the user changes those settings as before'
  );

-- =====================================================================
-- Section 4: the answers to opinion questions
-- =====================================================================
SELECT
  reset_role ();

INSERT INTO
  public.question_categories (id, project_id, category_type, name)
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000c1',
    test_id ('project_a'),
    'opinion',
    '{"en": "Opinions"}'
  ),
  (
    'ffffffff-0000-0000-0000-0000000000c2',
    test_id ('project_a'),
    'info',
    '{"en": "Details"}'
  );

INSERT INTO
  public.questions (
    id,
    project_id,
    external_id,
    category_id,
    type,
    name,
    choices
  )
VALUES
  (
    'ffffffff-0000-0000-0000-0000000000a1',
    test_id ('project_a'),
    'q_opinion',
    'ffffffff-0000-0000-0000-0000000000c1',
    'singleChoiceCategorical',
    '{"en": "Which?"}',
    '[{"id": "1", "label": {"en": "This"}}, {"id": "2", "label": {"en": "That"}}]'
  ),
  (
    'ffffffff-0000-0000-0000-0000000000a2',
    test_id ('project_a'),
    'q_open',
    'ffffffff-0000-0000-0000-0000000000c1',
    'singleChoiceCategorical',
    '{"en": "Which other?"}',
    '[{"id": "1", "label": {"en": "This"}}, {"id": "2", "label": {"en": "That"}}]'
  ),
  (
    'ffffffff-0000-0000-0000-0000000000a3',
    test_id ('project_a'),
    'q_info',
    'ffffffff-0000-0000-0000-0000000000c2',
    'text',
    '{"en": "Occupation"}',
    NULL
  );

UPDATE public.candidates
SET
  answers = '{"ffffffff-0000-0000-0000-0000000000a1": {"value": "1"}, "ffffffff-0000-0000-0000-0000000000a3": {"value": "Old"}}'
WHERE
  id = test_id ('candidate_a');

UPDATE public.organizations
SET
  answers = '{"ffffffff-0000-0000-0000-0000000000a1": {"value": "1"}}'
WHERE
  id = test_id ('org_a');

-- The import that gives one candidate or organization of the project one answer.
CREATE FUNCTION pg_temp.new_answer (
  p_collection text,
  p_entity text,
  p_question text,
  p_answer jsonb
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT jsonb_build_object(
    'p_data', jsonb_build_object(p_collection, jsonb_build_array(
      jsonb_build_object('external_id', e.external_id, 'answers', jsonb_build_object(p_question, p_answer))
    )),
    'p_versions', jsonb_build_array(jsonb_build_object(
      'kind', left(p_collection, -1), 'external_id', e.external_id, 'updated_at', e.updated_at
    ))
  )
  FROM (
    SELECT id, external_id, updated_at FROM public.candidates
    UNION ALL
    SELECT id, external_id, updated_at FROM public.organizations
  ) AS e
  WHERE e.id = test_id(p_entity);
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.preview (
      'admin_import_project',
      pg_temp.new_answer (
        p_collection,
        p_entity,
        p_question,
        p_answer::jsonb
      )
    ),
    p_expected,
    'CHANGES: ' || p_what
  )
FROM
  (
    VALUES
      (
        'candidates',
        'candidate_a',
        'q_opinion',
        '{"value": "2"}',
        'OV024',
        'a candidate''s answer to an opinion question is not changed'
      ),
      (
        'candidates',
        'candidate_a',
        'q_opinion',
        '{"value": "1", "info": {"en": "Mine"}}',
        'OV024',
        'nor the explanation of one'
      ),
      (
        'candidates',
        'candidate_a',
        'q_opinion',
        'null',
        'OV024',
        'nor is one removed'
      ),
      (
        'organizations',
        'org_a',
        'q_opinion',
        '{"value": "2"}',
        'OV024',
        'nor an organization''s'
      ),
      (
        'candidates',
        'candidate_a',
        'q_opinion',
        '{"value": "1"}',
        'none',
        'the same answer passes'
      ),
      (
        'candidates',
        'candidate_a',
        'q_open',
        '{"value": "2"}',
        'none',
        'an opinion question without an answer is answered'
      ),
      (
        'candidates',
        'candidate_a',
        'q_info',
        '{"value": "New"}',
        'none',
        'an answer to another question is changed'
      )
  ) AS c (
    p_collection,
    p_entity,
    p_question,
    p_answer,
    p_expected,
    p_what
  );

SELECT
  is (
    pg_temp.preview (
      'admin_import_project',
      jsonb_build_object(
        'p_data',
        '{"candidates": [{"external_id": "c_new", "first_name": "New", "last_name": "Person", "answers": {"q_opinion": {"value": "2"}}}]}'::jsonb,
        'p_versions',
        '[{"kind": "candidate", "external_id": "c_new", "updated_at": null}]'::jsonb
      )
    ),
    'none',
    'CHANGES: a new candidate is added with answers'
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  is (
    pg_temp.refusal (
      format(
        'SELECT public.admin_import_project(%L, %L, %L)',
        test_id ('project_a'),
        a -> 'p_data',
        a -> 'p_versions'
      )
    ),
    'none',
    'CHANGES: the user changes such an answer as before'
  )
FROM
  pg_temp.new_answer (
    'candidates',
    'candidate_a',
    'q_opinion',
    '{"value": "2"}'
  ) AS a;

-- The new wording of a question, whose external id is given.
SELECT
  reset_role ();

CREATE FUNCTION pg_temp.new_wording (p_external_id text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT jsonb_build_object(
    'p_data', jsonb_build_object('questions', jsonb_build_array(jsonb_build_object('external_id', external_id, 'name', '{"en": "Reworded?"}'::jsonb))),
    'p_versions', jsonb_build_array(jsonb_build_object('kind', 'question', 'external_id', external_id, 'updated_at', updated_at))
  )
  FROM public.questions
  WHERE external_id = p_external_id;
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  pg_temp.note_preview (
    'answered before',
    'admin_import_project',
    pg_temp.new_wording ('q_opinion')
  );

SELECT
  is (
    pg_temp.apply ('answered before'),
    'none',
    'CHANGES: a question that had answers when the preview was made is reworded'
  );

SELECT
  pg_temp.note_preview (
    'still unanswered',
    'admin_import_project',
    pg_temp.new_wording ('q_open')
  );

SELECT
  is (
    pg_temp.apply ('still unanswered'),
    'none',
    'CHANGES: so is one that still has none'
  );

SELECT
  pg_temp.note_preview (
    'answered since',
    'admin_import_project',
    pg_temp.new_wording ('q_open')
  );

SELECT
  reset_role ();

UPDATE public.candidates
SET
  answers = answers || '{"ffffffff-0000-0000-0000-0000000000a2": {"value": "1"}}'
WHERE
  id = test_id ('candidate_a');

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.apply ('answered since'),
    'OV007',
    'CHANGES: a preview is refused when a question of it has been answered since'
  );

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  program_change_max_bytes = 100;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.preview (
      'admin_import_project',
      pg_temp.new_election ('e_large')
    ),
    '54000',
    'CHANGES: a change larger than the limit is refused'
  );

-- =====================================================================
-- Section 5: the lists a language model may write
-- =====================================================================
SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  program_change_max_bytes = 2000000;

UPDATE question_categories
SET
  external_id = 'qc_info'
WHERE
  id = 'ffffffff-0000-0000-0000-0000000000c2';

UPDATE questions
SET
  external_id = 'q_ai',
  custom_data = '{"infoSections": {"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}]}}'
WHERE
  id = test_id ('question_a');

-- Stores the info sections in English as the current user, and undoes it.
CREATE FUNCTION pg_temp.store_texts (p_items jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  UPDATE public.questions
  SET custom_data = jsonb_build_object('infoSections', jsonb_build_object('en', p_items))
  WHERE id = test_id('question_a');
  RAISE EXCEPTION USING ERRCODE = CASE WHEN FOUND THEN 'OV999' ELSE 'P0002' END;
EXCEPTION
  WHEN SQLSTATE 'OV999' THEN RETURN 'none';
  WHEN OTHERS THEN RETURN SQLSTATE;
END;
$fn$;

-- The drafts kept for a question, by its external id.
CREATE FUNCTION pg_temp.drafts_of (p_external_id text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT d.drafts
  FROM private.question_ai_drafts d
  JOIN public.questions q ON q.id = d.question_id
  WHERE q.external_id = p_external_id;
$fn$;

CREATE FUNCTION pg_temp.custom_data_of (p_external_id text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT q.custom_data FROM public.questions q WHERE q.external_id = p_external_id;
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.store_texts (p_items::jsonb),
    p_expected,
    'CHANGES: by a write to the table, a program ' || p_what
  )
FROM
  (
    VALUES
      (
        '[{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "X", "ai": {"approved": true}}]',
        '42501',
        'does not add a text marked approved'
      ),
      (
        '[{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "New"}]',
        '42501',
        'does not add a text without a mark'
      ),
      (
        '[{"title": "A, reworded", "ai": {"model": "m", "approved": true}}, {"title": "P"}]',
        '42501',
        'does not reword an approved text'
      ),
      (
        '[{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P, reworded"}]',
        '42501',
        'does not reword a person''s text'
      ),
      (
        '[{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "New", "ai": {"approved": false}}]',
        '22023',
        'does not store a draft in the question, as no writer does'
      ),
      ('[{"title": "P"}]', 'none', 'removes a text'),
      ('[]', 'none', 'removes every text')
  ) AS c (p_items, p_expected, p_what);

-- The import that rewords question_a, and stores the given custom data unless it is NULL.
SELECT
  reset_role ();

CREATE FUNCTION pg_temp.new_texts (p_custom_data jsonb) RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $fn$
  SELECT jsonb_set(
    a,
    '{p_data,questions,0}',
    (a #> '{p_data,questions,0}') || CASE WHEN p_custom_data IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('custom_data', p_custom_data) END
  )
  FROM pg_temp.new_wording('q_ai') AS a;
$fn$;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    pg_temp.preview (
      'admin_import_project',
      pg_temp.new_texts (p_custom_data::jsonb)
    ),
    p_expected,
    'CHANGES: ' || p_what
  )
FROM
  (
    VALUES
      (
        NULL,
        'none',
        'an import renames a question that holds an approved text'
      ),
      (
        '{"infoSections": {"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "New"}]}}',
        'none',
        'an import keeps an approved text and sends a new one'
      ),
      (
        '{"infoSections": {"en": [{"title": "X", "ai": {"approved": true}}]}}',
        'none',
        'an import sends a text it marks approved'
      ),
      (
        '{"infoSections": [{"title": "New"}]}',
        '42501',
        'an import does not add a text without a language, which no review shows'
      )
  ) AS c (p_custom_data, p_expected, p_what);

SELECT
  is (
    pg_temp.drafts_of ('q_ai'),
    NULL,
    'CHANGES: a preview keeps no draft'
  );

SELECT
  pg_temp.note_preview (
    'texts',
    'admin_import_project',
    pg_temp.new_texts (
      '{"infoSections": {"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "New"}, {"title": "X", "ai": {"model": "n", "approved": true}}]}, "terms": {"fi": [{"title": "T", "ai": null}]}}'
    )
  );

SELECT
  is (
    pg_temp.apply ('texts'),
    'none',
    'CHANGES: an import with texts the question does not hold is applied'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_ai') -> 'infoSections',
    '{"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}]}'::jsonb,
    'CHANGES: the question publishes what it published before'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_ai') -> 'terms',
    '{"fi": []}'::jsonb,
    'CHANGES: and nothing in a list it did not have'
  );

SELECT
  is (
    pg_temp.drafts_of ('q_ai'),
    '{"infoSections": {"en": [{"title": "New", "ai": {"added": true, "approved": false}}, {"title": "X", "ai": {"model": "n", "added": true, "approved": false}}]}, "terms": {"fi": [{"title": "T", "ai": {"added": true, "approved": false}}]}}'::jsonb,
    'CHANGES: the texts the import added, and no other, wait as drafts marked as added, none of them approved whatever the program said'
  );

SELECT
  is (
    pg_temp.refusal (
      format(
        'SELECT public.resolve_question_ai_drafts(%L, %L, %L, %L, now())',
        test_id ('question_a'),
        'en',
        'infoSections',
        'approve'
      )
    ),
    '42501',
    'CHANGES: a program does not approve a draft'
  );

SELECT
  pg_temp.note_preview (
    'new question',
    'admin_import_project',
    jsonb_build_object(
      'p_data',
      jsonb_build_object(
        'questions',
        jsonb_build_array(
          jsonb_build_object(
            'external_id',
            'q_new',
            'type',
            'text',
            'name',
            '{"en": "New?"}'::jsonb,
            'category',
            '{"external_id": "qc_info"}'::jsonb,
            'draft',
            true,
            'custom_data',
            '{"terms": {"en": [{"title": "T"}]}}'::jsonb
          )
        )
      ),
      'p_versions',
      '[{"kind": "question", "external_id": "q_new", "updated_at": null}]'::jsonb
    )
  );

SELECT
  is (
    pg_temp.apply ('new question'),
    'none',
    'CHANGES: a new question is added with a text'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_new') -> 'terms',
    '{"en": []}'::jsonb,
    'CHANGES: which it does not publish'
  );

SELECT
  is (
    pg_temp.drafts_of ('q_new'),
    '{"terms": {"en": [{"title": "T", "ai": {"added": true, "approved": false}}]}}'::jsonb,
    'CHANGES: and which waits as a draft'
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  lives_ok (
    format(
      'SELECT public.resolve_question_ai_drafts(%L, %L, %L, %L, %L)',
      test_id ('question_a'),
      'en',
      'infoSections',
      'approve',
      (
        SELECT
          e ->> 'version'
        FROM
          jsonb_array_elements(
            public.list_question_ai_drafts (test_id ('project_a'))
          ) AS e
        WHERE
          e ->> 'question_id' = test_id ('question_a')::text
      )
    ),
    'CHANGES: an administrator approves the drafts a program sent'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_ai') -> 'infoSections',
    '{"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "New", "ai": {"approved": true}}, {"title": "X", "ai": {"model": "n", "approved": true}}]}'::jsonb,
    'CHANGES: which are published, without the mark of an added text, after everything the question held'
  );

-- A text removed while a draft waits stays removed when the draft is approved.
SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  pg_temp.note_preview (
    'one more text',
    'admin_import_project',
    pg_temp.new_texts (
      '{"infoSections": {"en": [{"title": "A", "ai": {"model": "m", "approved": true}}, {"title": "P"}, {"title": "New", "ai": {"approved": true}}, {"title": "X", "ai": {"model": "n", "approved": true}}, {"title": "Later"}]}}'
    )
  );

SELECT
  is (
    pg_temp.apply ('one more text'),
    'none',
    'CHANGES: an import keeps every published text and adds one'
  );

SELECT
  pg_temp.note_preview (
    'fewer texts',
    'admin_import_project',
    pg_temp.new_texts (
      '{"infoSections": {"en": [{"title": "P"}, {"title": "New", "ai": {"approved": true}}]}}'
    )
  );

SELECT
  is (
    pg_temp.apply ('fewer texts'),
    'none',
    'CHANGES: a later import removes two of the texts it kept and adds none'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_ai') -> 'infoSections',
    '{"en": [{"title": "P"}, {"title": "New", "ai": {"approved": true}}]}'::jsonb,
    'CHANGES: so the question no longer publishes them'
  );

SELECT
  is (
    pg_temp.drafts_of ('q_ai') -> 'infoSections',
    '{"en": [{"title": "Later", "ai": {"added": true, "approved": false}}]}'::jsonb,
    'CHANGES: and the draft of the first import waits as it was'
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  lives_ok (
    format(
      'SELECT public.resolve_question_ai_drafts(%L, %L, %L, %L, %L)',
      test_id ('question_a'),
      'en',
      'infoSections',
      'approve',
      (
        SELECT
          e ->> 'version'
        FROM
          jsonb_array_elements(
            public.list_question_ai_drafts (test_id ('project_a'))
          ) AS e
        WHERE
          e ->> 'question_id' = test_id ('question_a')::text
      )
    ),
    'CHANGES: an administrator approves that draft'
  );

SELECT
  is (
    pg_temp.custom_data_of ('q_ai') -> 'infoSections',
    '{"en": [{"title": "P"}, {"title": "New", "ai": {"approved": true}}, {"title": "Later", "ai": {"approved": true}}]}'::jsonb,
    'CHANGES: and the removed texts stay removed'
  );

-- =====================================================================
-- Section 6: the count of a program's calls
-- =====================================================================
SELECT
  reset_role ();

UPDATE private.deployment_settings
SET
  program_calls_per_minute = 2;

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  is (
    ARRAY[
      public.count_program_call (),
      public.count_program_call (),
      public.count_program_call ()
    ],
    ARRAY[true, true, false],
    'CHANGES: calls past the limit of a minute are not admitted'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        array_agg(key)
      FROM
        private.access_throttle
      WHERE
        key LIKE 'program-call:%'
    ),
    ARRAY[
      'program-call:' || test_user_id ('account_admin_a') || ':ffffffff-0000-0000-0000-0000000000f1'
    ],
    'CHANGES: they are counted for the user and the program together'
  );

UPDATE private.access_throttle
SET
  window_start = now() - interval '1 minute'
WHERE
  key LIKE 'program-call:%';

SELECT
  pg_temp.act_as ('account_admin_a');

SELECT
  ok (
    public.count_program_call (),
    'CHANGES: the next minute admits them again'
  );

SELECT
  pg_temp.act_as ('account_admin_a', NULL);

SELECT
  ok (
    public.count_program_call ()
    AND public.count_program_call ()
    AND public.count_program_call (),
    'CHANGES: the user''s own calls are not counted'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
