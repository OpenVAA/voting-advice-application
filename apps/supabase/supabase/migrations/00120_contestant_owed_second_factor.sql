--------------------------------------------------------------------------------
-- The Contestant App is told only whether the caller owes the project a second factor
--
-- WHAT IT CHANGES. get_caller_second_factor answers `contestant_owed` for a project in place of the object `contestant` with `mode` and `owed`.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- get_caller_second_factor: what the apps ask the caller's second factor by
--
-- Returns one jsonb object. Three keys are always there: `enrolled`, whether the caller's account has a verified factor; `owed`, as private.second_factor_owed answers it; and `required`, as private.deployment_requires_second_factor answers it, so that the Admin App does not offer to turn the factor off where the deployment would ask for a new one at once. With a project, a fourth, `contestant_owed`, is private.contestant_second_factor_owed's answer for it, for the Contestant App's gate.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_caller_second_factor (p_project_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', private.user_has_second_factor((SELECT auth.uid())),
    'owed', private.second_factor_owed(),
    'required', private.deployment_requires_second_factor()
  ) || CASE
    WHEN p_project_id IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'contestant_owed', private.contestant_second_factor_owed(p_project_id)
    )
  END;
$$;
