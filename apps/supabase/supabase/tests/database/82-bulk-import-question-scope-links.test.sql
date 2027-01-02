-- 82-bulk-import-question-scope-links.test.sql: bulk_import writes a question's and a question category's election and constituency scope from references by external id
--
-- A `question_categories` or `questions` item of bulk_import may carry `elections` and `constituencies`, each a JSON array of references in the form resolve_external_ref reads. The function resolves every reference inside the item's own project and writes the ids, as text and in the references' order, to `election_ids` / `constituency_ids` before the row is upserted. `[]` stores `[]`, an absent key leaves the stored column as it is, and the created / updated counts are those of the same payload without the keys. A value that is not an array, a reference to a row of another project, and an item giving a key together with its id column are refused, and a refused payload writes nothing. On a `constituency_groups` item `constituencies` keeps its meaning as a join key, and `elections` on any other collection is an unknown column. Every assertion pairs its value with a scope fact, so each fails on its own while the keys are unknown columns. Every assertion's description begins with `SCOPE: `.
--
-- The import is asserted as the service role, the seeder's role, and as a project admin, under whose row-level security the question tables' own policies decide.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 103-questions.sql (question_categories, questions)
-- - 501-bulk-operations.sql (bulk_import, _bulk_upsert_record, resolve_external_ref)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (25);

SELECT
  create_test_data ();

-- One payload: elections E1 and E2, constituencies C1 and C2, a category scoped to [E2, E1], a question Q1 scoped to [E2] and [C1], and a question Q2 scoped to `[]` elections. Every reference is by external id.
CREATE FUNCTION bqs_payload (p_prefix text, p_project_id uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'elections', jsonb_build_array(
      jsonb_build_object('project_id', p_project_id, 'external_id', p_prefix || '-e1', 'name', '{"en": "BQS election 1"}'::jsonb),
      jsonb_build_object('project_id', p_project_id, 'external_id', p_prefix || '-e2', 'name', '{"en": "BQS election 2"}'::jsonb)
    ),
    'constituencies', jsonb_build_array(
      jsonb_build_object('project_id', p_project_id, 'external_id', p_prefix || '-c1', 'name', '{"en": "BQS constituency 1"}'::jsonb),
      jsonb_build_object('project_id', p_project_id, 'external_id', p_prefix || '-c2', 'name', '{"en": "BQS constituency 2"}'::jsonb)
    ),
    'question_categories', jsonb_build_array(
      jsonb_build_object(
        'project_id', p_project_id,
        'external_id', p_prefix || '-cat',
        'name', '{"en": "BQS category"}'::jsonb,
        'elections', jsonb_build_array(
          jsonb_build_object('external_id', p_prefix || '-e2'),
          jsonb_build_object('external_id', p_prefix || '-e1')
        )
      )
    ),
    'questions', jsonb_build_array(
      jsonb_build_object(
        'project_id', p_project_id,
        'external_id', p_prefix || '-q1',
        'type', 'text',
        'name', '{"en": "BQS question 1"}'::jsonb,
        'category', jsonb_build_object('external_id', p_prefix || '-cat'),
        'elections', jsonb_build_array(jsonb_build_object('external_id', p_prefix || '-e2')),
        'constituencies', jsonb_build_array(jsonb_build_object('external_id', p_prefix || '-c1'))
      ),
      jsonb_build_object(
        'project_id', p_project_id,
        'external_id', p_prefix || '-q2',
        'type', 'text',
        'name', '{"en": "BQS question 2"}'::jsonb,
        'category', jsonb_build_object('external_id', p_prefix || '-cat'),
        'elections', '[]'::jsonb
      )
    )
  );
$$;

