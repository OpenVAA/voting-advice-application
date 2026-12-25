--------------------------------------------------------------------------------
-- Invitations to administer an account
--
-- public.invitations belongs to a project and can promise no wider grant, so the promise of an account's admin grant has a table of its own. A row is an open promise and nothing else: claiming or withdrawing it deletes it, and public.admin_audit_log keeps what happened. 526-account-people-rpcs.sql holds the functions that write and list the rows, and private.claim_open_invitations (506-invitation-rpcs.sql) the claim.
--
-- Depends on:
-- - 100-tenancy.sql (public.accounts)
--------------------------------------------------------------------------------
CREATE TABLE private.account_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts (id) ON DELETE CASCADE,
  -- The invited address, trimmed and lower-cased, as public.invitations holds one.
  email text NOT NULL CONSTRAINT account_invitations_email_check CHECK (
    email = lower(btrim(email))
    AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  created_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_invitations_account_email_key UNIQUE (account_id, email)
);

-- The lookup by address alone, which the claim, the recovery mail and the address checks make.
CREATE INDEX idx_account_invitations_email ON private.account_invitations (email);

CREATE INDEX idx_account_invitations_created_by ON private.account_invitations (created_by);

ALTER TABLE private.account_invitations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_invitations
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
