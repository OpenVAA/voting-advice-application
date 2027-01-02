-- Preview links: letting a visitor without an account read a project that is closed to voters
--
-- A link is a secret in a request's `x-openvaa-preview` header. private.pre_request shows it to private.admit_preview, which writes the link's project into the transaction's setting `openvaa.preview_project`; private.previewing (301-auth-functions.sql) reads that setting, and through it public.project_open_for_voters and the two helpers of public visibility admit the request as they admit the public of an open project. A link therefore reads what voters would read, with the project's test contestants, and writes nothing more than a voter could. A suspended or archived project, and one whose plan's time has run out, stay closed.
--
-- Only the hash of a secret is stored. The secret is answered once, when the link is made.
--
-- Provides:
-- - private.preview_links - the links
-- - private.preview_secret_hash() - the stored form of a secret
-- - private.admit_preview() - what pre_request asks with the header's value
-- - previewed_project() - the project the request's link opens, if any
-- - open_preview_link() - counts one opening of a link of the project
-- - admin_create_preview_link(), admin_list_preview_links(), admin_remove_preview_link()
--
-- Depends on:
-- - 100-tenancy.sql (public.projects)
-- - 114-entitlements.sql (private.feature_allowed)
-- - 301-auth-functions.sql (user_can, private.previewing)
--------------------------------------------------------------------------------
-- Closed to every API role: no policy, and no privilege on the schema's tables.
CREATE TABLE IF NOT EXISTS private.preview_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  name text NOT NULL CONSTRAINT preview_links_name_check CHECK (char_length(name) BETWEEN 1 AND 80),
  secret_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  opened integer NOT NULL DEFAULT 0,
  created_by uuid DEFAULT auth.uid () REFERENCES auth.users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_preview_links_project ON private.preview_links (project_id);

CREATE INDEX IF NOT EXISTS idx_preview_links_created_by ON private.preview_links (created_by);

ALTER TABLE private.preview_links ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.preview_links
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.preview_secret_hash (p_secret text) RETURNS bytea LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $$
  SELECT sha256(convert_to(p_secret, 'UTF8'));
$$;

