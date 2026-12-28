--------------------------------------------------------------------------------
-- How many mails each project sent
--
-- Provides:
-- - private.mail_counts: the mails handed to the mail server, by project, day and kind
-- - count_mail(): adds one, called by the Edge Functions after every mail
--
-- The functions' logs say the same mail by mail, but a hosted project keeps them for days only. A row holds no address and no locale.
--
-- Depends on:
-- - 100-tenancy.sql (projects)
--------------------------------------------------------------------------------
CREATE TABLE private.mail_counts (
  -- NULL for a mail of the deployment, which belongs to no project: a recovery asked for in the Admin App of the central host.
  project_id uuid REFERENCES public.projects (id) ON DELETE CASCADE,
  -- In UTC.
  day date NOT NULL,
  -- The `mail` of the functions' log lines, for example `mass`.
  mail text NOT NULL CHECK (mail ~ '^[A-Za-z0-9_-]{1,64}$'),
  sent integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  UNIQUE NULLS NOT DISTINCT (project_id, day, mail)
);

ALTER TABLE private.mail_counts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.mail_counts
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- Counts one mail that the mail server accepted (p_sent) or did not.
CREATE OR REPLACE FUNCTION public.count_mail (p_project_id uuid, p_mail text, p_sent boolean) RETURNS void LANGUAGE sql SECURITY DEFINER
SET
  search_path = '' AS $$
  INSERT INTO private.mail_counts AS c (project_id, day, mail, sent, failed)
  VALUES (p_project_id, (now() AT TIME ZONE 'UTC')::date, p_mail, p_sent::integer, (NOT p_sent)::integer)
  ON CONFLICT (project_id, day, mail) DO UPDATE
  SET sent = c.sent + EXCLUDED.sent, failed = c.failed + EXCLUDED.failed;
$$;

REVOKE
EXECUTE ON FUNCTION public.count_mail (uuid, text, boolean)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.count_mail (uuid, text, boolean) TO service_role;
