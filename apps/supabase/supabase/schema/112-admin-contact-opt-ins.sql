-- Admin contact opt-ins: the project admins who ask to be notified of their project's support requests
--
-- A row means that the user, a project admin of the project, asks to be notified of the support requests filed in the project. The address the notification goes to is the user's own, read from auth.users when a notification is sent; it is never stored here, never shown to a visitor and never sent to a client.
--
-- A row is written only through public.set_admin_contact_opt_in, by the user it names, and read by private.project_contact_recipients (both in 512-project-settings-rpcs.sql), which lists only users who still hold a direct project-admin grant on the project, and by public.admin_support_tickets (513-support-ticket-rpcs.sql), which tells a caller whether they opted in themselves. The trigger end_admin_contact_opt_in on public.grants deletes the row when the user's last such grant is deleted, so a user granted admin again is not notified until they opt in again. A row is also removed with its project or its user.
--
-- Row-level security is on with no policy, and every API role's privileges are revoked, as for private.deployment_settings: only the owner's functions reach the table.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects)
--------------------------------------------------------------------------------
CREATE TABLE private.admin_contact_opt_ins (
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  -- When the user opted in; a repeated opt-in keeps it, so it orders the recipients by their first opt-in.
  opted_in_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

-- The primary key leads with project_id, so the user's foreign key needs an index of its own for the cascade from auth.users.
CREATE INDEX idx_admin_contact_opt_ins_user_id ON private.admin_contact_opt_ins (user_id);

ALTER TABLE private.admin_contact_opt_ins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.admin_contact_opt_ins
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
