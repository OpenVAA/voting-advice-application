-- 83-admin-reorder-questions.test.sql: storing a new order of a project's categories and questions, and what a question or category delete does
--
-- `admin_reorder_questions(p_project_id, p_order)` stores, in one call, the order of every category of the project and of every question inside each category. Only a holder of `project.edit_questions` on the project may call it (42501); anon has no EXECUTE. An order that is not a JSON array of `{category_id, question_ids}` objects of uuids is refused with 22023, and an order whose set differs from the stored one -- a category or question missing, extra, duplicated, of another project, or listed under a category other than its own -- with OV013. Category `sort_order` is the 0-based position, question `sort_order` the 0-based position running across the project in the new category order, and only the rows whose position changes are written, so an unmoved row keeps its version. An UPDATE that affects fewer rows than must move is refused whole with 42501. Every refusal leaves every position of the project unchanged.
--
-- A question delete removes the question's key from every candidate's and organization's answers; a category that still holds a question cannot be deleted (23503), an empty one can.
--
-- The function is reached only through `to_regprocedure` guards and dynamic SQL, so before it exists each assertion fails on its own rather than aborting the file. Every assertion runs as postgres: pg_temp.sqlstate_as switches to the named user for the one statement and back, and answers the statement's SQLSTATE without raising. Every assertion's description begins with `REORDER: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, test_user_grants, set_test_user, reset_role)
-- - 103-questions.sql (question_categories, questions, enforce_row_version, the category foreign key)
-- - 105-answers.sql (cascade_question_delete_to_answers)
-- - 505-question-rpcs.sql (get_questions, admin_reorder_questions)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (25);

SELECT
  create_test_data ();

-- =====================================================================
-- Fixtures, as postgres
--
-- Project A: CA (question_category_a) holding QA (question_a) and QA2 8301, C2 8311 holding Q2A 8302 and Q2B 8303, and the empty C3 8312, at positions CA 0, C2 1, C3 2 and QA 0, QA2 1, Q2A 2, Q2B 3. Project B: CB (question_category_b) holding QB (question_b). candidate_a and org_a answer QA2.
-- =====================================================================
SELECT
  reset_role ();

-- The uuid of a fixture name; raises on an unknown name so a typo never becomes a NULL id.
CREATE FUNCTION pg_temp.n (p_name text) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  v_id text;
BEGIN
  v_id := CASE p_name
    WHEN 'CA' THEN 'dddddddd-dddd-dddd-dddd-000000000013'
    WHEN 'C2' THEN 'eeeeeeee-eeee-eeee-eeee-000000008311'
    WHEN 'C3' THEN 'eeeeeeee-eeee-eeee-eeee-000000008312'
    WHEN 'QA' THEN 'dddddddd-dddd-dddd-dddd-000000000015'
    WHEN 'QA2' THEN 'eeeeeeee-eeee-eeee-eeee-000000008301'
    WHEN 'Q2A' THEN 'eeeeeeee-eeee-eeee-eeee-000000008302'
    WHEN 'Q2B' THEN 'eeeeeeee-eeee-eeee-eeee-000000008303'
    WHEN 'CB' THEN 'dddddddd-dddd-dddd-dddd-000000000014'
    WHEN 'QB' THEN 'dddddddd-dddd-dddd-dddd-000000000016'
    WHEN 'UNKNOWN' THEN 'eeeeeeee-eeee-eeee-eeee-000000008399'
  END;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'pg_temp.n: unknown fixture name %', p_name;
  END IF;
  RETURN v_id;
END;
$fn$;

INSERT INTO
  question_categories (id, project_id, name, sort_order)
VALUES
  (
    pg_temp.n ('C2')::uuid,
    test_id ('project_a'),
    '{"en":"C2"}'::jsonb,
    1
  ),
  (
    pg_temp.n ('C3')::uuid,
    test_id ('project_a'),
    '{"en":"C3"}'::jsonb,
    2
  );

UPDATE question_categories
SET
  sort_order = 0
WHERE
  id = pg_temp.n ('CA')::uuid;

UPDATE questions
SET
  sort_order = 0
WHERE
  id = pg_temp.n ('QA')::uuid;

INSERT INTO
  questions (
    id,
    project_id,
    type,
    category_id,
    name,
    choices,
    sort_order
  )
VALUES
  (
    pg_temp.n ('QA2')::uuid,
    test_id ('project_a'),
    'singleChoiceCategorical',
    pg_temp.n ('CA')::uuid,
    '{"en":"QA2"}'::jsonb,
    '[{"id":"y"},{"id":"n"}]'::jsonb,
    1
  ),
  (
    pg_temp.n ('Q2A')::uuid,
    test_id ('project_a'),
    'number',
    pg_temp.n ('C2')::uuid,
    '{"en":"Q2A"}'::jsonb,
    NULL,
    2
  ),
  (
    pg_temp.n ('Q2B')::uuid,
    test_id ('project_a'),
    'number',
    pg_temp.n ('C2')::uuid,
    '{"en":"Q2B"}'::jsonb,
    NULL,
    3
  );

UPDATE candidates
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(pg_temp.n ('QA2'), '{"value": "y"}'::jsonb)
WHERE
  id = test_id ('candidate_a');

UPDATE organizations
SET
  answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object(pg_temp.n ('QA2'), '{"value": "n"}'::jsonb)
WHERE
  id = test_id ('org_a');

-- An order payload from a spec such as 'CA=QA,QA2; C2=Q2A,Q2B; C3=': categories in order, each with its questions in order.
CREATE FUNCTION pg_temp.payload (p_spec text) RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'category_id', pg_temp.n(split_part(s.part, '=', 1)),
        'question_ids', COALESCE(
          (
            SELECT jsonb_agg(pg_temp.n(x.q) ORDER BY x.o)
            FROM unnest(string_to_array(NULLIF(split_part(s.part, '=', 2), ''), ',')) WITH ORDINALITY AS x(q, o)
          ),
          '[]'::jsonb
        )
      )
      ORDER BY s.o
    ),
    '[]'::jsonb
  )
  FROM unnest(string_to_array(replace(p_spec, ' ', ''), ';')) WITH ORDINALITY AS s(part, o);
$fn$;

-- Every position of project A's fixture rows, as 'C2=1,C3=2,CA=0,Q2A=2,…'.
CREATE FUNCTION pg_temp.order_a () RETURNS text LANGUAGE sql AS $fn$
  SELECT string_agg(m.name || '=' || COALESCE(r.sort_order::text, 'null'), ',' ORDER BY m.name)
  FROM (VALUES ('CA'), ('C2'), ('C3'), ('QA'), ('QA2'), ('Q2A'), ('Q2B')) AS m(name)
  LEFT JOIN (
    SELECT id, sort_order FROM public.question_categories
    UNION ALL
    SELECT id, sort_order FROM public.questions
  ) AS r ON r.id = pg_temp.n(m.name)::uuid;
$fn$;

-- Runs one statement as the named user (or anon) and answers its SQLSTATE, '00000' when it succeeds; the role is back to postgres afterwards either way.
CREATE FUNCTION pg_temp.sqlstate_as (p_user text, p_sql text) RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_state text;
BEGIN
  IF p_user = 'anon' THEN
    PERFORM set_test_user('anon');
  ELSE
    PERFORM set_test_user('authenticated', test_user_id(p_user), test_user_grants(p_user));
  END IF;
  BEGIN
    EXECUTE p_sql;
    v_state := '00000';
  EXCEPTION WHEN OTHERS THEN
    v_state := SQLSTATE;
  END;
  PERFORM reset_role();
  RETURN v_state;
END;
$fn$;

-- admin_reorder_questions on project A as the named user: its SQLSTATE, or 'missing' while the function does not exist.
CREATE FUNCTION pg_temp.reorder_as (p_user text, p_order jsonb) RETURNS text LANGUAGE plpgsql AS $fn$
BEGIN
  IF to_regprocedure('public.admin_reorder_questions(uuid,jsonb)') IS NULL THEN
    RETURN 'missing';
  END IF;
  RETURN pg_temp.sqlstate_as(
    p_user,
    format('SELECT public.admin_reorder_questions(%L::uuid, %L::jsonb)', public.test_id('project_a'), p_order)
  );
END;
$fn$;

-- The question ids and the category ids, in order, that get_questions returns to anon for project A.
CREATE FUNCTION pg_temp.voter_order () RETURNS text LANGUAGE plpgsql AS $fn$
DECLARE
  v_result jsonb;
  v_names text;
BEGIN
  PERFORM set_test_user('anon');
  v_result := public.get_questions(public.test_id('project_a'));
  PERFORM reset_role();
  SELECT string_agg(m.name, ',' ORDER BY e.o) INTO v_names
  FROM jsonb_array_elements(v_result -> 'categories') WITH ORDINALITY AS e(v, o)
  JOIN (VALUES ('CA'), ('C2'), ('C3')) AS m(name) ON pg_temp.n(m.name) = e.v ->> 'id';
  RETURN v_names || ' | ' || (
    SELECT string_agg(m.name, ',' ORDER BY e.o)
    FROM jsonb_array_elements(v_result -> 'questions') WITH ORDINALITY AS e(v, o)
    JOIN (VALUES ('QA'), ('QA2'), ('Q2A'), ('Q2B')) AS m(name) ON pg_temp.n(m.name) = e.v ->> 'id'
  );
END;
$fn$;

-- Moves the version of every row of project A in both tables an hour back, with `set_updated_at` and every trigger of the version guard disabled.
CREATE FUNCTION pg_temp.backdate_project_a () RETURNS void LANGUAGE plpgsql AS $fn$
DECLARE
  v_table text;
  v_triggers text[];
  v_trigger text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['question_categories', 'questions'] LOOP
    SELECT COALESCE(array_agg(tgname::text), ARRAY[]::text[]) INTO v_triggers
    FROM pg_trigger
    WHERE tgrelid = ('public.' || v_table)::regclass AND NOT tgisinternal AND tgfoid = to_regproc('public.enforce_row_version');
    v_triggers := v_triggers || 'set_updated_at'::text;
    FOREACH v_trigger IN ARRAY v_triggers LOOP
      EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER %I', v_table, v_trigger);
    END LOOP;
    EXECUTE format('UPDATE public.%I SET updated_at = now() - interval ''1 hour'' WHERE project_id = $1', v_table)
      USING public.test_id('project_a');
    FOREACH v_trigger IN ARRAY v_triggers LOOP
      EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER %I', v_table, v_trigger);
    END LOOP;
  END LOOP;
END;
$fn$;

-- The fixture names of project A's rows whose version is not the backdated one. A function, so it reads after the write in the same assertion: a subquery would read the assertion's own snapshot.
CREATE FUNCTION pg_temp.written_a () RETURNS text LANGUAGE sql AS $fn$
  SELECT string_agg(m.name, ',' ORDER BY m.name)
  FROM (VALUES ('CA'), ('C2'), ('C3'), ('QA'), ('QA2'), ('Q2A'), ('Q2B')) AS m(name)
  JOIN (
    SELECT id, updated_at FROM public.question_categories
    UNION ALL
    SELECT id, updated_at FROM public.questions
  ) AS r ON r.id = pg_temp.n(m.name)::uuid
  WHERE r.updated_at <> now() - interval '1 hour';
$fn$;

-- Whether the named category exists, read after the write in the same assertion.
CREATE FUNCTION pg_temp.category_exists (p_name text) RETURNS text LANGUAGE sql AS $fn$
  SELECT EXISTS (SELECT 1 FROM public.question_categories WHERE id = pg_temp.n(p_name)::uuid)::text;
$fn$;

CREATE TEMP TABLE outcomes (name text PRIMARY KEY, v text);

INSERT INTO
  outcomes (name, v)
SELECT
  'stored',
  pg_temp.order_a ();

-- =====================================================================
-- Section 1: who may call it
-- =====================================================================
SELECT
  is (
    CASE
      WHEN to_regprocedure('public.admin_reorder_questions(uuid,jsonb)') IS NULL THEN NULL
      ELSE ARRAY[
        has_function_privilege(
          'anon',
          'public.admin_reorder_questions(uuid,jsonb)',
          'EXECUTE'
        ),
        has_function_privilege(
          'authenticated',
          'public.admin_reorder_questions(uuid,jsonb)',
          'EXECUTE'
        )
      ]
    END,
    ARRAY[false, true],
    'REORDER: anon has no EXECUTE on admin_reorder_questions and authenticated has'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'candidate_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '42501',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: a candidate of the project is refused with 42501 and nothing moves'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'organization_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '42501',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: a party editor of the project is refused with 42501 and nothing moves'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_b',
        pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '42501',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: another project''s admin is refused with 42501 and nothing moves'
  );

-- =====================================================================
-- Section 2: an order of the wrong shape, as admin_a
-- =====================================================================
SELECT
  is (
    ARRAY[
      pg_temp.reorder_as ('admin_a', '{"order": []}'::jsonb),
      pg_temp.order_a ()
    ],
    ARRAY[
      '22023',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order that is a JSON object is refused with 22023'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C2=Q2A,Q2B; C3=') || jsonb_build_array(
          jsonb_build_object('category_id', pg_temp.n ('CA'))
        )
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '22023',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an element without question_ids is refused with 22023'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('CA=QA,QA2; C3=') || jsonb_build_array(
          jsonb_build_object(
            'category_id',
            pg_temp.n ('C2'),
            'question_ids',
            jsonb_build_array(pg_temp.n ('Q2A'), 'not-a-uuid')
          )
        )
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '22023',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an id that is not a uuid is refused with 22023'
  );

-- =====================================================================
-- Section 3: an order built from a stale view, as admin_a
-- =====================================================================
SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order missing a question is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A,UNKNOWN; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order with a question the project does not have is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA2,QA,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order naming a question twice is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; C2=Q2B,Q2A,QA2; CA=QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order listing a question under another category of the project is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=QB; C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order with another project''s question is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order missing a category is refused with OV013'
  );

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; CB=; C2=Q2B,Q2A; CA=QA2,QA')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      'OV013',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'stored'
      )
    ],
    'REORDER: an order with another project''s category is refused with OV013'
  );

-- =====================================================================
-- Section 4: positions, as admin_a
--
-- The categories reversed and C2's questions reversed: C3 0, C2 1, CA 2; Q2B 0, Q2A 1, QA 2, QA2 3.
-- =====================================================================
SELECT
  is (
    pg_temp.reorder_as (
      'admin_a',
      pg_temp.payload ('C3=; C2=Q2B,Q2A; CA=QA,QA2')
    ),
    '00000',
    'REORDER: an admin who edits the project''s questions stores a new order'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          sort_order
          ORDER BY
            array_position(
              ARRAY[
                pg_temp.n ('C3'),
                pg_temp.n ('C2'),
                pg_temp.n ('CA')
              ],
              id::text
            )
        )
      FROM
        question_categories
      WHERE
        project_id = test_id ('project_a')
    ),
    ARRAY[0, 1, 2],
    'REORDER: category sort_order is the 0-based position in the new order'
  );

SELECT
  is (
    (
      SELECT
        array_agg(
          sort_order
          ORDER BY
            array_position(
              ARRAY[
                pg_temp.n ('Q2B'),
                pg_temp.n ('Q2A'),
                pg_temp.n ('QA'),
                pg_temp.n ('QA2')
              ],
              id::text
            )
        )
      FROM
        questions
      WHERE
        project_id = test_id ('project_a')
    ),
    ARRAY[0, 1, 2, 3],
    'REORDER: question sort_order runs 0-based across the project in the new category order'
  );

SELECT
  is (
    pg_temp.voter_order (),
    'C3,C2,CA | Q2B,Q2A,QA,QA2',
    'REORDER: the voter read path returns the categories and questions in the new order'
  );

-- =====================================================================
-- Section 5: only moved rows are written
--
-- Every row of project A is backdated an hour; swapping Q2B and Q2A back moves those two and no other row.
-- =====================================================================
SELECT
  pg_temp.backdate_project_a ();

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('C3=; C2=Q2A,Q2B; CA=QA,QA2')
      ),
      pg_temp.written_a ()
    ],
    ARRAY['00000', 'Q2A,Q2B'],
    'REORDER: only the rows whose position changes are written'
  );

-- =====================================================================
-- Section 6: an UPDATE that silently skips a row refuses the whole order
--
-- A BEFORE UPDATE trigger that returns NULL for QA2 skips that row's write without an error, as a row-level security policy hides a row from an UPDATE. A restrictive policy cannot stand in for it here: SELECT … FOR UPDATE applies the UPDATE policies too, so the hidden row would leave the locked set and the order would be refused as stale before any write.
-- =====================================================================
INSERT INTO
  outcomes (name, v)
SELECT
  'before_skip',
  pg_temp.order_a ();

CREATE FUNCTION public.test_skip_question_update () RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF OLD.id = 'eeeeeeee-eeee-eeee-eeee-000000008301'::uuid THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER zz_test_skip_question_update
BEFORE UPDATE ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.test_skip_question_update ();

SELECT
  is (
    ARRAY[
      pg_temp.reorder_as (
        'admin_a',
        pg_temp.payload ('CA=QA2,QA; C2=Q2A,Q2B; C3=')
      ),
      pg_temp.order_a ()
    ],
    ARRAY[
      '42501',
      (
        SELECT
          v
        FROM
          outcomes
        WHERE
          name = 'before_skip'
      )
    ],
    'REORDER: an order whose UPDATE skips a row is refused with 42501 and nothing moves'
  );

DROP TRIGGER zz_test_skip_question_update ON public.questions;

DROP FUNCTION public.test_skip_question_update ();

-- =====================================================================
-- Section 7: deleting a question and a category, as admin_a
-- =====================================================================
SELECT
  is (
    ARRAY[
      (
        SELECT
          answers ? pg_temp.n ('QA2')
        FROM
          candidates
        WHERE
          id = test_id ('candidate_a')
      ),
      (
        SELECT
          answers ? pg_temp.n ('QA2')
        FROM
          organizations
        WHERE
          id = test_id ('org_a')
      )
    ],
    ARRAY[true, true],
    'REORDER: a candidate and an organization answer QA2 before it is deleted'
  );

SELECT
  is (
    pg_temp.sqlstate_as (
      'admin_a',
      format(
        'DELETE FROM public.questions WHERE id = %L',
        pg_temp.n ('QA2')
      )
    ),
    '00000',
    'REORDER: an admin deletes an answered question'
  );

SELECT
  is (
    ARRAY[
      (
        SELECT
          answers ? pg_temp.n ('QA2')
        FROM
          candidates
        WHERE
          id = test_id ('candidate_a')
      ),
      (
        SELECT
          answers ? pg_temp.n ('QA2')
        FROM
          organizations
        WHERE
          id = test_id ('org_a')
      ),
      EXISTS (
        SELECT
          1
        FROM
          questions
        WHERE
          id = pg_temp.n ('QA2')::uuid
      )
    ],
    ARRAY[false, false, false],
    'REORDER: deleting a question removes its candidate and organization answers'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_as (
        'admin_a',
        format(
          'DELETE FROM public.question_categories WHERE id = %L',
          pg_temp.n ('C2')
        )
      ),
      pg_temp.category_exists ('C2')
    ],
    ARRAY['23503', 'true'],
    'REORDER: deleting a category that still holds questions is refused with 23503 and the category stands'
  );

SELECT
  is (
    ARRAY[
      pg_temp.sqlstate_as (
        'admin_a',
        format(
          'DELETE FROM public.question_categories WHERE id = %L',
          pg_temp.n ('C3')
        )
      ),
      pg_temp.category_exists ('C3')
    ],
    ARRAY['00000', 'false'],
    'REORDER: deleting an empty category succeeds'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
