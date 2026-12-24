--------------------------------------------------------------------------------
-- The Admin App's flows across hosts
--
-- WHAT IT ADDS.
-- - private.claim_open_invitations(p_project_id uuid, p_project_scope_only boolean): the one body of the two claims, executable by no API role.
-- - public.claim_admin_invitations(): turns the caller's open project-scope invitations in every project that is not archived into grants, for a sign-in on the central host, which names no project. Executable by `authenticated` alone.
-- - public.admin_project_host(p_project_id uuid): a project's verified primary host, answered to a caller holding an Admin App grant that reaches the project. Executable by `authenticated` alone.
--
-- WHAT IT CHANGES.
-- - public.claim_invitations(uuid) calls the shared body, with the same answer, writes and rights as before.
-- - public.admin_recovery_link_request(text) also answers `{"email", "mail": "sign-in"}`, for an address that holds no Admin App grant and an open project-scope invitation in a project that is not archived.
--
-- WHAT IT LEAVES. The slots, the release and the per-caller limit of the central recovery; every table and policy; every other function.
--------------------------------------------------------------------------------

--------------------------------------------------------------------------------
-- claim_open_invitations: turn the caller's open invitations into grants
--
-- The one body of the two claims below: claim_invitations, which claims in one project, and claim_admin_invitations, which claims the project-scope invitations of every project.
--
-- WHAT IT TRUSTS. One thing: the caller's own confirmed address, read from the caller's row of auth.users, which is the row `auth.uid()` names. A user whose `email_confirmed_at` is null, or whose address is blank, claims nothing. An account whose app metadata names an identity provider claims nothing either, whatever its address: such an account was created by an identity provider, and its address is not what decides who the person is.
--
-- WHAT IT IGNORES. It takes no address, no user id and no invitation id, so it cannot be pointed at another person's invitation, and it never reads the token's `email` claim, which can be older than the row. Its two arguments only choose which of the caller's own invitations are looked at: those of p_project_id, or, when that is null, those of every project that is not archived; and the project-scope ones alone when p_project_scope_only is true. A null project without that flag claims nothing, so an entity invitation is claimed only where its project is named.
--
-- WHAT IT CANNOT KNOW. The database sees that an address is confirmed and not how it came to be. This function therefore depends on the auth service refusing public sign-up and requiring confirmation by mail: where a visitor can create an account for an address without opening a mail sent to it, that visitor can claim the address's invitations. Nothing here guards against that configuration.
--
-- WHAT IT MATCHES. The rows of the chosen projects that are open (private.invitation_is_open) and whose `email` is the caller's address, plus the code rows whose pending address is. A code row with no pending address, or with another one, is claimed by nobody. A row whose registration mode is switched off (private.invitation_mode_allowed) is not matched either: it is neither claimed nor skipped, and it stays open.
--
-- WHAT IT WRITES. One row of public.grants per claimed invitation, copying the invitation's four columns, and on the invitation `claimed_by`, `claimed_at` and a cleared pending address. It also writes one row of public.admin_audit_log per grant it writes, `grant.claim`, naming the claimer as actor and subject, with the promised grant's four columns, the invitation's id and the new grant's id in `details` and no address, through the audit writer of 511-access-rpcs.sql; a claimed invitation whose grant the caller already held writes no grant and so no row. It confirms no entity and creates nothing else. Whether the invitation's creator still holds the authority to promise the grant is not asked: a row that exists is honoured, and a promise is withdrawn by deleting its row.
--
-- EACH ROW BY ITSELF. Rows are taken in the order they were created, and each is claimed or skipped on its own:
-- - an entity-scope row whose target is no longer an entity of the row's project is skipped with the reason `target_not_in_project` and stays open (no foreign key holds the target, so it is asked again here);
-- - a grant the caller already holds exactly is left as it is, by `ON CONFLICT` on `grants_user_scope_target_role_key`: the row is marked claimed, and no second grant and no audit row are written;
-- - a unique violation on `idx_grants_one_candidate_editor` means another user edits that candidate: the row is skipped with the reason `candidate_has_editor` and stays open;
-- - any other violation is raised and undoes the call.
-- The grant's own key is the conflict target, rather than being told apart by the constraint a violation names, because PostgreSQL probes a table's unique indexes in the order of their OIDs: an exact duplicate of a candidate's editor grant violates both indexes, and which one it names would change when one of them is rebuilt.
--
-- Returns `{"claimed": [...], "skipped": [...]}`. Each element holds `scope`, `target_type`, `target_id` and `role`, and a skipped one also `reason`. No address, code or invitation id is returned; whether the caller's account holds a password is get_caller_account_state's answer (503-entity-rpcs.sql). A second call claims nothing.
--
-- A grant reaches a token only when one is issued, so a caller refreshes its session after a claim that returned a non-empty `claimed` and before it reads anything the grant opens.
--
-- It runs as its caller. The two callers are definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.claim_open_invitations (p_project_id uuid, p_project_scope_only boolean) RETURNS jsonb LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_email text;
  v_row public.invitations%ROWTYPE;
  v_spec jsonb;
  v_grant_id uuid;
  v_constraint text;
  v_skip_reason text;
  v_claimed jsonb := '[]'::jsonb;
  v_skipped jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NOT NULL THEN
    SELECT lower(btrim(u.email)) INTO v_email
    FROM auth.users u
    WHERE u.id = v_uid
      AND u.email_confirmed_at IS NOT NULL
      AND u.raw_app_meta_data ->> 'identity_provider' IS NULL
      AND NULLIF(btrim(u.email), '') IS NOT NULL;
  END IF;

  IF v_email IS NULL OR (p_project_id IS NULL AND p_project_scope_only IS NOT TRUE) THEN
    RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
  END IF;

  FOR v_row IN
    SELECT i.*
    FROM public.invitations i
    WHERE (
        i.project_id = p_project_id
        OR (
          p_project_id IS NULL
          AND EXISTS (
            SELECT 1
            FROM public.projects p
            WHERE p.id = i.project_id
              AND p.status <> 'archived'
          )
        )
      )
      AND (i.scope = 'project' OR p_project_scope_only IS NOT TRUE)
      AND private.invitation_is_open(i)
      AND (i.email = v_email OR (i.code_hash IS NOT NULL AND i.pending_email = v_email))
      AND private.invitation_mode_allowed(i)
    ORDER BY i.created_at, i.id
    FOR UPDATE
  LOOP
    v_spec := jsonb_build_object(
      'scope', v_row.scope,
      'target_type', v_row.target_type,
      'target_id', v_row.target_id,
      'role', v_row.role
    );
    v_skip_reason := NULL;
    v_grant_id := NULL;

    IF v_row.scope = 'entity'
       AND private.entity_project_id(v_row.target_type, v_row.target_id) IS DISTINCT FROM v_row.project_id THEN
      v_skip_reason := 'target_not_in_project';
    ELSE
      BEGIN
        INSERT INTO public.grants (user_id, scope, target_type, target_id, role)
        VALUES (v_uid, v_row.scope, v_row.target_type, v_row.target_id, v_row.role)
        ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING
        RETURNING id INTO v_grant_id;
      EXCEPTION
        WHEN unique_violation THEN
          GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
          IF v_constraint = 'idx_grants_one_candidate_editor' THEN
            v_skip_reason := 'candidate_has_editor';
          ELSE
            RAISE;
          END IF;
      END;
    END IF;

    IF v_skip_reason IS NOT NULL THEN
      v_skipped := v_skipped || jsonb_build_array(v_spec || jsonb_build_object('reason', v_skip_reason));
    ELSE
      UPDATE public.invitations i
      SET claimed_by = v_uid, claimed_at = now(), pending_email = NULL, pending_email_at = NULL
      WHERE i.id = v_row.id;
      IF v_grant_id IS NOT NULL THEN
        PERFORM private.audit_append(
          v_uid,
          v_row.project_id,
          NULL,
          'grant.claim',
          '{}',
          v_spec || jsonb_build_object('invitation_id', v_row.id, 'grant_id', v_grant_id),
          v_uid
        );
      END IF;
      v_claimed := v_claimed || jsonb_build_array(v_spec);
    END IF;
  END LOOP;

  RETURN jsonb_build_object('claimed', v_claimed, 'skipped', v_skipped);
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.claim_open_invitations (uuid, boolean)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- claim_invitations RPC: turn the caller's open invitations in one project into grants
--
-- private.claim_open_invitations for p_project_id, in either scope: what it trusts, matches, writes and returns is stated there. A null project claims nothing.
--
-- SECURITY DEFINER because the claim reads auth.users, writes public.grants and updates public.invitations, none of which the caller can. It answers for `auth.uid()`, which neither `anon` nor the service role has, so `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_invitations (p_project_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.claim_open_invitations(p_project_id, false);
$$;

REVOKE
EXECUTE ON FUNCTION public.claim_invitations (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.claim_invitations (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- claim_admin_invitations RPC: turn the caller's open project-scope invitations in every project into grants
--
-- For a sign-in on the central host, a page that names no project: the Admin App is served there alone, so an invited administrator's first sign-in is one. private.claim_open_invitations over every project that is not archived, for the invitations that promise a project role alone: what it trusts, matches, writes and returns is stated there. An invitation to a candidate or an organization stays open, and is claimed on its project's own host.
--
-- It takes no argument, so a caller names no project. SECURITY DEFINER and executable by `authenticated` alone, as claim_invitations is.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_admin_invitations () RETURNS jsonb LANGUAGE sql SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.claim_open_invitations(NULL::uuid, true);
$$;

REVOKE
EXECUTE ON FUNCTION public.claim_admin_invitations ()
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.claim_admin_invitations () TO authenticated;

--------------------------------------------------------------------------------
-- admin_recovery_link_request: may a deployment-scope Admin App recovery be mailed to an address
--
-- For an Admin App recovery asked on the central host, a page that names no project. Returns `{"email": <the address, trimmed and lower-cased>, "mail": "recovery" | "sign-in"}`, or null for "do nothing". The caller sends exactly one mail of the kind `mail` names to a non-null answer, or gives its slot back through admin_recovery_link_release.
--
-- - `recovery` when a user with that confirmed address holds an Admin App grant shape: a `global` admin grant, an `account` admin grant, or a `project` admin or editor grant on a project whose status is not `archived`. These are the shapes that open the Admin App (the frontend's `ADMIN_GRANTS`). A mail that names no project goes only to someone the Admin App admits somewhere, so an entity editor (a candidate or an organization) is not mailed, and neither is the holder of a project grant on an archived project only, which no host serves.
-- - `sign-in` when no such user exists and a project that is not archived holds an open, unexpired project-scope invitation for the address. Such an address has no password to recover, or one that opens nothing yet, so it is sent the mail that signs it in, and the sign-in claims the invitation (claim_admin_invitations).
-- - null for everything else: an address holding neither, an address whose one invitation names a candidate or an organization, an unconfirmed address with no such invitation, a null and a blank address, and a request inside a slot already taken.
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
  v_mail text;
BEGIN
  IF v_email IS NULL THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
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
    v_mail := 'recovery';
  ELSIF EXISTS (
    SELECT 1
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.scope = 'project'
      AND i.email = v_email
      AND p.status <> 'archived'
      AND private.invitation_is_open(i)
  ) THEN
    v_mail := 'sign-in';
  ELSE
    RETURN NULL;
  END IF;

  IF NOT private.access_throttle_take('link-central:' || private.email_hash(v_email), 1, interval '60 seconds') THEN
    RETURN NULL;
  END IF;

  IF NOT private.access_throttle_take('link-address:' || private.email_hash(v_email), 20, interval '1 day') THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'mail', v_mail);
END;
$$;

--------------------------------------------------------------------------------
-- admin_project_host RPC: the host a project's own apps are served at, for one of its administrators
--
-- The Admin App is served on the deployment's central host and links to a project's Contestant App, which its own host alone serves. Answers public.project_primary_host for a caller holding an Admin App grant that reaches the project: a `global` or `account` admin grant, or a `project` admin or editor grant (the frontend's `ADMIN_GRANTS`). NULL for every other caller, an entity editor included, and where that function answers NULL: an unverified primary host, a project with none and an archived project.
--
-- SECURITY DEFINER because public.grants is revoked from every API role and row-level security shows a project's domains to its project admins alone, not to its editors. It reads the caller's own grants, keyed on (SELECT auth.uid()), never the token's claim. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_project_host (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT public.project_primary_host(p_project_id)
  WHERE EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND (
        (g.scope IN ('global', 'account') AND g.role = 'admin')
        OR (g.scope = 'project' AND g.role IN ('admin', 'editor'))
      )
      AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id)
  );
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_project_host (uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.admin_project_host (uuid) TO authenticated;
