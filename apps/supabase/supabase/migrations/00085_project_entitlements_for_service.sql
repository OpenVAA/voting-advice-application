-- The service role reads what a project was given, with every key of its extras, so that a trusted service that sells plans knows what the project has before it changes it.

--------------------------------------------------------------------------------
-- project_entitlements: what a project was given and what it has used
--
-- `{ plan, limits, features, extras, voters_close_at, contestants_close_at, protected }`. `plan` is NULL for a project without limits, else `{ key, name, given_at, changed }`, `changed` when the plan of that key now differs from the project's copy. `limits` has one `{ key, max, extra, used }` for each key of the plan, `extra` the sum of the project's extras, `max` with it, and `used` NULL for a key that is not counted. `features` is `{ plan, extra }`, the first NULL for every one, the second each extra feature once. `extras` has one `{ key, limits, features }` for each key of extras, by key, and is NULL for a user who does not hold `account.manage_projects` on the project's account, because a key is in the operator's words. `protected` says that no limit closes the voter app now.
--
-- A user must hold `project.edit_app_settings` on the project, as its editors and admins do, else 42501. The service role reads any project's.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_entitlements (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_service boolean := current_setting('role', true) IS NOT DISTINCT FROM 'service_role';
BEGIN
  IF NOT v_service THEN
    PERFORM private.require_project_permission('project_entitlements', p_project_id, 'project.edit_app_settings');
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'plan', CASE WHEN e.project_id IS NOT NULL THEN jsonb_build_object(
        'key', e.plan_key,
        'name', e.plan_name,
        'given_at', e.given_at,
        'changed', EXISTS (
          SELECT 1 FROM private.plans p
          WHERE p.key = e.plan_key AND (p.name, p.limits, p.features) IS DISTINCT FROM (e.plan_name, e.limits, e.features)
        )
      ) END,
      'limits', (
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object(
              'key', l.key,
              'max', private.project_limit(p_project_id, l.key),
              'extra', private.project_limit(p_project_id, l.key) - (e.limits ->> l.key)::bigint,
              'used', private.limit_used(p_project_id, l.key)
            )
            ORDER BY l.key
          ),
          '[]'::jsonb
        )
        FROM jsonb_object_keys(COALESCE(e.limits, '{}'::jsonb)) AS l (key)
      ),
      'features', jsonb_build_object('plan', e.features, 'extra', ARRAY(
        SELECT DISTINCT f.keyword
        FROM private.project_extras x CROSS JOIN unnest(x.features) AS f (keyword)
        WHERE x.project_id = p_project_id
        ORDER BY f.keyword
      )),
      'extras', CASE
        WHEN v_service
          OR public.user_can('account', private.project_account_id(p_project_id), 'account.manage_projects') THEN (
          SELECT COALESCE(
            jsonb_agg(jsonb_build_object('key', x.key, 'limits', x.limits, 'features', x.features) ORDER BY x.key),
            '[]'::jsonb
          )
          FROM private.project_extras x
          WHERE x.project_id = p_project_id
        )
      END,
      'voters_close_at', e.voters_close_at,
      'contestants_close_at', e.contestants_close_at,
      'protected', private.voter_app_protected(p_project_id)
    )
    FROM (SELECT 1) one
    LEFT JOIN private.project_entitlements e ON e.project_id = p_project_id
  );
END;
$$;

GRANT
EXECUTE ON FUNCTION public.project_entitlements (uuid) TO service_role;
