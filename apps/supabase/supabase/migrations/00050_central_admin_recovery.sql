--------------------------------------------------------------------------------
-- The deployment-scope Admin App recovery
--
-- WHAT IT ADDS. Three functions for an Admin App recovery asked on the central host, a page that names no project, each SECURITY DEFINER with search_path pinned to empty and executable by the service role alone:
-- - public.admin_recovery_link_request(p_email text) answers `{"email", "mail": "recovery"}` for a confirmed address whose account holds a `global` or `account` admin grant, or a `project` admin or editor grant on a project that is not archived, after taking the address's `link-central:` slot (one per 60 seconds) and its `link-address:` slot (twenty a day, shared with the project mails); null otherwise, and never `sign-in`.
-- - public.admin_recovery_link_release(p_email text) deletes the address's `link-central:` slot.
-- - public.access_caller_take_central(p_address text) is the per-caller limit of a project-less request, keyed `caller:central:<caller>`, with access_caller_take's maximum, window and trust rule.
--
-- WHAT IT LEAVES. private.access_throttle and its helpers; public.recovery_link_request, public.invitation_link_release and public.access_caller_take; every other function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- access_caller_take_central: count one project-less account-access operation against the caller's limit
--
-- access_caller_take for a request that names no project: the deployment-scope Admin App recovery asked on the central host. The same answer (0 when admitted, else the whole seconds until the caller's window ends, at least 1), the same `private.deployment_settings.access_caller_max` per ten minutes, the same bucket and the same trust rule: an untrusted, absent, blank or unparseable address is admitted with no row written. The key is `caller:central:<caller>`, which no project's key can equal, so a caller's project-less takes are limited on their own and spend nothing of its takes in any project.
--
-- After its own take, each take deletes the other `caller:` rows whose window has ended, as access_caller_take does.
--
-- SECURITY DEFINER because the throttle table and the deployment settings are the owner's alone. It checks nothing about its caller, so only the service role may execute it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.access_caller_take_central (p_address text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_window constant interval := interval '10 minutes';
  v_trusted boolean;
  v_max integer;
  v_caller text;
  v_key text;
  v_admitted boolean;
  v_start timestamptz;
BEGIN
  SELECT s.behind_cloudflare, s.access_caller_max INTO v_trusted, v_max FROM private.deployment_settings s;

  -- A missing settings row reads as false, so the address is then not trusted.
  IF NOT COALESCE(v_trusted, false) THEN
    RETURN 0;
  END IF;

  v_caller := private.client_address_bucket(p_address);
  IF v_caller IS NULL THEN
    RETURN 0;
  END IF;

  v_key := 'caller:central:' || v_caller;
  v_admitted := private.access_throttle_take(v_key, v_max, v_window);
  PERFORM private.access_throttle_sweep('caller:', v_key, v_window);

  IF v_admitted THEN
    RETURN 0;
  END IF;

  SELECT t.window_start INTO v_start FROM private.access_throttle t WHERE t.key = v_key;
  RETURN GREATEST(1, ceil(extract(epoch FROM (v_start + v_window - now())))::integer);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.access_caller_take_central (text)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.access_caller_take_central (text) TO service_role;

--------------------------------------------------------------------------------
-- admin_recovery_link_request: may a deployment-scope Admin App recovery be mailed to an address
--
-- For an Admin App recovery asked on the central host, a page that names no project. Returns `{"email": <the address, trimmed and lower-cased>, "mail": "recovery"}`, or null for "do nothing". The caller sends exactly one recovery mail to a non-null answer, or gives its slot back through admin_recovery_link_release.
--
-- - `recovery` when a user with that confirmed address holds an Admin App grant shape: a `global` admin grant, an `account` admin grant, or a `project` admin or editor grant on a project whose status is not `archived`. These are the shapes that open the Admin App (the frontend's `ADMIN_GRANTS`). A mail that names no project goes only to someone the Admin App admits somewhere, so an entity editor (a candidate or an organization) is not mailed, and neither is the holder of a project grant on an archived project only, which no host serves.
-- - null for everything else: an address with no account, an unconfirmed address, an account holding no such grant, a null and a blank address, and a request inside a slot already taken.
--
-- It never answers `sign-in`: an invitation belongs to a project, and recovery_link_request answers an invited address in the project that invited it.
--
-- A non-null candidate then takes two slots, and the answer is null when either is taken: `link-central:<email_hash>`, one per address per 60 seconds, and then the address's `link-address:<email_hash>`, twenty a day, the key the project sign-in and recovery mails take, so the central and the project mails to one address share one day. The minute slot is taken first, so a request inside the minute spends nothing of the day. No slot is taken for an address no mail would go to.
--
-- It writes nothing but the slots and returns no user id, grant, project or reason. Which answer an address got is known only to whoever can execute it, which is the service role alone.
--
-- SECURITY DEFINER because it reads auth.users and the grants of accounts that are not the caller's.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_recovery_link_request (p_email text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
BEGIN
  IF v_email IS NULL THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.id IN (SELECT private.account_ids_with_email(v_email))
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND (
            (g.scope IN ('global', 'account') AND g.role = 'admin')
            OR (
              g.scope = 'project'
              AND g.role IN ('admin', 'editor')
              AND EXISTS (
                SELECT 1
                FROM public.projects p
                WHERE p.id = g.target_id
                  AND p.status <> 'archived'
              )
            )
          )
      )
  ) THEN
    RETURN NULL;
  END IF;

  IF NOT private.access_throttle_take('link-central:' || private.email_hash(v_email), 1, interval '60 seconds') THEN
    RETURN NULL;
  END IF;

  IF NOT private.access_throttle_take('link-address:' || private.email_hash(v_email), 20, interval '1 day') THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', 'recovery');
END;
$$;

--------------------------------------------------------------------------------
-- admin_recovery_link_release: give back the minute slot of a deployment-scope recovery that mailed nothing
--
-- For an admin_recovery_link_request that answered with an address to which no mail was then handed over. It deletes that address's `link-central:` slot, so the address can be asked for again at once, and nothing else: the address's `link-address:` day slot is not given back, and no other address's slot is touched.
--
-- It does nothing for a null or blank address or for an address that holds no slot.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_recovery_link_release (p_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_email)), '');
BEGIN
  IF v_email IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM private.access_throttle t
  WHERE t.key = 'link-central:' || private.email_hash(v_email);
END;
$$;

-- service_role only. Both are SECURITY DEFINER and check nothing about their caller: published to an API role, the request would be an account oracle that also writes, and the release would give back any address's slot. Supabase's default privileges grant EXECUTE on every new public function to anon and authenticated, so the REVOKE names them as well as PUBLIC.
REVOKE
EXECUTE ON FUNCTION public.admin_recovery_link_request (text),
public.admin_recovery_link_release (text)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_recovery_link_request (text),
public.admin_recovery_link_release (text) TO service_role;
