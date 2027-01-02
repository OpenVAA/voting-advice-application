-- Project settings functions: the settings of a project that only its account's admins or a global admin write, a project's locale subset and default locale, a project admin's own opt-in to the project's support notifications, and the project's published contact
--
-- Functions:
-- - private.is_direct_project_admin() - whether a user holds an admin grant on the project itself
-- - set_project_features() - set or reset a project's feature list
-- - mark_getting_started_step() - mark a step of getting started as done, or take the mark away
-- - project_features() - the feature keywords a project has enabled
-- - set_admin_contact_opt_in() - a project admin opts in to or out of the project's support notifications
-- - private.project_contact_recipients() - the addresses of the opted-in admins to notify of the project's support requests
-- - private.is_mail_address() - whether a text is a mail address that is safe in a `mailto:` link
-- - project_admin_contact() - the project's published contact
-- - end_admin_contact_opt_in() - end a user's opt-in with their last project-admin grant on the project, deleted or updated away (trigger on public.grants)
-- - project_locale_settings() - a project's default locale and its stored locale subset
-- - set_project_locales() - set a project's locale subset and its default locale in one write
--
-- This file sorts after 301-auth-functions.sql, so the blanket EXECUTE grant on the private schema there does not reach the functions defined here. PostgreSQL gives PUBLIC EXECUTE on every new function, and Supabase's default privileges give it to every API role on a new `public` one, so each function's REVOKE names the roles it is taken from.
--
-- Depends on:
-- - 100-tenancy.sql (public.projects.features, private.feature_keywords_valid, public.projects.locales, projects_locales_check)
-- - 109-deployment-settings.sql (private.deployment_settings.default_features)
-- - 112-admin-contact-opt-ins.sql (private.admin_contact_opt_ins)
-- - 106-app-settings.sql (public.app_settings)
-- - 300-auth-tables.sql (public.grants)
-- - 307-audit-triggers.sql (record_project_audit, which records each change of the feature list and of the locales; private.audit_append)
-- - 507-admin-contestant-rpcs.sql (private.is_placeholder_email)
-- - 510-tenancy-rpcs.sql (private.require_project_permission)
--------------------------------------------------------------------------------
-- private.is_direct_project_admin: whether a user holds an admin grant on the project itself
--
-- An admin of the project's account or a global admin reaches the project without such a grant, so they are not one. Only a direct project admin may opt in to the project's support notifications (public.set_admin_contact_opt_in). False for a NULL argument. It runs as its caller, the owner's definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_direct_project_admin (p_user_id uuid, p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = p_user_id
      AND g.scope = 'project'
      AND g.role = 'admin'
      AND g.target_id = p_project_id
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.is_direct_project_admin (uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- set_project_features: set or reset a project's feature list
--
-- The only writer of public.projects.features for an API role: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes that column and nothing else. A NULL list resets the project to the deployment's `default_features`; a list the column's CHECK refuses raises 23514, and one with a keyword the account's limits or the project's plan leave out raises OV109. Each change is recorded as a `project.features` row by the table's audit trigger.
--
-- The caller must hold `account.manage_projects` on the project's account, which an account admin and a global admin do and a project admin does not; any other caller is refused with 42501. Authority is asked before existence: a project that does not exist is reported, with P0002, only to a caller who holds the permission at global scope, and refused with 42501 to everyone else, so the function tells no one which project ids exist. A NULL project id is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_features (p_project_id uuid, p_features text[]) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'set_project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_features', p_project_id, 'account.manage_projects', true);

  PERFORM private.lock_account(private.project_account_id(p_project_id));

  UPDATE public.projects SET features = p_features WHERE id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_features (uuid, text[])
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_features (uuid, text[]) TO authenticated;

--------------------------------------------------------------------------------
-- mark_getting_started_step: mark a step of getting started as done, or take the mark away
--
-- Adds the step's name to the project's `getting_started_done`, or removes it. The list holds the steps marked as done, by hand (`look`, `try`) or by saving the step (`languages`, `registration`). A mark of a step already marked and an unmark of one that is not change nothing. The name is one the application chooses, a lowercase keyword of at most 32 characters; the database keeps no list of them.
--
-- The caller must hold `project.edit_app_settings` on the project, which its admins and editors do; any other caller is refused with 42501. A NULL argument and a malformed name are refused with 22023, and a 33rd name with 23514.
--
-- SECURITY DEFINER because `getting_started_done` is outside the UPDATE column grant.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_getting_started_step (p_project_id uuid, p_step text, p_done boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_done IS NULL OR NOT private.feature_keywords_valid(ARRAY[p_step]) THEN
    RAISE EXCEPTION 'mark_getting_started_step: a project, a well-formed step and a state must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('mark_getting_started_step', p_project_id, 'project.edit_app_settings');

  UPDATE public.projects p
  SET getting_started_done = CASE
    WHEN p_done THEN array_append(p.getting_started_done, p_step)
    ELSE array_remove(p.getting_started_done, p_step)
  END
  WHERE p.id = p_project_id AND p_done IS DISTINCT FROM (p_step = ANY (p.getting_started_done));
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.mark_getting_started_step (uuid, text, boolean)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.mark_getting_started_step (uuid, text, boolean) TO authenticated;

--------------------------------------------------------------------------------
-- project_features: the feature keywords a project has enabled
--
-- The project's own list when it has one, else the deployment's `default_features`, without the keywords the account's limits or the project's plan leave out. The keywords are not checked against a known set: which ones the application acts on is decided outside the database.
--
-- The caller must hold `project.read_entities` on the project, which its admins and editors, its account's admins and a global admin do; any other caller is refused with 42501. Authority is asked before existence, so only a global holder, whose grant reaches every project id, is told with P0002 that a project does not exist. A NULL project id is refused with 22023.
--
-- SECURITY DEFINER because it reads private.deployment_settings, which no API role reads.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL THEN
    RAISE EXCEPTION 'project_features: p_project_id must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('project_features', p_project_id, 'project.read_entities');

  RETURN private.effective_project_features(p_project_id);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.project_features (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.project_features (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- set_admin_contact_opt_in: a project admin opts in to or out of the project's support notifications
--
-- With true, the caller asks to be notified of the support requests filed in the project; with false, they stop. It writes only the caller's own row of private.admin_contact_opt_ins and stores no address: the notification goes to the caller's own address, read when it is sent. A repeated opt-in keeps the first opt-in time, and an opt-out of a caller who is not opted in changes nothing.
--
-- The caller must hold a direct project-admin grant on the project. An admin of its account or a global admin reaches the project too, but is not one of its admins to notify, so they are refused with 42501 like every other caller, a project that does not exist included. A session that owes a second factor (private.second_factor_owed) is refused with 42501 too, before the grant is read: the grant is read here and not through user_can, which counts no administrative grant in such a session. A NULL argument is refused with 22023. The grant row is locked FOR KEY SHARE until the caller's transaction ends, so an opt-in never outlives a grant deleted while it was written: consent is given per grant. The condition is the one private.is_direct_project_admin asks; it is written out here because the row must be locked, so a change to one is a change to both.
--
-- Each call that changes the state writes one `contact.opt_in` row of the audit log, naming the caller as actor and subject, with `{opted_in}` in its details.
--
-- SECURITY DEFINER because the table is out of every API role's reach.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_admin_contact_opt_in (p_project_id uuid, p_opt_in boolean) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_changed integer;
BEGIN
  IF p_project_id IS NULL OR p_opt_in IS NULL THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: p_project_id and p_opt_in must be stated'
      USING ERRCODE = '22023';
  END IF;

  IF private.second_factor_owed() THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  -- The grant is locked until this transaction ends, so a concurrent deletion of it waits for the opt-in to commit and its trigger then ends the opt-in; a deletion that came first leaves no row to lock.
  PERFORM 1
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'project'
    AND g.role = 'admin'
    AND g.target_id = p_project_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'set_admin_contact_opt_in: the caller does not hold a project admin grant on the project'
      USING ERRCODE = '42501';
  END IF;

  IF p_opt_in THEN
    INSERT INTO private.admin_contact_opt_ins (project_id, user_id)
    VALUES (p_project_id, (SELECT auth.uid()))
    ON CONFLICT (project_id, user_id) DO NOTHING;
  ELSE
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = p_project_id
      AND o.user_id = (SELECT auth.uid());
  END IF;

  GET DIAGNOSTICS v_changed = ROW_COUNT;

  IF v_changed > 0 THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      p_project_id,
      NULL,
      'contact.opt_in',
      '{}',
      jsonb_build_object('opted_in', p_opt_in),
      (SELECT auth.uid())
    );
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_admin_contact_opt_in (uuid, boolean) TO authenticated;

--------------------------------------------------------------------------------
-- private.project_contact_recipients: the addresses of the opted-in admins to notify of the project's support requests
--
-- The addresses, trimmed, of the users who opted in for the project and still hold a direct project-admin grant on it, whose address is confirmed, not blank and not on the identity provider's placeholder domain; ordered by the time they first opted in, then by user id. An empty list when there is none, for a NULL project too.
--
-- It is the only function that reads an admin's address for the opt-in. An opted-in admin's address is never shown to a visitor or sent to a client, so no API role may execute it and no public function returns its result: it is for the owner's code that sends the notifications. It runs as its caller, so a caller who was given EXECUTE by mistake would still read neither table.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_contact_recipients (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(btrim(u.email) ORDER BY o.opted_in_at, o.user_id), '{}'::text[])
  FROM private.admin_contact_opt_ins o
  JOIN auth.users u ON u.id = o.user_id
  WHERE o.project_id = p_project_id
    AND u.email_confirmed_at IS NOT NULL
    AND btrim(COALESCE(u.email, '')) <> ''
    AND NOT private.is_placeholder_email(u.email)
    AND private.is_direct_project_admin(o.user_id, o.project_id);
$$;

REVOKE
EXECUTE ON FUNCTION private.project_contact_recipients (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- private.is_mail_address: whether a text is a mail address that is safe in a `mailto:` link
--
-- True for a text of at most 254 characters passing the rule below, false for another, NULL for NULL.
--
-- The rule is the one the zod address schema (`z.email()`) applies to the stored settings, written as a POSIX regular expression: a local part of ASCII letters, digits, `_`, `'`, `+` and `-` in dot-separated runs, not ending with a dot, then `@` and one or more domain labels each starting with a letter or digit, ending in a top-level domain of two or more letters. It admits no `?`, `&`, `=`, `%`, `#`, `,`, whitespace, `<`, `>` or `"`, so an address placed in a `mailto:` link cannot add a parameter, a recipient or a fragment to it.
--
-- public.project_admin_contact and public.file_support_ticket ask it, as their owner, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_mail_address (p_value text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT char_length(p_value) <= 254
    AND p_value ~ '^([A-Za-z0-9_''+-]+\.)*[A-Za-z0-9_''+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$';
$$;

REVOKE
EXECUTE ON FUNCTION private.is_mail_address (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- project_admin_contact: the project's published contact
--
-- `{"email": <address>}` when the project's settings hold an explicit `admin.email` that is a string private.is_mail_address accepts; NULL otherwise. On NULL the caller falls back to the deployment's static `admin.email`, which the database cannot know. A project admin's opt-in never makes their address the contact: this function reads public.app_settings and nothing else, and no address of a user. The frontend asks for this answer only for a closed project whose settings row the visitor cannot read; from a readable row it takes the stored `admin.email` itself.
--
-- It is no existence oracle: an id that names no project, a NULL id and a project with no well-formed explicit contact all answer NULL. SECURITY DEFINER because a closed project's settings row is out of anon's reach.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_admin_contact (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('email', s.settings #>> '{admin,email}')
  FROM public.app_settings s
  WHERE s.project_id = p_project_id
    AND jsonb_typeof(s.settings #> '{admin,email}') = 'string'
    AND private.is_mail_address(s.settings #>> '{admin,email}');
$$;

-- The frontend's data provider calls it as anon and as authenticated, and the mail functions' settings read as the service role, so the grant is stated for the three.
REVOKE
EXECUTE ON FUNCTION public.project_admin_contact (uuid)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.project_admin_contact (uuid) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- end_admin_contact_opt_in: end a user's opt-in with their last project-admin grant on the project
--
-- After a project-admin grant is deleted, or updated so that its user, scope, role or target changes, the user's opt-in for that project is deleted too unless they still hold such a grant there; an update that leaves the grant a project-admin grant on the same project keeps it. The opt-in is consent given as one of the project's admins, so a user granted admin again is not notified until they opt in again. It writes no audit row and reads no address. A project's or a user's deletion removes the opt-in by its foreign keys anyway. SECURITY DEFINER because the opt-in table is out of every API role's reach.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.end_admin_contact_opt_in () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF OLD.scope = 'project' AND OLD.role = 'admin' AND NOT private.is_direct_project_admin(OLD.user_id, OLD.target_id) THEN
    DELETE FROM private.admin_contact_opt_ins o
    WHERE o.project_id = OLD.target_id
      AND o.user_id = OLD.user_id;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.end_admin_contact_opt_in ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER end_admin_contact_opt_in
AFTER DELETE OR UPDATE OF user_id,
scope,
role,
target_id ON public.grants FOR EACH ROW
EXECUTE FUNCTION public.end_admin_contact_opt_in ();

--------------------------------------------------------------------------------
-- project_locale_settings: a project's default locale and its stored locale subset
--
-- Answers `{"defaultLocale": <code>, "locales": <list>}` from public.projects, the list in its stored order, or a JSON null when the project stores no subset and so offers every supported locale. An id that names no project answers SQL NULL, as project_default_locale does.
--
-- It answers only locale codes, which every page of the project shows anyway, whether or not the project is open to voters. public.projects has RLS enabled and no anon policy, so SECURITY DEFINER is what lets the frontend read these two columns without reading the row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_locale_settings (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('defaultLocale', p.default_locale, 'locales', to_jsonb(p.locales))
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

-- The frontend server reads it with the anon client, the browser may read it as authenticated, and the mail functions read as the service role, so the grant is stated for the three.
REVOKE
EXECUTE ON FUNCTION public.project_locale_settings (uuid)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.project_locale_settings (uuid) TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- set_project_locales: set a project's locale subset and its default locale in one write
--
-- The only writer of public.projects.locales after a project's creation: the column is outside every column grant, which is why the function is SECURITY DEFINER. It writes `locales` and `default_locale` together and nothing else, so a localized value stored in a locale the new subset leaves out is kept, hidden, and is offered again when the locale is added back. A NULL list stores no subset, so every supported locale is offered. A list the column's CHECK refuses, an empty one, one with a NULL, a repeat or a malformed code, or one that does not hold the default, raises 23514. A code outside the deployment's supported locales is refused with OV023, by the trigger `enforce_supported_locales` of 532-content-rules.sql, once the deployment has stored them. Each change is recorded as a `project.locales` row by the table's audit trigger.
--
-- The caller must hold `project.edit_project_settings` on the project, which its admins, its account's admins and a global admin do; any other caller is refused with 42501. Authority is asked before existence: only a global holder, whose grant reaches every project id, is told with P0002 that a project does not exist. A NULL project id or a NULL default is refused with 22023.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_project_locales (
  p_project_id uuid,
  p_locales text[],
  p_default_locale text
) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_default_locale IS NULL THEN
    RAISE EXCEPTION 'set_project_locales: p_project_id and p_default_locale must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_locales', p_project_id, 'project.edit_project_settings');

  UPDATE public.projects SET locales = p_locales, default_locale = p_default_locale WHERE id = p_project_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_project_locales (uuid, text[], text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_project_locales (uuid, text[], text) TO authenticated;
