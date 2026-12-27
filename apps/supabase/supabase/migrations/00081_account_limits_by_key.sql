--------------------------------------------------------------------------------
-- Accounts: limits by key, one feature rule, and what an account's people may see and send
--
-- WHAT IT CHANGES.
-- - private.account_limits holds its numbers in one `limits` object, as a plan does, filled from the four columns it replaces. set_account_limits and set_up_account take them as `p_limits`, and a limit may be as high as 10^15; a higher `max_storage_bytes` is lowered to that. A key set_up_account was given before still answers its repeat.
-- - project_allowed_features answers what a project was given narrowed to its account's `allowed_features`, so every rule of the database and the apps that asks about a restricted feature holds both. Every stored list gets `branding`, `hide_credit` and `bank_auth`, which it did not decide before, so no account loses them.
-- - voter_app_protected protects the day of an election whatever the plan says, and the day after it.
-- - storage_path_can accepts a write only under a project's folder in the form its files are counted and cleaned up under, and storage_has_room answers only whoever may read the project.
-- - Mails to many are counted against the account, so they still count once their project is deleted, and a mailing continued after a day is counted again. mailing_begin refuses `inactive` instead of `closed`.
-- - set_project_status records a suspension by hand beside other reasons. suspend_account can spare an account with a protected election (OV114).
-- - admin_contestant_account takes the administrator who reads it as `p_actor` and shows them the addresses they may see.
-- - admin_project_history, admin_project_news and the contestant history keep the addresses of account and global admins from a caller who may not manage them, by the scope each row keeps of its actor, and admin_projects lists the account's suspension reasons only to whoever manages the account.
-- - An invitation to an archived project is not mailed, none is while the account is suspended, which admin_invitation_mail_request answers as `inactive`, and an account has a hundred mailed in a day.
-- - subdomain_availability answers in the words of the other subdomain refusals, add_project_subdomain has no `p_is_primary`, and withdraw_account_invitation is delete_account_invitation.
-- - private.account_removals is private.user_removals, with its trigger, functions and daily job.
--
-- WHAT IT ADDS.
-- - create_account creates an account with its limits in one transaction.
-- - public.admin_audit_log says in `actor_scope` for whom the actor of a row acted. The trigger record_actor_scope sets it; the stored rows get what their actors' grants say now, or none where those no longer reach the project.
-- - Private helpers that hold one rule each: plan_features, account_limit, require_account_permission, is_invitable_email, storage_object_delete, actor_scope and shown_actor_email.
--
-- WHAT IT LEAVES. Every account, project, plan, file, invitation, suspension and stored limit but the one named above, and the rows noted for the clean-up.
--------------------------------------------------------------------------------
--------------------------------------------------------------------------------
-- Limits by key
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.limits_valid (p_limits jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN jsonb_typeof(p_limits) IS DISTINCT FROM 'object' THEN false
    ELSE NOT EXISTS (
      SELECT 1 FROM jsonb_each(p_limits) AS l (key, value)
      WHERE l.key !~ '^[a-z][a-z0-9_-]{0,31}$'
        OR jsonb_typeof(l.value) <> 'number'
        OR (l.value #>> '{}') !~ '^[0-9]{1,16}$'
        OR (l.value #>> '{}')::numeric > 1000000000000000
    )
  END;
$$;

ALTER TABLE private.account_limits
ADD COLUMN limits jsonb NOT NULL DEFAULT '{}' CONSTRAINT account_limits_limits_check CHECK (private.limits_valid (limits));

UPDATE private.account_limits
SET
  limits = jsonb_strip_nulls(
    jsonb_build_object(
      'max_projects',
      max_projects,
      'max_archived_projects',
      max_archived_projects,
      'max_storage_bytes',
      CASE
        WHEN max_storage_bytes > 1000000000000000 THEN 1000000000000000
        ELSE max_storage_bytes
      END,
      'max_daily_mails',
      max_daily_mails
    )
  );

ALTER TABLE private.account_limits
DROP COLUMN max_projects,
DROP COLUMN max_archived_projects,
DROP COLUMN max_storage_bytes,
DROP COLUMN max_daily_mails;

--------------------------------------------------------------------------------
-- private.account_limit: an account's limit of one key, or NULL for no limit
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.account_limit (p_account_id uuid, p_key text) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT (l.limits ->> p_key)::bigint FROM private.account_limits l WHERE l.account_id = p_account_id;
$$;

REVOKE
EXECUTE ON FUNCTION private.account_limit (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- What a project may use, and when its voter app is protected
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.plan_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE WHEN e.features IS NOT NULL THEN e.features || e.extra_features END
  FROM private.project_entitlements e
  WHERE e.project_id = p_project_id;
$$;

REVOKE
EXECUTE ON FUNCTION private.plan_features (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

UPDATE private.account_limits
SET
  allowed_features = ARRAY(
    SELECT DISTINCT
      f.keyword
    FROM
      unnest(
        allowed_features || ARRAY['branding', 'hide_credit', 'bank_auth']
      ) AS f (keyword)
    ORDER BY
      f.keyword
  )
WHERE
  allowed_features IS NOT NULL;

CREATE OR REPLACE FUNCTION public.project_allowed_features (p_project_id uuid) RETURNS text[] LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_plan text[] := private.plan_features(p_project_id);
  v_account text[] := (
    SELECT l.allowed_features
    FROM public.projects p
    JOIN private.account_limits l ON l.account_id = p.account_id
    WHERE p.id = p_project_id
  );
BEGIN
  IF v_plan IS NULL OR v_account IS NULL THEN
    RETURN COALESCE(v_plan, v_account);
  END IF;

  RETURN ARRAY(SELECT f.keyword FROM unnest(v_plan) AS f (keyword) WHERE f.keyword = ANY (v_account));
END;
$$;

CREATE OR REPLACE FUNCTION private.effective_project_features (p_project_id uuid) RETURNS text[] LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT ARRAY(
    SELECT f.keyword
    FROM unnest(COALESCE(p.features, (SELECT s.default_features FROM private.deployment_settings s))) WITH ORDINALITY AS f (keyword, position)
    WHERE private.feature_allowed(p.id, f.keyword)
    ORDER BY f.position
  )
  FROM public.projects p
  WHERE p.id = p_project_id;
$$;

CREATE OR REPLACE FUNCTION private.voter_app_protected (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.elections e
    WHERE e.project_id = p_project_id
      AND e.election_date >= current_date - 1
      AND e.election_date - current_date <= COALESCE(private.project_limit(p_project_id, 'protected_days'), 0)
  );
$$;

CREATE OR REPLACE FUNCTION public.enforce_project_account_rules () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_arrives boolean := TG_OP = 'INSERT';
  v_status_changes boolean := TG_OP = 'INSERT';
  v_features_change boolean := TG_OP = 'INSERT';
  v_unarchived boolean := false;
  v_allowed_features text[];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_arrives := NEW.account_id IS DISTINCT FROM OLD.account_id;
    v_status_changes := v_arrives OR NEW.status IS DISTINCT FROM OLD.status;
    v_features_change := v_arrives OR NEW.features IS DISTINCT FROM OLD.features;
    v_unarchived := OLD.status = 'archived' AND NEW.status <> 'archived';
  END IF;

  IF NOT (v_status_changes OR v_features_change) THEN
    RETURN NEW;
  END IF;

  PERFORM private.lock_account(NEW.account_id);

  IF TG_OP = 'UPDATE' AND NEW.status = 'active' AND OLD.status <> 'active' THEN
    DELETE FROM private.suspensions s WHERE s.project_id = NEW.id AND s.reason = 'manual';
  END IF;

  IF v_status_changes AND NEW.status <> 'archived' THEN
    IF cardinality(private.suspension_reasons(NEW.account_id, NEW.id)) > 0 THEN
      NEW.status := 'suspended';
    ELSIF TG_OP = 'UPDATE' AND v_arrives AND OLD.status = 'suspended' THEN
      NEW.status := 'active';
    END IF;
  END IF;

  IF (v_arrives OR v_unarchived)
    AND NEW.status <> 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status <> 'archived' AND p.id <> NEW.id
    ) >= private.account_limit(NEW.account_id, 'max_projects')
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many projects as it may'
      USING ERRCODE = 'OV108';
  END IF;

  IF v_status_changes
    AND NEW.status = 'archived'
    AND (
      SELECT count(*) FROM public.projects p
      WHERE p.account_id = NEW.account_id AND p.status = 'archived' AND p.id <> NEW.id
    ) >= private.account_limit(NEW.account_id, 'max_archived_projects')
  THEN
    RAISE EXCEPTION 'projects: the account already holds as many archived projects as it may'
      USING ERRCODE = 'OV111';
  END IF;

  -- Not public.project_allowed_features: a project being moved is still stored under its old account, whose list must not decide.
  SELECT l.allowed_features INTO v_allowed_features FROM private.account_limits l WHERE l.account_id = NEW.account_id;

  IF v_features_change
    AND (
      NOT (NEW.features <@ v_allowed_features)
      OR NOT (NEW.features <@ private.plan_features(NEW.id))
    )
  THEN
    RAISE EXCEPTION 'projects: the account or the project may not use every one of these features'
      USING ERRCODE = 'OV109';
  END IF;

  RETURN NEW;
END;
$$;

--------------------------------------------------------------------------------
-- Addresses an invitation can go to
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.is_invitable_email (p_email text) RETURNS boolean LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(p_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' AND NOT private.is_placeholder_email(p_email), false);
$$;

REVOKE
EXECUTE ON FUNCTION private.is_invitable_email (text)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION private.is_invitable_email (text) TO authenticated,
service_role;

CREATE OR REPLACE FUNCTION public.prepare_invitation () RETURNS TRIGGER LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_code text;
BEGIN
  NEW.email := NULLIF(lower(btrim(NEW.email)), '');
  IF NEW.email IS NOT NULL AND NOT private.is_invitable_email(NEW.email) THEN
    RAISE EXCEPTION 'prepare_invitation: the address is not one an invitation can be sent to'
      USING ERRCODE = '22023';
  END IF;
  IF NEW.email IS NULL AND NEW.code_hash IS NULL THEN
    v_code := private.generate_invitation_code();
    NEW.code_hash := private.invitation_code_hash(v_code);
    PERFORM set_config('openvaa.generated_invitation_code', v_code, true);
  ELSE
    PERFORM set_config('openvaa.generated_invitation_code', '', true);
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE private.account_invitations
DROP CONSTRAINT account_invitations_email_check;

ALTER TABLE private.account_invitations
ADD CONSTRAINT account_invitations_email_check CHECK (
  email = lower(btrim(email))
  AND email <> ''
);

--------------------------------------------------------------------------------
-- Sign-in users left without access when a project is deleted
--------------------------------------------------------------------------------
ALTER TABLE private.account_removals
RENAME TO user_removals;

ALTER TABLE private.user_removals
RENAME CONSTRAINT account_removals_pkey TO user_removals_pkey;

ALTER TABLE private.user_removals
RENAME CONSTRAINT account_removals_user_id_fkey TO user_removals_user_id_fkey;

ALTER TRIGGER note_accounts_on_delete ON public.projects
RENAME TO note_users_on_delete;

ALTER FUNCTION public.note_accounts_of_deleted_project ()
RENAME TO note_users_of_deleted_project;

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
    AND NOT EXISTS (
      SELECT 1
      FROM public.invitations i
      WHERE private.invitation_is_open(i)
        AND lower(u.email) IN (i.email, i.pending_email)
    )
    AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(u.email));
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.remove_left_over_users ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

SELECT
  cron.unschedule ('openvaa-remove-left-over-accounts');

SELECT
  cron.schedule (
    'openvaa-remove-left-over-users',
    '57 2 * * *',
    'SELECT private.remove_left_over_users()'
  );

DROP FUNCTION private.remove_left_over_accounts ();

--------------------------------------------------------------------------------
-- Permission on an account, and a project suspended by hand
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.require_account_permission (
  p_function text,
  p_account_id uuid,
  p_permission public.grant_permission
) RETURNS void LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  IF public.user_can('account', p_account_id, p_permission) IS NOT TRUE THEN
    RAISE EXCEPTION '%: the caller does not hold % on the account', p_function, p_permission
      USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.require_account_permission (text, uuid, public.grant_permission)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.set_project_status (p_project_id uuid, p_status public.project_status) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF p_project_id IS NULL OR p_status IS NULL THEN
    RAISE EXCEPTION 'set_project_status: p_project_id and p_status must each be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('set_project_status', p_project_id, 'account.manage_projects', true);

  PERFORM private.lock_account(private.project_account_id(p_project_id));

  IF p_status = 'suspended' THEN
    INSERT INTO private.suspensions (project_id, reason) VALUES (p_project_id, 'manual') ON CONFLICT DO NOTHING;
  END IF;

  UPDATE public.projects SET status = p_status WHERE id = p_project_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_project (
  p_account_id uuid,
  p_name text,
  p_default_locale text,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_permission('create_project', p_account_id, 'account.manage_projects');

  IF NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = p_account_id) THEN
    RAISE EXCEPTION 'create_project: the account does not exist'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN private.project_create(
    gen_random_uuid(), p_account_id, p_name, p_default_locale, p_locales, false, p_subdomain
  );
END;
$$;

--------------------------------------------------------------------------------
-- Stored files
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.storage_has_room (p_project text, p_bytes bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT COALESCE((
    SELECT u.stored < l.max AND u.stored + GREATEST(COALESCE(p_bytes, 0), 0) <= l.max
    FROM public.projects p
    CROSS JOIN LATERAL (SELECT private.account_limit(p.account_id, 'max_storage_bytes') AS max) l
    CROSS JOIN LATERAL (SELECT private.account_stored_bytes(p.account_id) AS stored) u
    WHERE p.id::text = lower(p_project)
      AND public.user_can('project', p.id, 'project.read_structure')
      AND l.max IS NOT NULL
  ), true);
$$;

CREATE OR REPLACE FUNCTION public.storage_path_can (
  p_scope public.grant_scope_type,
  p_project text,
  p_type text,
  p_id text,
  p_verb public.storage_verb
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_permission public.grant_permission;
  v_project_id uuid;
  v_entity_id uuid;
  v_row_project uuid;
  v_entity_type public.entity_type;
BEGIN
  IF p_scope IS NULL OR p_type IS NULL OR p_verb IS NULL THEN
    RETURN false;
  END IF;

  -- The mapping. Each arm's two permissions are the ones that segment's own table policies ask: the four entity tables ask entity.read_answers / entity.edit_answers at entity scope and project.read_entities / project.edit_entities at project scope; elections, constituencies and constituency_groups ask project.read_structure / project.edit_structure; questions and question_categories ask project.read_structure / project.edit_questions, and project.edit_questions for a read of a draft; nominations ask project.read_entities / project.edit_nominations; and the project-level path is app_settings' own pair, project.read_structure / project.edit_app_settings.
  IF p_scope = 'entity' THEN
    -- Only the four entity tables have an entity-scope answer. The other seven segments are reachable at project scope only, so here they fall through and deny.
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'entity.read_answers' ELSE 'entity.edit_answers' END)
      ELSE NULL
    END::public.grant_permission;
    v_entity_type := CASE p_type
      WHEN 'candidates' THEN 'candidate'
      WHEN 'organizations' THEN 'organization'
      WHEN 'factions' THEN 'faction'
      WHEN 'alliances' THEN 'alliance'
    END::public.entity_type;
  ELSIF p_scope = 'project' THEN
    v_permission := CASE
      WHEN p_type IN ('candidates', 'organizations', 'factions', 'alliances') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_entities' END)
      WHEN p_type IN ('elections', 'constituencies', 'constituency_groups') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_structure' END)
      WHEN p_type IN ('questions', 'question_categories') THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_questions' END)
      WHEN p_type = 'nominations' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_entities' ELSE 'project.edit_nominations' END)
      WHEN p_type = 'project' THEN
        (CASE p_verb WHEN 'read' THEN 'project.read_structure' ELSE 'project.edit_app_settings' END)
      ELSE NULL
    END::public.grant_permission;
  ELSE
    -- account and global are not scopes a path names. A grant held at either still counts, because user_can asked at project or entity scope reaches down from the scopes above.
    RETURN false;
  END IF;

  -- The fall-through: an unrecognised type segment denies.
  IF v_permission IS NULL THEN
    RETURN false;
  END IF;

  v_project_id := p_project::uuid;

  -- Files are counted and cleaned up under the folder written in this form alone.
  IF p_verb = 'write' AND p_project <> v_project_id::text THEN
    RETURN false;
  END IF;

  -- The project-level path names no row, so there is nothing to pair it against.
  IF p_scope = 'project' AND p_type = 'project' THEN
    RETURN public.user_can('project', v_project_id, v_permission);
  END IF;

  v_entity_id := p_id::uuid;

  EXECUTE format('SELECT project_id FROM public.%I WHERE id = $1', p_type)
  INTO v_row_project
  USING v_entity_id;

  -- No row in the table the segment names: the type/id pairing refusal.
  IF v_row_project IS NULL THEN
    RETURN false;
  END IF;

  -- The row exists but lives in another project: the path-forgery refusal.
  IF v_row_project <> v_project_id THEN
    RETURN false;
  END IF;

  IF p_scope = 'entity' THEN
    -- Contestant editing: an entity-scope write is refused while it is `locked` in the project. The setting is read through the invoker helper `private.contestant_editing_in` rather than `private.project_contestant_editing`, so no second definer call is nested in this one.
    IF p_verb = 'write' AND EXISTS (
      SELECT 1
      FROM public.app_settings s
      WHERE s.project_id = v_project_id
        AND private.contestant_editing_in(s.settings) = 'locked'
    ) THEN
      RETURN false;
    END IF;

    -- The lifecycle status: an entity-scope write is refused while the project is not `active`, and once the time its plan gives the Contestant App has run out. The status is read inline, like the setting above.
    IF p_verb = 'write' AND NOT EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.id = v_project_id
        AND p.status = 'active'
        AND NOT private.contestant_time_over(p.id)
    ) THEN
      RETURN false;
    END IF;

    RETURN public.user_can('entity', v_entity_id, v_permission, v_entity_type);
  END IF;

  -- A draft category, a draft question and a question of a draft category are read, as their tables read them, under `project.edit_questions` alone. The draft states are read here rather than through private.question_category_is_draft, so no second definer call is nested in this one.
  IF p_verb = 'read'
     AND (
       (p_type = 'question_categories' AND EXISTS (
         SELECT 1 FROM public.question_categories c WHERE c.id = v_entity_id AND c.draft
       ))
       OR (p_type = 'questions' AND EXISTS (
         SELECT 1
         FROM public.questions q
         LEFT JOIN public.question_categories c ON c.id = q.category_id
         WHERE q.id = v_entity_id
           AND (q.draft OR COALESCE(c.draft, true))
       ))
     ) THEN
    v_permission := 'project.edit_questions';
  END IF;

  RETURN public.user_can('project', v_project_id, v_permission);
EXCEPTION
  WHEN OTHERS THEN
    RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION private.storage_object_delete (
  p_base_url text,
  p_headers jsonb,
  p_bucket text,
  p_path text
) RETURNS boolean LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_path text;
BEGIN
  IF p_path ~ '(^|/)\.{0,2}(/|$)' THEN
    RAISE WARNING 'Storage cleanup refused a path that a URL resolves to another: bucket %, path %', p_bucket, p_path;
    RETURN false;
  END IF;

  SELECT string_agg(
    CASE WHEN c.symbol ~ '^[A-Za-z0-9._/-]$' THEN c.symbol
      ELSE regexp_replace(upper(encode(convert_to(c.symbol, 'UTF8'), 'hex')), '(..)', '%\1', 'g')
    END, '' ORDER BY c.position
  ) INTO v_path
  FROM regexp_split_to_table(p_path, '') WITH ORDINALITY AS c (symbol, position);

  PERFORM net.http_delete(
    url := p_base_url || '/storage/v1/object/' || p_bucket || '/' || v_path,
    headers := p_headers
  );
  RETURN true;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.storage_object_delete (text, jsonb, text, text)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.delete_storage_object (p_bucket text, p_file_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
BEGIN
  -- The whitelist runs before anything reads the config or builds a URL.
  IF p_bucket IS NULL
    OR p_bucket NOT IN ('public-assets', 'private-assets')
    OR p_file_path IS NULL
    OR p_file_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(alliances|candidates|constituencies|constituency_groups|elections|factions|nominations|organizations|question_categories|questions)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|gif|avif)$'
  THEN
    RAISE WARNING 'Storage cleanup refused a path outside the upload convention: bucket %, path %', p_bucket, p_file_path;
    RETURN;
  END IF;

  SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;

  IF v_base_url IS NULL THEN
    RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
    RETURN;
  END IF;

  PERFORM private.storage_object_delete(v_base_url, v_headers, p_bucket, p_file_path);
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for %/%: %', p_bucket, p_file_path, SQLERRM;
END;
$$;

CREATE OR REPLACE FUNCTION private.delete_files_of_deleted_projects (p_project_id uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
  v_object record;
  v_count integer := 0;
BEGIN
  FOR v_object IN
    SELECT o.bucket_id, o.name
    FROM storage.objects o
    WHERE o.bucket_id IN ('public-assets', 'private-assets')
      AND CASE
        WHEN p_project_id IS NOT NULL THEN lower(split_part(o.name, '/', 1)) = p_project_id::text
        ELSE split_part(o.name, '/', 1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      END
      AND NOT EXISTS (
        SELECT 1 FROM public.projects p WHERE p.id::text = lower(split_part(o.name, '/', 1))
      )
  LOOP
    IF v_base_url IS NULL THEN
      SELECT r.base_url, r.headers INTO v_base_url, v_headers FROM private.platform_request() r;
      IF v_base_url IS NULL THEN
        RAISE WARNING 'Storage cleanup skipped: missing supabase_url or secret_key in storage_config';
        RETURN 0;
      END IF;
    END IF;

    IF private.storage_object_delete(v_base_url, v_headers, v_object.bucket_id, v_object.name) THEN
      v_count := v_count + 1;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

--------------------------------------------------------------------------------
-- Mails to many, counted against the account
--------------------------------------------------------------------------------
ALTER TABLE private.mail_allowance_takes
ADD COLUMN account_id uuid REFERENCES public.accounts (id) ON DELETE CASCADE;

UPDATE private.mail_allowance_takes t
SET
  account_id = p.account_id
FROM
  public.projects p
WHERE
  p.id = t.project_id;

ALTER TABLE private.mail_allowance_takes
ALTER COLUMN account_id
SET NOT NULL,
ALTER COLUMN project_id
DROP NOT NULL,
DROP CONSTRAINT mail_allowance_takes_project_id_fkey,
ADD CONSTRAINT mail_allowance_takes_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects (id) ON DELETE SET NULL;

CREATE INDEX idx_mail_allowance_takes_account_id ON private.mail_allowance_takes (account_id, taken_at);

CREATE OR REPLACE FUNCTION private.account_daily_mails (p_account_id uuid) RETURNS bigint LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(sum(t.mails), 0)::bigint
  FROM private.mail_allowance_takes t
  WHERE t.account_id = p_account_id AND t.taken_at > now() - interval '24 hours';
$$;

CREATE OR REPLACE FUNCTION public.mail_allowance (p_project_id uuid, p_limit integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('left', greatest(a.remaining, 0), 'limit', a.allowed, 'shared', a.shared)
  FROM (
    SELECT
      false AS shared,
      l.max AS allowed,
      l.max - COALESCE((
        SELECT sum(t.mails)
        FROM private.mail_allowance_takes t
        WHERE t.project_id = p_project_id AND t.taken_at > now() - interval '24 hours'
      ), 0) AS remaining
    FROM (SELECT LEAST(p_limit, private.project_limit(p_project_id, 'daily_mails')) AS max) l
    UNION ALL
    SELECT true, l.max, l.max - private.account_daily_mails(l.account_id)
    FROM (
      SELECT p.account_id, private.account_limit(p.account_id, 'max_daily_mails') AS max
      FROM public.projects p
      WHERE p.id = p_project_id
    ) l
    WHERE l.max IS NOT NULL
  ) a
  ORDER BY a.remaining, a.shared
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.mail_allowance_take (
  p_project_id uuid,
  p_mails integer,
  p_limit integer,
  p_mailing_id uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || v_account_id::text, 0));
  DELETE FROM private.mail_allowance_takes t
  WHERE t.account_id = v_account_id AND t.taken_at <= now() - interval '24 hours';
  IF p_mails > public.mail_allowance_left(p_project_id, p_limit) THEN
    RETURN false;
  END IF;
  INSERT INTO private.mail_allowance_takes (account_id, project_id, mailing_id, mails)
  VALUES (v_account_id, p_project_id, p_mailing_id, p_mails);
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_continue_mailing (p_project_id uuid, p_mailing_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings := private.mailing_checked(p_project_id, p_mailing_id);
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  IF v_mailing.status <> 'sending' THEN
    RAISE EXCEPTION 'admin_continue_mailing: the mailing is not under way' USING ERRCODE = 'OV007';
  END IF;
  IF private.mailing_run_ended(v_mailing.active_at) THEN
    IF private.mailing_project_active(p_project_id) THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('mail_allowance:' || v_account_id::text, 0));
      IF NOT EXISTS (
        SELECT 1 FROM private.mail_allowance_takes t
        WHERE t.mailing_id = p_mailing_id AND t.taken_at > now() - interval '24 hours'
      ) THEN
        DELETE FROM private.mail_allowance_takes t WHERE t.mailing_id = p_mailing_id;
        INSERT INTO private.mail_allowance_takes (account_id, project_id, mailing_id, mails)
        SELECT v_account_id, p_project_id, p_mailing_id, count(*)
        FROM private.mailing_recipients r
        WHERE r.mailing_id = p_mailing_id AND r.status = 'waiting';
      END IF;
    END IF;
    PERFORM private.mailing_run(p_mailing_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.mailing_begin (
  p_mailing private.mailings,
  p_actor uuid,
  p_ids uuid[],
  p_digest text,
  p_incomplete text[],
  p_limit integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_digest text;
  v_count integer;
  v_refused text;
BEGIN
  IF NOT private.mailing_project_active(p_mailing.project_id) THEN
    RETURN jsonb_build_object('refused', 'inactive');
  END IF;

  INSERT INTO private.mailing_recipients (mailing_id, email_hash, position, entity_id, status)
  SELECT
    p_mailing.id,
    a.email_hash,
    row_number() OVER (ORDER BY a.entity_id, a.email_hash),
    a.entity_id,
    CASE WHEN a.email_hash = ANY (p_incomplete) THEN 'incomplete' ELSE 'waiting' END
  FROM private.mailing_addresses(p_mailing.project_id, p_mailing.kind, p_mailing.entity_type, p_ids) a;

  SELECT private.mailing_digest(array_agg(r.email_hash)), count(*) FILTER (WHERE r.status = 'waiting')
  INTO v_digest, v_count
  FROM private.mailing_recipients r
  WHERE r.mailing_id = p_mailing.id;

  IF v_digest <> p_digest THEN
    v_refused := 'changed';
  ELSIF v_count = 0 THEN
    v_refused := 'empty';
  ELSIF NOT public.mail_allowance_take(p_mailing.project_id, v_count, p_limit, p_mailing.id) THEN
    v_refused := 'limit';
  END IF;
  IF v_refused IS NOT NULL THEN
    DELETE FROM private.mailing_recipients r WHERE r.mailing_id = p_mailing.id;
    RETURN jsonb_build_object('refused', v_refused);
  END IF;

  UPDATE private.mailings m SET status = 'sending', started_by = p_actor, started_at = now() WHERE m.id = p_mailing.id;
  PERFORM private.mailing_run(p_mailing.id);
  RETURN jsonb_build_object('recipients', v_count);
END;
$$;

--------------------------------------------------------------------------------
-- What the operator sets
--------------------------------------------------------------------------------
DROP FUNCTION public.set_account_limits (uuid, integer, text[], integer, bigint, integer);

DROP FUNCTION public.suspend_account (uuid, text);

DROP FUNCTION public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  integer,
  text[],
  integer,
  bigint,
  integer,
  text
);

CREATE OR REPLACE FUNCTION public.set_account_limits (
  p_account_id uuid,
  p_limits jsonb,
  p_allowed_features text[]
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  c_none CONSTANT jsonb := '{"max_projects": null, "max_archived_projects": null, "max_storage_bytes": null, "max_daily_mails": null, "allowed_features": null}'::jsonb;
  v_old jsonb;
  v_new jsonb;
BEGIN
  PERFORM private.require_operator('set_account_limits');
  PERFORM private.require_account('set_account_limits', p_account_id);

  IF p_limits IS NULL THEN
    RAISE EXCEPTION 'set_account_limits: p_limits must be stated'
      USING ERRCODE = '22023';
  END IF;

  v_old := c_none || COALESCE((
    SELECT l.limits || jsonb_build_object('allowed_features', l.allowed_features)
    FROM private.account_limits l
    WHERE l.account_id = p_account_id
  ), '{}');

  INSERT INTO private.account_limits AS l (account_id, limits, allowed_features)
  VALUES (p_account_id, p_limits, p_allowed_features)
  ON CONFLICT (account_id) DO UPDATE
  SET
    limits = EXCLUDED.limits,
    allowed_features = EXCLUDED.allowed_features,
    updated_at = now();

  v_new := c_none || p_limits || jsonb_build_object('allowed_features', p_allowed_features);

  IF v_old <> v_new THEN
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      p_account_id,
      'account.limits',
      ARRAY(
        SELECT k.name FROM jsonb_object_keys(v_old || v_new) AS k (name)
        WHERE v_old -> k.name IS DISTINCT FROM v_new -> k.name
        ORDER BY k.name
      ),
      jsonb_build_object('from', v_old, 'to', v_new),
      NULL
    );
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.suspend_account (
  p_account_id uuid,
  p_reason text,
  p_spare_protected boolean DEFAULT false
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_operator('suspend_account');

  IF p_spare_protected IS NULL THEN
    RAISE EXCEPTION 'suspend_account: p_spare_protected must be stated'
      USING ERRCODE = '22023';
  END IF;

  -- Locked before the check, so that no project comes into the account between the two.
  PERFORM private.require_account('suspend_account', p_account_id);

  IF p_spare_protected AND EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.account_id = p_account_id AND p.status <> 'archived' AND private.voter_app_protected(p.id)
  ) THEN
    RAISE EXCEPTION 'suspend_account: a project of the account is protected for an election'
      USING ERRCODE = 'OV114';
  END IF;

  PERFORM private.change_suspension('suspend_account', p_account_id, NULL, p_reason, true);
END;
$$;

CREATE OR REPLACE FUNCTION public.create_account (
  p_name text,
  p_limits jsonb DEFAULT '{}',
  p_allowed_features text[] DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid;
BEGIN
  PERFORM private.require_operator('create_account');

  IF NULLIF(btrim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'create_account: p_name must be stated'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.accounts (name) VALUES (btrim(p_name)) RETURNING id INTO v_account_id;
  PERFORM public.set_account_limits(v_account_id, p_limits, p_allowed_features);

  RETURN v_account_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_up_account (
  p_key text,
  p_account_name text,
  p_project_name text,
  p_default_locale text,
  p_admin_email text DEFAULT NULL,
  p_locales text[] DEFAULT NULL,
  p_subdomain text DEFAULT NULL,
  p_limits jsonb DEFAULT '{}',
  p_allowed_features text[] DEFAULT NULL,
  p_account_admin_email text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text := NULLIF(lower(btrim(p_admin_email)), '');
  v_account_email text := NULLIF(lower(btrim(p_account_admin_email)), '');
  -- The keys hashed one by one have fixed places, and what was added after a key could first be used is hashed only when stated, so a repeat of any earlier call finds its hash.
  v_hash bytea := sha256(convert_to(jsonb_build_array(
    btrim(p_account_name), p_project_name, p_default_locale, v_email, p_locales, p_subdomain, p_limits -> 'max_projects', p_allowed_features
  )::text || CASE
    WHEN p_limits ?| ARRAY['max_archived_projects', 'max_storage_bytes', 'max_daily_mails']
      THEN jsonb_build_array(p_limits -> 'max_archived_projects', p_limits -> 'max_storage_bytes', p_limits -> 'max_daily_mails')::text
    ELSE ''
  END || COALESCE(
    NULLIF(p_limits - ARRAY['max_projects', 'max_archived_projects', 'max_storage_bytes', 'max_daily_mails'], '{}')::text, ''
  ) || COALESCE(to_jsonb(v_account_email)::text, ''), 'UTF8'));
  v_set_up private.account_set_ups%ROWTYPE;
  v_created boolean;
BEGIN
  PERFORM private.require_operator('set_up_account');

  IF NULLIF(btrim(p_key), '') IS NULL OR NULLIF(btrim(p_account_name), '') IS NULL OR COALESCE(v_email, v_account_email) IS NULL THEN
    RAISE EXCEPTION 'set_up_account: p_key, p_account_name and one admin''s address must be stated'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO private.account_set_ups (key, request_hash) VALUES (p_key, v_hash) ON CONFLICT (key) DO NOTHING;
  v_created := FOUND;

  IF v_created THEN
    INSERT INTO public.accounts (name) VALUES (btrim(p_account_name)) RETURNING id INTO v_set_up.account_id;

    IF p_limits IS DISTINCT FROM '{}' OR p_allowed_features IS NOT NULL THEN
      PERFORM public.set_account_limits(v_set_up.account_id, p_limits, p_allowed_features);
    END IF;

    v_set_up.project_id := private.project_create(
      gen_random_uuid(), v_set_up.account_id, p_project_name, p_default_locale, p_locales, false, p_subdomain
    );

    IF v_email IS NOT NULL THEN
      v_set_up.invitation_id := (
        public.create_invitations(
          v_set_up.project_id,
          jsonb_build_array(jsonb_build_object('scope', 'project', 'role', 'admin', 'email', v_email)),
          false
        ) -> 0 ->> 'id'
      )::uuid;
    END IF;

    IF v_account_email IS NOT NULL THEN
      v_set_up.account_invitation_id := private.account_invitation_create(
        'set_up_account', v_set_up.account_id, v_account_email
      );
    END IF;

    UPDATE private.account_set_ups s
    SET account_id = v_set_up.account_id, project_id = v_set_up.project_id,
        invitation_id = v_set_up.invitation_id, account_invitation_id = v_set_up.account_invitation_id
    WHERE s.key = p_key;
  ELSE
    SELECT * INTO v_set_up FROM private.account_set_ups s WHERE s.key = p_key;

    IF v_set_up.request_hash IS DISTINCT FROM v_hash THEN
      RAISE EXCEPTION 'set_up_account: the key was used for another request'
        USING ERRCODE = 'OV110';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'account_id', v_set_up.account_id,
    'project_id', v_set_up.project_id,
    'invitation_id', v_set_up.invitation_id,
    'account_invitation_id', v_set_up.account_invitation_id,
    'created', v_created
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.set_account_limits (uuid, jsonb, text[]),
public.create_account (text, jsonb, text[]),
public.suspend_account (uuid, text, boolean),
public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  jsonb,
  text[],
  text
)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.set_account_limits (uuid, jsonb, text[]),
public.create_account (text, jsonb, text[]),
public.suspend_account (uuid, text, boolean),
public.set_up_account (
  text,
  text,
  text,
  text,
  text,
  text[],
  text,
  jsonb,
  text[],
  text
) TO authenticated,
service_role;

--------------------------------------------------------------------------------
-- Subdomains
--------------------------------------------------------------------------------
DROP FUNCTION public.add_project_subdomain (uuid, text, boolean);

CREATE OR REPLACE FUNCTION public.add_project_subdomain (p_project_id uuid, p_subdomain text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_host text;
BEGIN
  IF p_project_id IS NULL OR p_subdomain IS NULL THEN
    RAISE EXCEPTION 'add_project_subdomain: every argument must be stated'
      USING ERRCODE = '22023';
  END IF;

  PERFORM private.require_project_permission('add_project_subdomain', p_project_id, 'account.manage_projects', true);

  INSERT INTO public.project_domains (host, project_id, kind)
  VALUES (
    (SELECT concat_ws('.', p_subdomain, s.tenant_zone) FROM private.deployment_settings s),
    p_project_id,
    'subdomain'
  )
  RETURNING host INTO v_host;

  RETURN v_host;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.add_project_subdomain (uuid, text)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.add_project_subdomain (uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.subdomain_availability (p_account_id uuid, p_subdomain text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_zone text;
  v_refusal text;
BEGIN
  PERFORM private.require_account_permission('subdomain_availability', p_account_id, 'account.manage_projects');

  SELECT s.tenant_zone INTO v_zone FROM private.deployment_settings s;
  v_refusal := private.subdomain_label_refusal(p_subdomain);

  RETURN CASE
    WHEN v_zone IS NULL THEN 'no-tenant-zone'
    WHEN v_refusal = 'OV101' THEN 'invalid-label'
    WHEN v_refusal = 'OV102' THEN 'reserved-label'
    WHEN EXISTS (SELECT 1 FROM public.project_domains d WHERE d.host = p_subdomain || '.' || v_zone) THEN 'host-taken'
    ELSE 'available'
  END;
END;
$$;

--------------------------------------------------------------------------------
-- Who acted, and what a list says of them
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.actor_scope (p_user_id uuid, p_account_id uuid) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT CASE min(g.scope)
    WHEN 'global' THEN 'deployment'
    WHEN 'account' THEN 'account'
  END
  FROM public.grants g
  WHERE g.user_id = p_user_id
    AND g.role = 'admin'
    AND (g.scope = 'global' OR (g.scope = 'account' AND g.target_id = p_account_id));
$$;

ALTER TABLE public.admin_audit_log
ADD COLUMN actor_scope text CONSTRAINT admin_audit_log_actor_scope_check CHECK (actor_scope IN ('deployment', 'account', 'project'));

-- A stored row takes what its actor's grants say now, and no scope when they reach the project no more.
UPDATE public.admin_audit_log l
SET
  actor_scope = COALESCE(
    private.actor_scope (
      l.actor_id,
      COALESCE(
        l.account_id,
        private.project_account_id (l.project_id)
      )
    ),
    CASE
      WHEN EXISTS (
        SELECT
          1
        FROM
          public.grants g
        WHERE
          g.user_id = l.actor_id
          AND g.scope IN ('project', 'entity')
          AND private.grant_reaches_project (g.scope, g.target_type, g.target_id, l.project_id)
      ) THEN 'project'
    END
  )
WHERE
  l.actor_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.record_actor_scope () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  NEW.actor_scope := COALESCE(
    private.actor_scope(NEW.actor_id, COALESCE(NEW.account_id, private.project_account_id(NEW.project_id))),
    'project'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER record_actor_scope
BEFORE INSERT ON public.admin_audit_log FOR EACH ROW WHEN (NEW.actor_id IS NOT NULL)
EXECUTE FUNCTION public.record_actor_scope ();

CREATE OR REPLACE FUNCTION private.shown_actor_email (
  p_user_id uuid,
  p_scope text,
  p_account_id uuid,
  p_viewer uuid
) RETURNS text LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT private.shown_email(u.email)
  FROM auth.users u
  WHERE u.id = p_user_id
    AND CASE p_scope
      WHEN 'project' THEN true
      WHEN 'account' THEN private.actor_scope(p_viewer, p_account_id) IS NOT NULL
      ELSE private.actor_scope(p_viewer, p_account_id) = 'deployment'
    END;
$$;

REVOKE
EXECUTE ON FUNCTION private.actor_scope (uuid, uuid),
public.record_actor_scope (),
private.shown_actor_email (uuid, text, uuid, uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.admin_accounts (
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50,
  p_account_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH managed AS (
    SELECT a.id, a.name, a.created_at
    FROM public.accounts a
    WHERE public.user_can('account', a.id, 'account.manage_projects')
  ),
  listed AS (
    SELECT * FROM managed m
    WHERE (p_account_id IS NULL OR m.id = p_account_id)
      AND (NULLIF(btrim(p_search), '') IS NULL OR strpos(lower(m.name), lower(btrim(p_search))) > 0)
  ),
  page AS (
    SELECT * FROM listed ORDER BY name, id
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM listed),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'created_at', p.created_at,
          'limits', COALESCE(l.limits, '{}'),
          'max_projects', l.limits -> 'max_projects',
          'max_archived_projects', l.limits -> 'max_archived_projects',
          'max_storage_bytes', l.limits -> 'max_storage_bytes',
          'max_daily_mails', l.limits -> 'max_daily_mails',
          'allowed_features', l.allowed_features,
          'stored_bytes', private.account_stored_bytes(p.id),
          'daily_mails', private.account_daily_mails(p.id),
          'suspensions', private.suspension_reasons(p.id, NULL),
          'projects', (
            SELECT jsonb_build_object(
              'active', count(*) FILTER (WHERE r.status = 'active'),
              'suspended', count(*) FILTER (WHERE r.status = 'suspended'),
              'archived', count(*) FILTER (WHERE r.status = 'archived')
            )
            FROM public.projects r
            WHERE r.account_id = p.id
          )
        )
        ORDER BY p.name, p.id
      )
      FROM page p
      LEFT JOIN private.account_limits l ON l.account_id = p.id
    ), '[]'::jsonb),
    'may_operate', public.user_can('global', NULL, 'account.edit_settings') IS TRUE,
    'tenant_zone', (SELECT s.tenant_zone FROM private.deployment_settings s WHERE EXISTS (SELECT 1 FROM managed))
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_project_news (
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 20
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH news AS (
    SELECT n.*, p.id AS project_id, p.name, p.status, p.account_id, a.name AS account_name
    FROM public.accounts a
    JOIN public.projects p ON p.account_id = a.id
    CROSS JOIN LATERAL (
      SELECT DISTINCT ON (l.action)
        l.id,
        CASE l.action WHEN 'project.create' THEN 'created' ELSE 'opened' END AS kind,
        l.created_at,
        l.actor_id,
        l.actor_scope
      FROM public.admin_audit_log l
      WHERE l.project_id = p.id
        AND l.entity_id IS NULL
        AND (l.action = 'project.create' OR (l.action = 'project.open' AND l.details -> 'to' = 'true'::jsonb))
      ORDER BY l.action, l.created_at, l.id
    ) n
    WHERE public.user_can('account', a.id, 'account.manage_projects')
  ),
  page AS (
    SELECT * FROM news ORDER BY created_at DESC, id DESC
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM news),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'kind', p.kind,
          'created_at', p.created_at,
          'actor_email', private.shown_actor_email(p.actor_id, p.actor_scope, p.account_id, (SELECT auth.uid())),
          'actor_scope', NULLIF(p.actor_scope, 'project'),
          'project_id', p.project_id,
          'name', p.name,
          'status', p.status,
          'account_id', p.account_id,
          'account_name', p.account_name
        )
        ORDER BY p.created_at DESC, p.id DESC
      )
      FROM page p
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_projects (
  p_account_id uuid DEFAULT NULL,
  p_status public.project_status DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50,
  p_project_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  WITH listed AS (
    SELECT p.*, a.name AS account_name
    FROM public.projects p
    JOIN public.accounts a ON a.id = p.account_id
    CROSS JOIN LATERAL (SELECT NULLIF(lower(btrim(p_search)), '') AS text) q
    WHERE public.user_can('project', p.id, 'project.edit_project_settings')
      AND (p_project_id IS NULL OR p.id = p_project_id)
      AND (p_account_id IS NULL OR p.account_id = p_account_id)
      AND (p_status IS NULL OR p.status = p_status)
      AND (
        q.text IS NULL
        OR strpos(lower(p.name), q.text) > 0
        OR strpos(lower(a.name), q.text) > 0
        OR EXISTS (SELECT 1 FROM public.project_domains d WHERE d.project_id = p.id AND strpos(d.host, q.text) > 0)
      )
  ),
  page AS (
    SELECT * FROM listed ORDER BY name, id
    OFFSET GREATEST(COALESCE(p_offset, 0), 0)
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  )
  SELECT jsonb_build_object(
    'total', (SELECT count(*) FROM listed),
    'rows', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'name', p.name,
          'status', p.status,
          'open_for_voters', p.open_for_voters,
          'default_locale', p.default_locale,
          'created_at', p.created_at,
          'account_id', p.account_id,
          'account_name', p.account_name,
          'may_manage', public.user_can('account', p.account_id, 'account.manage_projects') IS TRUE,
          'suspensions', private.suspension_reasons(
            CASE WHEN public.user_can('account', p.account_id, 'account.manage_projects') THEN p.account_id END,
            p.id
          ),
          'features', private.effective_project_features(p.id),
          'pending_tasks', private.pending_tasks_page(ARRAY[p.id], NULL, NULL, NULL, 0, 1) -> 'total',
          'hosts', (
            SELECT COALESCE(
              jsonb_agg(
                jsonb_build_object('host', d.host, 'is_primary', d.is_primary, 'verified', d.verified_at IS NOT NULL)
                ORDER BY d.is_primary DESC, d.host
              ),
              '[]'::jsonb
            )
            FROM public.project_domains d
            WHERE d.project_id = p.id
          )
        )
        ORDER BY p.name, p.id
      )
      FROM page p
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_project_history (
  p_project_id uuid,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_account_id uuid := private.project_account_id(p_project_id);
BEGIN
  PERFORM private.require_project_permission('admin_project_history', p_project_id, 'project.manage_editors');

  RETURN (
    WITH page AS (
      SELECT l.*
      FROM public.admin_audit_log l
      WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ORDER BY l.created_at DESC, l.id DESC
      OFFSET GREATEST(COALESCE(p_offset, 0), 0)
      LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
    )
    SELECT jsonb_build_object(
      'total', (
        SELECT count(*) FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id AND l.entity_id IS NULL
      ),
      'rows', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'action', p.action,
            'fields', p.fields,
            'details', p.details,
            'created_at', p.created_at,
            'actor_email', private.shown_actor_email(p.actor_id, p.actor_scope, v_account_id, (SELECT auth.uid())),
            'actor_scope', NULLIF(p.actor_scope, 'project'),
            'subject_email', private.shown_actor_email(
              p.subject_user_id,
              COALESCE(private.actor_scope(p.subject_user_id, v_account_id), 'project'),
              v_account_id,
              (SELECT auth.uid())
            )
          )
          ORDER BY p.created_at DESC, p.id DESC
        )
        FROM page p
      ), '[]'::jsonb)
    )
  );
END;
$$;

DROP FUNCTION public.admin_contestant_account (uuid, public.entity_type, uuid, jsonb, integer);

CREATE OR REPLACE FUNCTION public.admin_contestant_account (
  p_project_id uuid,
  p_entity_type public.entity_type,
  p_entity_id uuid,
  p_mask jsonb,
  p_history_limit integer,
  p_actor uuid
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_history_limit integer := least(greatest(COALESCE(p_history_limit, 10), 1), 50);
  v_result jsonb;
BEGIN
  IF NOT private.admin_entity_in_project(p_project_id, p_entity_type, p_entity_id) THEN
    RETURN NULL;
  END IF;

  SELECT jsonb_build_object(
    'accounts', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'user_id', u.id,
          'email', private.shown_email(u.email),
          'email_confirmed', (u.email_confirmed_at IS NOT NULL AND NOT private.is_placeholder_email(u.email)),
          'password_set', private.user_password_set(u.id),
          'sign_in_method', CASE
            WHEN COALESCE(u.raw_app_meta_data ? 'identity_provider', false) OR m.user_id IS NOT NULL THEN 'identity-provider'
            ELSE 'email'
          END,
          'last_sign_in_at', u.last_sign_in_at,
          'preferred_locale', u.raw_user_meta_data ->> 'preferred_locale',
          'masked_identifier', NULLIF(private.mask_identity_value(m.match_value, p_mask), ''),
          'privileged', private.admin_account_privileged(p_project_id, u.id)
        )
        ORDER BY g.created_at, u.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      LEFT JOIN private.identity_match_values m ON m.user_id = u.id
      WHERE g.scope = 'entity'
        AND g.target_type = p_entity_type
        AND g.target_id = p_entity_id
        AND g.role = 'editor'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'kind', CASE WHEN i.email IS NOT NULL THEN 'email' ELSE 'code' END,
          'email', i.email,
          'state', CASE
            WHEN i.claimed_at IS NOT NULL THEN 'claimed'
            WHEN NOT private.invitation_is_open(i) THEN 'expired'
            WHEN NOT private.invitation_mode_allowed(i) THEN 'suspended'
            ELSE 'open'
          END,
          'created_at', i.created_at,
          'expires_at', i.expires_at
        )
        ORDER BY i.created_at DESC, i.id
      )
      FROM public.invitations i
      WHERE i.project_id = p_project_id
        AND i.scope = 'entity'
        AND i.target_type = p_entity_type
        AND i.target_id = p_entity_id
        AND i.role = 'editor'
    ), '[]'::jsonb),
    'history', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'action', h.action,
          'fields', to_jsonb(h.fields),
          'details', h.details,
          'created_at', h.created_at,
          'actor_email', h.actor_email
        )
        ORDER BY h.created_at DESC, h.id DESC
      )
      FROM (
        SELECT
          l.id,
          l.action,
          l.fields,
          l.details,
          l.created_at,
          private.shown_actor_email(l.actor_id, l.actor_scope, private.project_account_id(p_project_id), p_actor) AS actor_email
        FROM public.admin_audit_log l
        WHERE l.project_id = p_project_id
          AND l.entity_type = p_entity_type
          AND l.entity_id = p_entity_id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT v_history_limit
      ) h
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_contestant_account (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  integer,
  uuid
)
FROM
  PUBLIC,
  anon,
  authenticated;

GRANT
EXECUTE ON FUNCTION public.admin_contestant_account (
  uuid,
  public.entity_type,
  uuid,
  jsonb,
  integer,
  uuid
) TO service_role;

--------------------------------------------------------------------------------
-- Who administers an account, and the mail of an invitation
--------------------------------------------------------------------------------
DROP FUNCTION public.withdraw_account_invitation (uuid, uuid);

CREATE OR REPLACE FUNCTION public.admin_account_people (p_account_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_permission('admin_account_people', p_account_id, 'account.manage_admins');

  RETURN jsonb_build_object(
    'admins', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'grant_id', g.id,
          'email', private.shown_email(u.email),
          'created_at', g.created_at,
          'is_caller', g.user_id = (SELECT auth.uid())
        )
        ORDER BY g.created_at, g.id
      )
      FROM public.grants g
      JOIN auth.users u ON u.id = g.user_id
      WHERE g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin'
    ), '[]'::jsonb),
    'invitations', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object('id', i.id, 'email', i.email, 'created_at', i.created_at)
        ORDER BY i.created_at, i.id
      )
      FROM private.account_invitations i
      WHERE i.account_id = p_account_id
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION private.account_invitation_create (p_function text, p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql
SET
  search_path = '' AS $$
DECLARE
  v_email text := lower(btrim(p_email));
  v_id uuid;
BEGIN
  IF NOT private.is_invitable_email(v_email) THEN
    RAISE EXCEPTION '%: the address is not one an invitation can be sent to', p_function
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.grants g
    JOIN auth.users u ON u.id = g.user_id
    WHERE g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin' AND lower(btrim(u.email)) = v_email
  ) THEN
    RAISE EXCEPTION '%: the address administers the account already', p_function
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO private.account_invitations (account_id, email, created_by)
  VALUES (p_account_id, v_email, (SELECT auth.uid()))
  RETURNING id INTO v_id;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'invitation.insert',
    '{}',
    jsonb_build_object('invitation_id', v_id, 'scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    NULL
  );

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.invite_account_admin (p_account_id uuid, p_email text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_permission('invite_account_admin', p_account_id, 'account.manage_admins');
  PERFORM private.require_account('invite_account_admin', p_account_id);

  RETURN private.account_invitation_create('invite_account_admin', p_account_id, p_email);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_account_invitation (p_account_id uuid, p_invitation_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.require_account_permission('delete_account_invitation', p_account_id, 'account.manage_admins');
  PERFORM private.require_account('delete_account_invitation', p_account_id);

  DELETE FROM private.account_invitations i WHERE i.id = p_invitation_id AND i.account_id = p_account_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'delete_account_invitation: the account has no such invitation'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'invitation.delete',
    '{}',
    jsonb_build_object('invitation_id', p_invitation_id, 'scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    NULL
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_account_admin (p_account_id uuid, p_grant_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_user_id uuid;
BEGIN
  PERFORM private.require_account_permission('revoke_account_admin', p_account_id, 'account.manage_admins');
  PERFORM private.require_account('revoke_account_admin', p_account_id);

  DELETE FROM public.grants g
  WHERE g.id = p_grant_id AND g.scope = 'account' AND g.target_id = p_account_id AND g.role = 'admin'
  RETURNING g.user_id INTO v_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'revoke_account_admin: the account has no such admin'
      USING ERRCODE = 'P0002';
  END IF;

  -- Asked again after the delete and under the account's lock, so of two admins who remove each other at once the second is refused.
  IF public.user_can('account', p_account_id, 'account.manage_admins') IS NOT TRUE THEN
    RAISE EXCEPTION 'revoke_account_admin: the grant is what authorises the caller to revoke it'
      USING ERRCODE = 'OV106';
  END IF;

  PERFORM private.audit_append(
    (SELECT auth.uid()),
    NULL,
    p_account_id,
    'grant.revoke',
    '{}',
    jsonb_build_object('scope', 'account', 'role', 'admin', 'target_id', p_account_id),
    v_user_id
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.delete_account_invitation (uuid, uuid)
FROM
  PUBLIC,
  anon,
  service_role;

GRANT
EXECUTE ON FUNCTION public.delete_account_invitation (uuid, uuid) TO authenticated;

DROP FUNCTION private.require_account_admin_manager (text, uuid);

CREATE OR REPLACE FUNCTION public.admin_invitation_mail_request (p_invitation_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_email text;
  v_name text;
  v_account_id uuid;
BEGIN
  SELECT i.email, a.name, a.id INTO v_email, v_name, v_account_id
  FROM private.account_invitations i
  JOIN public.accounts a ON a.id = i.account_id
  WHERE i.id = p_invitation_id AND public.user_can('account', i.account_id, 'account.manage_admins');

  IF NOT FOUND THEN
    SELECT i.email, p.name, p.account_id INTO v_email, v_name, v_account_id
    FROM public.invitations i
    JOIN public.projects p ON p.id = i.project_id
    WHERE i.id = p_invitation_id
      AND i.scope = 'project'
      AND i.email IS NOT NULL
      AND p.status <> 'archived'
      AND private.invitation_is_open(i)
      AND CASE i.role
        WHEN 'editor' THEN public.user_can('project', p.id, 'project.manage_editors')
        ELSE public.user_can('account', p.account_id, 'account.manage_admins')
      END;
  END IF;

  IF v_email IS NULL THEN
    RAISE EXCEPTION 'admin_invitation_mail_request: no open invitation the caller may have mailed'
      USING ERRCODE = '42501';
  END IF;

  IF cardinality(private.suspension_reasons(v_account_id, NULL)) > 0
     AND public.user_can('global', NULL, 'account.edit_settings') IS NOT TRUE THEN
    RETURN jsonb_build_object('refused', 'inactive');
  END IF;

  IF NOT private.access_throttle_take('invitation-mail:' || p_invitation_id, 1, interval '60 seconds')
     OR NOT private.access_throttle_take('invitation-mailer:' || (SELECT auth.uid()), 100, interval '1 day')
     OR NOT private.access_throttle_take('invitation-mail-account:' || v_account_id, 100, interval '1 day')
     OR NOT private.access_throttle_take('link-address:' || private.email_hash(v_email), 20, interval '1 day') THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object('email', v_email, 'name', v_name);
END;
$$;
