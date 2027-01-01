-- 99h-admin-settings.test.sql: saving a project's settings in the Admin App
--
-- `admin_save_settings` makes both saves or neither. `admin_save_app_settings` writes the named members of the stored settings and no other, and `admin_save_project_settings` the project's own columns. Both refuse a save made against values that have changed. Every assertion's description begins with `SETTINGS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, test_sqlstate_as)
-- - 518-admin-settings-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (28);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

UPDATE public.app_settings
SET
  settings = '{"matching": {"minimumAnswers": 3}, "contestantApp": {"nominations": {"old": true}}, "ext": {"a": 1}, "notifications": {"voterApp": null}}'
WHERE
  project_id = test_id ('project_a');

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

UPDATE public.projects
SET
  name = 'Alpha',
  open_for_voters = false,
  default_locale = 'en',
  locales = '{en,fi}'
WHERE
  id = test_id ('project_a');

-- One save of the app settings as a user: its SQLSTATE.
CREATE FUNCTION pg_temp.save (
  p_expected jsonb,
  p_changes jsonb,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format('SELECT public.admin_save_app_settings(%L, %L::jsonb, %L::jsonb)', test_id('project_a'), p_expected, p_changes));
$fn$;

CREATE FUNCTION pg_temp.save_project (
  p_expected jsonb,
  p_changes jsonb,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format('SELECT public.admin_save_project_settings(%L, %L::jsonb, %L::jsonb)', test_id('project_a'), p_expected, p_changes));
$fn$;

CREATE FUNCTION pg_temp.settings () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT s.settings FROM public.app_settings s WHERE s.project_id = test_id('project_a');
$fn$;

CREATE FUNCTION pg_temp.project () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT jsonb_build_object('name', p.name, 'open', p.open_for_voters, 'locales', p.locales, 'default', p.default_locale)
  FROM public.projects p WHERE p.id = test_id('project_a');
$fn$;

--------------------------------------------------------------------------------
-- App settings
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.save (
      '[{"path": ["header", "showHelp"]}, {"path": ["header", "showFeedback"]}]',
      '[{"path": ["header", "showHelp"], "value": false}]'
    ),
    '00000',
    'SETTINGS: a setting is saved'
  );

SELECT
  is (
    pg_temp.settings (),
    '{"matching": {"minimumAnswers": 3}, "contestantApp": {"nominations": {"old": true}}, "ext": {"a": 1}, "notifications": {"voterApp": null}, "header": {"showHelp": false}}'::jsonb,
    'SETTINGS: a save adds the changed member and keeps every other, unknown ones included'
  );

SELECT
  is (
    pg_temp.save (
      '[{"path": ["header", "showHelp"]}]',
      '[{"path": ["header", "showHelp"], "value": true}]'
    ),
    'OV007',
    'SETTINGS: a save made before another one of the same setting is refused'
  );

SELECT
  is (
    pg_temp.save (
      '[{"path": ["matching", "minimumAnswers"], "value": 3}]',
      '[{"path": ["matching", "minimumAnswers"], "value": 7}]'
    ),
    '00000',
    'SETTINGS: a save of a setting nobody else changed goes through'
  );

SELECT
  is (
    pg_temp.settings () #> '{header,showHelp}',
    'false'::jsonb,
    'SETTINGS: the refused save changed nothing, and the later one kept the first'
  );

SELECT
  is (
    pg_temp.save (
      '[{"path": ["header", "showHelp"], "value": false}]',
      '[{"path": ["header", "showHelp"]}]'
    ),
    '00000',
    'SETTINGS: a setting is returned to its default'
  );

SELECT
  ok (
    NOT pg_temp.settings () ? 'header',
    'SETTINGS: removing the last member of a group removes the group'
  );

SELECT
  is (
    pg_temp.save (
      '[{"path": ["notifications", "voterApp", "show"]}]',
      '[{"path": ["notifications", "voterApp", "show"], "value": true}]'
    ),
    '00000',
    'SETTINGS: a member is set under a stored null'
  );

SELECT
  is (
    pg_temp.settings () -> 'notifications',
    '{"voterApp": {"show": true}}'::jsonb,
    'SETTINGS: the null is replaced by the object that holds the member'
  );

SELECT
  is (
    pg_temp.save (
      '[]',
      '[{"path": ["header", "showHelp"], "value": false}]'
    ),
    '22023',
    'SETTINGS: a change must be among the expected values'
  );

SELECT
  is (
    pg_temp.save ('[{"path": []}]', '[]'),
    '22023',
    'SETTINGS: an empty path is refused'
  );

SELECT
  is (
    pg_temp.save ('{}', '[]'),
    '22023',
    'SETTINGS: an argument of another shape is refused'
  );

SELECT
  is (
    pg_temp.save (
      '[{"path": ["header"]}]',
      '[{"path": ["header"], "value": {}}]',
      'admin_b'
    ),
    '42501',
    'SETTINGS: another project''s admin saves nothing'
  );

DELETE FROM public.app_settings
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    pg_temp.save (
      '[{"path": ["header", "showHelp"]}]',
      '[{"path": ["header", "showHelp"], "value": false}]'
    ),
    '00000',
    'SETTINGS: a project without a settings row gets one'
  );

SELECT
  is (
    pg_temp.settings (),
    '{"header": {"showHelp": false}}'::jsonb,
    'SETTINGS: the new row holds the change alone'
  );

--------------------------------------------------------------------------------
-- The project
--------------------------------------------------------------------------------
SELECT
  is (
    pg_temp.save_project (
      '{"name": "Alpha", "open_for_voters": false}',
      '{"name": " Beta ", "open_for_voters": true}'
    ),
    '00000',
    'SETTINGS: the project''s name and openness are saved'
  );

SELECT
  is (
    pg_temp.save_project (
      '{"locales": ["en", "fi"], "default_locale": "en"}',
      '{"locales": ["sv", "fi"], "default_locale": "fi"}'
    ),
    '00000',
    'SETTINGS: the locales are saved'
  );

SELECT
  is (
    pg_temp.project (),
    '{"name": "Beta", "open": true, "locales": ["sv", "fi"], "default": "fi"}'::jsonb,
    'SETTINGS: each save wrote its own values alone'
  );

SELECT
  is (
    pg_temp.save_project ('{"name": "Alpha"}', '{"name": "Gamma"}'),
    'OV007',
    'SETTINGS: a save made before another one of the same value is refused'
  );

SELECT
  is (
    pg_temp.save_project (
      '{"locales": ["sv", "fi"], "default_locale": "fi"}',
      '{"locales": ["sv"]}'
    ),
    '23514',
    'SETTINGS: the default locale must be among the locales'
  );

SELECT
  is (
    pg_temp.save_project ('{"locales": ["sv", "fi"]}', '{"locales": null}'),
    '00000',
    'SETTINGS: a null list offers every locale'
  );

SELECT
  is (
    pg_temp.save_project ('{"name": "Beta"}', '{"name": " "}'),
    '22023',
    'SETTINGS: a blank name is refused'
  );

SELECT
  is (
    pg_temp.save_project ('{"status": "active"}', '{"status": "archived"}'),
    '22023',
    'SETTINGS: what an account''s admin sets is refused'
  );

SELECT
  is (
    pg_temp.save_project (
      '{"name": "Beta"}',
      '{"name": "Gamma"}',
      'admin_b'
    ),
    '42501',
    'SETTINGS: another project''s admin saves nothing of the project'
  );

--------------------------------------------------------------------------------
-- Both together
--------------------------------------------------------------------------------
CREATE FUNCTION pg_temp.save_both (p_app_expected jsonb, p_project_changes jsonb) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as('admin_a', format(
    'SELECT public.admin_save_settings(%L, %L::jsonb, %L::jsonb, %L::jsonb, %L::jsonb)',
    test_id('project_a'),
    p_app_expected,
    '[{"path": ["ext", "together"], "value": true}]',
    jsonb_build_object('name', pg_temp.project() ->> 'name'),
    p_project_changes
  ));
$fn$;

SELECT
  is (
    pg_temp.save_both (
      '[{"path": ["ext", "together"], "value": false}]',
      '{"name": "Together"}'
    ),
    'OV007',
    'SETTINGS: a save of both is refused when the app settings have changed'
  );

SELECT
  isnt (
    pg_temp.project () ->> 'name',
    'Together',
    'SETTINGS: the refused save of both left the project as it was'
  );

SELECT
  is (
    pg_temp.save_both (
      '[{"path": ["ext", "together"]}]',
      '{"name": "Together"}'
    ),
    '00000',
    'SETTINGS: a save of both is made against the values read'
  );

SELECT
  is (
    jsonb_build_array(
      pg_temp.project () ->> 'name',
      pg_temp.settings () #> '{ext,together}'
    ),
    '["Together", true]'::jsonb,
    'SETTINGS: the save of both wrote the project and the app settings'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