-- One question item of project A in category bqs-1-cat, with the given extra keys.
CREATE FUNCTION bqs_question (p_external_id text, p_extra jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object(
    'questions', jsonb_build_array(
      jsonb_build_object(
        'project_id', test_id ('project_a'),
        'external_id', p_external_id,
        'type', 'text',
        'name', '{"en": "BQS question"}'::jsonb,
        'category', '{"external_id": "bqs-1-cat"}'::jsonb
      ) || p_extra
    )
  );
$$;

-- bulk_import, with a raise answered as its SQLSTATE and message. The raise still rolls back everything the import wrote, and each assertion that imports reports its own result instead of ending the file.
CREATE FUNCTION bqs_import (p_data jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
  RETURN public.bulk_import(p_data);
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('raised', SQLSTATE, 'message', SQLERRM);
END;
$$;

-- The id of a row of project A's `p_table` named by external id, as the JSON string a scope column stores.
CREATE FUNCTION bqs_ref (p_table text, p_external_id text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  found_id uuid;
BEGIN
  EXECUTE format('SELECT id FROM public.%I WHERE project_id = $1 AND external_id = $2', p_table)
  INTO found_id USING test_id ('project_a'), p_external_id;
  RETURN to_jsonb(found_id::text);
END;
$$;

-- The stored scope of a question or category of project A, as one object.
CREATE FUNCTION bqs_scope (p_table text, p_external_id text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  scope jsonb;
BEGIN
  EXECUTE format(
    'SELECT jsonb_build_object(''election_ids'', election_ids, ''constituency_ids'', constituency_ids) FROM public.%I WHERE project_id = $1 AND external_id = $2',
    p_table
  ) INTO scope USING test_id ('project_a'), p_external_id;
  RETURN scope;
END;
$$;

GRANT
EXECUTE ON FUNCTION bqs_payload (text, uuid) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION bqs_question (text, jsonb) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION bqs_import (jsonb) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION bqs_ref (text, text) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION bqs_scope (text, text) TO authenticated,
service_role;

-- The service role is the seeder's role.
SELECT
  set_config('request.jwt.claims', '', true);

SELECT
  set_config('role', 'service_role', true);

-- =====================================================================
-- Section 1: references of the same payload and of stored rows resolve, in order
-- =====================================================================
SELECT
  is (
    bqs_import (bqs_payload ('bqs-1', test_id ('project_a'))),
    '{
      "elections": {"created": 2, "updated": 0},
      "constituencies": {"created": 2, "updated": 0},
      "question_categories": {"created": 1, "updated": 0},
      "questions": {"created": 2, "updated": 0}
    }'::jsonb,
    'SCOPE: one import of elections, constituencies, a category and questions with scope keys answers the counts of the same payload without them'
  );

SELECT
  is (
    bqs_scope ('question_categories', 'bqs-1-cat') -> 'election_ids',
    jsonb_build_array(
      bqs_ref ('elections', 'bqs-1-e2'),
      bqs_ref ('elections', 'bqs-1-e1')
    ),
    'SCOPE: the category''s elections [E2, E1] are stored as election_ids holding their ids as text, in the references'' order'
  );

SELECT
  is (
    bqs_scope ('questions', 'bqs-1-q1'),
    jsonb_build_object(
      'election_ids',
      jsonb_build_array(bqs_ref ('elections', 'bqs-1-e2')),
      'constituency_ids',
      jsonb_build_array(bqs_ref ('constituencies', 'bqs-1-c1'))
    ),
    'SCOPE: a question''s elections and constituencies are stored as election_ids and constituency_ids'
  );

SELECT
  is (
    bqs_import (
      bqs_question (
        'bqs-1-q3',
        '{"elections": [{"external_id": "bqs-1-e1"}]}'::jsonb
      )
    ),
    '{"questions": {"created": 1, "updated": 0}}'::jsonb,
    'SCOPE: a question referencing an election stored by an earlier import, not in its payload, is imported'
  );

SELECT
  is (
    bqs_scope ('questions', 'bqs-1-q3') -> 'election_ids',
    jsonb_build_array(bqs_ref ('elections', 'bqs-1-e1')),
    'SCOPE: and its reference to the stored election resolves to that election''s id'
  );

-- Two questions alike but for their external ids: one scoped by reference, one by the id column.
SELECT
  bqs_import (
    bqs_question (
      'bqs-eq-ids',
      jsonb_build_object(
        'election_ids',
        jsonb_build_array(bqs_ref ('elections', 'bqs-1-e1'))
      )
    )
  );

SELECT
  bqs_import (
    bqs_question (
      'bqs-eq-link',
      '{"elections": [{"external_id": "bqs-1-e1"}]}'::jsonb
    )
  );

SELECT
  is (
    jsonb_build_object(
      'row',
      (
        SELECT
          to_jsonb(q) - 'id' - 'short_id' - 'created_at' - 'updated_at' - 'external_id'
        FROM
          questions q
        WHERE
          q.external_id = 'bqs-eq-link'
      ),
      'election_ids',
      bqs_scope ('questions', 'bqs-eq-link') -> 'election_ids'
    ),
    jsonb_build_object(
      'row',
      (
        SELECT
          to_jsonb(q) - 'id' - 'short_id' - 'created_at' - 'updated_at' - 'external_id'
        FROM
          questions q
        WHERE
          q.external_id = 'bqs-eq-ids'
      ),
      'election_ids',
      jsonb_build_array(bqs_ref ('elections', 'bqs-1-e1'))
    ),
    'SCOPE: a question imported with elections [E1] is stored as the same question imported with election_ids [E1''s id]'
  );

-- =====================================================================
-- Section 2: [] means all, an absent key leaves the column, a present key replaces it
-- =====================================================================
SELECT
  is (
    bqs_scope ('questions', 'bqs-1-q2') -> 'election_ids',
    '[]'::jsonb,
    'SCOPE: elections [] is stored as election_ids []'
  );

SELECT
  is (
    bqs_import (
      bqs_question (
        'bqs-1-q1',
        '{"name": {"en": "BQS question 1, renamed"}}'::jsonb
      )
    ),
    '{"questions": {"created": 0, "updated": 1}}'::jsonb,
    'SCOPE: re-importing a scoped question without the scope keys updates it'
  );

SELECT
  is (
    bqs_scope ('questions', 'bqs-1-q1'),
    jsonb_build_object(
      'election_ids',
      jsonb_build_array(bqs_ref ('elections', 'bqs-1-e2')),
      'constituency_ids',
      jsonb_build_array(bqs_ref ('constituencies', 'bqs-1-c1'))
    ),
    'SCOPE: and leaves its stored election_ids and constituency_ids as they were'
  );

SELECT
  is (
    bqs_import (
      bqs_question (
        'bqs-1-q1',
        '{"elections": [{"external_id": "bqs-1-e1"}]}'::jsonb
      )
    ),
    '{"questions": {"created": 0, "updated": 1}}'::jsonb,
    'SCOPE: re-importing the question with elections [E1] updates it'
  );

SELECT
  is (
    bqs_scope ('questions', 'bqs-1-q1'),
    jsonb_build_object(
      'election_ids',
      jsonb_build_array(bqs_ref ('elections', 'bqs-1-e1')),
      'constituency_ids',
      jsonb_build_array(bqs_ref ('constituencies', 'bqs-1-c1'))
    ),
    'SCOPE: and replaces its election_ids, leaving the constituency_ids it did not name'
  );

-- =====================================================================
-- Section 3: refusals
-- =====================================================================
SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object('question_categories', jsonb_build_array(jsonb_build_object(
        'project_id', %1$L, 'external_id', 'bqs-string-cat', 'elections', 'bqs-1-e1'))))$$,
      test_id ('project_a')
    ),
    'P0001',
    'Collection "question_categories" item bqs-string-cat: elections must be a JSON array of references',
    'SCOPE: a category''s elections that is a string is refused, naming the collection, the item and the key'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(%1$L::jsonb)$$,
      bqs_question ('bqs-null-q', '{"elections": null}'::jsonb)
    ),
    'P0001',
    'Collection "questions" item bqs-null-q: elections must be a JSON array of references',
    'SCOPE: a question''s elections that is JSON null is refused as not an array'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(%1$L::jsonb)$$,
      bqs_question (
        'bqs-cross-q',
        jsonb_build_object(
          'constituencies',
          jsonb_build_array(to_jsonb(test_id ('constituency_b')::text))
        )
      )
    ),
    'P0001',
    'Collection "questions" item bqs-cross-q: constituencies names a row that is not one of the item''s project''s constituencies',
    'SCOPE: a question''s constituencies naming another project''s constituency by its bare uuid is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object('question_categories', jsonb_build_array(jsonb_build_object(
        'project_id', %1$L, 'external_id', 'bqs-cross-cat',
        'elections', jsonb_build_array(to_jsonb(%2$L::text))))))$$,
      test_id ('project_a'),
      test_id ('election_b')
    ),
    'P0001',
    'Collection "question_categories" item bqs-cross-cat: elections names a row that is not one of the item''s project''s elections',
    'SCOPE: a category''s elections naming another project''s election by its bare uuid is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object('question_categories', jsonb_build_array(jsonb_build_object(
        'project_id', %1$L, 'external_id', 'bqs-both-cat',
        'elections', '[{"external_id": "bqs-1-e1"}]'::jsonb,
        'election_ids', '[]'::jsonb))))$$,
      test_id ('project_a')
    ),
    'P0001',
    'Collection "question_categories" item bqs-both-cat: elections and election_ids are given together',
    'SCOPE: an item giving elections together with election_ids is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(%1$L::jsonb)$$,
      bqs_question (
        'bqs-both-q',
        '{"constituencies": [{"external_id": "bqs-1-c1"}], "constituency_ids": []}'::jsonb
      )
    ),
    'P0001',
    'Collection "questions" item bqs-both-q: constituencies and constituency_ids are given together',
    'SCOPE: an item giving constituencies together with constituency_ids is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(%1$L::jsonb)$$,
      bqs_question (
        'bqs-nope-q',
        '{"elections": [{"external_id": "nope"}]}'::jsonb
      )
    ),
    'P0001',
    'External reference not found: external_id "nope" in table "elections"',
    'SCOPE: a reference to an external id the project does not have raises as resolve_external_ref raises'
  );

