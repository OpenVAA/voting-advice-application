-- 99j-contestant-question-counts.test.sql: how far each contestant has got with the questions, and the contestant list's filters that read it
--
-- `private.contestant_question_counts` counts the questions each contestant is asked and has not answered as the Contestant App's home page does. The cases are one JSON document, which contestantQuestionCounts.test.ts of the frontend reads from this file and runs through the home page's own functions, so one set of expected numbers holds both. `admin_contestant_page` filters by those counts, by nomination, by party and by the last sign-in. Every assertion's description begins with `QUESTION-COUNTS: `.
--
-- The cases name every row by a short key. In a filter, `null` and `[]` admit everything. An entity's `expect` is null when it has no row.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_seed_fixture_grants)
-- - 508-admin-contestant-service-rpcs.sql, 520-contestant-question-counts.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (33);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

CREATE TEMP TABLE cases AS
SELECT
  $cases$
{
  "elections": ["e1", "e2"],
  "constituencies": ["k1", "k2"],
  "categories": [
    { "id": "opinions", "type": "opinion" },
    { "id": "scoped", "type": "opinion", "election_ids": ["e1"], "constituency_ids": ["k2"] },
    { "id": "first-round", "type": "opinion", "election_rounds": [1] },
    { "id": "draft-opinions", "type": "opinion", "draft": true },
    { "id": "info", "type": "info" },
    { "id": "party-info", "type": "info", "entity_type": ["organization"] }
  ],
  "questions": [
    { "id": "everyone", "category": "opinions", "type": "singleChoiceOrdinal" },
    { "id": "only-e1", "category": "opinions", "type": "boolean", "election_ids": ["e1"] },
    { "id": "only-e2", "category": "opinions", "type": "number", "election_ids": ["e2"], "custom_data": { "min": 0, "max": 10 } },
    { "id": "only-k1", "category": "opinions", "type": "singleChoiceCategorical", "constituency_ids": ["k1"] },
    { "id": "only-candidates", "category": "opinions", "type": "preferenceOrder", "entity_type": ["candidate"] },
    { "id": "only-parties", "category": "opinions", "type": "boolean", "entity_type": ["organization"] },
    { "id": "pick-two", "category": "opinions", "type": "multipleChoiceCategorical", "custom_data": { "minSelections": 2 }, "election_ids": [], "constituency_ids": [], "entity_type": [] },
    { "id": "draft", "category": "opinions", "type": "boolean", "draft": true },
    { "id": "in-scoped", "category": "scoped", "type": "singleChoiceOrdinal" },
    { "id": "outside-scoped", "category": "scoped", "type": "singleChoiceOrdinal", "election_ids": ["e2"] },
    { "id": "both-rounds", "category": "first-round", "type": "boolean", "election_rounds": [1, 2] },
    { "id": "second-round", "category": "first-round", "type": "boolean", "election_rounds": [2] },
    { "id": "in-draft", "category": "draft-opinions", "type": "boolean" },
    { "id": "motto", "category": "info", "type": "text", "required": true },
    { "id": "birthday", "category": "info", "type": "date", "required": true },
    { "id": "picture", "category": "info", "type": "image", "required": true, "election_ids": ["e2"] },
    { "id": "languages", "category": "info", "type": "multipleChoiceCategorical", "required": true, "constituency_ids": ["k2"] },
    { "id": "optional", "category": "info", "type": "text", "required": false },
    { "id": "locked", "category": "info", "type": "text", "required": true, "custom_data": { "locked": true } },
    { "id": "unlocked", "category": "info", "type": "boolean", "required": true, "custom_data": { "locked": false } },
    { "id": "members", "category": "party-info", "type": "number", "required": true }
  ],
  "entities": [
    { "id": "not-nominated", "type": "candidate", "nominations": [], "answers": {}, "expect": null },
    {
      "id": "nothing-answered",
      "type": "candidate",
      "nominations": [["e1", "k1"]],
      "answers": {},
      "expect": { "asked": 6, "unanswered": 6, "infoUnanswered": 3 }
    },
    {
      "id": "all-answered",
      "type": "candidate",
      "nominations": [["e1", "k1"]],
      "answers": {
        "everyone": "1",
        "only-e1": false,
        "only-k1": "2",
        "only-candidates": ["3", "1", "2"],
        "pick-two": ["1", "2"],
        "both-rounds": true,
        "motto": { "en": "", "fi": "Eteenpäin" },
        "birthday": "1990-01-01",
        "unlocked": false
      },
      "expect": { "asked": 6, "unanswered": 0, "infoUnanswered": 0 }
    },
    {
      "id": "empty-values",
      "type": "candidate",
      "nominations": [["e1", "k1"]],
      "answers": {
        "everyone": null,
        "only-e1": true,
        "pick-two": ["1"],
        "motto": { "en": " " },
        "birthday": null,
        "unlocked": true
      },
      "expect": { "asked": 6, "unanswered": 5, "infoUnanswered": 2 }
    },
    {
      "id": "two-contests",
      "type": "candidate",
      "nominations": [["e1", "k2"], ["e2", "k1"]],
      "answers": { "only-e2": 0, "in-scoped": "3", "picture": { "path": "a/b.png" }, "languages": [] },
      "expect": { "asked": 8, "unanswered": 6, "infoUnanswered": 4 }
    },
    {
      "id": "answers-to-others",
      "type": "candidate",
      "nominations": [["e2", "k2"]],
      "answers": { "only-e1": true, "only-k1": "1", "only-parties": true, "outside-scoped": "1", "second-round": true, "optional": { "en": "Yes" } },
      "expect": { "asked": 5, "unanswered": 5, "infoUnanswered": 5 }
    },
    {
      "id": "party",
      "type": "organization",
      "nominations": [["e1", "k2"]],
      "answers": { "only-parties": true, "in-scoped": "1", "members": 0 },
      "expect": { "asked": 6, "unanswered": 4, "infoUnanswered": 4 }
    }
  ]
}
$cases$::jsonb AS doc;

