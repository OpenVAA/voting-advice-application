--------------------------------------------------------------------------------
-- Feedback refused for an archived project
--
-- WHAT IT CHANGES. public.enforce_feedback_project() also refuses, with SQLSTATE OV105, a feedback row whose project's lifecycle status is `archived`. It becomes SECURITY DEFINER, because public.projects has no anon policy, and EXECUTE on it is revoked from PUBLIC, anon and authenticated. The trigger that calls it is unchanged.
--
-- WHAT IT LEAVES. The feedback table, its policies, its rate limit, and every other table, trigger and function. A suspended project still takes feedback.
--------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_feedback_project () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NEW.project_id IS NULL THEN
    RAISE EXCEPTION 'feedback.project_id must name a project'
      USING ERRCODE = 'not_null_violation',
            SCHEMA = 'public',
            TABLE = 'feedback',
            COLUMN = 'project_id';
  END IF;

  IF EXISTS (SELECT 1 FROM public.projects p WHERE p.id = NEW.project_id AND p.status = 'archived') THEN
    RAISE EXCEPTION 'The project is archived and takes no feedback'
      USING ERRCODE = 'OV105';
  END IF;

  RETURN NEW;
END;
$$;

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.enforce_feedback_project ()
FROM
  PUBLIC,
  anon,
  authenticated;
