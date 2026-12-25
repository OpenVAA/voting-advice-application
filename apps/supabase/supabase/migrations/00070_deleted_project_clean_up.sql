--------------------------------------------------------------------------------
-- What is left of a deleted project, and old support tickets on a quiet service
--
-- WHAT IT ADDS.
-- - private.delete_files_of_deleted_projects, and a trigger on public.projects that deletes every stored file of a deleted project.
-- - The pg_cron extension with two daily jobs: that function again, for the requests that failed, and private.purge_support_tickets.
--
-- WHAT IT CHANGES.
-- - public.cleanup_entity_storage_files leaves a row deleted by its project's cascade to the project's own trigger.
-- - public.record_project_audit names a deleted project in its `project.delete` row.
--
-- WHAT IT LEAVES. The files of an entity deleted by itself, the 180 days a resolved ticket keeps its personal fields, and every table, policy and other grant.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_entity_storage_files () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  path_prefix text;
  bucket text;
  object_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id) THEN
    RETURN OLD;
  END IF;

  -- The row's own folder: {project_id}/{TG_TABLE_NAME}/{id}/, the table name being the entity-type path segment.
  path_prefix := OLD.project_id::text || '/' || TG_TABLE_NAME || '/' || OLD.id::text || '/';

  FOREACH bucket IN ARRAY ARRAY['public-assets', 'private-assets']
  LOOP
    FOR object_name IN
      SELECT o.name
      FROM storage.objects AS o
      WHERE o.bucket_id = bucket
        AND starts_with(o.name, path_prefix)
    LOOP
      PERFORM public.delete_storage_object(bucket, object_name);
    END LOOP;
  END LOOP;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION private.delete_files_of_deleted_projects (p_project_id uuid DEFAULT NULL) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_base_url text;
  v_headers jsonb;
  v_object record;
  v_path text;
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

    IF v_object.name ~ '(^|/)\.{0,2}(/|$)' THEN
      RAISE WARNING 'Storage cleanup refused a path that a URL resolves to another: bucket %, path %', v_object.bucket_id, v_object.name;
      CONTINUE;
    END IF;

    SELECT string_agg(
      CASE WHEN c.symbol ~ '^[A-Za-z0-9._/-]$' THEN c.symbol
        ELSE regexp_replace(upper(encode(convert_to(c.symbol, 'UTF8'), 'hex')), '(..)', '%\1', 'g')
      END, '' ORDER BY c.position
    ) INTO v_path
    FROM regexp_split_to_table(v_object.name, '') WITH ORDINALITY AS c (symbol, position);

    PERFORM net.http_delete(
      url := v_base_url || '/storage/v1/object/' || v_object.bucket_id || '/' || v_path,
      headers := v_headers
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_project_storage_files () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  PERFORM private.delete_files_of_deleted_projects(OLD.id);
  RETURN OLD;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Storage cleanup failed for project %: %', OLD.id, SQLERRM;
    RETURN OLD;
END;
$$;

CREATE TRIGGER cleanup_storage_on_delete
AFTER DELETE ON public.projects FOR EACH ROW
EXECUTE FUNCTION public.cleanup_project_storage_files ();

REVOKE
EXECUTE ON FUNCTION private.delete_files_of_deleted_projects (uuid),
public.cleanup_project_storage_files ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION public.record_project_audit () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- An account's cascade deletes its projects after the account row, and recording them would violate the log's foreign key.
    IF EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = OLD.account_id) THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NULL,
        OLD.account_id,
        'project.delete',
        '{}',
        jsonb_build_object('project_id', OLD.id, 'name', OLD.name),
        NULL
      );
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM private.audit_append((SELECT auth.uid()), NEW.id, NEW.account_id, 'project.create', '{}', '{}', NULL);
    PERFORM private.audit_append(
      (SELECT auth.uid()),
      NULL,
      NEW.account_id,
      'project.create',
      '{}',
      jsonb_build_object('project_id', NEW.id),
      NULL
    );
  ELSE
    IF OLD.status IS DISTINCT FROM NEW.status THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.status',
        ARRAY['status'],
        jsonb_build_object('from', OLD.status, 'to', NEW.status),
        NULL
      );
    END IF;

    IF OLD.open_for_voters IS DISTINCT FROM NEW.open_for_voters THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.open',
        ARRAY['open_for_voters'],
        jsonb_build_object('from', OLD.open_for_voters, 'to', NEW.open_for_voters),
        NULL
      );
    END IF;

    IF OLD.features IS DISTINCT FROM NEW.features THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.features',
        ARRAY['features'],
        jsonb_build_object('from', to_jsonb(OLD.features), 'to', to_jsonb(NEW.features)),
        NULL
      );
    END IF;

    IF OLD.locales IS DISTINCT FROM NEW.locales OR OLD.default_locale IS DISTINCT FROM NEW.default_locale THEN
      PERFORM private.audit_append(
        (SELECT auth.uid()),
        NEW.id,
        NULL,
        'project.locales',
        array_remove(
          ARRAY[
            CASE WHEN OLD.locales IS DISTINCT FROM NEW.locales THEN 'locales' END,
            CASE WHEN OLD.default_locale IS DISTINCT FROM NEW.default_locale THEN 'default_locale' END
          ],
          NULL
        ),
        jsonb_build_object(
          'from', jsonb_build_object('locales', to_jsonb(OLD.locales), 'default_locale', OLD.default_locale),
          'to', jsonb_build_object('locales', to_jsonb(NEW.locales), 'default_locale', NEW.default_locale)
        ),
        NULL
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE EXTENSION IF NOT EXISTS pg_cron
WITH
  SCHEMA pg_catalog;

SELECT
  cron.schedule (
    'openvaa-purge-support-tickets',
    '17 2 * * *',
    'SELECT private.purge_support_tickets()'
  );

SELECT
  cron.schedule (
    'openvaa-delete-files-of-deleted-projects',
    '37 2 * * *',
    'SELECT private.delete_files_of_deleted_projects()'
  );
