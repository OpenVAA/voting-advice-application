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
