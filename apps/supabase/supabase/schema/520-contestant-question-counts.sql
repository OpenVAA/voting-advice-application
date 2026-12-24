-- How far each contestant has got with the questions
--
-- Functions:
-- - private.contestant_question_counts() - how many questions each candidate or organization of a project is asked and has not answered
--
-- Depends on:
-- - 011-validation-functions.sql (private.blank_trimmed, effective_selection_bounds)
-- - 100-tenancy.sql (public.projects), 102-entities.sql, 103-questions.sql, 104-nominations.sql
--------------------------------------------------------------------------------
-- contestant_question_counts: the questions each contestant is asked, and those it has not answered
--
-- One row for every candidate or organization (p_entity_type) of the project that is nominated anywhere: `opinion_asked`, `opinion_unanswered` and `required_info_unanswered`. An entity with no nomination is asked nothing and has no row.
--
-- THE CONTESTANT APP'S RULE, in SQL so that a whole project is counted in one call. The home page counts with `rollUpQuestionCategories`, `requiredInfoQuestionsOf` and `unansweredQuestionsOf`; the two are held together by the cases in 99j-contestant-question-counts.test.sql, which contestantQuestionCounts.test.ts runs through those three.
-- - Asked: the questions, drafts and questions of draft categories left out, whose effective filter, the intersection of the category's filter and the question's own, admits one of the elections, one of the constituencies and the type of the entity's nominations, confirmed or not. A null or empty filter admits everything. Where the two election round filters share no round, the question applies to nothing.
-- - Required: an info question that is `required` and whose custom data does not lock it.
-- - Answered: a value that is there and is not empty. A stored answer has passed validate_answer_value, so its type and its choices are not checked again. A text counts when it is written in a locale the project offers, a multiple-choice answer when its choices are distinct and within the question's bounds.
--
-- Each answers object is expanded once, never looked up question by question, since a large one is stored compressed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_question_counts (
  p_project_id uuid,
  p_entity_type public.entity_type
) RETURNS TABLE (
  entity_id uuid,
  opinion_asked bigint,
  opinion_unanswered bigint,
  required_info_unanswered bigint
) LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH offered AS (
    SELECT p.locales FROM public.projects p WHERE p.id = p_project_id
  ), contests AS (
    SELECT
      COALESCE(n.candidate_id, n.organization_id) AS entity_id,
      array_agg(DISTINCT n.election_id::text ORDER BY n.election_id::text) AS elections,
      array_agg(DISTINCT n.constituency_id::text ORDER BY n.constituency_id::text) AS constituencies
    FROM public.nominations n
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND p_entity_type IN ('candidate', 'organization')
    GROUP BY 1
  ), shapes AS (
    -- Entities nominated in the same places are asked the same questions, so the filters are read once for each set of places.
    SELECT row_number() OVER () AS shape, s.elections, s.constituencies
    FROM (SELECT DISTINCT c.elections, c.constituencies FROM contests c) s
  ), served AS (
    SELECT
      q.id::text AS question_id,
      q.type,
      GREATEST(b.min_selections, 1) AS min_selections,
      b.max_selections,
      c.category_type = 'opinion' AS is_opinion,
      ARRAY[c.election_ids, q.election_ids] AS election_filters,
      ARRAY[c.constituency_ids, q.constituency_ids] AS constituency_filters
    FROM public.questions q
    JOIN public.question_categories c ON c.id = q.category_id
    LEFT JOIN LATERAL public.effective_selection_bounds(q.choices, q.custom_data, 1, jsonb_array_length(q.choices)) b
      ON q.type = 'multipleChoiceCategorical'
    WHERE q.project_id = p_project_id
      AND NOT q.draft
      AND NOT c.draft
      AND (c.category_type = 'opinion'
           OR (q.required AND COALESCE(q.custom_data -> 'locked', 'false') IN ('false', 'null')))
      AND (COALESCE(c.entity_type, '[]') IN ('[]', 'null') OR c.entity_type ? p_entity_type::text)
      AND (COALESCE(q.entity_type, '[]') IN ('[]', 'null') OR q.entity_type ? p_entity_type::text)
      AND (COALESCE(c.election_rounds, '[]') IN ('[]', 'null')
           OR COALESCE(q.election_rounds, '[]') IN ('[]', 'null')
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(q.election_rounds) r WHERE c.election_rounds @> r))
  ), asked AS (
    SELECT s.shape, q.*
    FROM shapes s
    JOIN served q
      ON EXISTS (
        SELECT 1 FROM unnest(s.elections) t (id)
        WHERE NOT EXISTS (
          SELECT 1 FROM unnest(q.election_filters) f (ids)
          WHERE COALESCE(f.ids, '[]') NOT IN ('[]', 'null') AND NOT f.ids ? t.id
        )
      )
      AND EXISTS (
        SELECT 1 FROM unnest(s.constituencies) t (id)
        WHERE NOT EXISTS (
          SELECT 1 FROM unnest(q.constituency_filters) f (ids)
          WHERE COALESCE(f.ids, '[]') NOT IN ('[]', 'null') AND NOT f.ids ? t.id
        )
      )
  ), totals AS (
    SELECT
      a.shape,
      count(*) FILTER (WHERE a.is_opinion) AS opinion_count,
      count(*) FILTER (WHERE NOT a.is_opinion) AS info_count
    FROM asked a
    GROUP BY a.shape
  ), stored AS (
    SELECT c.id AS entity_id, c.answers FROM public.candidates c WHERE p_entity_type = 'candidate' AND c.project_id = p_project_id
    UNION ALL
    SELECT o.id, o.answers FROM public.organizations o WHERE p_entity_type = 'organization' AND o.project_id = p_project_id
  ), answered AS (
    SELECT
      c.entity_id,
      count(*) FILTER (WHERE a.is_opinion) AS opinion_count,
      count(*) FILTER (WHERE NOT a.is_opinion) AS info_count
    FROM contests c
    JOIN shapes s ON s.elections = c.elections AND s.constituencies = c.constituencies
    JOIN stored e ON e.entity_id = c.entity_id
    CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(e.answers) = 'object' THEN e.answers ELSE '{}' END) AS given (question_id, answer)
    CROSS JOIN LATERAL (SELECT given.answer -> 'value' AS value) AS v
    JOIN asked a ON a.shape = s.shape AND a.question_id = given.question_id
    WHERE COALESCE(v.value, 'null') <> 'null'
      AND CASE a.type
        WHEN 'text' THEN CASE jsonb_typeof(v.value)
          WHEN 'object' THEN EXISTS (
            SELECT 1
            FROM jsonb_each_text(v.value) l (locale, text)
            WHERE private.blank_trimmed(l.text) <> ''
              AND ((SELECT o.locales FROM offered o) IS NULL OR split_part(l.locale, '-', 1) = ANY ((SELECT o.locales FROM offered o)::text[]))
          )
          ELSE private.blank_trimmed(v.value #>> '{}') <> ''
        END
        WHEN 'date' THEN pg_input_is_valid(v.value #>> '{}', 'timestamptz')
        WHEN 'image' THEN COALESCE(v.value ->> 'path', '') <> ''
        WHEN 'multipleText' THEN jsonb_array_length(v.value) > 0
        WHEN 'multipleChoiceCategorical' THEN
          jsonb_array_length(v.value) BETWEEN a.min_selections AND a.max_selections
          AND jsonb_array_length(v.value) = (SELECT count(DISTINCT e.id) FROM jsonb_array_elements(v.value) e (id))
        ELSE true
      END
    GROUP BY c.entity_id
  )
  SELECT
    c.entity_id,
    COALESCE(t.opinion_count, 0),
    COALESCE(t.opinion_count, 0) - COALESCE(a.opinion_count, 0),
    COALESCE(t.info_count, 0) - COALESCE(a.info_count, 0)
  FROM contests c
  JOIN shapes s ON s.elections = c.elections AND s.constituencies = c.constituencies
  LEFT JOIN totals t ON t.shape = s.shape
  LEFT JOIN answered a ON a.entity_id = c.entity_id;
$$;

-- Called only by the definer functions of 508-admin-contestant-service-rpcs.sql, as their owner.
REVOKE
EXECUTE ON FUNCTION private.contestant_question_counts (uuid, public.entity_type)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