-- A payload whose category and first question are valid and whose second question is refused.
SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object(
        'question_categories', jsonb_build_array(jsonb_build_object(
          'project_id', %1$L, 'external_id', 'bqs-rb-cat', 'elections', '[{"external_id": "bqs-1-e1"}]'::jsonb)),
        'questions', jsonb_build_array(
          jsonb_build_object('project_id', %1$L, 'external_id', 'bqs-rb-q1', 'type', 'text',
            'category', '{"external_id": "bqs-rb-cat"}'::jsonb, 'elections', '[{"external_id": "bqs-1-e1"}]'::jsonb),
          jsonb_build_object('project_id', %1$L, 'external_id', 'bqs-rb-q2', 'type', 'text',
            'category', '{"external_id": "bqs-rb-cat"}'::jsonb, 'elections', 'bqs-1-e1'::text))))$$,
      test_id ('project_a')
    ),
    'P0001',
    'Collection "questions" item bqs-rb-q2: elections must be a JSON array of references',
    'SCOPE: a payload whose second question carries a refused scope is refused'
  );

SELECT
  is (
    jsonb_build_object(
      'rows_of_refused_payload',
      (
        SELECT
          count(*)::integer
        FROM
          question_categories
        WHERE
          external_id LIKE 'bqs-rb-%'
      ) + (
        SELECT
          count(*)::integer
        FROM
          questions
        WHERE
          external_id LIKE 'bqs-rb-%'
      ),
      'stored_category_scope',
      bqs_scope ('question_categories', 'bqs-1-cat') -> 'election_ids'
    ),
    jsonb_build_object(
      'rows_of_refused_payload',
      0,
      'stored_category_scope',
      jsonb_build_array(
        bqs_ref ('elections', 'bqs-1-e2'),
        bqs_ref ('elections', 'bqs-1-e1')
      )
    ),
    'SCOPE: and wrote nothing, its valid category and first question included'
  );

