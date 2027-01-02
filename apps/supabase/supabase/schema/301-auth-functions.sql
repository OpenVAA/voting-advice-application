-- Auth hooks: Custom Access Token Hook and RLS helper functions
--
-- Depends on: 300-auth-tables.sql (grants table), 106-app-settings.sql (app_settings table, private.contestant_app_served_entity_types_valid), auth.users (Supabase Auth)
--
-- Functions:
-- - custom_access_token_hook(jsonb) - projects public.grants into the JWT `grants` claim
-- - send_email_hook(jsonb) - takes every mail the auth service would send and sends none
-- - grant_role_permissions(grant_scope_type, grant_role_type, entity_type) - the role x permission matrix
-- - private.entity_project_id(entity_type, uuid) - resolves an entity to its project
-- - private.election_project_id(uuid) - resolves an election id to its project
-- - private.constituency_group_project_id(uuid) - resolves a constituency-group id to its project
-- - private.is_child_nominee(entity_type, uuid, entity_type, uuid) - whether an entity is nominated under a nomination of the parent
-- - preview_link_project() - the project the request's preview link opens, if any
-- - project_open_for_voters(uuid) - the project-level term of public visibility
-- - private.preview_link_admits(uuid) - whether the request carries a working preview link of the project
-- - project_open_without_preview(uuid) - project_open_for_voters without the preview
-- - project_default_locale(uuid) - the project's default locale, readable by anon
-- - private.entity_has_confirmed_nomination(entity_type, uuid, uuid) - the entity-level term of public visibility
-- - private.nomination_entities_confirmed(uuid) - whether the entity a nomination links is anon-readable
-- - private.question_category_is_draft(uuid) - whether a question category is a draft; hidden from readers who may not edit the project's questions
-- - private.question_hidden_as_draft(boolean, uuid) - the draft rule: whether a question is hidden as a draft, itself or through its category; called by the two question SELECT policies, get_questions, private.question_is_draft and storage_path_is_public
-- - private.question_is_draft(uuid, uuid) - whether a question of a project is a draft or in a draft category; called by validate_answers_jsonb
-- - private.grant_reaches_project(grant_scope_type, entity_type, uuid, uuid) - whether one grant reaches a project; executable by no API role
-- - private.holds_global_grant() - whether the caller holds a grant on the whole deployment; executable by no API role
-- - private.session_gave_second_factor() - whether the caller's token is at assurance level `aal2`
-- - private.deployment_requires_second_factor() - whether the deployment requires a second factor of the caller, with or without a factor on the account
-- - private.user_has_second_factor(uuid) - whether an account has a verified second factor; executable by no API role
-- - private.second_factor_required() - whether the caller must give a second factor to act as an administrator
-- - private.caller_gave_second_factor() - whether the caller's session, or the session that allowed the caller's program, gave a second factor
-- - private.second_factor_owed() - whether the caller's session lacks a second factor it must give; user_can and user_has_account_grant then count no administrative grant
-- - private.contestant_second_factor(uuid) - what a project asks of its contestants at sign-in: off, optional or required, never less than the deployment's own value
-- - private.contestant_second_factor_owed(uuid) - whether the caller's session lacks a second factor a project asks of its contestants; user_can and private.caller_entity_ids then count no entity grant in that project
-- - get_caller_second_factor(uuid) - whether the caller has a verified factor, whether the session owes one and whether the deployment requires one, for the Admin App's gate; with a project, what that project asks of the caller as a contestant
-- - user_can(grant_scope_type, uuid, grant_permission, entity_type) - may the caller do this verb to this object; the one predicate the RLS policies delegate their authority decision to
-- - user_has_account_grant(uuid) - whether the caller holds any role on an account or on one of its projects
-- - private.project_contestant_editing(uuid) - how far an entity's own editor may edit the entity in a project: open, nominationsLocked or locked
-- - effective_contestant_editing(uuid) - the answer of private.project_contestant_editing, readable by anon and authenticated
-- - private.contestant_data_date_reached(jsonb) - whether the date stored settings state for deleting contestant data is today or earlier; executable by no API role
-- - private.project_contestant_app_closed(uuid) - whether a project's Contestant App is switched off or its contestant data is due for deletion; executable by no API role
-- - private.nomination_exists_in_contest(entity_type, uuid, uuid, uuid, integer) - whether an entity is already nominated at a contest
-- - private.nomination_id_in_contest(entity_type, uuid, uuid, uuid, integer) - the id of an entity's nomination at a contest
-- - private.caller_nominated_in_contest(uuid, uuid, integer, grant_permission, entity_type[]) - whether the caller holds a permission on an entity of one of the named types nominated at a contest
-- - private.caller_unconfirmed_originated_count() - how many unconfirmed organization and alliance nominations the caller has originated
-- - private.caller_entity_ids(uuid, entity_type) - the entities of one type, in one project, the caller holds an editor grant on; called by get_user_entities and get_entity_user_data
-- - private.user_password_set(uuid) - whether an account holds a password; executable by no API role
-- - private.caller_password_set() - whether the caller's own account holds a password; called by get_caller_account_state
-- - private.account_ids_with_email(text) - the accounts whose address is a given address, case and surrounding space aside; executable by no API role
-- - private.caller_pending_email_taken() - whether the address the caller's own account is changing to is another account's; called by get_caller_account_state
-- - private.nomination_ready(uuid) - whether a nomination and its entity are confirmed, so that one under it may be; called by enforce_nomination_confirmation
-- - private.nominations_confirmed_under(uuid) - how many confirmed nominations are listed under one, at any depth
-- - private.nominations_listed_under(uuid[]) - whether another nomination is listed under one of the given nominations; called by set_entity_nominations
-- - private.registration_mode_allowed_in(jsonb, text, text) - the registration-mode rule over stored settings; reads no table
-- - private.registration_mode_allowed(uuid, text, text) - the rule over one project's settings row; executable by no API role
-- - identity_provider_entity_types(uuid) - the entity types an identity provider may register in a project; executable by the service role alone
-- - get_user_project_grants(uuid) - the caller's own grants that reach a project, for the frontend's app-entry gates
--
-- The two public-visibility terms are each defined once here and called directly by the eight entity SELECT policies.
--------------------------------------------------------------------------------
-- The `private` schema: SECURITY DEFINER helpers for policies and INVOKER functions
--
-- Every SECURITY DEFINER function in `public` is published by PostgREST as `/rest/v1/rpc/<name>`, and Supabase's default privileges make it executable by `anon` and `authenticated`. The hierarchy and visibility hops below answer questions row-level security would refuse the caller directly, such as which project an arbitrary entity id belongs to, so published as RPCs they would be cross-tenant oracles.
--
-- Revoking EXECUTE is not the fix, because a policy expression runs with the querying role's privileges and would fail with `permission denied`. The helpers therefore live in `private`, which is not in PostgREST's exposed schemas (config.toml `[api] schemas`), while the API roles keep USAGE and EXECUTE so policies and SECURITY INVOKER functions, which both run as the caller, can call them. Every call site qualifies the name, so no search_path decides which function runs.
--
-- What stays in `public`: `user_can` (the Edge Functions call it over RPC) and `user_has_account_grant`, which answer only about the caller's own rows of public.grants; `grant_role_permissions` (the matrix, no row data); `project_open_for_voters` (the frontend calls it); `get_public_app_settings` in 106-app-settings.sql (the frontend calls it, and it returns eight fixed settings values, the `privacy` group and ten fixed branding members and never a row: whether the Contestant app is accessible, how far contestants may edit their entities, the entity types it serves with the registration modes of each, whether usage events are tracked, whether analytics is on, its consent and visit-id modes, and whether the footer shows the OpenVAA credit; the publisher's privacy details; and the project's theme, font, favicon, publisher logo, publisher name, voter poster, Contestant App poster, Admin App poster, share image and partner logos); and the two storage path helpers (caller-scoped or public by definition). 07-rpc-security.test.sql holds a census of every anon- and authenticated-executable SECURITY DEFINER function in `public`, so a new one has to be added there on purpose.
--------------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;

GRANT USAGE ON SCHEMA private TO anon,
authenticated,
service_role;

--------------------------------------------------------------------------------
-- Custom Access Token Hook: called by Supabase Auth on every token refresh/issue, it projects each public.grants row into the JWT's `grants` claim, the only authority claim it emits.
--
-- No row-level-security decision reads the claim: user_can and user_has_account_grant read the caller's rows of public.grants. The claim is read by the frontend's app-entry gates, which decide which app a signed-in user is shown.
--
-- The per-entry keys are the column names of public.grants minus id, user_id and created_at, which the app-entry gates read. 14-grants-migration.test.sql asserts the emitted array set-equal to test_grants_claim, in both directions and with equal cardinality.
--
-- COALESCE gives a user with no grant rows an empty array rather than NULL or a missing key, the state a grant-less identity should carry.
--
-- A token of a connected program, whose `client_id` the auth service sets before the hook runs, gets the role and the audience `connected_program` and an empty `grants` claim: the role has no right of its own (115-connected-programs.sql), and the program is not told what the user may do.
--
-- The ORDER BY makes two tokens for one user identical, so they can be diffed. Correctness does not depend on it: jsonb_agg defines no element order, so the test compares the array as a set.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.custom_access_token_hook (p_event jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
DECLARE
  claims jsonb;
  grants_claim jsonb;
BEGIN
  claims := p_event->'claims';

  IF claims ->> 'client_id' IS NOT NULL THEN
    RETURN jsonb_set(
      p_event,
      '{claims}',
      claims || '{"role": "connected_program", "aud": "connected_program", "grants": []}'::jsonb
    );
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'scope', g.scope::text,
      'target_type', g.target_type::text,
      'target_id', g.target_id,
      'role', g.role::text
    )
    ORDER BY g.scope, g.target_type, g.target_id, g.role
  ), '[]'::jsonb)
  INTO grants_claim
  FROM public.grants g
  WHERE g.user_id = (p_event->>'user_id')::uuid;

  claims := jsonb_set(claims, '{grants}', grants_claim);
  RETURN jsonb_set(p_event, '{claims}', claims);
