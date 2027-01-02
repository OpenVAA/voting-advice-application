-- projects.marked_steps and mark_project_step: the steps of getting started that a project's administrators mark as completed by hand.

ALTER TABLE public.projects
ADD COLUMN marked_steps text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.projects
ADD CONSTRAINT projects_marked_steps_check CHECK (
  cardinality(marked_steps) <= 32
  AND private.feature_keywords_valid (marked_steps)
);

--------------------------------------------------------------------------------
-- mark_project_step: mark a step of getting started as completed by hand, or take the mark away
--
-- Adds the step's name to the project's `marked_steps`, or removes it. A mark of a step already marked and an unmark of one that is not change nothing. The name is one the application chooses, a lowercase keyword of at most 32 characters; the database keeps no list of them.
--
-- The caller must hold `project.edit_app_settings` on the project, which its admins and editors do; any other caller is refused with 42501. A NULL argument and a malformed name are refused with 22023, and a 33rd name with 23514.
--
-- SECURITY DEFINER because `marked_steps` is outside the UPDATE column grant.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_project_step (p_project_id uuid, p_step text, p_done boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_done IS NULL OR p_step IS NULL OR p_step !~ '^[a-z][a-z0-9_-]{0,31}$' THEN
    RAISE EXCEPTION 'mark_project_step: a project, a well-formed step and a state must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('mark_project_step', p_project_id, 'project.edit_app_settings');

  UPDATE public.projects p
  SET marked_steps = CASE
    WHEN p_done THEN array_append(p.marked_steps, p_step)
    ELSE array_remove(p.marked_steps, p_step)
  END
  WHERE p.id = p_project_id AND p_done IS DISTINCT FROM (p_step = ANY (p.marked_steps));
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.mark_project_step (uuid, text, boolean)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.mark_project_step (uuid, text, boolean) TO authenticated;