--------------------------------------------------------------------------------
-- admit_preview: tell the transaction which project the request's preview link opens
--
-- Does nothing for a secret that names no link, and for a link that has run out or has been opened more than 100 times. Never raises, so a stale header fails no request.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.admit_preview (p_secret text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_project_id uuid;
BEGIN
  IF p_secret IS NULL OR char_length(p_secret) NOT BETWEEN 32 AND 128 THEN
    RETURN;
  END IF;
  SELECT l.project_id INTO v_project_id
  FROM private.preview_links l
  WHERE l.secret_hash = private.preview_secret_hash(p_secret)
    AND l.expires_at > now()
    AND l.opened <= 100;
  IF v_project_id IS NOT NULL THEN
    PERFORM set_config('openvaa.preview_project', v_project_id::text, true);
  END IF;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.preview_secret_hash (text),
private.admit_preview (text)
FROM
  PUBLIC;

-- Every role a request can run as asks it from pre_request.
GRANT
EXECUTE ON FUNCTION private.admit_preview (text) TO anon,
authenticated,
service_role,
connected_program;

--------------------------------------------------------------------------------
-- previewed_project: the project the request's preview link opens, or NULL
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.previewed_project () RETURNS uuid LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT NULLIF(current_setting('openvaa.preview_project', true), '')::uuid;
$$;

REVOKE
EXECUTE ON FUNCTION public.previewed_project ()
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.previewed_project () TO anon,
authenticated;

--------------------------------------------------------------------------------
-- open_preview_link: count one opening of a link of the project
--
-- Answers `{"expires_at"}`, or NULL and no count for a secret that names no link of the project, a link of another project included, and for a link that has run out or has been opened 100 times.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.open_preview_link (p_project_id uuid, p_secret text) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_link private.preview_links;
BEGIN
  IF p_secret IS NULL OR char_length(p_secret) NOT BETWEEN 32 AND 128 THEN
    RETURN NULL;
  END IF;
  UPDATE private.preview_links l
  SET opened = l.opened + 1
  WHERE l.secret_hash = private.preview_secret_hash(p_secret)
    AND l.project_id = p_project_id
    AND l.expires_at > now()
    AND l.opened < 100
  RETURNING l.* INTO v_link;
  IF v_link.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('expires_at', v_link.expires_at);
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.open_preview_link (uuid, text)
FROM
  PUBLIC;

GRANT
EXECUTE ON FUNCTION public.open_preview_link (uuid, text) TO anon,
authenticated;

--------------------------------------------------------------------------------
-- admin_create_preview_link: make a link to the project's closed apps
--
-- Needs `project.edit_entities` (42501) and the plan feature `previews` (OV109). `p_days` is 1, 7 or 30 (22023). A project holds at most 10 links that have not run out (OV031); those that have are deleted first.
--
-- Answers `{"id", "secret", "expires_at"}`. The secret is answered here alone.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_preview_link (p_project_id uuid, p_name text, p_days integer) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_secret text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_link private.preview_links;
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_create_preview_link: not allowed'
      USING ERRCODE = '42501';
  END IF;

  IF NOT private.feature_allowed(p_project_id, 'previews') THEN
    RAISE EXCEPTION 'admin_create_preview_link: the project''s plan does not include preview links'
      USING ERRCODE = 'OV109';
  END IF;

  IF p_days IS NULL OR p_days NOT IN (1, 7, 30) OR p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'admin_create_preview_link: a name of 1 to 80 characters and 1, 7 or 30 days are needed'
      USING ERRCODE = '22023';
  END IF;

  -- One project's links are made one at a time, so that two calls cannot both take the last place.
  PERFORM 1 FROM public.projects p WHERE p.id = p_project_id FOR UPDATE;

  DELETE FROM private.preview_links l
  WHERE l.project_id = p_project_id AND l.expires_at <= now();

  IF (SELECT count(*) FROM private.preview_links l WHERE l.project_id = p_project_id) >= 10 THEN
    RAISE EXCEPTION 'admin_create_preview_link: the project has 10 preview links'
      USING ERRCODE = 'OV031';
  END IF;

  INSERT INTO private.preview_links (project_id, name, secret_hash, expires_at)
  VALUES (p_project_id, btrim(p_name), private.preview_secret_hash(v_secret), now() + make_interval(days => p_days))
  RETURNING * INTO v_link;

  RETURN jsonb_build_object('id', v_link.id, 'secret', v_secret, 'expires_at', v_link.expires_at);
END;
$$;

--------------------------------------------------------------------------------
-- admin_list_preview_links: the project's links that have not run out, newest first
--
-- Needs `project.edit_entities` (42501). A jsonb array of `{"id", "name", "expires_at", "opened", "created_at"}`.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_preview_links (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_list_preview_links: not allowed'
      USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', l.id,
          'name', l.name,
          'expires_at', l.expires_at,
          'opened', l.opened,
          'created_at', l.created_at
        )
        ORDER BY l.created_at DESC, l.id
      )
      FROM private.preview_links l
      WHERE l.project_id = p_project_id AND l.expires_at > now()
    ),
    '[]'::jsonb
  );
END;
$$;

--------------------------------------------------------------------------------
-- admin_remove_preview_link: withdraw a link, which stops working with the next request
--
-- Needs `project.edit_entities` (42501). Answers whether there was such a link of the project.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_remove_preview_link (p_project_id uuid, p_link_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_entities'), false) THEN
    RAISE EXCEPTION 'admin_remove_preview_link: not allowed'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM private.preview_links l
  WHERE l.project_id = p_project_id AND l.id = p_link_id;
  RETURN FOUND;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.admin_create_preview_link (uuid, text, integer),
public.admin_list_preview_links (uuid),
public.admin_remove_preview_link (uuid, uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_create_preview_link (uuid, text, integer),
public.admin_list_preview_links (uuid),
public.admin_remove_preview_link (uuid, uuid) TO authenticated;
