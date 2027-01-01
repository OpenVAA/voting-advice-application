--------------------------------------------------------------------------------
-- Sign-in users left without access when a project is deleted
--
-- Deleting a project removes every grant on it, but not the sign-in users who held them. Those users are noted here when the project is deleted, and the daily job openvaa-remove-left-over-users (600-scheduled-clean-up.sql) deletes the ones that still have no access 30 days later, so that a mistake can be put right in between.
--
-- Depends on:
-- - 100-tenancy.sql (projects), 102-entities.sql (the four entity tables)
-- - 300-auth-tables.sql (public.grants), 305-invitations.sql (public.invitations), 310-account-invitations.sql (read when the job runs)
-- - 506-invitation-rpcs.sql (private.invitation_is_open, read when the job runs)
--------------------------------------------------------------------------------
CREATE TABLE private.user_removals (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  -- When the latest project the user had access to was deleted.
  noted_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.user_removals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.user_removals
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- Notes everyone who holds a grant on the project or on one of its entities. BEFORE DELETE, because the cascade removes the entities and their grants. Whether the user has access elsewhere is asked when the 30 days have passed.
CREATE OR REPLACE FUNCTION public.note_users_of_deleted_project () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  INSERT INTO private.user_removals (user_id)
  SELECT DISTINCT g.user_id
  FROM (
    SELECT 'project'::public.grant_scope_type AS scope, NULL::public.entity_type AS target_type, OLD.id AS target_id
    UNION ALL
    SELECT 'entity', 'candidate', c.id FROM public.candidates c WHERE c.project_id = OLD.id
    UNION ALL
    SELECT 'entity', 'organization', o.id FROM public.organizations o WHERE o.project_id = OLD.id
    UNION ALL
    SELECT 'entity', 'faction', f.id FROM public.factions f WHERE f.project_id = OLD.id
    UNION ALL
    SELECT 'entity', 'alliance', a.id FROM public.alliances a WHERE a.project_id = OLD.id
  ) t
  JOIN public.grants g
    ON g.scope = t.scope
    AND g.target_id = t.target_id
    AND g.target_type IS NOT DISTINCT FROM t.target_type
  ON CONFLICT (user_id) DO UPDATE SET noted_at = EXCLUDED.noted_at;

  RETURN OLD;
END;
$$;

CREATE TRIGGER note_users_on_delete
BEFORE DELETE ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.note_users_of_deleted_project ();

-- Is this sign-in user left over, so that the account may be deleted? True when the user holds no grant of any kind, no open invitation (private.invitation_is_open) names p_email as its `email` or its `pending_email`, and no account invitation is addressed to it. The address is compared lower-cased. Stated once for the three deletes of sign-in accounts: private.remove_left_over_users below, and private.run_retention and private.delete_contestant_data_due (534-retention.sql).
--
-- In plpgsql because private.invitation_is_open is declared in a later file. It runs as its caller; the callers are definer functions, so no API role holds EXECUTE.
CREATE OR REPLACE FUNCTION private.user_is_left_over (p_user_id uuid, p_email text) RETURNS boolean LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = p_user_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.invitations i
      WHERE private.invitation_is_open(i)
        AND lower(p_email) IN (i.email, i.pending_email)
    )
    AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(p_email));
END;
$$;

-- Deletes the users noted at least 30 days ago that are left over (private.user_is_left_over), and answers how many. A user who has been given access again loses the note, so a later loss of access starts nothing by itself.
CREATE OR REPLACE FUNCTION private.remove_left_over_users () RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  -- A grant being written to one of these users holds a key lock on the row: wait for it, so that the statements below see the grant.
  PERFORM 1
  FROM auth.users u
  JOIN private.user_removals r ON r.user_id = u.id
  WHERE r.noted_at <= now() - interval '30 days'
  ORDER BY u.id
  FOR UPDATE OF u;

  DELETE FROM private.user_removals r
  WHERE EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = r.user_id);

  DELETE FROM auth.users u
  USING private.user_removals r
  WHERE r.user_id = u.id
    AND r.noted_at <= now() - interval '30 days'
    AND private.user_is_left_over(u.id, u.email);
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.note_users_of_deleted_project (),
private.user_is_left_over (uuid, text),
private.remove_left_over_users ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