-- The id of the row a key names, and the ids of the rows a filter names.
CREATE FUNCTION pg_temp.id_of (p_key text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $fn$
  SELECT md5('question-counts/' || p_key)::uuid
$fn$;

CREATE FUNCTION pg_temp.ids_of (p_keys jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE WHEN jsonb_typeof(p_keys) = 'array'
    THEN COALESCE((SELECT jsonb_agg(pg_temp.id_of(k.key)) FROM jsonb_array_elements_text(p_keys) k (key)), '[]') END
$fn$;

CREATE FUNCTION pg_temp.rows_of (p_list text) RETURNS SETOF jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_array_elements(c.doc -> p_list) FROM cases c
$fn$;

DELETE FROM public.questions
WHERE
  project_id = test_id ('project_a');

DELETE FROM public.question_categories
WHERE
  project_id = test_id ('project_a');

UPDATE public.projects
SET
  default_locale = 'en',
  locales = '{en,fi}'
WHERE
  id = test_id ('project_a');

INSERT INTO
  public.elections (id, project_id, name)
SELECT
  pg_temp.id_of (r #>> '{}'),
  test_id ('project_a'),
  jsonb_build_object('en', r)
FROM
  pg_temp.rows_of ('elections') r;

INSERT INTO
  public.constituencies (id, project_id, name)
SELECT
  pg_temp.id_of (r #>> '{}'),
  test_id ('project_a'),
  jsonb_build_object('en', r)
FROM
  pg_temp.rows_of ('constituencies') r;

INSERT INTO
  public.constituency_groups (id, project_id, name)
VALUES
  (
    pg_temp.id_of ('group'),
    test_id ('project_a'),
    '{"en": "Group"}'
  );

INSERT INTO
  public.constituency_group_constituencies (constituency_group_id, constituency_id)
SELECT
  pg_temp.id_of ('group'),
  pg_temp.id_of (r #>> '{}')
FROM
  pg_temp.rows_of ('constituencies') r;

INSERT INTO
  public.election_constituency_groups (election_id, constituency_group_id)
SELECT
  pg_temp.id_of (r #>> '{}'),
  pg_temp.id_of ('group')
FROM
  pg_temp.rows_of ('elections') r;

INSERT INTO
  public.question_categories (
    id,
    project_id,
    name,
    category_type,
    draft,
    election_ids,
    constituency_ids,
    entity_type,
    election_rounds
  )
SELECT
  pg_temp.id_of (r ->> 'id'),
  test_id ('project_a'),
  jsonb_build_object('en', r ->> 'id'),
  (r ->> 'type')::public.category_type,
  COALESCE((r ->> 'draft')::boolean, false),
  pg_temp.ids_of (r -> 'election_ids'),
  pg_temp.ids_of (r -> 'constituency_ids'),
  r -> 'entity_type',
  r -> 'election_rounds'
FROM
  pg_temp.rows_of ('categories') r;

-- `outside-scoped` and `both-rounds` name what their categories do not, as rows stored before that was refused may.
ALTER TABLE questions DISABLE TRIGGER enforce_question_within_category;

INSERT INTO
  public.questions (
    id,
    project_id,
    name,
    category_id,
    type,
    required,
    custom_data,
    choices,
    election_ids,
    constituency_ids,
    entity_type,
    election_rounds,
    draft
  )
SELECT
  pg_temp.id_of (r ->> 'id'),
  test_id ('project_a'),
  jsonb_build_object('en', r ->> 'id'),
  pg_temp.id_of (r ->> 'category'),
  (r ->> 'type')::public.question_type,
  COALESCE((r ->> 'required')::boolean, false),
  r -> 'custom_data',
  CASE
    WHEN r ->> 'type' IN (
      'singleChoiceOrdinal',
      'singleChoiceCategorical',
      'multipleChoiceCategorical',
      'preferenceOrder'
    ) THEN '[{"id": "1", "label": {"en": "One"}, "normalizableValue": 1}, {"id": "2", "label": {"en": "Two"}, "normalizableValue": 2}, {"id": "3", "label": {"en": "Three"}, "normalizableValue": 3}]'::jsonb
  END,
  pg_temp.ids_of (r -> 'election_ids'),
  pg_temp.ids_of (r -> 'constituency_ids'),
  r -> 'entity_type',
  r -> 'election_rounds',
  COALESCE((r ->> 'draft')::boolean, false)
FROM
  pg_temp.rows_of ('questions') r;

ALTER TABLE questions ENABLE TRIGGER enforce_question_within_category;

CREATE FUNCTION pg_temp.answers_of (p_answers jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $fn$
  SELECT COALESCE(jsonb_object_agg(pg_temp.id_of(a.key), jsonb_build_object('value', a.value)), '{}')
  FROM jsonb_each(p_answers) a
$fn$;

INSERT INTO
  public.candidates (id, project_id, first_name, last_name, answers)
SELECT
  pg_temp.id_of (r ->> 'id'),
  test_id ('project_a'),
  'Case',
  r ->> 'id',
  pg_temp.answers_of (r -> 'answers')
FROM
  pg_temp.rows_of ('entities') r
WHERE
  r ->> 'type' = 'candidate';

INSERT INTO
  public.organizations (id, project_id, name, answers)
SELECT
  pg_temp.id_of (r ->> 'id'),
  test_id ('project_a'),
  jsonb_build_object('en', r ->> 'id'),
  pg_temp.answers_of (r -> 'answers')
FROM
  pg_temp.rows_of ('entities') r
WHERE
  r ->> 'type' = 'organization';

INSERT INTO
  public.nominations (
    project_id,
    election_id,
    constituency_id,
    candidate_id,
    organization_id
  )
SELECT
  test_id ('project_a'),
  pg_temp.id_of (n ->> 0),
  pg_temp.id_of (n ->> 1),
  CASE
    WHEN r ->> 'type' = 'candidate' THEN pg_temp.id_of (r ->> 'id')
  END,
  CASE
    WHEN r ->> 'type' = 'organization' THEN pg_temp.id_of (r ->> 'id')
  END
FROM
  pg_temp.rows_of ('entities') r,
  jsonb_array_elements(r -> 'nominations') n;

--------------------------------------------------------------------------------
-- The counts
--------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.counts_of (p_key text) RETURNS jsonb LANGUAGE sql STABLE AS $fn$
  SELECT jsonb_build_object('asked', c.opinion_asked, 'unanswered', c.opinion_unanswered, 'infoUnanswered', c.required_info_unanswered)
  FROM (VALUES ('candidate'::public.entity_type), ('organization')) t (type),
    private.contestant_question_counts(test_id('project_a'), t.type) c
  WHERE c.entity_id = pg_temp.id_of(p_key)
$fn$;

-- 7 cases
SELECT
  is (
    pg_temp.counts_of (r ->> 'id'),
    NULLIF(r -> 'expect', 'null'),
    'QUESTION-COUNTS: ' || (r ->> 'id')
  )
FROM
  pg_temp.rows_of ('entities') r;

UPDATE public.candidates
SET
  answers = answers || jsonb_build_object(
    pg_temp.id_of ('motto'),
    '{"value": {"sv": "Framåt"}}'::jsonb
  )
WHERE
  id = pg_temp.id_of ('all-answered');

SELECT
  is (
    pg_temp.counts_of ('all-answered') -> 'infoUnanswered',
    '1'::jsonb,
    'QUESTION-COUNTS: a text in a locale the project does not offer is no answer'
  );

UPDATE public.projects
SET
  locales = NULL
WHERE
  id = test_id ('project_a');

SELECT
  is (
    pg_temp.counts_of ('all-answered') -> 'infoUnanswered',
    '0'::jsonb,
    'QUESTION-COUNTS: a project that names no locales offers every one'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.contestant_question_counts (test_id ('project_a'), 'faction')
    ),
    0::bigint,
    'QUESTION-COUNTS: a type that is no contestant has no counts'
  );

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.contestant_question_counts (test_id ('project_b'), 'candidate') c
        JOIN public.candidates a ON a.id = c.entity_id
      WHERE
        a.project_id <> test_id ('project_b')
    ),
    0::bigint,
    'QUESTION-COUNTS: another project''s contestants are not counted'
  );

SELECT
  ok (
    NOT has_function_privilege(
      'service_role',
      'private.contestant_question_counts(uuid, public.entity_type)',
      'EXECUTE'
    ),
    'QUESTION-COUNTS: no API role executes the function'
  );

--------------------------------------------------------------------------------
-- The list's filters
--------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.page_of (
  p_filters jsonb,
  p_type public.entity_type DEFAULT 'candidate'
) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT public.admin_contestant_page(test_id('project_a'), p_type, NULL, p_filters, 50, 0, NULL, 'en')
$fn$;

-- The case keys of the candidates a filter keeps, in order.
CREATE FUNCTION pg_temp.kept (p_filters jsonb) RETURNS text LANGUAGE sql AS $fn$
  SELECT string_agg(r ->> 'last_name', ',' ORDER BY r ->> 'last_name')
  FROM jsonb_array_elements(pg_temp.page_of(p_filters) -> 'rows') r
  WHERE r ->> 'first_name' = 'Case'
$fn$;

SELECT
  is (
    pg_temp.kept ('{"unanswered": "any"}'),
    'answers-to-others,empty-values,nothing-answered,two-contests',
    'QUESTION-COUNTS: "any" keeps the contestants with an unanswered opinion question'
  );

SELECT
  is (
    pg_temp.kept ('{"unanswered": "all"}'),
    'answers-to-others,nothing-answered',
    'QUESTION-COUNTS: "all" keeps the contestants who have answered none'
  );

SELECT
  is (
    pg_temp.kept ('{"required_info_missing": true}'),
    'answers-to-others,empty-values,nothing-answered,two-contests',
    'QUESTION-COUNTS: missing required info keeps the contestants with an unanswered required question'
  );

SELECT
  is (
    pg_temp.kept ('{"required_info_missing": false}'),
    'all-answered,not-nominated',
    'QUESTION-COUNTS: complete required info keeps the others'
  );

UPDATE public.candidates
SET
  last_name = ''
WHERE
  id = pg_temp.id_of ('all-answered');

SELECT
  is (
    pg_temp.kept ('{"required_info_missing": false}'),
    'not-nominated',
    'QUESTION-COUNTS: a contestant without a name misses required info'
  );

UPDATE public.candidates
SET
  last_name = 'all-answered'
WHERE
  id = pg_temp.id_of ('all-answered');

SELECT
  is (
    pg_temp.kept ('{"nominated": false}'),
    'not-nominated',
    'QUESTION-COUNTS: the contestants with no nomination'
  );

SELECT
  is (
    pg_temp.kept ('{"nominated": true}'),
    'all-answered,answers-to-others,empty-values,nothing-answered,two-contests',
    'QUESTION-COUNTS: the contestants with a nomination'
  );

SELECT
  is (
    pg_temp.kept (
      jsonb_build_object(
        'unanswered',
        'any',
        'election_id',
        pg_temp.id_of ('e2'),
        'constituency_id',
        pg_temp.id_of ('k1')
      )
    ),
    'two-contests',
    'QUESTION-COUNTS: filters narrow together'
  );

SELECT
  is (
    pg_temp.page_of ('{"unanswered": "all"}', 'organization') -> 'total',
    (
      SELECT
        to_jsonb(count(*))
      FROM
        private.contestant_question_counts (test_id ('project_a'), 'organization') c
      WHERE
        c.opinion_asked > 0
        AND c.opinion_unanswered = c.opinion_asked
    ),
    'QUESTION-COUNTS: organizations are filtered as well'
  );

-- A party's candidate, nominated under the party, and another under its faction.
INSERT INTO
  public.factions (id, project_id, organization_id, name)
VALUES
  (
    pg_temp.id_of ('faction'),
    test_id ('project_a'),
    pg_temp.id_of ('party'),
    '{"en": "Faction"}'
  );

INSERT INTO
  public.nominations (
    id,
    project_id,
    election_id,
    constituency_id,
    faction_id,
    parent_nomination_id
  )
SELECT
  pg_temp.id_of ('faction-nomination'),
  n.project_id,
  n.election_id,
  n.constituency_id,
  pg_temp.id_of ('faction'),
  n.id
FROM
  public.nominations n
WHERE
  n.organization_id = pg_temp.id_of ('party');

INSERT INTO
  public.nominations (
    project_id,
    election_id,
    constituency_id,
    candidate_id,
    parent_nomination_id
  )
SELECT
  n.project_id,
  n.election_id,
  n.constituency_id,
  pg_temp.id_of ('nothing-answered'),
  n.id
FROM
  public.nominations n
WHERE
  n.organization_id = pg_temp.id_of ('party')
UNION ALL
SELECT
  n.project_id,
  n.election_id,
  n.constituency_id,
  pg_temp.id_of ('all-answered'),
  n.id
FROM
  public.nominations n
WHERE
  n.id = pg_temp.id_of ('faction-nomination');

SELECT
  is (
    pg_temp.kept (
      jsonb_build_object('organization_id', pg_temp.id_of ('party'))
    ),
    'all-answered,nothing-answered',
    'QUESTION-COUNTS: a party''s candidates are those under it or its factions'
  );

SELECT
  is (
    pg_temp.kept (
      jsonb_build_object(
        'organization_id',
        pg_temp.id_of ('party'),
        'constituency_id',
        pg_temp.id_of ('k1')
      )
    ),
    NULL,
    'QUESTION-COUNTS: the party and the constituency are of one nomination'
  );

SELECT
  ok (
    pg_temp.page_of ('{}') -> 'organizations' @> jsonb_build_array(
      jsonb_build_object(
        'id',
        pg_temp.id_of ('party'),
        'name',
        '{"en": "party"}'::jsonb
      )
    ),
    'QUESTION-COUNTS: a candidate page offers the nominated parties'
  );

SELECT
  is (
    pg_temp.page_of ('{}', 'organization') -> 'organizations',
    '[]'::jsonb,
    'QUESTION-COUNTS: an organization page offers none'
  );

-- Three accounts: one that has never signed in, one from yesterday and one from forty days ago.
CREATE FUNCTION pg_temp.account_for (p_key text, p_signed_in timestamptz) RETURNS void LANGUAGE sql AS $fn$
  INSERT INTO auth.users (id, instance_id, aud, role, email, email_confirmed_at, last_sign_in_at)
  VALUES (pg_temp.id_of('user/' || p_key), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_key || '@example.test', now(), p_signed_in);
  INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
  VALUES (pg_temp.id_of('user/' || p_key), 'entity', 'candidate', pg_temp.id_of(p_key), 'editor');
$fn$;

SELECT
  pg_temp.account_for ('nothing-answered', NULL),
  pg_temp.account_for ('all-answered', now() - interval '1 day'),
  pg_temp.account_for ('empty-values', now() - interval '40 days');

SELECT
  is (
    pg_temp.kept (
      '{"last_sign_in": "never", "account_state": "email"}'
    ),
    'nothing-answered',
    'QUESTION-COUNTS: "never" keeps the accounts that have not signed in'
  );

SELECT
  is (
    pg_temp.kept ('{"last_sign_in": "never"}'),
    'answers-to-others,not-nominated,nothing-answered,two-contests',
    'QUESTION-COUNTS: "never" keeps the contestants with no account as well'
  );

SELECT
  is (
    pg_temp.kept ('{"last_sign_in": "last-7-days"}'),
    'all-answered',
    'QUESTION-COUNTS: a sign-in of the last seven days'
  );

SELECT
  is (
    pg_temp.kept ('{"last_sign_in": "over-7-days"}') || ' ' || pg_temp.kept ('{"last_sign_in": "over-30-days"}'),
    'empty-values empty-values',
    'QUESTION-COUNTS: a sign-in of longer ago'
  );

-- 4 refusals
SELECT
  throws_ok (
    format('SELECT pg_temp.page_of(%L)', f.filters),
    '22023',
    NULL,
    'QUESTION-COUNTS: ' || f.filters || ' is refused'
  )
FROM
  (
    VALUES
      ('{"unanswered": "none"}'),
      ('{"nominated": "yes"}'),
      ('{"last_sign_in": "yesterday"}'),
      ('{"organization_id": "x"}')
  ) f (filters);

SELECT
  *
FROM
  finish ();

ROLLBACK;
