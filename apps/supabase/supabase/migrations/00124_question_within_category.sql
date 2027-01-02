-- A question applies within its category
--
-- WHAT IT CHANGES. A question's lists of elections, election rounds, constituencies and entity types may name only what its category's lists name (OV028), judged on insert and when the category or a list changes; a category's lists may not be changed so that one of its questions falls outside them.
--
-- WHAT IT LEAVES. Stored rows: a question stored outside its category stays as it is, and editable, until its category or one of its lists is changed.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.list_outside (p_inner jsonb, p_outer jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    jsonb_typeof(p_inner) = 'array' AND jsonb_array_length(p_inner) > 0
    AND jsonb_typeof(p_outer) = 'array' AND jsonb_array_length(p_outer) > 0
    AND NOT (p_inner <@ p_outer),
    false
  );
$$;

-- The grant the private schema's blanket grant gives the functions defined before it.
GRANT
EXECUTE ON FUNCTION private.list_outside (jsonb, jsonb) TO anon,
authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.enforce_question_within_category () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_category public.question_categories%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.category_id = OLD.category_id
     AND NEW.election_ids IS NOT DISTINCT FROM OLD.election_ids
     AND NEW.election_rounds IS NOT DISTINCT FROM OLD.election_rounds
     AND NEW.constituency_ids IS NOT DISTINCT FROM OLD.constituency_ids
     AND NEW.entity_type IS NOT DISTINCT FROM OLD.entity_type THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_category FROM public.question_categories WHERE id = NEW.category_id;

  IF private.list_outside(NEW.election_ids, v_category.election_ids)
     OR private.list_outside(NEW.election_rounds, v_category.election_rounds)
     OR private.list_outside(NEW.constituency_ids, v_category.constituency_ids)
     OR private.list_outside(NEW.entity_type, v_category.entity_type) THEN
    RAISE EXCEPTION 'A question applies only where its category does'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Not an RPC: a trigger fires whatever EXECUTE its function carries.
REVOKE
EXECUTE ON FUNCTION public.enforce_question_within_category ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- After the row triggers that judge each list by itself, and named to follow enforce_content_rule (532-content-rules.sql), so that a list that is not one, or names what the project lacks, is refused as that.
CREATE TRIGGER within_category_question
AFTER INSERT OR UPDATE OF category_id,
election_ids,
election_rounds,
constituency_ids,
entity_type ON public.questions FOR EACH ROW
EXECUTE FUNCTION public.enforce_question_within_category ();

CREATE OR REPLACE FUNCTION public.enforce_category_holds_questions () RETURNS TRIGGER SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.category_id = NEW.id
      AND NOT (
        private.list_outside(q.election_ids, OLD.election_ids)
        OR private.list_outside(q.election_rounds, OLD.election_rounds)
        OR private.list_outside(q.constituency_ids, OLD.constituency_ids)
        OR private.list_outside(q.entity_type, OLD.entity_type)
      )
      AND (
        private.list_outside(q.election_ids, NEW.election_ids)
        OR private.list_outside(q.election_rounds, NEW.election_rounds)
        OR private.list_outside(q.constituency_ids, NEW.constituency_ids)
        OR private.list_outside(q.entity_type, NEW.entity_type)
      )
  ) THEN
    RAISE EXCEPTION 'A question of the category applies outside the category''s new lists'
      USING ERRCODE = 'OV028';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Not an RPC: a trigger fires whatever EXECUTE its function carries.
REVOKE
EXECUTE ON FUNCTION public.enforce_category_holds_questions ()
FROM
  PUBLIC,
  anon,
  authenticated;

-- After the same triggers, as above.
CREATE TRIGGER within_category_questions_held
AFTER UPDATE OF election_ids,
election_rounds,
constituency_ids,
entity_type ON public.question_categories FOR EACH ROW
EXECUTE FUNCTION public.enforce_category_holds_questions ();
