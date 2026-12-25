--------------------------------------------------------------------------------
-- Sign-in accounts left without access when a project is deleted
--
-- WHAT IT ADDS.
-- - private.account_removals, and a trigger on public.projects that notes in it everyone who had access to a deleted project.
-- - private.remove_left_over_accounts and a third daily job, which delete the noted accounts that still have no access 30 days later.
--
-- WHAT IT LEAVES. The accounts of projects deleted before it, which nothing notes, an account that loses its access in any other way, and every existing table, policy and grant.
--------------------------------------------------------------------------------
CREATE TABLE private.account_removals (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  -- When the latest project the account had access to was deleted.
  noted_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE private.account_removals ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.account_removals
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- Notes everyone who holds a grant on the project or on one of its entities. BEFORE DELETE, because the cascade removes the entities and their grants. Whether the account has access elsewhere is asked when the 30 days have passed.
CREATE OR REPLACE FUNCTION public.note_accounts_of_deleted_project () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  INSERT INTO private.account_removals (user_id)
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

CREATE TRIGGER note_accounts_on_delete BEFORE DELETE ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.note_accounts_of_deleted_project ();

-- Deletes the accounts noted at least 30 days ago that hold no grant of any kind and are promised none, and answers how many. An account that has been given access again loses its note, so a later loss of access starts nothing by itself.
CREATE OR REPLACE FUNCTION private.remove_left_over_accounts () RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_count integer;
BEGIN
  -- A grant being written to one of these accounts holds a key lock on it: wait for it, so that the statements below see the grant.
  PERFORM 1
  FROM auth.users u
  JOIN private.account_removals r ON r.user_id = u.id
  WHERE r.noted_at <= now() - interval '30 days'
  ORDER BY u.id
  FOR UPDATE OF u;

  DELETE FROM private.account_removals r
  WHERE EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = r.user_id);

  DELETE FROM auth.users u
  USING private.account_removals r
  WHERE r.user_id = u.id
    AND r.noted_at <= now() - interval '30 days'
    AND NOT EXISTS (
      SELECT 1
      FROM public.invitations i
      WHERE i.claimed_at IS NULL
        AND (i.expires_at IS NULL OR i.expires_at > now())
        AND lower(u.email) IN (i.email, i.pending_email)
    );
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.note_accounts_of_deleted_project (),
private.remove_left_over_accounts ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

SELECT
  cron.schedule (
    'openvaa-remove-left-over-accounts',
    '57 2 * * *',
    'SELECT private.remove_left_over_accounts()'
  );
