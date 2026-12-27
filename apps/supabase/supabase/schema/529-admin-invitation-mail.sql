--------------------------------------------------------------------------------
-- admin_invitation_mail_request: may the mail of one invitation to the Admin App be sent, to whom and about what
--
-- For the `account-access` Edge Function, called with the token of whoever invited. The service role cannot have an invitation mailed: a service that sets an account up tells the invited person itself, and the Admin App's sign-in page mails them a link when they ask for one. The invitation is an open one of private.account_invitations, whose caller must hold `account.manage_admins` on the account, or an open project-scope one of public.invitations, whose caller must hold `project.manage_editors` on the project for an editor and `account.manage_admins` on its account for an admin: who may make the invitation may have it mailed.
--
-- Answers `{ email, name }`, the invited address and the name of the account or the project, once per invitation and minute, or NULL when a limit holds the mail back for now. The mail takes a slot of the address, of the twenty mails it may get in a day, one of the caller, who may have a hundred sent in a day, and one of the account the invitation or its project belongs to, for which a hundred may go in a day. While that account is suspended no mail goes and the answer is `{ "refused": "inactive" }`, unless the caller operates the deployment. An invitation that does not exist, is claimed or expired, is to an archived project, or is not the caller's to make is 42501 alike.
--
-- SECURITY DEFINER because no API role reads private.account_invitations or the throttle.
--
-- Depends on:
-- - 301-auth-functions.sql (public.user_can), 305-invitations.sql (public.invitations, private.invitation_is_open), 308-account-limits.sql (private.suspension_reasons), 310-account-invitations.sql
-- - 506-invitation-rpcs.sql (private.access_throttle_take, private.email_hash)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_invitation_mail_request (p_invitation_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_name text;
  v_account_id uuid;
BEGIN
  SELECT i.email, a.name, a.id INTO v_email, v_name, v_account_id
  FROM private.account_invitations i
  JOIN public.accounts a ON a.id = i.account_id
  WHERE i.id = p_invitation_id AND public.user_can('account', i.account_id, 'account.manage_admins');

  IF NOT FOUND THEN
    SELECT i.email, p.name, p.account_id INTO v_email, v_name, v_account_id
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.id = p_invitation_id
      AND i.scope = 'project'
      AND i.email IS NOT NULL
      AND p.status <> 'archived'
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

  IF cardinality(private.suspension_reasons(v_account_id, NULL)) > 0
     AND public.user_can('global', NULL, 'account.edit_settings') IS NOT TRUE THEN
    RETURN jsonb_build_object('refused', 'inactive');
  END IF;

  IF NOT private.access_throttle_take('invitation-mail:' || p_invitation_id, 1, interval '60 seconds')
     OR NOT private.access_throttle_take('invitation-mailer:' || (SELECT auth.uid()), 100, interval '1 day')
     OR NOT private.access_throttle_take('invitation-mail-account:' || v_account_id, 100, interval '1 day')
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