-- =====================================================================
-- Section 4: the keys are scope keys on the two question collections only
-- =====================================================================
SELECT
  bqs_import (
    jsonb_build_object(
      'constituency_groups',
      jsonb_build_array(
        jsonb_build_object(
          'project_id',
          test_id ('project_a'),
          'external_id',
          'bqs-g-cg',
          'name',
          '{"en": "BQS group"}'::jsonb,
          'constituencies',
          '[{"external_id": "bqs-1-c2"}]'::jsonb
        )
      )
    )
  );

SELECT
  is (
    jsonb_build_object(
      'join_rows',
      (
        SELECT
          count(*)::integer
        FROM
          constituency_group_constituencies cgc
          JOIN constituency_groups cg ON cg.id = cgc.constituency_group_id
          JOIN constituencies c ON c.id = cgc.constituency_id
        WHERE
          cg.external_id = 'bqs-g-cg'
          AND c.external_id = 'bqs-1-c2'
      ),
      'question_scope',
      bqs_scope ('questions', 'bqs-1-q1') -> 'constituency_ids'
    ),
    jsonb_build_object(
      'join_rows',
      1,
      'question_scope',
      jsonb_build_array(bqs_ref ('constituencies', 'bqs-1-c1'))
    ),
    'SCOPE: constituencies on a constituency_groups item still writes constituency_group_constituencies, while on a question it is a scope'
  );

