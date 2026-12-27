-- Plan functions: the calls with which whoever operates the deployment keeps the plans and gives projects their limits and features
--
-- Functions:
-- - plans() - every plan
-- - save_plan(), delete_plan() - write or delete one
-- - set_project_plan() - give a project a plan, or take away all of its limits
-- - set_project_extras() - set what a project has on top of its plan under one key
-- - project_entitlements() - what a project was given and has used, for whoever edits its settings
--
-- A project gets a copy of the plan (114-entitlements.sql), so a change of a plan reaches a project only when the plan is given to it again.
--
-- Depends on:
-- - 114-entitlements.sql, 307-audit-triggers.sql (private.audit_append), 308-account-limits.sql (private.lock_account)
-- - 510-tenancy-rpcs.sql (private.require_project_permission), 524-account-rpcs.sql (private.require_operator)
--------------------------------------------------------------------------------
-- plans: every plan, by name, with how many projects have it
--
-- An array of `{ key, name, limits, features, is_default, projects }`. The caller must operate the deployment, else 42501.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.plans () RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('plans');
  RETURN (
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'key', p.key,
          'name', p.name,
          'limits', p.limits,
          'features', p.features,
          'is_default', p.is_default,
          'projects', (SELECT count(*) FROM private.project_entitlements e WHERE e.plan_key = p.key)
        )
        ORDER BY p.created_at, p.key
      ),
      '[]'::jsonb
    )
    FROM private.plans p
  );
END;
$$;

