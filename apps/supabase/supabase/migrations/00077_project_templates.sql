--------------------------------------------------------------------------------
-- Forward migration: templates that a project is started from.
--
-- WHAT IT CHANGES.
-- - private.project_templates holds the snapshot an operator publishes of a project's set-up. publish_project_template and withdraw_project_template write it, for a global admin alone; project_templates and project_template read it, for whoever administers some project or account.
-- - admin_audit_log_scope_action_check also admits the two actions of templates.
--
-- WHAT IT LEAVES. Every policy: a template gives nobody access to the project it was taken from.
--------------------------------------------------------------------------------
ALTER TABLE public.admin_audit_log
DROP CONSTRAINT admin_audit_log_scope_action_check;

ALTER TABLE public.admin_audit_log
ADD CONSTRAINT admin_audit_log_scope_action_check CHECK (
  entity_id IS NOT NULL
  OR action IN (
    'grant.claim',
    'grant.revoke',
    'grant.assign',
    'invitation.insert',
    'invitation.delete',
    'project.create',
    'project.status',
    'domain.insert',
    'domain.primary',
    'domain.verify',
    'domain.unverify',
    'domain.delete',
    'settings.write',
    'customization.write',
    'project.features',
    'contact.opt_in',
    'project.locales',
    'project.open',
    'project.delete',
    'support.update',
    'support.delete',
    'nominations.compare',
    'account.create',
    'account.rename',
    'account.limits',
    'suspension.add',
    'suspension.lift',
    'template.publish',
    'template.withdraw'
  )
);

--------------------------------------------------------------------------------
-- private.project_templates: the published snapshot of a project, one each
--
-- `version` is the format of `content`, which the Admin App alone writes and reads: a snapshot in a format it does not know has to be published again.
--------------------------------------------------------------------------------
CREATE TABLE private.project_templates (
  project_id uuid PRIMARY KEY REFERENCES public.projects (id) ON DELETE CASCADE,
  description text NOT NULL CONSTRAINT project_templates_description_check CHECK (length(btrim(description)) BETWEEN 1 AND 1000),
  version integer NOT NULL,
  content jsonb NOT NULL CONSTRAINT project_templates_content_check CHECK (
    jsonb_typeof(content) = 'object'
    AND octet_length(content::text) <= 10000000
  ),
  published_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.project_templates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.project_templates
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.require_template_reader: refuse, with 42501, a caller who may set up no project
--
-- That is one without a grant that holds `project.edit_app_settings` somewhere, which copying a set-up asks for in the project copied into.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_template_reader (p_function text) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND 'project.edit_app_settings' = ANY (public.grant_role_permissions(g.scope, g.role, g.target_type))
  ) THEN
    RAISE EXCEPTION '%: the caller administers no project', p_function
      USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_template_reader (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- publish_project_template: publish a project's set-up as a template, in place of what it published before
--
-- The caller must operate the deployment, else 42501. P0002 for a project that does not exist, 23514 for a blank or too long description and for content that is no object or is over 10 MB. Recorded as one `template.publish` row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.publish_project_template (
  p_project_id uuid,
  p_description text,
  p_version integer,
  p_content jsonb
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('publish_project_template');
  IF private.project_account_id(p_project_id) IS NULL THEN
    RAISE EXCEPTION 'publish_project_template: the project does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO private.project_templates (project_id, description, version, content)
  VALUES (p_project_id, btrim(p_description), p_version, p_content)
  ON CONFLICT (project_id) DO UPDATE
  SET description = EXCLUDED.description, version = EXCLUDED.version, content = EXCLUDED.content, published_at = now();

  PERFORM private.audit_append((SELECT auth.uid()), p_project_id, NULL, 'template.publish', '{}', '{}', NULL);
END;
$$;

--------------------------------------------------------------------------------
-- withdraw_project_template: publish a project's template no longer
--
-- Projects made from it keep what they copied. The caller must operate the deployment, else 42501. Withdrawing one that is not published changes nothing; otherwise it is recorded as one `template.withdraw` row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.withdraw_project_template (p_project_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('withdraw_project_template');
  DELETE FROM private.project_templates t WHERE t.project_id = p_project_id;
  IF FOUND THEN
    PERFORM private.audit_append((SELECT auth.uid()), p_project_id, NULL, 'template.withdraw', '{}', '{}', NULL);
  END IF;
END;
$$;

--------------------------------------------------------------------------------
-- project_templates: the published templates by name, without their content
--
-- Answers a list of `{ project_id, name, description, published_at }`, the name being the project's now. 42501 as private.require_template_reader states.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_templates () RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_template_reader('project_templates');
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object('project_id', t.project_id, 'name', p.name, 'description', t.description, 'published_at', t.published_at)
      ORDER BY p.name, t.project_id
    ), '[]'::jsonb)
    FROM private.project_templates t
    JOIN public.projects p ON p.id = t.project_id
  );
END;
$$;

--------------------------------------------------------------------------------
-- project_template: one published template's content
--
-- Answers `{ version, content }`. 42501 as private.require_template_reader states, and P0002 when the project publishes none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_template (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_answer jsonb;
BEGIN
  PERFORM private.require_template_reader('project_template');
  SELECT jsonb_build_object('version', t.version, 'content', t.content) INTO v_answer
  FROM private.project_templates t
  WHERE t.project_id = p_project_id;
  IF v_answer IS NULL THEN
    RAISE EXCEPTION 'project_template: the project publishes no template'
      USING ERRCODE = 'P0002';
  END IF;
  RETURN v_answer;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.publish_project_template (uuid, text, integer, jsonb),
public.withdraw_project_template (uuid),
public.project_templates (),
public.project_template (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.publish_project_template (uuid, text, integer, jsonb),
public.withdraw_project_template (uuid),
public.project_templates (),
public.project_template (uuid) TO authenticated;
