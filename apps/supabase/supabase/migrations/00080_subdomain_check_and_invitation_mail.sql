--------------------------------------------------------------------------------
-- Forward migration: whether a subdomain is free can be asked, and an invitation to the Admin App can be mailed.
--
-- WHAT IT CHANGES.
-- - private.subdomain_label_refusal states which labels no project may take, and validate_project_domain asks it. Its answers stay as they were.
-- - public.subdomain_availability answers whoever manages an account's projects whether a label is free.
-- - public.admin_invitation_mail_request lets whoever may make an invitation have it mailed.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- private.subdomain_label_refusal: why no project may take a label under the tenant zone, or NULL when one may
--
-- `OV101` for what is not one lower-case DNS label of at most 63 characters. `OV102` for `www`, `admin`, `auth`, `api`, `origin` or `mail`, which no project may take in any deployment, and for one of the deployment's `reserved_subdomains`. Whether another project has the host is not asked.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.subdomain_label_refusal (p_label text) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN p_label ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$' IS NOT TRUE THEN 'OV101'
    WHEN p_label = ANY (ARRAY['www', 'admin', 'auth', 'api', 'origin', 'mail']) THEN 'OV102'
    WHEN EXISTS (SELECT 1 FROM private.deployment_settings s WHERE p_label = ANY (s.reserved_subdomains)) THEN 'OV102'
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.subdomain_label_refusal (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.validate_project_domain () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_label text;
  v_refusal text;
  v_arrives boolean;
  v_first boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 AND OLD.is_primary AND NOT NEW.is_primary THEN
    RETURN NEW;
  END IF;

  IF NEW.kind = 'subdomain'
    AND (TG_OP = 'INSERT' OR NEW.host IS DISTINCT FROM OLD.host OR NEW.kind IS DISTINCT FROM OLD.kind)
  THEN
    SELECT s.tenant_zone INTO v_zone FROM private.deployment_settings s;

    IF v_zone IS NULL THEN
      RAISE EXCEPTION 'project_domains: a subdomain host is refused while the deployment has no tenant zone'
        USING ERRCODE = 'OV103';
    END IF;

    IF right(NEW.host, length(v_zone) + 1) IS DISTINCT FROM '.' || v_zone THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    v_label := left(NEW.host, length(NEW.host) - length(v_zone) - 1);

    v_refusal := private.subdomain_label_refusal(v_label);
    IF v_refusal = 'OV101' THEN
      RAISE EXCEPTION 'project_domains: a subdomain host must be one lower-case DNS label under the tenant zone'
        USING ERRCODE = 'OV101';
    END IF;

    IF v_refusal = 'OV102' THEN
      RAISE EXCEPTION 'project_domains: the label "%" is reserved', v_label
        USING ERRCODE = 'OV102';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.verified_at := CASE WHEN NEW.kind = 'subdomain' THEN now() END;
  END IF;

  -- True when the row comes into NEW.project_id with this statement: an insert, or a move from another project.
  v_arrives := TG_OP = 'INSERT' OR NEW.project_id IS DISTINCT FROM OLD.project_id;

  IF TG_OP = 'UPDATE' AND OLD.is_primary THEN
    IF NOT v_arrives AND NOT NEW.is_primary THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot be demoted; promote another host instead'
        USING ERRCODE = 'OV104';
    END IF;

    IF v_arrives AND EXISTS (
      SELECT 1 FROM public.project_domains d WHERE d.project_id = OLD.project_id AND d.host <> OLD.host
    ) THEN
      RAISE EXCEPTION 'project_domains: the primary host cannot leave its project while the project has other hosts'
        USING ERRCODE = 'OV104';
    END IF;
  END IF;

  -- The lock makes a delete of that host wait for this transaction, and this statement wait for a delete already in flight, so a project never loses its last other host while this one arrives as not primary.
  IF v_arrives THEN
    PERFORM 1
    FROM public.project_domains d
    WHERE d.project_id = NEW.project_id AND (TG_OP = 'INSERT' OR d.host <> OLD.host)
    LIMIT 1
    FOR KEY SHARE;

    v_first := NOT FOUND;
  END IF;

  IF v_first THEN
    NEW.is_primary := true;
  ELSIF NEW.is_primary AND (v_arrives OR NOT OLD.is_primary) THEN
    UPDATE public.project_domains d
    SET is_primary = false
    WHERE d.project_id = NEW.project_id
      AND d.is_primary
      AND (TG_OP = 'INSERT' OR d.host <> OLD.host);
  END IF;

  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- subdomain_availability: whether a project of an account could take a label under the tenant zone
--
-- Answers `available`, `taken`, `reserved`, `invalid` or `no-zone`, the last on a deployment without a tenant zone. It holds nothing: create_project and add_project_subdomain decide when they write. The caller must hold `account.manage_projects` on the account, else 42501.
--
-- SECURITY DEFINER because it reads every project's hosts and the deployment settings.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.subdomain_availability (p_account_id uuid, p_subdomain text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_refusal text;
BEGIN
  IF public.user_can('account', p_account_id, 'account.manage_projects') IS NOT TRUE THEN
    RAISE EXCEPTION 'subdomain_availability: the caller may not manage the projects of the account'
      USING ERRCODE = '42501';
  END IF;

  SELECT s.tenant_zone INTO v_zone FROM private.deployment_settings s;
  v_refusal := private.subdomain_label_refusal(p_subdomain);

  RETURN CASE
    WHEN v_zone IS NULL THEN 'no-zone'
    WHEN v_refusal = 'OV101' THEN 'invalid'
    WHEN v_refusal = 'OV102' THEN 'reserved'
    WHEN EXISTS (SELECT 1 FROM public.project_domains d WHERE d.host = p_subdomain || '.' || v_zone) THEN 'taken'
    ELSE 'available'
  END;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.subdomain_availability (uuid, text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.subdomain_availability (uuid, text) TO authenticated;

--------------------------------------------------------------------------------
-- admin_invitation_mail_request: may the mail of one invitation to the Admin App be sent, to whom and about what
--
-- For the `account-access` Edge Function, called with the token of whoever invited. The invitation is an open one of private.account_invitations, whose caller must hold `account.manage_admins` on the account, or an open project-scope one of public.invitations, whose caller must hold `project.manage_editors` on the project for an editor and `account.manage_admins` on its account for an admin: who may make the invitation may have it mailed.
--
-- Answers `{ email, name }`, the invited address and the name of the account or the project, once per invitation and minute, or NULL when no mail may go now. The mail takes a slot of the address, of the twenty mails it may get in a day, and one of the caller, who may have a hundred sent in a day. An invitation that does not exist, is claimed or expired, or is not the caller's to make is 42501 alike.
--
-- SECURITY DEFINER because no API role reads private.account_invitations or the throttle.
--
-- Depends on:
-- - 301-auth-functions.sql (public.user_can), 305-invitations.sql (public.invitations, private.invitation_is_open), 310-account-invitations.sql
-- - 506-invitation-rpcs.sql (private.access_throttle_take, private.email_hash)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_invitation_mail_request (p_invitation_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_name text;
BEGIN
  SELECT i.email, a.name INTO v_email, v_name
  FROM private.account_invitations i
  JOIN public.accounts a ON a.id = i.account_id
  WHERE i.id = p_invitation_id AND public.user_can('account', i.account_id, 'account.manage_admins');

  IF NOT FOUND THEN
    SELECT i.email, p.name INTO v_email, v_name
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.id = p_invitation_id
      AND i.scope = 'project'
      AND i.email IS NOT NULL
      AND private.invitation_is_open(i)
      AND CASE i.role
        WHEN 'editor' THEN public.user_can('project', p.id, 'project.manage_editors')
        ELSE public.user_can('account', p.account_id, 'account.manage_admins')
      END;
  END IF;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'admin_invitation_mail_request: no open invitation the caller may have mailed'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.access_throttle_take('invitation-mail:' || p_invitation_id, 1, interval '60 seconds')
     OR NOT private.access_throttle_take('invitation-mailer:' || (SELECT auth.uid()), 100, interval '1 day')
     OR NOT private.access_throttle_take('link-address:' || private.email_hash(v_email), 20, interval '1 day') THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'name', v_name);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_invitation_mail_request (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_invitation_mail_request (uuid) TO authenticated;
