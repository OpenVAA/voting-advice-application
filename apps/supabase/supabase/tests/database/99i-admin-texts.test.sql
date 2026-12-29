-- 99i-admin-texts.test.sql: rewording the applications' texts in the Admin App
--
-- `admin_save_text_overrides` writes the named texts of the project's stored overrides and no other member of the customization, and refuses a save made against texts that have changed. Every assertion's description begins with `TEXTS: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_seed_fixture_grants, test_sqlstate_as)
-- - 519-admin-text-rpcs.sql
BEGIN;

SET
  search_path = public,
  extensions;

SELECT
  plan (18);

SELECT
  create_test_data ();

SELECT
  test_seed_fixture_grants ();

-- Settings the app cannot read, as a row older than the rule on their shape may hold them.
ALTER TABLE public.app_settings DISABLE TRIGGER enforce_app_settings_shape;

UPDATE public.app_settings
SET
  customization = '{"publisherName": {"en": "Paper"}, "translationOverrides": {"a.b": {"en": "One", "sv": "Ett"}, "gone.key": {"en": "Old"}, "odd": 7, "blank.key": {"en": "", "fi": 3}}}'
WHERE
  project_id = test_id ('project_a');

ALTER TABLE public.app_settings ENABLE TRIGGER enforce_app_settings_shape;

-- One save as a user: its SQLSTATE.
CREATE FUNCTION pg_temp.save (
  p_expected jsonb,
  p_changes jsonb,
  p_user text DEFAULT 'admin_a'
) RETURNS text LANGUAGE sql AS $fn$
  SELECT test_sqlstate_as(p_user, format('SELECT public.admin_save_text_overrides(%L, %L::jsonb, %L::jsonb)', test_id('project_a'), p_expected, p_changes));
$fn$;

CREATE FUNCTION pg_temp.customization () RETURNS jsonb LANGUAGE sql AS $fn$
  SELECT s.customization FROM public.app_settings s WHERE s.project_id = test_id('project_a');
$fn$;

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"en": "One", "fi": null}, "c.d": {"fi": null}}',
      '{"a.b": {"fi": "Yksi"}, "c.d": {"fi": "Kaksi"}}'
    ),
    '00000',
    'TEXTS: texts are saved'
  );

SELECT
  is (
    pg_temp.customization (),
    '{"publisherName": {"en": "Paper"}, "translationOverrides": {"a.b": {"en": "One", "sv": "Ett", "fi": "Yksi"}, "c.d": {"fi": "Kaksi"}, "gone.key": {"en": "Old"}, "odd": 7, "blank.key": {"en": "", "fi": 3}}}'::jsonb,
    'TEXTS: a save adds its texts and keeps every other one and the rest of the customization'
  );

SELECT
  is (
    pg_temp.save ('{"a.b": {"fi": null}}', '{"a.b": {"fi": "Eka"}}'),
    'OV007',
    'TEXTS: a save made before another one of the same text is refused'
  );

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"en": "One", "sv": "Two"}}',
      '{"a.b": {"en": "First"}}'
    ),
    'OV007',
    'TEXTS: a save made against another stored text is refused, whichever text it changes'
  );

SELECT
  is (
    pg_temp.customization () #>> '{translationOverrides,a.b,en}',
    'One',
    'TEXTS: a refused save changes nothing'
  );

SELECT
  is (
    pg_temp.save (
      '{"blank.key": {"en": null, "fi": null}}',
      '{"blank.key": {"en": null, "fi": null}}'
    ),
    '00000',
    'TEXTS: a stored value that is blank or no text counts as none'
  );

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"en": "One"}, "gone.key": {"en": "Old"}}',
      '{"a.b": {"en": null}, "gone.key": {"en": null}}'
    ),
    '00000',
    'TEXTS: texts are returned to the shipped ones'
  );

SELECT
  is (
    pg_temp.customization () -> 'translationOverrides',
    '{"a.b": {"sv": "Ett", "fi": "Yksi"}, "c.d": {"fi": "Kaksi"}, "odd": 7}'::jsonb,
    'TEXTS: a removed text goes alone, and a key left without one goes with it'
  );

SELECT
  is (
    pg_temp.save (
      '{"odd": {"en": null}}',
      '{"odd": {"en": "Even"}}'
    ),
    '00000',
    'TEXTS: a stored value that is no text by locale can be replaced'
  );

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"sv": "Ett", "fi": "Yksi"}, "c.d": {"fi": "Kaksi"}, "odd": {"en": "Even"}}',
      '{"a.b": {"sv": null, "fi": null}, "c.d": {"fi": null}, "odd": {"en": null}}'
    ),
    '00000',
    'TEXTS: every text is returned'
  );

SELECT
  is (
    pg_temp.customization (),
    '{"publisherName": {"en": "Paper"}}'::jsonb,
    'TEXTS: the last text goes with the whole member'
  );

SELECT
  is (
    pg_temp.save ('{}', '{"a.b": {"en": "One"}}'),
    '22023',
    'TEXTS: a change that is not expected is refused'
  );

SELECT
  is (
    pg_temp.save ('{"a.b": {"en": null}}', '{"a.b": {"en": 1}}'),
    '22023',
    'TEXTS: a text that is no text is refused'
  );

SELECT
  is (
    pg_temp.save ('{"a.b": "One"}', '{}'),
    '22023',
    'TEXTS: an expected value that is no text by locale is refused'
  );

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"en": null}}',
      '{"a.b": {"en": "One"}}',
      'admin_b'
    ),
    '42501',
    'TEXTS: the admin of another project is refused'
  );

SELECT
  is (
    pg_temp.save (
      '{"a.b": {"en": null}}',
      '{"a.b": {"en": "One"}}',
      'candidate_a'
    ),
    '42501',
    'TEXTS: a contestant is refused'
  );

DELETE FROM public.app_settings
WHERE
  project_id = test_id ('project_a');

SELECT
  is (
    pg_temp.save ('{"a.b": {"en": null}}', '{"a.b": {"en": "One"}}'),
    '00000',
    'TEXTS: a project without a settings row gets one'
  );

SELECT
  is (
    pg_temp.customization (),
    '{"translationOverrides": {"a.b": {"en": "One"}}}'::jsonb,
    'TEXTS: the new row holds the text'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