END;
$$;

-- Grant execute to auth admin (required for the hook to work)
GRANT
EXECUTE ON FUNCTION public.custom_access_token_hook TO supabase_auth_admin;

-- And to nobody else, per Supabase's guidance for auth hooks: only the auth server calls this function. Without the REVOKE it would stay harmless only because it is SECURITY INVOKER and `grants` is revoked from the API roles.
REVOKE
EXECUTE ON FUNCTION public.custom_access_token_hook
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- Send Email Hook: called by Supabase Auth in place of sending a mail, for every mail the service would send (a one-time code, a recovery, a change of address, an invitation, a notice of a changed password, address or second factor). It sends none and returns an empty object, which the service reads as success.
--
-- Of the event, which holds an address and a token, it reads the kind of mail, the account's id and, for a changed address, the address before the change, and only for the four notices of private.user_notices, which it queues (536-user-notices.sql). It logs nothing of the event. Every other mail of the application is sent by the account-access Edge Function, behind its own checks, throttle and texts. A notice that cannot be queued raises a WARNING and the hook still succeeds: what the service answers to a request is unchanged.
--
-- SECURITY DEFINER, because the auth server's role cannot write the private schema.
--
-- config.toml `[auth.hook.send_email]` names it; `yarn assert:auth-signup-closed` requires that table. 07-rpc-security.test.sql asserts it executable by supabase_auth_admin and by no API role.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.send_email_hook (event jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_kind text := substring(
    event -> 'email_data' ->> 'email_action_type'
    FROM '^(password_changed|email_changed|mfa_factor_enrolled|mfa_factor_unenrolled)_notification$'
  );
BEGIN
  IF v_kind IS NOT NULL THEN
    PERFORM private.user_notice_enqueue(
      (event -> 'user' ->> 'id')::uuid,
      v_kind,
      event -> 'email_data' ->> 'old_email'
    );
  END IF;
  RETURN '{}'::jsonb;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'User notice not queued: %', SQLSTATE;
    RETURN '{}'::jsonb;
END;
$$;

GRANT
EXECUTE ON FUNCTION public.send_email_hook TO supabase_auth_admin;

REVOKE
EXECUTE ON FUNCTION public.send_email_hook
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- grant_role_permissions: the role x permission matrix, encoded once
--
-- This is the only function body that holds the matrix, so its permission literals can be found in one place and compared against the rights table without executing a permission check. user_can asks it for the verb and computes only reach.
--
-- Reads no table, so it is IMMUTABLE and not SECURITY DEFINER. search_path is pinned anyway, because the enum types it names are resolved at call time.
--
-- The fall-through arm returns the empty set for the shapes 300-auth-tables.sql's CHECK constraints admit but the matrix does not map (entity+admin, global+editor, account+editor), so user_can answers false for every permission on them.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.grant_role_permissions (
  p_scope public.grant_scope_type,
  p_role public.grant_role_type,
  p_target_type public.entity_type
) RETURNS public.grant_permission[] LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    -- Root: every verb.
    WHEN (p_scope, p_role) = ('global', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'account.edit_settings',
      'account.manage_projects',
      'account.manage_admins',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- Account: every verb, within the account.
    WHEN (p_scope, p_role) = ('account', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'account.edit_settings',
      'account.manage_projects',
      'account.manage_admins',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- ProjAdmin: every verb but the three account.* verbs.
    WHEN (p_scope, p_role) = ('project', 'admin') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'project.manage_editors',
      'project.edit_project_settings',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.confirm',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- ProjEditor: ProjAdmin minus project.manage_editors, project.edit_project_settings and nomination.confirm, which stay with admins. The editor keeps the app's face (app_settings); the admin keeps the project's shape (projects).
    WHEN (p_scope, p_role) = ('project', 'editor') THEN ARRAY[
      'feedback.read',
      'feedback.manage',
      'project.edit_app_settings',
      'project.edit_structure',
      'project.edit_questions',
      'project.read_structure',
      'project.edit_entities',
      'project.edit_nominations',
      'project.read_entities',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.edit_immutable',
      'entity.invite_children',
      'entity.confirm',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- OrganizationEditor: the entity set, plus entity.invite_children, which only this role holds. nomination.create_parent is in it because an organization creates the nomination of the alliance it stands under.
    WHEN (p_scope, p_role, p_target_type) = ('entity', 'editor', 'organization') THEN ARRAY[
      'project.read_structure',
      'entity.edit_answers',
      'entity.read_answers',
      'entity.invite_children',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- Candidate, FactionEditor and AllianceEditor share one row, nomination.create_parent included. Their nomination rights hold only while the project is unlocked, but the lock is row state, so the nomination policies check it and the matrix does not. Which row a holder of nomination.create_parent may create is likewise the parent policy's question: it pairs the row's type with the caller's, and no row's type admits an alliance's editor.
    WHEN p_scope = 'entity' AND p_role = 'editor'
      AND p_target_type IN ('candidate', 'faction', 'alliance') THEN ARRAY[
      'project.read_structure',
      'entity.edit_answers',
      'entity.read_answers',
      'nomination.edit',
      'nomination.read',
      'nomination.create_parent'
    ]::public.grant_permission[]

    -- Everything else, including global+editor, account+editor and entity+admin: the empty set.
    ELSE ARRAY[]::public.grant_permission[]
  END;
$$;

--------------------------------------------------------------------------------
-- entity_project_id: resolve an entity to its project
--
-- Returns the project_id of the row with this id in the one table the entity type names, or NULL when that table holds no such row or the type is NULL. NULL is a denial at every call site, never a match.
--
-- The type is required because the four entity tables have independent primary keys: one uuid can name a candidate in one project and an organization in another, so only the pair of type and id names one entity.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_project_id (
  p_entity_type public.entity_type,
  p_entity_id uuid
) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE p_entity_type
    WHEN 'candidate' THEN (SELECT project_id FROM public.candidates WHERE id = p_entity_id)
    WHEN 'organization' THEN (SELECT project_id FROM public.organizations WHERE id = p_entity_id)
    WHEN 'faction' THEN (SELECT project_id FROM public.factions WHERE id = p_entity_id)
    WHEN 'alliance' THEN (SELECT project_id FROM public.alliances WHERE id = p_entity_id)
  END;
$$;

--------------------------------------------------------------------------------
-- election_project_id: resolve an election uuid to its project
--
-- Used by the two `election_constituency_groups` write policies. That table has no project_id of its own and its read policy delegates to the parent group's policy, but a write must not: a sub-select filtered by the caller's own row-level security would make the answer depend on the caller's read access as well as on their authority. SECURITY DEFINER moves the lookup out of the caller's view and leaves `user_can` the only thing deciding.
--
-- Returns NULL when the election does not exist, and user_can denies a NULL target at every scope but global. 17-project-structure-authority.test.sql asserts that path.
--
-- This and constituency_group_project_id are two named functions rather than one generic one, because elections and constituency_groups are two tables with no enum relating them, and a generic version would need dynamic SQL inside a security predicate.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.election_project_id (p_election_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT project_id FROM public.elections WHERE id = p_election_id;
$$;

--------------------------------------------------------------------------------
-- constituency_group_project_id: resolve a constituency-group uuid to its project
--
-- The same hop for the two `constituency_group_constituencies` write policies, for the reason given on election_project_id above. Returns NULL when the group does not exist, which user_can denies.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.constituency_group_project_id (p_constituency_group_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT project_id FROM public.constituency_groups WHERE id = p_constituency_group_id;
$$;

--------------------------------------------------------------------------------
-- is_child_nominee: is the child entity nominated under a nomination of the parent entity?
--
-- One hop only: a grandchild (a candidate nominated under a faction nomination whose own parent is the organization's nomination) is false when asked against the organization, and 12-user-can.test.sql asserts that.
--
-- Both sides take a type: nominations carries four nullable entity FKs with a CHECK requiring exactly one, and its generated entity_type column names the one that is set (104-nominations.sql). Each side's type selects the column its id is compared with, so a nomination of another entity type that shares the uuid never matches. 33-entity-type-collision.test.sql asserts that.
--
-- Called by user_can's child-nominee branch.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_child_nominee (
  p_parent_type public.entity_type,
  p_parent_id uuid,
  p_child_type public.entity_type,
  p_child_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations child
    JOIN public.nominations parent ON parent.id = child.parent_nomination_id
    WHERE child.entity_type = p_child_type
      AND CASE p_child_type
            WHEN 'candidate' THEN child.candidate_id
            WHEN 'organization' THEN child.organization_id
            WHEN 'faction' THEN child.faction_id
            WHEN 'alliance' THEN child.alliance_id
          END = p_child_id
      AND parent.entity_type = p_parent_type
      AND CASE p_parent_type
            WHEN 'candidate' THEN parent.candidate_id
            WHEN 'organization' THEN parent.organization_id
            WHEN 'faction' THEN parent.faction_id
            WHEN 'alliance' THEN parent.alliance_id
          END = p_parent_id
  );
$$;

--------------------------------------------------------------------------------
-- preview_link_project: which project does the request's preview link open?
--
-- NULL for a request without a working link. It alone reads the transaction's setting `openvaa.preview_link_project`, which private.admit_preview_link (537-preview-links.sql) writes.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.preview_link_project () RETURNS uuid LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(current_setting('openvaa.preview_link_project', true), '')::uuid;
$$;

REVOKE
EXECUTE ON FUNCTION public.preview_link_project ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.preview_link_project () TO anon,
authenticated;

--------------------------------------------------------------------------------
-- preview_link_admits: does the request carry a working preview link of this project?
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.preview_link_admits (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(public.preview_link_project() = p_project_id, false);
$$;

--------------------------------------------------------------------------------
-- project_open_for_voters: is this project open to the anonymous reader?
--
-- The project-level term of public visibility, carried by every `TO anon` SELECT policy in 302-rls.sql. public.projects has RLS enabled and no anon policy, so an inline `EXISTS (SELECT 1 FROM public.projects ...)` in an anon policy returns no rows for any caller; SECURITY DEFINER is what lets the policy read the flag.
--
-- Denies while the project's lifecycle status is not `active`, whatever `open_for_voters` says: a suspended or archived project is closed to the anonymous reader, and a status change never writes the flag.
--
-- Denies once the time its plan gives the voter app has run out, unless an election is so near that nothing closes it (114-entitlements.sql).
--
-- Denies when the project does not exist: COALESCE over a primary-key probe returns false, never NULL.
--
-- A request that carries a valid preview link of the project (private.preview_link_admits) reads it as if `open_for_voters` were set. The status and the plan's time still close it. A rule meant for everybody, with or without a link, asks project_open_without_preview instead.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_open_for_voters (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT (p.open_for_voters OR private.preview_link_admits(p.id))
        AND p.status = 'active'
        AND NOT EXISTS (
          SELECT 1 FROM private.project_entitlements e
          WHERE e.project_id = p.id
            AND e.voters_close_at <= now()
            AND NOT private.voter_app_protected(p.id)
        )
      FROM public.projects p
      WHERE p.id = p_project_id
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- project_open_without_preview: is this project open to a reader without a preview link?
--
-- As project_open_for_voters, without the preview: that function's answer, and the project's own `open_for_voters`. What is counted or shown for the public alone asks this one.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_open_without_preview (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT public.project_open_for_voters(p_project_id) AND COALESCE((SELECT p.open_for_voters FROM public.projects p WHERE p.id = p_project_id), false);
$$;

GRANT
EXECUTE ON FUNCTION public.project_open_without_preview (uuid) TO anon,
authenticated;

-- The frontend adapter calls this function over PostgREST, as anon and as authenticated, to tell a closed project from an open project with no settings row, so the grant is declared here rather than inherited from default privileges. 30-closed-project.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.project_open_for_voters (uuid) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- project_default_locale: the project's default locale
--
-- Answers `public.projects.default_locale`, the one source of the project's default locale for the frontend: its i18n default, its data adapters' fallback locale and the locale a contestant's name is required in. public.projects has RLS enabled and no anon policy, so SECURITY DEFINER is what lets the voter app read this one column without reading the row.
--
-- Answers whether or not the project is open to voters, because the Contestant App's pages of a closed project need the default too, and answers NULL for a project that does not exist.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.project_default_locale (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT p.default_locale FROM public.projects p WHERE p.id = p_project_id;
$$;

-- The frontend server reads the default over PostgREST with the anon client, and the browser may read it as authenticated, so the grant is declared here rather than inherited from default privileges. 62-project-default-locale.test.sql asserts both rights.
GRANT
EXECUTE ON FUNCTION public.project_default_locale (uuid) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- entity_has_confirmed_nomination: is this entity publicly nominated in this project?
--
-- The entity-level term of public visibility, called by the entity tables' anon SELECT policies. It asks whether an entity has a confirmed nomination at all, where is_child_nominee asks whether it is nominated under a named parent, so the two do not share a body. No policy holds a nominations sub-select of its own.
--
-- SECURITY DEFINER also breaks a policy cycle: an entity policy with an inline nominations sub-select, beside a nominations policy with an inline entity sub-select, raises `infinite recursion detected in policy`. The owner-rights read relies on relforcerowsecurity being false on the projects, nominations and four entity tables, which 16-anon-visibility.test.sql asserts.
--
-- The project argument is required because public.nominations carries its own project_id and no constraint forces it to agree with the entity's; 07-rpc-security.test.sql section 9 creates such a row. Without it, an entity in an open project would be published by a nomination in a closed one.
--
-- A test nomination counts only for a request that carries a preview link of the project: every nomination of a test contestant is a test one, so a test contestant is public nowhere.
--
-- p_entity_type is an argument rather than four near-identical predicates, and it is matched against the generated entity_type column as well as the four FK columns. `confirmed` is NOT NULL, so it is read bare.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.entity_has_confirmed_nomination (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_project_id uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.project_id = p_project_id
      AND n.entity_type = p_entity_type
      AND (
        n.candidate_id = p_entity_id
        OR n.organization_id = p_entity_id
        OR n.faction_id = p_entity_id
        OR n.alliance_id = p_entity_id
      )
      AND n.confirmed
      AND (NOT n.is_test OR private.preview_link_admits(n.project_id))
  );
$$;

--------------------------------------------------------------------------------
-- nomination_entities_confirmed: is every entity this nomination links anon-readable?
--
-- The transitive conjunct of anon_select_nominations, called by nothing else. A nomination links exactly one entity (the CHECK on public.nominations), so the hop is one level deep. What the nomination stands under is not asked, because a confirmed nomination stands only under confirmed ones of confirmed entities (rule 3 of enforce_nomination_confirmation).
--
-- Anon-readable means the entity policy's own predicate, so both policies give one answer. Each arm restates its table's anon SELECT policy, and the biconditional assertion in 16-anon-visibility.test.sql (no nomination visible to anon whose linked entity is not) fails when the two disagree.
--
-- Each arm calls project_open_for_voters and entity_has_confirmed_nomination directly rather than through a composing helper, because a SECURITY DEFINER function is never inlined and every added layer is another per-row call. The same assembly repeats in the eight entity SELECT policies, and 25-matrix-conformance.test.sql holds those eight identical.
--
-- The nomination itself, when it is confirmed and in its entity's project, is a confirmed nomination of the entity, so entity_has_confirmed_nomination is called for the others alone. That halves the time of an anonymous read of a list.
--
-- It does not require the linked entity to belong to the nomination's own project. No constraint declares that, and 07-rpc-security.test.sql section 9 uses a project-A nomination naming project B's candidate as a negative control.
--
-- Denies when the nomination does not exist, when it is a test one, and when no FK is set at all.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_entities_confirmed (p_nomination_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT CASE
        WHEN n.candidate_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.candidates e
          WHERE e.id = n.candidate_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('candidate'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.organization_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.organizations e
          WHERE e.id = n.organization_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('organization'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.faction_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.factions e
          WHERE e.id = n.faction_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('faction'::public.entity_type, e.id, e.project_id))
        )
        WHEN n.alliance_id IS NOT NULL THEN EXISTS (
          SELECT 1
          FROM public.alliances e
          WHERE e.id = n.alliance_id
            AND e.confirmed
            AND public.project_open_for_voters (e.project_id)
            AND ((n.confirmed AND n.project_id = e.project_id) OR private.entity_has_confirmed_nomination ('alliance'::public.entity_type, e.id, e.project_id))
        )
        ELSE false
      END
      FROM public.nominations n
      WHERE n.id = p_nomination_id
        AND (NOT n.is_test OR private.preview_link_admits(n.project_id))
    ),
    false
  );
$$;

--------------------------------------------------------------------------------
-- question_category_is_draft: is this question category a draft?
--
-- The category term of the draft rule, asked by private.question_hidden_as_draft: a published question of a draft category is hidden like the category. SECURITY DEFINER so the answer does not depend on the caller's own row-level security on question_categories, which hides a draft category from the very callers the question policies must answer for.
--
-- Denies by default: an id no category holds answers true.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_category_is_draft (p_category_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT c.draft
      FROM public.question_categories c
      WHERE c.id = p_category_id
    ),
    true
  );
$$;

--------------------------------------------------------------------------------
-- question_hidden_as_draft: is a question hidden as a draft?
--
-- The draft rule, stated once: a question is hidden when it is a draft or its category is (private.question_category_is_draft). The two question SELECT policies, get_questions, private.question_is_draft and storage_path_is_public ask it with the question's own `draft` and `category_id`.
--
-- Reads no table itself, so it is not SECURITY DEFINER.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_hidden_as_draft (p_draft boolean, p_category_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT p_draft OR private.question_category_is_draft (p_category_id);
$$;

GRANT
EXECUTE ON FUNCTION private.question_hidden_as_draft (boolean, uuid) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- question_is_draft: is this question of this project a draft, or in a draft category?
--
-- Called by validate_answers_jsonb before its own lookup, which runs under the writer's row-level security and finds no draft question for a writer who may not edit questions, so every writer meets the same refusal. SECURITY DEFINER for the same reason.
--
-- Answers false when the project holds no question with that id, so the trigger's own "not found" refusal stays the answer for an unknown id.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.question_is_draft (p_question_id uuid, p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.questions q
    WHERE q.id = p_question_id
      AND q.project_id = p_project_id
      AND private.question_hidden_as_draft (q.draft, q.category_id)
  );
$$;

--------------------------------------------------------------------------------
-- grant_reaches_project: does one grant reach a project?
--
-- The reach rule, stated once for the questions that ask whether a grant counts in a project: user_can below, for a project-scope question asked of an account or a project grant; private.email_holds_grant_in_project in 506-invitation-rpcs.sql, which decides whether a mail may go to an address; and get_user_project_grants, which the frontend's app-entry gates read.
--
-- True for a project-scope grant on p_project_id, an entity-scope grant on one of its entities, any global-scope grant, and an account-scope grant on the account p_project_id belongs to, whatever the grant's role. An account grant on another account and a grant on another project or on one of its entities answer false.
--
-- It runs as its caller. Every caller is a definer function, so no API role holds EXECUTE: the grant on the `private` schema below reaches it, and the REVOKE after that grant takes it away again.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.grant_reaches_project (
  p_scope public.grant_scope_type,
  p_target_type public.entity_type,
  p_target_id uuid,
  p_project_id uuid
) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT
    (p_scope = 'project' AND p_target_id = p_project_id)
    OR (p_scope = 'entity' AND private.entity_project_id(p_target_type, p_target_id) = p_project_id)
    OR p_scope = 'global'
    OR (
      p_scope = 'account'
      AND EXISTS (
        SELECT 1
        FROM public.projects p
        WHERE p.id = p_project_id
          AND p.account_id = p_target_id
      )
    );
$$;

--------------------------------------------------------------------------------
-- holds_global_grant: does the caller hold a grant on the whole deployment?
--
-- Such a user always owes a second factor (private.deployment_requires_second_factor) and may not connect a program (531-connected-program-rpcs.sql), because the user's rights reach every project of every account. SECURITY DEFINER because public.grants is closed to every API role. Only definer functions call it, as their owner, so no API role holds EXECUTE: the REVOKE after the grant on the `private` schema below takes it away.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.holds_global_grant () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid()) AND g.scope = 'global'
  );
$$;

--------------------------------------------------------------------------------
-- session_gave_second_factor: is the caller's token at assurance level `aal2`?
--
-- A token without the `aal` claim counts as one factor. Stated once for private.second_factor_owed below and public.allow_program (531-connected-program-rpcs.sql), which records it. It reads the caller's own token alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.session_gave_second_factor () RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE((SELECT auth.jwt()) ->> 'aal', 'aal1') = 'aal2';
$$;

--------------------------------------------------------------------------------
-- deployment_requires_second_factor: does the deployment require a second factor of the caller?
--
-- True for a holder of a global grant, and for anyone when the deployment's `admin_second_factor` is `all`, whether or not the account has a factor. Such a caller cannot do without a factor: one who removes theirs is asked to enrol again at once.
--
-- SECURITY DEFINER because it reads private.deployment_settings, which no API role reads. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.deployment_requires_second_factor () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.holds_global_grant()
    OR COALESCE((SELECT d.admin_second_factor FROM private.deployment_settings d) = 'all', false);
$$;

--------------------------------------------------------------------------------
-- user_has_second_factor: does an account have a verified second factor?
--
-- SECURITY DEFINER because it reads auth.mfa_factors, which no API role reads. It takes any account's id, so no API role may execute it: only definer functions call it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.user_has_second_factor (p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = p_user_id AND f.status = 'verified');
$$;

--------------------------------------------------------------------------------
-- second_factor_required: must the caller give a second factor to act as an administrator?
--
-- True for an account with a verified factor and for a caller of whom the deployment requires one (private.deployment_requires_second_factor), whether or not the session gave it.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.second_factor_required () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.user_has_second_factor((SELECT auth.uid()))
    OR private.deployment_requires_second_factor();
$$;

--------------------------------------------------------------------------------
-- caller_gave_second_factor: did the caller give a second factor?
--
-- For a session, whether its token is at assurance level `aal2` (private.session_gave_second_factor). A connected program's token is always at `aal1`. In its place counts the session in which the user allowed the program (private.program_access.allowed_with_second_factor), so a program allowed with one factor stops working once its user owes a second, until they allow it again.
--
-- SECURITY DEFINER because it reads private.program_access, which no API role reads. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_gave_second_factor () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN private.current_program() IS NULL THEN private.session_gave_second_factor()
    ELSE EXISTS (
      SELECT 1 FROM private.program_access a
      WHERE a.user_id = (SELECT auth.uid()) AND a.client_id = private.current_program() AND a.allowed_with_second_factor
    )
  END;
$$;

--------------------------------------------------------------------------------
-- second_factor_owed: does the caller's session lack a second factor it must give?
--
-- True for a signed-in caller who gave no second factor (private.caller_gave_second_factor) and who must give one (private.second_factor_required).
--
-- While it is true, user_can and user_has_account_grant count none of the caller's global, account and project grants. An entity grant, a contestant's, is bound by its project's own rule instead (private.contestant_second_factor_owed). get_caller_second_factor below answers both to the apps, whose gates ask for the factor.
--
-- SECURITY DEFINER because private.caller_gave_second_factor and private.second_factor_required are. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT private.caller_gave_second_factor()
    AND private.second_factor_required();
$$;

--------------------------------------------------------------------------------
-- contestant_second_factor: what does a project ask of its contestants at sign-in?
--
-- Answers `off`, `optional` or `required`: the stricter of the project's app setting `access.contestantSecondFactor` and the deployment's `contestant_second_factor`. A project with no such setting, or with a value that is none of the three words, is held to the deployment's value, and so is a NULL project.
--
-- SECURITY DEFINER because it reads private.deployment_settings, which no API role reads, and public.app_settings, which has row-level security enabled. It answers one word that the Contestant App shows every visitor, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_second_factor (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (ARRAY['off', 'optional', 'required'])[
    GREATEST(
      array_position(ARRAY['off', 'optional', 'required'], (SELECT d.contestant_second_factor FROM private.deployment_settings d)),
      array_position(
        ARRAY['off', 'optional', 'required'],
        (SELECT s.settings #>> '{access,contestantSecondFactor}' FROM public.app_settings s WHERE s.project_id = p_project_id)
      ),
      1
    )
  ];
$$;

--------------------------------------------------------------------------------
-- contestant_second_factor_owed: does the caller's session lack a second factor this project asks of its contestants?
--
-- False for a caller who gave one (private.caller_gave_second_factor) and for no caller. Otherwise true under `required`, true under `optional` for an account with a verified factor, and false under `off` (private.contestant_second_factor).
--
-- While it is true, user_can counts none of the caller's entity grants in the project and private.caller_entity_ids names none of the caller's entities there. The deployment's rule for administrators (private.second_factor_owed) is apart from it and binds the other grants.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. It answers about the caller alone, so it keeps the EXECUTE the blanket `private` grant below gives the API roles.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_second_factor_owed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL OR private.caller_gave_second_factor() THEN false
    ELSE
      CASE private.contestant_second_factor(p_project_id)
        WHEN 'required' THEN true
        WHEN 'optional' THEN private.user_has_second_factor((SELECT auth.uid()))
        ELSE false
      END
  END;
$$;

--------------------------------------------------------------------------------
-- get_caller_second_factor: what the apps ask the caller's second factor by
--
-- Returns one jsonb object. Three keys are always there: `enrolled`, whether the caller's account has a verified factor; `owed`, as private.second_factor_owed answers it; and `required`, as private.deployment_requires_second_factor answers it, so that the Admin App does not offer to turn the factor off where the deployment would ask for a new one at once. With a project, a fourth, `contestant_owed`, is private.contestant_second_factor_owed's answer for it, for the Contestant App's gate.
--
-- SECURITY DEFINER because private.user_has_second_factor is executable by its owner alone. `authenticated` alone holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_caller_second_factor (p_project_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', private.user_has_second_factor((SELECT auth.uid())),
    'owed', private.second_factor_owed(),
    'required', private.deployment_requires_second_factor()
  ) || CASE
    WHEN p_project_id IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'contestant_owed', private.contestant_second_factor_owed(p_project_id)
    )
  END;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_caller_second_factor (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_caller_second_factor (uuid) TO authenticated;

--------------------------------------------------------------------------------
-- user_can: may the caller do this verb to this object?
--
-- The predicate the RLS policies delegate their authority decision to. It checks one grant at a time, and a grant says yes only when both halves say yes:
--
-- 1. VERB: p_permission is a member of grant_role_permissions(...) for the grant's scope, role and target type.
-- 2. REACH: the grant's target contains, or equals, the asked object. For an entity grant that is equality of both type and id, which is what an `own` cell of the matrix means.
--
-- At entity scope the object is the pair p_target_type, p_target_id, and a NULL type denies. The four entity tables have independent primary keys, so one uuid can name a candidate in one project and an organization in another; every entity-scope hop below therefore resolves the id together with its type. At every other scope p_target_type is ignored, and its NULL default lets project- and account-scope callers pass three arguments. 33-entity-type-collision.test.sql asserts a shared id across two tables and two projects.
--
-- Two rules stand before the halves. A global, account or project grant does not count in a session that owes the second factor asked of administrators (private.second_factor_owed), and an entity grant does not count in a session that owes the one its project asks of contestants (private.contestant_second_factor_owed).
--
-- Grants union: the first grant satisfying both halves answers true, no grant can subtract, and the order of the rows does not matter.
--
-- It answers "may this role do this verb to this object", not "is the object in a state that admits the verb". The nominations lock, open_for_voters, the lifecycle status and the confirmation flags are conjuncts of the policies that call it, not members of the matrix.
--
-- It reads the caller's rows of public.grants, keyed on (SELECT auth.uid()), in every branch, and never the token's `grants` claim. So a grant counts from the moment it is written, and a deleted grant is denied at once: the next statement of a session whose token still carries it is refused, for a read and for a write alike. custom_access_token_hook still writes the claim, for the frontend's app-entry gates. A session with no caller id, such as anon, reads no row and is denied. The table's enum columns and its two CHECK constraints hold every row to the declared vocabularies and shapes, so no row needs to be skipped.
--
-- A connected program's token is asked one thing more, before any grant: the project of the object must be one the user chose for the program (private.within_program_reach). At account and global scope such a token is always denied.
--
-- SECURITY DEFINER because public.grants is revoked from every API role, and because the reach hops read public.projects and the entity tables, which the caller's own row-level security would filter. search_path is empty because a mutable search_path on a SECURITY DEFINER function is a privilege-escalation primitive.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_can (
  p_scope public.grant_scope_type,
  p_target_id uuid,
  p_permission public.grant_permission,
  p_target_type public.entity_type DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  g record;
  g_permissions public.grant_permission[];
  v_project_id uuid;
  v_account_id uuid;
  v_second_factor_owed boolean := private.second_factor_owed();
BEGIN
  IF p_scope IS NULL OR p_permission IS NULL THEN RETURN false; END IF;

  -- A NULL target is meaningful only at global scope, where there is no object to name. At every other scope it is a degenerate input and denies.
  IF p_target_id IS NULL AND p_scope <> 'global' THEN RETURN false; END IF;

  -- An entity is named by its type and id together, so an entity-scope question without a type denies.
  IF p_scope = 'entity' AND p_target_type IS NULL THEN RETURN false; END IF;

  IF private.current_program() IS NOT NULL THEN
    IF p_scope NOT IN ('project', 'entity') THEN RETURN false; END IF;
    IF p_scope = 'project' THEN
      v_project_id := p_target_id;
    ELSE
      v_project_id := private.entity_project_id(p_target_type, p_target_id);
    END IF;
    IF NOT private.within_program_reach(v_project_id) THEN RETURN false; END IF;
  END IF;

  -- The caller's own rows. A NULL caller id matches no row, so the loop does not run and the answer is false.
  FOR g IN
    SELECT gr.scope, gr.role, gr.target_type, gr.target_id
    FROM public.grants gr
    WHERE gr.user_id = (SELECT auth.uid())
  LOOP
    -- An administrative grant does not count in a session that owes a second factor.
    CONTINUE WHEN v_second_factor_owed AND g.scope <> 'entity';

    -- Half 1: the verb. This is the only place user_can consults the matrix.
    g_permissions := public.grant_role_permissions(g.scope, g.role, g.target_type);
    CONTINUE WHEN g_permissions IS NULL OR NOT (p_permission = ANY (g_permissions));

    -- An entity grant does not count in a session that owes the second factor its project asks of contestants.
    CONTINUE WHEN g.scope = 'entity'
      AND private.contestant_second_factor_owed(private.entity_project_id(g.target_type, g.target_id));

    -- Half 2: reach. Downward-or-equal from the grant's own target, plus the two named branches below. Every hop denies when it finds no row; no branch treats a NULL comparison result as a match.
    IF g.scope = 'global' THEN
      -- Reaches everything that exists. The existence check is deliberate: an entity that resolves to no project is not an object any grant reaches, and a global grant must not be the one branch that says otherwise because its lookup was skipped.
      CONTINUE WHEN p_scope = 'entity' AND private.entity_project_id(p_target_type, p_target_id) IS NULL;
      RETURN true;
    END IF;

    -- A project-scope question asked of an account or a project grant: the reach rule private.grant_reaches_project states once.
    IF p_scope = 'project' AND g.scope IN ('account', 'project')
       AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_target_id) THEN
      RETURN true;
    END IF;

    IF g.scope = 'account' THEN
      IF p_scope = 'account' AND p_target_id = g.target_id THEN RETURN true; END IF;
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL THEN
          SELECT account_id INTO v_account_id FROM public.projects WHERE id = v_project_id;
          IF v_account_id IS NOT NULL AND v_account_id = g.target_id THEN RETURN true; END IF;
        END IF;
      END IF;
      CONTINUE;
    END IF;

    IF g.scope = 'project' THEN
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL AND v_project_id = g.target_id THEN RETURN true; END IF;
      END IF;
      CONTINUE;
    END IF;

    -- g.scope = 'entity'. Reach is equality with the granted entity, type and id both, which is what an `own` matrix cell means, plus the named branches below.
    IF p_scope = 'entity' AND g.target_type = p_target_type AND p_target_id = g.target_id THEN RETURN true; END IF;

    -- NAMED BRANCH 1, the project-read branch: an entity grantee may read the structure of its entity's project. The permission is a literal so the hop cannot widen to another verb; a general upward-reach rule would also answer yes to entity.edit_answers at account scope.
    IF p_scope = 'project' AND p_permission = 'project.read_structure' THEN
      v_project_id := private.entity_project_id(g.target_type, g.target_id);
      IF v_project_id IS NOT NULL AND v_project_id = p_target_id THEN RETURN true; END IF;
    END IF;

    -- NAMED BRANCH 2, the child-nominee branch: an entity grantee may read the nominations of an entity nominated under one of its own entity's nominations, but not that entity's answers. Like branch 1, the permission is a literal so the hop cannot widen to another verb.
    IF p_scope = 'entity' AND p_permission = 'nomination.read'
       AND private.is_child_nominee(g.target_type, g.target_id, p_target_type, p_target_id) THEN
      RETURN true;
    END IF;

    CONTINUE;
  END LOOP;

  RETURN false;
END;
$$;

--------------------------------------------------------------------------------
-- user_has_account_grant: does the caller hold ANY role on this account or on one of its projects?
--
-- Not a user_can call, because it asks whether a grant exists rather than whether a role holds a permission. It is the `accounts` read rule, so an account's read and its write (`account.edit_settings`) name different things.
--
-- The project disjunct lets a project admin read the row of the account its project belongs to. The disclosure is bounded: an `accounts` row is `id, name, created_at, updated_at`, so what widens is the account's name, to someone who already administers one of its projects. 04-admin-crud.test.sql asserts that such a caller sees exactly its own account.
--
-- SECURITY DEFINER because public.grants is revoked from every API role, and because the project disjunct reads public.projects, which has row-level security enabled; an inline read would also ask whether the caller can see the project. search_path is pinned as on every definer function here.
--
-- It reads the caller's rows of public.grants, keyed on (SELECT auth.uid()), as user_can does, and never the token's `grants` claim, which custom_access_token_hook still writes for the frontend's app-entry gates. So a deleted grant is denied at once, and a session with no caller id reads no row and is denied.
--
-- A connected program's token is always denied: its reach is projects, never an account.
--
-- The global admin is a disjunct here rather than a separate policy term, so the `accounts` SELECT stays a single call.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.user_has_account_grant (p_account_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.grants g
    WHERE g.user_id = (SELECT auth.uid())
      AND NOT private.second_factor_owed()
      AND private.current_program() IS NULL
      AND (
        (g.scope = 'global' AND g.role = 'admin')
        OR (g.scope = 'account' AND g.target_id = p_account_id)
        OR (g.scope = 'project' AND EXISTS (
              SELECT 1
              FROM public.projects p
              WHERE p.id = g.target_id
                AND p.account_id = p_account_id))
      )
  );
$$;

--------------------------------------------------------------------------------
-- project_contestant_editing: how far may an entity's own editor edit the entity in this project?
--
-- The app setting `access.contestantEditing`, stored in the project's row of public.app_settings. It is a stored setting rather than a member of the permission matrix, so it is a conjunct of the policies it binds and this function is the hop they call. It answers one of three words:
--   'open'              - an entity's own editor edits everything of the entity.
--   'nominationsLocked' - it can no longer add, change or delete the entity's nominations: the four entity-scope nomination policies and `set_entity_nominations` ask for 'open', and `set_entity_nominations` refuses an entity's editor with SQLSTATE OV006, a code no other refusal raises.
--   'locked'            - it writes nothing of the entity: the entity self-update policies of the four entity tables ask for anything but 'locked', the nomination policies for 'open', `upsert_answers` and `set_entity_nominations` refuse an entity's editor with SQLSTATE OV002, a code no other refusal raises, `storage_path_can` (400-storage.sql) refuses an entity-scope write, reading the same key through private.contestant_editing_in, and private.registration_mode_allowed_in allows no registration.
-- The project-scope policies do not read it, so a project editor and a project admin still write whatever it says.
--
-- It answers at two levels. The outer one answers 'locked' when the project row is not found or the project's lifecycle status is not `active` or the time its plan gives the Contestant App has run out, so a missing, suspended or archived project never opens anything, whatever its setting; project_open_for_voters denies with false because its sense is the other way round. The inner one answers 'open' when the project has no settings row, when the row does not hold the key and when the key holds anything but one of the three words as a JSON string (private.contestant_editing_in, 106-app-settings.sql), which is the shipped default of the setting: a boolean, a number, a JSON null and an `access` member that is not an object all read as 'open'.
--
-- SECURITY DEFINER because public.projects and public.app_settings both have row-level security enabled, and an inline read would also ask whether the caller can see the project and its settings row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_contestant_editing (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT private.contestant_editing_in(s.settings)
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        'open'
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ),
    'locked'
  );
$$;

--------------------------------------------------------------------------------
-- effective_contestant_editing: which contestant editing does the database apply in this project?
--
-- Answers private.project_contestant_editing, which PostgREST does not expose. The stored `access.contestantEditing` alone does not say it: a project whose lifecycle status is not `active`, or whose plan's time for the Contestant App has run out, is locked whatever it stores. The Contestant App reads this answer to show its forms read-only and to offer no registration where the database would refuse the write.
--
-- A project that does not exist reads as 'locked', like a suspended one. SECURITY DEFINER as every definer reader of the setting here is, so the answer does not depend on what the caller may read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.effective_contestant_editing (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT private.project_contestant_editing(p_project_id);
$$;

-- The frontend adapter calls this function over PostgREST with every settings read, as anon and as authenticated, so the grant is declared here rather than inherited from default privileges. 07-rpc-security.test.sql pins both rights.
GRANT
EXECUTE ON FUNCTION public.effective_contestant_editing (uuid) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- contestant_data_date_reached: is the date these settings state for deleting contestant data today or earlier?
--
-- The date is the app setting `privacy.deleteContestantDataOn`, a `YYYY-MM-DD` string. A missing key and a value that is not such a date answer false. Stated once for private.project_contestant_app_closed below, which closes the Contestant App from that day, and private.delete_contestant_data_due (534-retention.sql), which deletes from that day.
--
-- It reads no table. Only definer functions call it, as their owner, so no API role holds EXECUTE: the REVOKE after the grant on the `private` schema below takes it away.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.contestant_data_date_reached (p_settings jsonb) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    p_settings #>> '{privacy,deleteContestantDataOn}' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      AND p_settings #>> '{privacy,deleteContestantDataOn}' <= to_char(current_date, 'YYYY-MM-DD'),
    false
  );
$$;

--------------------------------------------------------------------------------
-- project_contestant_app_closed: is this project's Contestant App switched off?
--
-- The switch is the app setting `access.contestantApp`, stored in the project's row of public.app_settings. While it is off, no entity invitation is honoured and no identity-provider registration is made: private.invitation_mode_allowed (506-invitation-rpcs.sql) refuses every entity-scope invitation, and public.identity_provider_entity_types below answers no entity type, so an identity provider registers no one.
--
-- A project whose contestant data is due for deletion (private.contestant_data_date_reached) reads as closed whatever the switch says: the nightly clean-up would delete a contestant who registered after that day.
--
-- It reads as project_contestant_editing does, for a key of its own. A missing project, a project whose lifecycle status is not `active` and one whose plan's time for the Contestant App has run out read as closed, so none ever opens anything; a project with no settings row, or a row that holds neither the key nor a date that is reached, reads as open, which is the shipped default of the setting. Of the switch's values only the JSON boolean false closes: the value is compared as jsonb, so the string "false", a number and a JSON null are open.
--
-- SECURITY DEFINER because public.projects and public.app_settings both have row-level security enabled. Only definer functions call it, as their owner, so no API role holds EXECUTE: the grant on the `private` schema below reaches it, and the REVOKE after that grant takes it away again.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.project_contestant_app_closed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT COALESCE(
        (SELECT s.settings #> '{access,contestantApp}' = 'false'::jsonb
                OR private.contestant_data_date_reached(s.settings)
           FROM public.app_settings s
          WHERE s.project_id = p.id),
        false
      )
      FROM public.projects p
      WHERE p.id = p_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ),
    true
  );
$$;

--------------------------------------------------------------------------------
-- nomination_exists_in_contest: is this entity already nominated at this contest?
--
-- This is not the uniqueness constraint. `nominations_entity_parent_contest_key` includes `parent_nomination_id`, so an organization already nominated under an alliance does not collide with a candidate-created parent that has no parent of its own; this asks whether there is any nomination of the entity at this election, constituency and round. 23-nominations-write.test.sql's G3-race pair shows the two predicates differ.
--
-- The constraint still decides a race: two candidates of one party submitting at once both see no parent here, and the database rejects the second insert. This helper gives the fast path and the better error.
--
-- Takes the entity type as an argument and matches it against the generated entity_type column, and the entity id against the four foreign keys, so a nomination of another type that shares the uuid does not match. Returns false when no row is found, so a missing row never fabricates an occupant; the consuming policy inverts the answer.
--
-- A round that is not stored is round 1, on either side of the comparison, as the application reads it: the column is nullable, and `=` against a NULL round would answer "no occupant" for every such row.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_exists_in_contest (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_election_id uuid,
  p_constituency_id uuid,
  p_election_round integer
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.entity_type = p_entity_type
      AND (
        n.candidate_id = p_entity_id
        OR n.organization_id = p_entity_id
        OR n.faction_id = p_entity_id
        OR n.alliance_id = p_entity_id
      )
      AND n.election_id = p_election_id
      AND n.constituency_id = p_constituency_id
      AND COALESCE(n.election_round, 1) = COALESCE(p_election_round, 1)
  );
$$;

--------------------------------------------------------------------------------
-- nomination_id_in_contest: which nomination does this entity hold at this contest?
--
-- Answers the id of the entity's nomination at this election, constituency and round, by the match of `nomination_exists_in_contest`: the entity type against the generated entity_type column, the entity id against the four foreign keys, and a round that is not stored as round 1. A writer that points a child's nomination at its parent's asks it for the parent's id.
--
-- SECURITY DEFINER because the caller may be unable to read the row. A parent's nomination the caller has just created through `entity_insert_parent_nominations` nominates an entity the caller holds no `nomination.read` on, so neither `INSERT ... RETURNING` nor a `SELECT` of the caller's own gives its id.
--
-- Returns NULL when the entity holds no nomination at the contest.
--
-- An entity can hold several nominations at one contest, because the uniqueness key includes the parent: an organization may stand there on its own and under an alliance, or under two alliances. The answer is then the nomination with no parent first, then the oldest by created_at, then the lowest id. 23-nominations-write.test.sql pins each step of that order.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_id_in_contest (
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_election_id uuid,
  p_constituency_id uuid,
  p_election_round integer
) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT n.id
  FROM public.nominations n
  WHERE n.entity_type = p_entity_type
    AND (
      n.candidate_id = p_entity_id
      OR n.organization_id = p_entity_id
      OR n.faction_id = p_entity_id
      OR n.alliance_id = p_entity_id
    )
    AND n.election_id = p_election_id
    AND n.constituency_id = p_constituency_id
    AND COALESCE(n.election_round, 1) = COALESCE(p_election_round, 1)
  ORDER BY (n.parent_nomination_id IS NOT NULL), n.created_at, n.id
  LIMIT 1;
$$;

--------------------------------------------------------------------------------
-- caller_nominated_in_contest: does the caller hold a named permission on an entity of one of the named types that is nominated at this contest?
--
-- Asks whether there is a nomination at this contest whose entity is of one of p_caller_types and on which the caller holds p_permission. A round that is not stored is round 1, as in `nomination_exists_in_contest`. The permission's answer comes from `user_can`, so no cell of the matrix is written down a second time. The entity is named by the nomination's generated entity_type and its one set foreign key.
--
-- p_caller_types is what pairs a row with the caller that may create it. `entity_insert_parent_nominations` passes the types of entity that stand under the row being inserted, so holding the permission on an entity of another type nominated at the contest does not answer yes. A NULL or empty array answers false.
--
-- A row-level WITH CHECK sees only the row being inserted, so "the caller is inserting their own nomination in the same transaction" cannot be expressed here. The order of the three statements a child writes makes that moot: its own nomination with no parent, then the parent's nomination, then its own nomination pointed at the parent's. Where the election's nomination shape requires the child's nomination to have a parent, `validate_nomination_parent_required` judges the first row when the transaction ends, after the third statement has given it one.
--
-- Denies (returns false) when no row is found.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_nominated_in_contest (
  p_election_id uuid,
  p_constituency_id uuid,
  p_election_round integer,
  p_permission public.grant_permission,
  p_caller_types public.entity_type[]
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations n
    WHERE n.election_id = p_election_id
      AND n.constituency_id = p_constituency_id
      AND COALESCE(n.election_round, 1) = COALESCE(p_election_round, 1)
      AND n.entity_type = ANY (p_caller_types)
      AND public.user_can(
            'entity',
            COALESCE(n.candidate_id, n.organization_id, n.faction_id, n.alliance_id),
            p_permission,
            n.entity_type
          )
  );
$$;

--------------------------------------------------------------------------------
-- caller_unconfirmed_originated_count: how many unconfirmed organization and alliance nominations has this caller originated?
--
-- The subject of the cap: rows with `created_by = auth.uid()` that nominate an organization or an alliance and are still unconfirmed. Those are the two kinds of row `entity_insert_parent_nominations` admits. Whose entity a row nominates is not asked, so an unconfirmed nomination the caller inserted for an organization or an alliance it edits counts as a provisional parent for another's does. A confirmed row leaves the count, so the cap bounds the queue rather than a lifetime total.
--
-- `count(*)` returns 0, never NULL, when nothing matches; a NULL would make the policy's `< cap` comparison NULL and bar every caller.
--
-- A caller with no token has `auth.uid() IS NULL` and counts the rows whose originator is NULL, which is every seeded and owner-inserted row. That is harmless because both consumers run only for `authenticated` callers: the nomination insert policy is `TO authenticated`, and the cap check in `enforce_nomination_confirmation()` tests `current_user`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_unconfirmed_originated_count () RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT count(*)::integer
  FROM public.nominations n
  WHERE n.created_by IS NOT DISTINCT FROM (SELECT auth.uid())
    AND (n.organization_id IS NOT NULL OR n.alliance_id IS NOT NULL)
    AND NOT n.confirmed;
$$;

--------------------------------------------------------------------------------
-- caller_entity_ids: which entities of this type, in this project, does the caller edit?
--
-- Returns the target ids of the caller's own `(entity, <type>, <id>, editor)` rows in public.grants whose entity lies in p_project_id. get_user_entities calls it to list the caller's entities and get_entity_user_data to decide whether one entity is the caller's. It reads the table rather than the caller's token, so a grant written after the token was issued already counts.
--
-- It names none while the caller's session owes the second factor the project asks of contestants (private.contestant_second_factor_owed), as user_can then counts no entity grant there.
--
-- Only the `editor` role is read and `user_can` is not called: user_can answers yes for project, account and global admins, and an entity-scope `admin` grant confers nothing, so neither names an entity the caller is.
--
-- SECURITY DEFINER because public.grants is revoked from every API role. The entity's project is probed inline, one EXISTS per entity table, rather than through entity_project_id, because a SECURITY DEFINER function is never inlined and nesting one inside another pays that per-row cost twice.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_entity_ids (
  p_project_id uuid,
  p_entity_type public.entity_type
) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT g.target_id
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'entity'
    AND g.role = 'editor'
    AND g.target_type = p_entity_type
    AND private.within_program_reach(p_project_id)
    AND NOT private.contestant_second_factor_owed(p_project_id)
    AND CASE p_entity_type
      WHEN 'candidate' THEN EXISTS (SELECT 1 FROM public.candidates e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'organization' THEN EXISTS (SELECT 1 FROM public.organizations e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'faction' THEN EXISTS (SELECT 1 FROM public.factions e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'alliance' THEN EXISTS (SELECT 1 FROM public.alliances e WHERE e.id = g.target_id AND e.project_id = p_project_id)
    END;
$$;

-- Policies and SECURITY INVOKER functions evaluate as the querying role, so the API roles need EXECUTE on the private helpers; PostgREST cannot reach them because `private` is not an exposed schema. Stated explicitly rather than inherited from PostgreSQL's default PUBLIC grant, so the dependency is visible here. The statement reaches only the functions defined before it.
GRANT
EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO anon,
authenticated,
service_role;

-- The grant above also reaches `private.feedback_client_ip` (107-feedback.sql), and `private.client_address_bucket` and `private.dns_labels_valid` (109-deployment-settings.sql). No policy calls any of them: the first two are called only by the owner's functions, and the third is the CHECK of a table only the owner writes, so the API roles get no EXECUTE on them.
REVOKE
EXECUTE ON FUNCTION private.feedback_client_ip (json, boolean),
private.client_address_bucket (text),
private.dns_labels_valid (text[])
FROM
  anon,
  authenticated,
  service_role;

-- The grant above also reaches the five helpers defined before it that no policy calls: private.grant_reaches_project, which user_can asks, private.project_contestant_app_closed, which invitation_mode_allowed and identity_provider_entity_types ask, private.contestant_data_date_reached, which project_contestant_app_closed and delete_contestant_data_due ask, private.holds_global_grant, which deployment_requires_second_factor, allow_program and admit_program_request ask, and private.user_has_second_factor, which second_factor_required, contestant_second_factor_owed, get_caller_second_factor and admin_contestant_account ask. Their callers are definer functions, so no role but the owner may execute them.
REVOKE
EXECUTE ON FUNCTION private.grant_reaches_project (
  public.grant_scope_type,
  public.entity_type,
  uuid,
  uuid
),
private.project_contestant_app_closed (uuid),
private.contestant_data_date_reached (jsonb),
private.holds_global_grant (),
private.user_has_second_factor (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- The grant above also reaches `private.contestant_app_served_entity_types_valid` and `private.contestant_editing_in` (106-app-settings.sql). No policy calls either; only definer functions do, as their owner (`get_public_app_settings` and `registration_mode_allowed` the first, those two, `project_contestant_editing` and `storage_path_can` the second), so the API roles get no EXECUTE on them.
REVOKE
EXECUTE ON FUNCTION private.contestant_app_served_entity_types_valid (jsonb),
private.contestant_editing_in (jsonb)
FROM
  anon,
  authenticated,
  service_role;

-- The grant above also reaches the helpers of 114-entitlements.sql. Definer functions call them, as their owner. private.limits_valid is the CHECK of tables only the owner writes.
REVOKE
EXECUTE ON FUNCTION private.limits_valid (jsonb),
private.project_limit (uuid, text),
private.plan_features (uuid),
private.feature_allowed (uuid, text),
private.voter_app_protected (uuid),
private.elections_over (uuid),
private.contestant_time_over (uuid),
private.is_contestant_type_in (jsonb, text),
private.is_contestant_type (uuid, text),
private.contestants_held (uuid),
private.check_contestant_limit (uuid, text),
private.limit_used (uuid, text),
private.set_closing_times (uuid),
private.start_period (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- account_access_mail_settings (502-email-helpers.sql) asks it with the service role's rights.
GRANT
EXECUTE ON FUNCTION private.feature_allowed (uuid, text) TO service_role;

--------------------------------------------------------------------------------
-- user_password_set: does this account hold a password?
--
-- True when the user's `encrypted_password` in auth.users is neither null nor the empty string, false otherwise and for an id that names no user.
--
-- It reads true for accounts whose owner never chose a password: the auth service stores the hash of a generated password for an account created by a service-side `createUser`, for a new account created by a `magiclink` link, and when an `invite` token is verified. True therefore means that the account holds some password, not that its owner chose one; a caller that needs the second has to record it itself.
--
-- It takes the id of any account, so no API role may execute it: published to one, it would say whether somebody else's account has a password. Only private.caller_password_set below calls it, as its owner and for `auth.uid()`. It is defined after the grant on the `private` schema above, which therefore does not reach it, and the REVOKE takes away the EXECUTE PostgreSQL gives PUBLIC on every new function.
--
-- SECURITY DEFINER because no API role can read auth.users.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.user_password_set (p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (SELECT NULLIF(u.encrypted_password, '') IS NOT NULL FROM auth.users u WHERE u.id = p_user_id),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.user_password_set (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- caller_password_set: does the caller's own account hold a password?
--
-- Answers private.user_password_set for `auth.uid()`. It takes no argument, so it answers for nobody else: there is nothing a caller could pass to point it at another account. get_caller_account_state in 503-entity-rpcs.sql calls it for its `password_set` key.
--
-- It returns null for a caller that is not signed in: with no account to read there is no fact, and null is neither "set" nor "not set".
--
-- `authenticated` alone holds EXECUTE, stated here because the grant on the `private` schema above does not reach a function defined after it. get_caller_account_state runs with its caller's rights, so the role that may call it must be able to call this one.
--
-- SECURITY DEFINER because it reads auth.users, which no API role can.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_password_set () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NOT NULL THEN private.user_password_set((SELECT auth.uid()))
  END;
$$;

REVOKE
EXECUTE ON FUNCTION private.caller_password_set ()
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.caller_password_set () TO authenticated;

--------------------------------------------------------------------------------
-- account_ids_with_email: the accounts whose address is this address
--
-- The ids of the rows of auth.users whose address, lower-cased, equals p_email trimmed and lower-cased, under the nil instance id: the form the auth service itself looks addresses up in, so its index on `(instance_id, lower(email))` serves the lookup. No row for a null address; a caller that must not match a blank one passes it as null. Stated once for every lookup of an account by its address: private.caller_pending_email_taken, private.email_holds_grant_in_project, identity_account_find, admin_link_request, admin_address_change_check and admin_recovery_link_request.
--
-- SECURITY DEFINER because it reads auth.users. It is called only by definer functions, as their owner, so no role holds EXECUTE. ROWS 1 tells the planner that an address names one account, so a caller's `IN` over it probes by primary key rather than scanning.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_ids_with_email (p_email text) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER ROWS 1
SET
  search_path = '' AS $$
  SELECT u.id
  FROM auth.users u
  WHERE u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
    AND lower(u.email) = lower(btrim(p_email));
$$;

REVOKE
EXECUTE ON FUNCTION private.account_ids_with_email (text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- caller_pending_email_taken: is the address the caller's account is changing to already another account's?
--
-- True when the caller's row of auth.users, the row `auth.uid()` names, holds a non-empty pending address (`email_change`) and another account holds it (private.account_ids_with_email). False otherwise, for a caller with no pending address, and where no caller is signed in. get_caller_account_state in 503-entity-rpcs.sql calls it for its `pending_email_taken` key.
--
-- It answers for the caller alone. It takes no argument and reads one pending address, the caller's own, so each answer is about the one address the caller's account is changing to and never about an address the caller merely names: to ask about another address, a caller has to make it its own pending address first, which the application does only through the address-confirmation request that public.email_confirmation_request limits per account.
--
-- `authenticated` alone holds EXECUTE, stated here because the grant on the `private` schema above does not reach a function defined after it. get_caller_account_state runs with its caller's rights, so the role that may call it must be able to call this one.
--
-- SECURITY DEFINER because it reads auth.users, which no API role can.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.caller_pending_email_taken () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT EXISTS (
        SELECT 1
        FROM auth.users other
        WHERE other.id <> me.id
          AND other.id IN (SELECT private.account_ids_with_email(me.email_change))
      )
      FROM auth.users me
      WHERE me.id = (SELECT auth.uid())
        AND NULLIF(btrim(me.email_change), '') IS NOT NULL
    ),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.caller_pending_email_taken ()
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.caller_pending_email_taken () TO authenticated;

--------------------------------------------------------------------------------
-- nomination_ready: may a nomination under this one be confirmed?
--
-- Whether the nomination and its entity are both confirmed. NULL for a nomination that does not exist and for NULL, which is a nomination under no other.
--
-- It locks both rows FOR SHARE, so that neither loses its confirmation between the answer and the end of the transaction that confirms a nomination under it.
--
-- SECURITY DEFINER because row-level security hides other entities' nominations from the caller. enforce_nomination_confirmation runs with its caller's rights, so `authenticated` and `service_role` hold EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nomination_ready (p_nomination_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_nomination public.nominations;
  v_entity_confirmed boolean;
BEGIN
  SELECT n.* INTO v_nomination FROM public.nominations n WHERE n.id = p_nomination_id FOR SHARE;
  IF v_nomination.id IS NULL THEN
    RETURN NULL;
  END IF;
  CASE v_nomination.entity_type
    WHEN 'organization' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.organizations e WHERE e.id = v_nomination.organization_id FOR SHARE;
    WHEN 'faction' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.factions e WHERE e.id = v_nomination.faction_id FOR SHARE;
    WHEN 'alliance' THEN
      SELECT e.confirmed INTO v_entity_confirmed FROM public.alliances e WHERE e.id = v_nomination.alliance_id FOR SHARE;
    ELSE
      -- No nomination is listed under a candidate's: validate_nomination refuses it.
      RETURN NULL;
  END CASE;
  RETURN v_nomination.confirmed AND v_entity_confirmed;
END;
$$;

--------------------------------------------------------------------------------
-- nominations_confirmed_under: how many nominations lose their confirmation when this one does?
--
-- The confirmed nominations listed under it, at any depth: a party's factions and all their candidates. 0 for NULL and for a nomination that does not exist.
--
-- SECURITY DEFINER because row-level security hides other entities' nominations from the caller. It tells their number alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nominations_confirmed_under (p_nomination_id uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH RECURSIVE below AS (
    SELECT c.id FROM public.nominations c WHERE c.parent_nomination_id = p_nomination_id AND c.confirmed
    UNION ALL
    SELECT c.id FROM public.nominations c JOIN below b ON c.parent_nomination_id = b.id WHERE c.confirmed
  )
  SELECT count(*)::integer FROM below;
$$;

REVOKE
EXECUTE ON FUNCTION private.nomination_ready (uuid),
private.nominations_confirmed_under (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nomination_ready (uuid),
private.nominations_confirmed_under (uuid) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- nominations_listed_under: is another nomination listed under one of these?
--
-- True when a nomination whose `parent_nomination_id` is one of p_ids exists and is not itself one of p_ids; false otherwise, and for a NULL or empty array. set_entity_nominations asks it before it deletes the given rows, so a delete the foreign key on `parent_nomination_id` would refuse is refused first, with a code of its own.
--
-- The nominations listed under a row are mostly other entities' rows, which the caller may not read, so the question cannot be asked as the caller. It says only whether such a row exists, never which, and only of the rows the caller is about to delete; the foreign key's own refusal would say as much.
--
-- `authenticated` alone holds EXECUTE: set_entity_nominations runs with its caller's rights, and the grant on the `private` schema above does not reach a function defined after it.
--
-- SECURITY DEFINER because row-level security hides other entities' nominations from the caller.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.nominations_listed_under (p_ids uuid[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.nominations c
    WHERE c.parent_nomination_id = ANY (p_ids)
      AND c.id <> ALL (p_ids)
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.nominations_listed_under (uuid[])
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.nominations_listed_under (uuid[]) TO authenticated;

--------------------------------------------------------------------------------
-- registration_mode_allowed_in: may entities of this type register with this mode, under these stored settings?
--
-- The registration-mode rule, as a function of the stored settings alone. It reads `access.contestantEditing` and `contestantApp.servedEntityTypes` of p_settings and no table:
-- - `access.contestantEditing` must not be the JSON string `locked`: while an entity's own editor may change nothing of it, nobody may register as one, by any mode;
-- - the entity type must be `candidate` or `organization` and the mode one of `identity_provider`, `email` and `code`;
-- - the stored `contestantApp.servedEntityTypes` must be one private.contestant_app_served_entity_types_valid (106-app-settings.sql) accepts, so a value the screens refuse allows no registration for any type;
-- - the type must be a key of it, and the key's `registrationModes` must hold the mode.
-- Everything else is false: settings that are null or store nothing, which serve the shipped default of candidates with no mode, a type that is not a key, and a null argument.
--
-- `isRegistrationModeAllowed` in @openvaa/app-shared is the same rule for the screens, read over the settings the stored-settings schema has parsed. 45-registration-mode-matrix.test.sql holds one table of rows that this function is asserted against, and a unit test asserts the TypeScript accessor against the same rows.
--
-- Only private.registration_mode_allowed below calls it, as its owner, so no API role holds EXECUTE: the REVOKE takes away the EXECUTE PostgreSQL gives PUBLIC on every new function, and the grant on the `private` schema above does not reach a function defined after it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.registration_mode_allowed_in (p_settings jsonb, p_entity_type text, p_mode text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(
    private.contestant_editing_in(p_settings) IS DISTINCT FROM 'locked'
    AND p_entity_type IN ('candidate', 'organization')
    AND p_mode IN ('identity_provider', 'email', 'code')
    AND private.contestant_app_served_entity_types_valid(p_settings)
    AND jsonb_typeof(c.modes) = 'array'
    AND c.modes ? p_mode,
    false
  )
  FROM (
    SELECT p_settings #> ARRAY['contestantApp', 'servedEntityTypes', p_entity_type, 'registrationModes'] AS modes
  ) c;
$$;

REVOKE
EXECUTE ON FUNCTION private.registration_mode_allowed_in (jsonb, text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- registration_mode_allowed: does this project allow this registration mode for this entity type?
--
-- Answers private.registration_mode_allowed_in for the settings of p_project_id's row in public.app_settings, and false when the project has no row, and for the mode `identity_provider` also when the project may not use the feature `identity_provider` (114-entitlements.sql). private.invitation_mode_allowed in 506-invitation-rpcs.sql calls it for an invitation's project, target type and mode, and identity_provider_entity_types below for each type with the mode `identity_provider`.
--
-- No API role holds EXECUTE: it answers for any project, a closed one included, and only definer functions call it, as their owner.
--
-- SECURITY DEFINER because it reads app_settings of a project the caller may not read.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.registration_mode_allowed (
  p_project_id uuid,
  p_entity_type text,
  p_mode text
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(
    (
      SELECT private.registration_mode_allowed_in(s.settings, p_entity_type, p_mode)
      FROM public.app_settings s
      WHERE s.project_id = p_project_id
        AND (p_mode <> 'identity_provider' OR private.feature_allowed(p_project_id, 'identity_provider'))
    ),
    false
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.registration_mode_allowed (uuid, text, text)
FROM
  PUBLIC,
  anon,
  authenticated;

--------------------------------------------------------------------------------
-- identity_provider_entity_types: which entity types may an identity provider register in this project?
--
-- The entity types, as a text array in the canonical order candidate, organization, for which private.registration_mode_allowed holds for p_project_id with the mode `identity_provider`: the types the project serves whose registration modes hold that mode. Empty when the project's Contestant App is switched off (private.project_contestant_app_closed), when the project stores no settings row or allows the mode for no type, for a project that does not exist and for a null project.
--
-- The identity-callback Edge Function asks it before it touches any account or row, and chooses the entity type it registers among the answer: a type outside it is answered `mode_not_allowed`. The rule itself is registration_mode_allowed_in's and is stated nowhere else.
--
-- SECURITY DEFINER because it reads the settings of a project the caller may not read. It answers for any project, a closed one included, so the service role alone may execute it.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.identity_provider_entity_types (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(array_agg(t.entity_type ORDER BY t.ordinal), ARRAY[]::text[])
  FROM (VALUES (1, 'candidate'), (2, 'organization')) AS t (ordinal, entity_type)
  WHERE NOT private.project_contestant_app_closed(p_project_id)
    AND private.registration_mode_allowed(p_project_id, t.entity_type, 'identity_provider');
$$;

REVOKE
EXECUTE ON FUNCTION public.identity_provider_entity_types (uuid)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.identity_provider_entity_types (uuid) TO service_role;

--------------------------------------------------------------------------------
-- get_user_project_grants: which of the caller's grants count in a project?
--
-- Returns the caller's own rows of public.grants that reach p_project_id by private.grant_reaches_project, as one jsonb array whose entries have the keys and the order of custom_access_token_hook's `grants` claim: `scope`, `target_type`, `target_id` and `role`. An empty array for a caller with no such grant, for a caller that is not signed in and for a null project.
--
-- The frontend's app-entry gates read it to decide which app a signed-in user is shown in this project. The token's claim cannot answer that: it lists every grant of the user, and it does not say which account a project belongs to or which project an entity is in. It reads the table, keyed on (SELECT auth.uid()), as user_can does, so a grant counts from the moment it is written and a deleted grant at once. It decides no authority: row-level security still decides what the caller may read or write.
--
-- SECURITY DEFINER because public.grants is revoked from every API role and the reach hops read public.projects and the entity tables, which the caller's own row-level security would filter. `authenticated` alone holds EXECUTE: it answers only about the caller's own rows, and anon has none.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_user_project_grants (p_project_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'scope', g.scope::text,
      'target_type', g.target_type::text,
      'target_id', g.target_id,
      'role', g.role::text
    )
    ORDER BY g.scope, g.target_type, g.target_id, g.role
  ), '[]'::jsonb)
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND p_project_id IS NOT NULL
    AND private.within_program_reach(p_project_id)
    AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id);
$$;

REVOKE
EXECUTE ON FUNCTION public.get_user_project_grants (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_user_project_grants (uuid) TO authenticated;
