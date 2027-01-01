-- =====================================================================
-- AI drafts: a text a language model wrote is kept apart from the question until an administrator approves it
--
-- No writer stores an unapproved text in the lists a question publishes; a job stores drafts by list and locale, and a later run replaces only its own list and locale; the review reads them with a version; approving publishes the drafts in place of the texts a language model wrote before, beside a person's, and discarding changes nothing published; a stale version, another project's administrator and a contestant are refused.
--
-- Schema under test: 535-question-ai-drafts.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (31);

SELECT
  create_test_data ();

CREATE FUNCTION pg_temp.drafts () RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$
  SELECT d.drafts FROM private.question_ai_drafts d WHERE d.question_id = test_id('question_a');
$$;

CREATE FUNCTION pg_temp.custom_data () RETURNS jsonb LANGUAGE sql SECURITY DEFINER AS $$
  SELECT q.custom_data FROM public.questions q WHERE q.id = test_id('question_a');
$$;

-- The version the review reads for question_a, as the current user.
CREATE FUNCTION pg_temp.version () RETURNS text LANGUAGE sql AS $$
  SELECT e ->> 'version'
  FROM jsonb_array_elements(public.list_question_ai_drafts(test_id('project_a'))) AS e
  WHERE e ->> 'question_id' = test_id('question_a')::text;
$$;

CREATE FUNCTION pg_temp.resolve (
  p_list text,
  p_locale text,
  p_decision text,
  p_version text
) RETURNS text LANGUAGE sql AS $$
  SELECT format(
    'SELECT public.resolve_question_ai_drafts(%L, %L, %L, %L, %L)',
    test_id('question_a'), p_locale, p_list, p_decision, p_version
  );
$$;

-- No writer stores an unapproved text in the question
UPDATE questions
SET
  custom_data = '{"arguments": {"en": [{"text": "Person"}, {"text": "Old", "ai": {"model": "m", "approved": true}}]}}'
WHERE
  id = test_id ('question_a');

SELECT
  throws_ok (
    format(
      'UPDATE public.questions SET custom_data = %L WHERE id = %L',
      c.custom_data,
      test_id ('question_a')
    ),
    '22023',
    NULL,
    'the owner does not store ' || c.what
  )
FROM
  (
    VALUES
      (
        '{"arguments": {"en": [{"text": "D", "ai": {"approved": false}}]}}',
        'a text marked unapproved'
      ),
      (
        '{"terms": [{"text": "D", "ai": {"model": "m"}}]}',
        'a marked text that states no approval, in a list without locales'
      ),
      (
        '{"infoSections": {"fi": [{"text": "D", "ai": true}]}}',
        'a text whose mark is no object'
      )
  ) AS c (custom_data, what);

SELECT
  lives_ok (
    format(
      'UPDATE public.questions SET custom_data = custom_data || %L WHERE id = %L',
      '{"terms": {"en": [{"text": "T", "ai": null}, {"text": "U", "ai": {"approved": true}}]}}',
      test_id ('question_a')
    ),
    'a text with a null mark and an approved one are stored'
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
      'UPDATE public.questions SET custom_data = %L WHERE id = %L',
      '{"arguments": {"en": [{"text": "D", "ai": {"approved": false}}]}}',
      test_id ('question_a')
    ),
    '22023',
    NULL,
    'nor does an administrator'
  );

-- A job stores drafts
SELECT
  lives_ok (
    format(
      'SELECT public.save_question_ai_drafts(%L, %L, %L)',
      test_id ('question_a'),
      'en',
      '{"arguments": [{"text": "New 1", "ai": {"model": "m", "approved": true, "added": true}}, {"text": "New 2"}], "terms": [{"text": "Term", "ai": {"model": "m"}}]}'
    ),
    'an administrator''s job stores the drafts of two lists in one locale'
  );

SELECT
  is (
    pg_temp.drafts (),
    '{"arguments": {"en": [{"text": "New 1", "ai": {"model": "m", "approved": false}}, {"text": "New 2", "ai": {"approved": false}}]}, "terms": {"en": [{"text": "Term", "ai": {"model": "m", "approved": false}}]}}'::jsonb,
    'each is kept unapproved and as one of a whole new set, in its order, whatever it said'
  );

SELECT
  is (
    pg_temp.custom_data () -> 'arguments',
    '{"en": [{"text": "Person"}, {"text": "Old", "ai": {"model": "m", "approved": true}}]}'::jsonb,
    'and the question publishes what it published'
  );

SELECT
  public.save_question_ai_drafts (
    test_id ('question_a'),
    'fi',
    '{"arguments": [{"text": "Uusi"}]}'
  );

SELECT
  public.save_question_ai_drafts (
    test_id ('question_a'),
    'en',
    '{"arguments": [{"text": "Newer"}], "terms": []}'
  );

SELECT
  is (
    pg_temp.drafts (),
    '{"arguments": {"en": [{"text": "Newer", "ai": {"approved": false}}], "fi": [{"text": "Uusi", "ai": {"approved": false}}]}}'::jsonb,
    'a later run replaces the drafts of its own lists and locale alone, and an empty list removes them'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.save_question_ai_drafts(%L, %L, %L)',
      test_id ('question_a'),
      c.locale,
      c.drafts
    ),
    '22023',
    NULL,
    'drafts are refused with ' || c.what
  )
FROM
  (
    VALUES
      (
        'en',
        '{"other": []}',
        'a list that is none of the three'
      ),
      (
        'en',
        '{"terms": {"en": []}}',
        'a list that is no array'
      ),
      (
        'en',
        '{"terms": ["text"]}',
        'an item that is no object'
      ),
      (' ', '{"terms": []}', 'a blank locale'),
      ('en', '[]', 'a value that is no object')
  ) AS c (locale, drafts, what);

