--------------------------------------------------------------------------------
-- Forward migration: a suspended or archived project sends no mail to many.
--
-- WHAT IT CHANGES.
-- - admin_mailing_start and admin_announcement_start refuse a project that is not active, as `closed`, through private.mailing_begin.
-- - mailing_claim claims nobody while the project is not active, so a mailing under way stands still until it is continued.
--
-- WHAT IT LEAVES. A batch already claimed is sent. A mail to one person, such as a sign-in link, is not a mailing.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.mailing_project_active (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = p_project_id AND p.status = 'active');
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
    RETURN jsonb_build_object('refused', 'closed');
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

CREATE OR REPLACE FUNCTION public.mailing_claim (p_mailing_id uuid, p_limit integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_mailing private.mailings;
  v_claimed text[];
  v_ids uuid[];
  v_recipients jsonb;
BEGIN
  SELECT m.* INTO v_mailing FROM private.mailings m WHERE m.id = p_mailing_id FOR UPDATE;
  IF v_mailing.id IS NULL OR v_mailing.status <> 'sending' OR NOT private.mailing_project_active(v_mailing.project_id) THEN
    RETURN NULL;
  END IF;

  UPDATE private.mailing_recipients r
  SET status = 'unknown'
  WHERE r.mailing_id = p_mailing_id AND r.status = 'sending' AND private.mailing_run_ended(r.claimed_at);

  WITH claimed AS (
    UPDATE private.mailing_recipients r
    SET status = 'sending', claimed_at = now()
    FROM (
      SELECT x.email_hash FROM private.mailing_recipients x
      WHERE x.mailing_id = p_mailing_id AND x.status = 'waiting'
      ORDER BY x.position
      LIMIT least(greatest(COALESCE(p_limit, 1), 1), 100)
    ) next
    WHERE r.mailing_id = p_mailing_id AND r.email_hash = next.email_hash
    RETURNING r.email_hash, r.entity_id
  )
  SELECT array_agg(c.email_hash), array_agg(DISTINCT c.entity_id) INTO v_claimed, v_ids FROM claimed c;

  IF v_claimed IS NULL THEN
    PERFORM private.mailing_finish(p_mailing_id);
    RETURN NULL;
  END IF;
  UPDATE private.mailings m SET active_at = now() WHERE m.id = p_mailing_id;

  -- An address two contestants share is answered for one of them, which may be another than the row's.
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', r.email_hash,
      'email', a.email,
      'entity_id', r.entity_id,
      'has_account', a.has_account,
      'preferred_locale', private.mailing_locale(v_mailing.project_id, a.preferred_locale),
      'variables', v.variables
    )
    ORDER BY r.position
  ), '[]'::jsonb)
  INTO v_recipients
  FROM private.mailing_recipients r
  JOIN private.mailing_addresses(v_mailing.project_id, v_mailing.kind, v_mailing.entity_type, v_ids) a ON a.email_hash = r.email_hash
  JOIN private.mailing_variables(v_mailing.project_id, v_mailing.entity_type, v_ids, v_mailing.group_filters) v ON v.entity_id = r.entity_id
  WHERE r.mailing_id = p_mailing_id AND r.email_hash = ANY (v_claimed);

  UPDATE private.mailing_recipients r
  SET status = 'gone'
  WHERE r.mailing_id = p_mailing_id
    AND r.email_hash = ANY (v_claimed)
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_recipients) x WHERE x.value ->> 'key' = r.email_hash);

  IF v_mailing.started_by IS NOT NULL THEN
    PERFORM private.audit_record_as(
      v_mailing.started_by, v_mailing.project_id, v_mailing.entity_type, x.entity_id,
      CASE v_mailing.kind WHEN 'announcement' THEN 'invitation.announce' ELSE 'mail.send' END,
      '{}')
    FROM (
      SELECT (e.value ->> 'entity_id')::uuid AS entity_id FROM jsonb_array_elements(v_recipients) e
      UNION
      SELECT a.entity_id
      FROM private.announcement_addresses(v_mailing.project_id, v_mailing.entity_type, v_mailing.group_ids) a
      JOIN jsonb_array_elements(v_recipients) e ON e.value ->> 'key' = private.email_hash(a.email)
      WHERE v_mailing.kind = 'announcement'
    ) x;
  END IF;

  RETURN jsonb_build_object(
    'project_id', v_mailing.project_id,
    'kind', v_mailing.kind,
    'templates', v_mailing.templates,
    'default_locale', (SELECT p.default_locale FROM public.projects p WHERE p.id = v_mailing.project_id),
    'recipients', v_recipients
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.mailing_project_active (uuid)
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
