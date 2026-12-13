-- Access functions: the audit log's writer for rows without an entity
--
-- Functions:
-- - private.audit_append() - write one row of public.admin_audit_log that names no entity
--
-- This file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the private schema there does not reach the functions defined here.
--
-- Depends on:
-- - 110-admin-audit-log.sql (public.admin_audit_log)
--------------------------------------------------------------------------------
-- private.audit_append: write one row of public.admin_audit_log that names no entity
--
-- One INSERT of its arguments: the actor, the project, the account, the action, the names of what changed, the details and the user whose grant the row concerns. A NULL `p_fields` or `p_details` is stored as an empty array or an empty object. The table's checks hold the row to an action of rows without an entity and to details that are a JSON object; the caller builds the details from named columns and never puts an address in them.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.audit_append (
  p_actor uuid,
  p_project_id uuid,
  p_account_id uuid,
  p_action text,
  p_fields text[],
  p_details jsonb,
  p_subject_user_id uuid
) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
  INSERT INTO public.admin_audit_log (project_id, actor_id, action, fields, account_id, subject_user_id, details)
  VALUES (
    p_project_id,
    p_actor,
    p_action,
    coalesce(p_fields, '{}'::text[]),
    p_account_id,
    p_subject_user_id,
    coalesce(p_details, '{}'::jsonb)
  );
$$;

-- It checks nothing about its caller, so it is reachable only from the owner's functions and from `postgres`. PostgreSQL gives PUBLIC EXECUTE on every new function, so every right is taken away by name.
REVOKE
EXECUTE ON FUNCTION private.audit_append (uuid, uuid, uuid, text, text[], jsonb, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
