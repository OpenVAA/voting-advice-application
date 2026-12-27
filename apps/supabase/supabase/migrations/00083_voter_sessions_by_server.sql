-- The visits of the Voter App are counted by the frontend server, and never close it before the elections are over.
--
-- - start_voter_session is for the service role alone, behind the `voter-session` Edge Function, so nobody can use up a project's visits by calling the API.
-- - The limit on `voter_sessions` refuses a visit only once every election of the project is past; until then visits past it are let in and counted.

--------------------------------------------------------------------------------
-- private.elections_over: is every election of the project past, the day after it included?
--
-- False for a project with an election whose date is not known, and for one with no election. The day after counts for the same reason as in private.voter_app_protected.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.elections_over (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(bool_and(e.election_date IS NOT NULL AND e.election_date < current_date - 1), false)
  FROM public.elections e
  WHERE e.project_id = p_project_id;
$$;

--------------------------------------------------------------------------------
-- start_voter_session: count one visit to the project's questions or results, and say whether it may go on
--
-- Counts nothing and answers true for a project with no limit on `voter_sessions` and for one that is not open to voters, whose pages are closed by other rules. The limit refuses a visit only once every election of the project is over (private.elections_over), and then lets in `voter_session_grace` percent more; until then every visit is let in and counted, past the limit too, so the count never closes the app while voters need it. A visit it refuses is not counted.
--
-- For the service role alone, behind the `voter-session` Edge Function: the frontend server decides what one visit is. A caller of its own could use up a project's visits. It is told nothing about the visitor and stores nothing but the count.
--
-- SECURITY DEFINER because no API role reads or writes the usage.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_voter_session (p_project_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_max bigint := private.project_limit(p_project_id, 'voter_sessions');
BEGIN
  IF v_max IS NULL OR NOT public.project_open_for_voters(p_project_id) THEN
    RETURN true;
  END IF;

  v_max := CASE
    WHEN private.elections_over(p_project_id)
      THEN v_max + v_max * COALESCE(private.project_limit(p_project_id, 'voter_session_grace'), 0) / 100
  END;

  -- Judged and counted in one statement, so visits that arrive together cannot share the last place.
  INSERT INTO private.project_usage AS u (project_id, key, used)
  SELECT p_project_id, 'voter_sessions', 1
  WHERE v_max IS NULL OR v_max > 0
  ON CONFLICT (project_id, key) DO UPDATE SET used = u.used + 1
  WHERE v_max IS NULL OR u.used < v_max;
  RETURN FOUND;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.elections_over (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

REVOKE
EXECUTE ON FUNCTION public.start_voter_session (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.start_voter_session (uuid) TO service_role;