SELECT
  is (
    jsonb_build_object(
      'raised',
      bqs_import (
        jsonb_build_object(
          'organizations',
          jsonb_build_array(
            jsonb_build_object(
              'project_id',
              test_id ('project_a'),
              'external_id',
              'bqs-org',
              'name',
              '{"en": "BQS party"}'::jsonb,
              'elections',
              '[{"external_id": "bqs-1-e1"}]'::jsonb
            )
          )
        )
      ) ->> 'raised',
      'category_scope',
      bqs_scope ('question_categories', 'bqs-1-cat') -> 'election_ids'
    ),
    jsonb_build_object(
      'raised',
      '42703',
      'category_scope',
      jsonb_build_array(
        bqs_ref ('elections', 'bqs-1-e2'),
        bqs_ref ('elections', 'bqs-1-e1')
      )
    ),
    'SCOPE: elections on an organizations item is still an unknown column (42703), while on a category it is a scope'
  );

-- =====================================================================
-- Section 5: a project admin's import
-- =====================================================================
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  is (
    bqs_import (bqs_payload ('bqs-adm', test_id ('project_a'))),
    '{
      "elections": {"created": 2, "updated": 0},
      "constituencies": {"created": 2, "updated": 0},
      "question_categories": {"created": 1, "updated": 0},
      "questions": {"created": 2, "updated": 0}
    }'::jsonb,
    'SCOPE: a project admin''s import with scope keys answers the counts of the same payload without them'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.bulk_import(jsonb_build_object('questions', jsonb_build_array(jsonb_build_object(
        'project_id', %1$L, 'external_id', 'bqs-adm-cross-q', 'type', 'text',
        'category', '{"external_id": "bqs-adm-cat"}'::jsonb,
        'elections', jsonb_build_array(to_jsonb(%2$L::text))))))$$,
      test_id ('project_a'),
      test_id ('election_b')
    ),
    'P0001',
    'Collection "questions" item bqs-adm-cross-q: elections names a row that is not one of the item''s project''s elections',
    'SCOPE: a project admin''s reference to another project''s election is refused'
  );

SELECT
  reset_role ();

SELECT
  is (
    jsonb_build_object(
      'category',
      bqs_scope ('question_categories', 'bqs-adm-cat') -> 'election_ids',
      'question',
      bqs_scope ('questions', 'bqs-adm-q1')
    ),
    jsonb_build_object(
      'category',
      jsonb_build_array(
        bqs_ref ('elections', 'bqs-adm-e2'),
        bqs_ref ('elections', 'bqs-adm-e1')
      ),
      'question',
      jsonb_build_object(
        'election_ids',
        jsonb_build_array(bqs_ref ('elections', 'bqs-adm-e2')),
        'constituency_ids',
        jsonb_build_array(bqs_ref ('constituencies', 'bqs-adm-c1'))
      )
    ),
    'SCOPE: the project admin''s import stored the resolved ids in election_ids and constituency_ids'
  );

-- =====================================================================
-- Cleanup
-- =====================================================================
SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
