-- Terms-of-use acceptances: `public.terms_of_use_acceptances`, its index, its RLS, its two policies and its privileges, and the rule that an entity's editor accepts before storing anything.
--
-- A row says that one user has accepted the terms of use of one project. The row's presence is the acceptance: the table holds no boolean and no version. Acceptance belongs to a user and a project and to no entity, so an acceptance for one project is not an acceptance for another.
--
-- Depends on:
-- - 100-tenancy.sql (projects)
-- - auth.users and auth.uid() (Supabase Auth)
-- - 011-validation-functions.sql (private.blank_trimmed), 102-entities.sql, 104-nominations.sql, 301-auth-functions.sql (user_can)
--------------------------------------------------------------------------------
-- terms_of_use_acceptances table
--------------------------------------------------------------------------------
-- The database supplies who and when. `user_id` defaults to the caller and `accepted_at` to the server clock, and an API caller holds INSERT on `project_id` alone (see the grants below), so it can state neither. Deleting the user or the project deletes the row.
CREATE TABLE public.terms_of_use_acceptances (
  user_id uuid NOT NULL DEFAULT auth.uid () REFERENCES auth.users (id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, project_id)
);

-- The lookup by project, who has accepted here, which the primary key cannot serve because it leads with user_id. No API role can make that lookup: a user reads only their own rows, so it serves the service role and a future reader of acceptances for audit. No index on user_id alone: the primary key leads with it, which covers that foreign key for lint-schema.mjs's unindexed-foreign-key advisor.
CREATE INDEX idx_terms_of_use_acceptances_project_id ON public.terms_of_use_acceptances (project_id);

--------------------------------------------------------------------------------
-- RLS on terms_of_use_acceptances
--
-- Two policies, both for `authenticated`, and no UPDATE or DELETE policy: a user records their own acceptance and reads it back, and has no path to change or withdraw it. `anon` reaches nothing. A service-role caller bypasses row-level security and keeps its table privileges, so it can read and remove rows.
--
-- Both policies ask who the caller is and nothing else. Acceptance is a statement a user makes about themself, so no grant decides it. The INSERT policy checks who and not which project: a user can record an acceptance for any existing project, including one they hold no grant in. That unlocks nothing by itself: an acceptance only lifts the refusal below, and every protected read and write is decided by the grant model. An insert naming a project that does not exist is refused by the foreign key (SQLSTATE 23503), so the INSERT tells an existing project id from one that is not.
--
-- No API role but the accepting user reads an acceptance: a project administrator cannot audit who has accepted, and nothing can join acceptances with the grants of an entity's editors. Reading acceptances for audit, and the Admin app's rule on confirming an entity whose editors have not accepted, need a reader this table does not have.
--------------------------------------------------------------------------------
ALTER TABLE public.terms_of_use_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_select_terms_of_use_acceptances" ON public.terms_of_use_acceptances FOR
SELECT
  TO authenticated USING (
    user_id = (
      SELECT
        auth.uid ()
    )
  );

CREATE POLICY "authenticated_insert_terms_of_use_acceptances" ON public.terms_of_use_acceptances FOR INSERT TO authenticated
WITH
  CHECK (
    user_id = (
      SELECT
        auth.uid ()
    )
  );

--------------------------------------------------------------------------------
-- Privileges on terms_of_use_acceptances
--
-- Approach: REVOKE every table-level privilege, then GRANT SELECT on the table and INSERT on `project_id` only.
-- (A new table in the public schema is granted ALL to anon and authenticated by default, and a column-level grant restricts nothing while the table-level privilege exists.)
--
-- An insert that states `user_id` or `accepted_at` is refused for lack of privilege on that column, before any policy is consulted. `authenticated` holds no UPDATE and no DELETE, and `anon` holds nothing. An upsert must be the DO NOTHING form: the DO UPDATE form needs the UPDATE privilege.
--------------------------------------------------------------------------------
REVOKE ALL ON TABLE public.terms_of_use_acceptances
FROM
  anon,
  authenticated,
  public;

GRANT
SELECT
  ON TABLE public.terms_of_use_acceptances TO authenticated;

GRANT INSERT (project_id) ON TABLE public.terms_of_use_acceptances TO authenticated;

--------------------------------------------------------------------------------
-- terms_of_use_accepted: has the caller accepted the terms of use of this project?
--
-- It reads the caller's own row alone, so it answers the same to a caller whose policies hide the rest and inside a definer function.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.terms_of_use_accepted (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.terms_of_use_acceptances t WHERE t.user_id = (SELECT auth.uid()) AND t.project_id = p_project_id
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.terms_of_use_accepted (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION private.terms_of_use_accepted (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- enforce_terms_of_use_accepted: an entity's editor stores nothing on an entity or a nomination before accepting the project's terms of use
--
-- The trigger's argument is the project permission of the table's administrators. The rule binds a write made as `authenticated` by a caller who does not hold that permission, whatever the statement or function it comes from, and refuses it with SQLSTATE OV026. An administrator who prefills an entity, a service-role write, and the rows a registration function writes for the user as its owner are not judged. request_entity_name_change (509-admin-nomination-review-rpcs.sql) and storage_path_can (400-storage.sql) ask private.terms_of_use_accepted themselves.
--
-- One write is let through: the names of an organization that has none in the project's default locale. A party's identity gives them while it completes its account, which the Contestant App asks for before the terms.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_terms_of_use_accepted () RETURNS trigger LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_row jsonb := to_jsonb(COALESCE(NEW, OLD));
  v_project_id uuid := (v_row ->> 'project_id')::uuid;
  v_names constant text[] := ARRAY['name', 'short_name', 'updated_at'];
BEGIN
  -- Asked apart from the next question, whose function no other role may execute.
  IF current_user <> 'authenticated' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF private.terms_of_use_accepted(v_project_id) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_TABLE_NAME = 'organizations' AND TG_OP = 'UPDATE'
     AND v_row - v_names = to_jsonb(OLD) - v_names
     AND COALESCE(private.blank_trimmed(to_jsonb(OLD) -> 'name' ->> public.project_default_locale(v_project_id)), '') = '' THEN
    RETURN NEW;
  END IF;

  IF public.user_can('project', v_project_id, TG_ARGV[0]::public.grant_permission) IS NOT TRUE THEN
    RAISE EXCEPTION 'The terms of use of the project are not accepted' USING ERRCODE = 'OV026';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_terms_of_use_accepted ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.candidates FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.organizations FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.factions FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE UPDATE ON public.alliances FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_entities');

CREATE TRIGGER enforce_terms_of_use_accepted
BEFORE INSERT OR UPDATE OR DELETE ON public.nominations FOR EACH ROW
EXECUTE FUNCTION private.enforce_terms_of_use_accepted ('project.edit_nominations');