SELECT
  throws_ok (
    format(
      'SELECT public.save_question_ai_drafts(%L, %L, %L)',
      test_id ('question_b'),
      'en',
      '{"terms": []}'
    ),
    '42501',
    NULL,
    'an administrator stores no draft for another project''s question'
  );

SELECT
  throws_ok (
    format(
      'SELECT public.list_question_ai_drafts(%L)',
      test_id ('project_b')
    ),
    '42501',
    NULL,
    'and reads none of another project'
  );

-- The review
SELECT
  is (
    public.list_question_ai_drafts (test_id ('project_a')) #- '{0,version}',
    jsonb_build_array(
      jsonb_build_object(
        'question_id',
        test_id ('question_a'),
        'question_name',
        '{"en": "Question A"}'::jsonb,
        'drafts',
        '{"arguments": {"en": [{"text": "Newer", "ai": {"approved": false}}], "fi": [{"text": "Uusi", "ai": {"approved": false}}]}}'::jsonb
      )
    ),
    'the review reads the project''s drafts by question, with the question''s name'
  );

SELECT
  throws_ok (
    pg_temp.resolve (
      'arguments',
      'en',
      'approve',
      '2000-01-01T00:00:00Z'
    ),
    'OV007',
    NULL,
    'a decision on a version that is not the stored one is refused'
  );

SELECT
  throws_ok (
    pg_temp.resolve ('terms', 'en', 'approve', pg_temp.version ()),
    'OV007',
    NULL,
    'and so is one on a list that holds no draft'
  );

SELECT
  throws_ok (
    pg_temp.resolve ('arguments', 'en', 'publish', pg_temp.version ()),
    '22023',
    NULL,
    'a decision is approve or discard'
  );

SELECT
  lives_ok (
    pg_temp.resolve ('arguments', 'fi', 'discard', pg_temp.version ()),
    'an administrator discards the drafts of one locale'
  );

SELECT
  is (
    pg_temp.drafts (),
    '{"arguments": {"en": [{"text": "Newer", "ai": {"approved": false}}]}}'::jsonb,
    'which removes them and leaves the others'
  );

SELECT
  is (
    pg_temp.custom_data () -> 'arguments',
    '{"en": [{"text": "Person"}, {"text": "Old", "ai": {"model": "m", "approved": true}}]}'::jsonb,
    'and changes nothing the question publishes'
  );

SELECT
  lives_ok (
    pg_temp.resolve ('arguments', 'en', 'approve', pg_temp.version ()),
    'an administrator approves the drafts of a list in a locale'
  );

SELECT
  is (
    pg_temp.custom_data (),
    '{"arguments": {"en": [{"text": "Person"}, {"text": "Newer", "ai": {"approved": true}}]}, "terms": {"en": [{"text": "T", "ai": null}, {"text": "U", "ai": {"approved": true}}]}}'::jsonb,
    'they replace the texts a language model wrote before, after the person''s, and the other lists stay'
  );

SELECT
  is (
    pg_temp.drafts (),
    NULL,
    'and a question with no draft left has no row'
  );

SELECT
  is (
    public.list_question_ai_drafts (test_id ('project_a')),
    '[]'::jsonb,
    'a project without drafts answers an empty list'
  );

-- A list stored without locales
UPDATE public.questions
SET
  custom_data = custom_data || '{"infoSections": [{"title": "Person"}, {"title": "Old", "ai": {"approved": true}}, {"title": "Unmarked", "ai": null}]}'
WHERE
  id = test_id ('question_a');

SELECT
  public.save_question_ai_drafts (
    test_id ('question_a'),
    'en',
    '{"infoSections": [{"title": "New"}]}'
  );

SELECT
  public.resolve_question_ai_drafts (
    test_id ('question_a'),
    'en',
    'infoSections',
    'approve',
    pg_temp.version ()::timestamptz
  );

SELECT
  is (
    pg_temp.custom_data () -> 'infoSections',
    '{"en": [{"title": "Person"}, {"title": "Unmarked", "ai": null}, {"title": "New", "ai": {"approved": true}}]}'::jsonb,
    'approving the drafts of a list stored without locales keeps its texts a person wrote, under the locale approved'
  );

-- A contestant, and nobody signed in
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      'SELECT public.save_question_ai_drafts(%L, %L, %L)',
      test_id ('question_a'),
      'en',
      '{"terms": [{"text": "X"}]}'
    ),
    '42501',
    NULL,
    'a candidate stores no draft'
  );

SELECT
  reset_role ();

SELECT
  ok (
    NOT has_function_privilege(
      'anon',
      'public.save_question_ai_drafts(uuid, text, jsonb)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.list_question_ai_drafts(uuid)',
      'EXECUTE'
    )
    AND NOT has_function_privilege(
      'anon',
      'public.resolve_question_ai_drafts(uuid, text, text, text, timestamptz)',
      'EXECUTE'
    )
    AND NOT has_table_privilege(
      'authenticated',
      'private.question_ai_drafts',
      'SELECT'
    ),
    'anon runs none of the three functions, and a signed-in caller does not read the table'
  );

INSERT INTO
  private.question_ai_drafts (question_id, project_id, drafts)
VALUES
  (
    test_id ('question_a'),
    test_id ('project_a'),
    '{"terms": {"en": [{"text": "X", "ai": {"approved": false}}]}}'
  );

DELETE FROM questions
WHERE
  id = test_id ('question_a');

SELECT
  is (
    (
      SELECT
        count(*)
      FROM
        private.question_ai_drafts
    ),
    0::bigint,
    'drafts go with their question'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