--------------------------------------------------------------------------------
-- save_plan: write the plan of this key, a new one or in place of the old one
--
-- NULL features for every one. A plan saved as the default takes the place of the present default. The caller must operate the deployment, else 42501; 23514 or 23502 for a value a plan may not have.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.save_plan (
  p_key text,
  p_name text,
  p_limits jsonb,
  p_features text[],
  p_is_default boolean
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('save_plan');
  IF p_is_default THEN
    UPDATE private.plans p SET is_default = false WHERE p.is_default AND p.key <> p_key;
  END IF;
  INSERT INTO private.plans AS p (key, name, limits, features, is_default)
  VALUES (p_key, btrim(p_name), p_limits, p_features, p_is_default)
  ON CONFLICT (key) DO UPDATE
  SET
    name = EXCLUDED.name,
    limits = EXCLUDED.limits,
    features = EXCLUDED.features,
    is_default = EXCLUDED.is_default,
    updated_at = now();
END;
$$;

--------------------------------------------------------------------------------
-- delete_plan: delete a plan; the projects that were given it keep what they have
--
-- The caller must operate the deployment, else 42501. P0002 for a plan that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_plan (p_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('delete_plan');
  DELETE FROM private.plans p WHERE p.key = p_key;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'delete_plan: the plan does not exist' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- private.require_operated_project: lock a project's account for an operator, or refuse with 42501, or with P0002 when the project does not exist
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_operated_project (p_function text, p_project_id uuid) RETURNS void LANGUAGE plpgsql VOLATILE
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM private.require_operator(p_function);
  IF v_account_id IS NULL THEN
    RAISE EXCEPTION '%: the project does not exist', p_function USING ERRCODE = 'P0002';
  END IF;
  PERFORM private.lock_account(v_account_id);
END;
$$;

--------------------------------------------------------------------------------
-- set_project_plan: give a project a copy of a plan as it is now, or, for NULL, no limits at all
--
-- What the project has used and its extras stay; without a plan the extras go too. Lowering a limit takes nothing away: a project past it adds no more. Recorded as one `project.plan` row naming the old and the new plan and limits. The caller must operate the deployment, else 42501. P0002 for a project or a plan that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_plan (p_project_id uuid, p_plan_key text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.project_entitlements%ROWTYPE;
  v_plan private.plans%ROWTYPE;
BEGIN
  PERFORM private.require_operated_project('set_project_plan', p_project_id);

  SELECT * INTO v_old FROM private.project_entitlements e WHERE e.project_id = p_project_id;

  IF p_plan_key IS NULL THEN
    DELETE FROM private.project_entitlements e WHERE e.project_id = p_project_id;
  ELSE
    SELECT * INTO v_plan FROM private.plans p WHERE p.key = p_plan_key;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'set_project_plan: the plan does not exist' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO private.project_entitlements (project_id, plan_key, plan_name, limits, features)
    VALUES (p_project_id, v_plan.key, v_plan.name, v_plan.limits, v_plan.features)
    ON CONFLICT (project_id) DO UPDATE
    SET
      plan_key = EXCLUDED.plan_key,
      plan_name = EXCLUDED.plan_name,
      limits = EXCLUDED.limits,
      features = EXCLUDED.features,
      given_at = now(),
      updated_at = now();
    PERFORM private.set_closing_times(p_project_id);
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    p_project_id,
    NULL,
    'project.plan',
    '{}',
    jsonb_build_object(
      'from', CASE WHEN v_old.project_id IS NOT NULL THEN jsonb_build_object('plan', v_old.plan_name, 'limits', v_old.limits, 'features', v_old.features) END,
      'to', CASE WHEN v_plan.key IS NOT NULL THEN jsonb_build_object('plan', v_plan.name, 'limits', v_plan.limits, 'features', v_plan.features) END
    ),
    NULL
  );
END;
$$;

--------------------------------------------------------------------------------
-- set_project_extras: set what a project has on top of its plan under one key, in place of what it has under that key
--
-- What the project has under every other key stays. p_limits are added to the plan's numbers, p_features to its features; with neither, the key is taken away. Recorded as one `project.extras` row of the project, whose readers include its own admins and which leaves the key out, and one of its account that names the project and the key. The caller must operate the deployment, else 42501. P0002 for a project that does not exist, OV113 for one without a plan, and 23514 or 23502 for a blank key and a value that is no set of limits or features.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_extras (
  p_project_id uuid,
  p_key text,
  p_limits jsonb,
  p_features text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_old private.project_extras%ROWTYPE;
  v_details jsonb;
BEGIN
  PERFORM private.require_operated_project('set_project_extras', p_project_id);

  IF NOT EXISTS (SELECT 1 FROM private.project_entitlements e WHERE e.project_id = p_project_id) THEN
    RAISE EXCEPTION 'set_project_extras: the project has no plan' USING ERRCODE = 'OV113';
  END IF;

  SELECT * INTO v_old FROM private.project_extras x WHERE x.project_id = p_project_id AND x.key = p_key;
  INSERT INTO private.project_extras (project_id, key, limits, features)
  VALUES (p_project_id, p_key, p_limits, p_features)
  ON CONFLICT (project_id, key) DO UPDATE SET limits = EXCLUDED.limits, features = EXCLUDED.features;
  DELETE FROM private.project_extras x
  WHERE x.project_id = p_project_id AND x.key = p_key AND x.limits = '{}' AND x.features = '{}';
  PERFORM private.set_closing_times(p_project_id);

  v_details := jsonb_build_object(
    'from', jsonb_build_object('limits', COALESCE(v_old.limits, '{}'), 'features', COALESCE(v_old.features, '{}')),
    'to', jsonb_build_object('limits', p_limits, 'features', p_features)
  );
  PERFORM private.audit_append((SELECT auth.uid()), p_project_id, NULL, 'project.extras', '{}', v_details, NULL);
  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    private.project_account_id(p_project_id),
    'project.extras',
    '{}',
    v_details || jsonb_build_object('project_id', p_project_id, 'key', p_key),
    NULL
  );
END;
$$;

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

REVOKE
EXECUTE ON FUNCTION private.require_operated_project (text, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.plans (),
public.save_plan (text, text, jsonb, text[], boolean),
public.delete_plan (text),
public.set_project_plan (uuid, text),
public.set_project_extras (uuid, text, jsonb, text[]),
public.project_entitlements (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.plans (),
public.save_plan (text, text, jsonb, text[], boolean),
public.delete_plan (text),
public.set_project_plan (uuid, text),
public.set_project_extras (uuid, text, jsonb, text[]) TO authenticated,
service_role;

GRANT
EXECUTE ON FUNCTION public.project_entitlements (uuid) TO authenticated,
service_role;
