-- The shape of a project's settings, branding and texts: what `public.app_settings` refuses to store
--
-- Depends on:
-- - 106-app-settings.sql (app_settings)
-- - 311-stored-shape-schemas.sql (the schemas)
--------------------------------------------------------------------------------
-- pg_jsonschema extension (JSON Schema validation)
--------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_jsonschema
WITH
  SCHEMA extensions;

--------------------------------------------------------------------------------
-- enforce_app_settings_shape: a write stores only members of the shape the app's schemas describe
--
-- It holds the top-level members of `settings` and `customization` that the write adds or changes to their schema and refuses the write with SQLSTATE 23514, naming the members and giving the reasons as the detail. A member the write leaves as it was is not judged, and a member it changes is refused only for errors it did not have before, so a value of an older shape does not keep the ones beside it from being saved. Two errors are the same when their messages are equal. The error of a value that may be of several shapes, or null, quotes the whole value, so such a value is judged anew whenever anything in it changes; the error of an object's unknown keys names them all, so several are removed together or not at all. It binds every writer, the service role included.
--
-- A rule the zod schemas hold as code, such as a theme's contrast, is not part of the shape and stays with the app.
--
-- SECURITY DEFINER, so that a writer needs no privilege on the schema functions.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_app_settings_shape () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_column text;
  v_new jsonb;
  v_old jsonb;
  v_schema json;
  v_changed jsonb;
  v_members text;
  v_errors text;
BEGIN
  FOR v_column, v_new, v_old, v_schema IN
    VALUES
      ('settings', NEW.settings, OLD.settings, private.stored_settings_schema()),
      ('customization', NEW.customization, OLD.customization, private.stored_customization_schema())
  LOOP
    CONTINUE WHEN v_new IS NULL OR v_new = v_old;

    IF jsonb_typeof(v_new) <> 'object' THEN
      RAISE EXCEPTION 'app_settings.% must be an object', v_column USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(jsonb_object_agg(m.key, m.value), '{}'::jsonb) INTO v_changed
    FROM jsonb_each(v_new) m
    WHERE v_old -> m.key IS DISTINCT FROM m.value;

    CONTINUE WHEN extensions.jsonb_matches_schema(v_schema, v_changed);

    -- EXCEPT ALL, since a message does not say where its error is: a second wrong value can give the message of the first.
    SELECT string_agg(DISTINCT m.key, ', ' ORDER BY m.key), string_agg(e.message, '; ' ORDER BY m.key, e.message)
    INTO v_members, v_errors
    FROM jsonb_each(v_changed) m
    CROSS JOIN LATERAL (
      SELECT unnest(extensions.jsonschema_validation_errors(v_schema, json_build_object(m.key, m.value)))
      EXCEPT ALL
      SELECT unnest(extensions.jsonschema_validation_errors(v_schema, json_build_object(m.key, v_old -> m.key)))
      WHERE v_old -> m.key IS NOT NULL
    ) e (message);
    CONTINUE WHEN v_members IS NULL;

    RAISE EXCEPTION 'app_settings.% has a member the app cannot read: %', v_column, v_members
    USING ERRCODE = '23514', DETAIL = v_errors;
  END LOOP;
  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_app_settings_shape ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_app_settings_shape
BEFORE INSERT OR UPDATE OF settings,
customization ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION private.enforce_app_settings_shape ();
