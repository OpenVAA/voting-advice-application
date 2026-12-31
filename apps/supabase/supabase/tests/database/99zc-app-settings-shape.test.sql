-- 99zc-app-settings-shape.test.sql: `app_settings` stores only members of the shape the app's schemas describe
--
-- A write that adds or changes a member of `settings` or `customization` to another shape is refused with SQLSTATE 23514, for an administrator and for the service role alike. A member the write leaves alone is not judged, and one it changes only for the errors it did not have before.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, set_test_user, test_id, test_user_id, test_user_grants, reset_role)
-- - 312-app-settings-shape.sql (the trigger enforce_app_settings_shape)
BEGIN;

SET
  search_path = public,
  extensions;

DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (45);

SELECT
  create_test_data ();

SELECT
  reset_role ();

DELETE FROM app_settings
WHERE
  project_id = test_id ('project_a');

INSERT INTO
  app_settings (project_id)
VALUES
  (test_id ('project_a'));

-- What storing a value over the column answers: `stored`, or the refusal's SQLSTATE and message.
CREATE FUNCTION pg_temp.store (p_column text, p_value jsonb) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('UPDATE public.app_settings SET %I = $1 WHERE project_id = $2', p_column) USING p_value, test_id('project_a');
  RETURN 'stored';
EXCEPTION WHEN check_violation THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END;
$$;

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"answerSaving": {"prompt": "popup", "saveByDefault": true, "expireFrom": "lastChange", "expireAfterDays": 0}}'
    ),
    'stored',
    'the answer-saving settings are stored'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"answerEditing": {"inResults": false, "inEntityDetails": true}, "bookmarks": {"comparison": false}, "questions": {"allowPinning": false}}'
    ),
    'stored',
    'some of the settings for changing answers, bookmarks and pinning are stored'
  );

SELECT
  matches (
    pg_temp.store ('settings', '{"bookmarks": {"compare": true}}'),
    '^23514 ',
    'an unknown member of the bookmark settings is refused'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"header": {"showHelp": true, "background": "base-100"}, "ext": {"any": [1, null]}}'
    ),
    'stored',
    'settings the app reads are stored'
  );

SELECT
  is (
    pg_temp.store ('settings', '{"nope": true}'),
    '23514 app_settings.settings has a member the app cannot read: nope',
    'an unknown setting is refused by name'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"header": {"nope": true}, "footer": {"showCredit": "yes"}, "info": {}}'
    ),
    '23514 app_settings.settings has a member the app cannot read: footer, header',
    'an unknown inner key and a wrong type are refused, each member named'
  );

SELECT
  is (
    pg_temp.store ('settings', '{"header": {"background": "pink"}}'),
    '23514 app_settings.settings has a member the app cannot read: header',
    'a value the reader would drop in silence is refused'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"testConditions": {"a": {"nope": 1}}}'
    ),
    '23514 app_settings.settings has a member the app cannot read: testConditions',
    'a test condition that changes an unknown setting is refused'
  );

SELECT
  is (
    pg_temp.store ('settings', '[]'),
    '23514 app_settings.settings must be an object',
    'settings that are a list are refused'
  );

SELECT
  is (
    pg_temp.store ('settings', 'null'),
    '23514 app_settings.settings must be an object',
    'settings that are a JSON null are refused'
  );

SELECT
  is (
    (
      SELECT
        settings
      FROM
        app_settings
      WHERE
        project_id = test_id ('project_a')
    ),
    '{"header": {"showHelp": true, "background": "base-100"}, "ext": {"any": [1, null]}}'::jsonb,
    'the refused writes left the stored settings as they were'
  );

SELECT
  is (
    pg_temp.store (
      'customization',
      '{"translationOverrides": {"about.title": {"en": "About us"}}, "publisherLogo": null}'
    ),
    'stored',
    'texts and a cleared logo are stored'
  );

SELECT
  is (
    pg_temp.store (
      'customization',
      '{"translationOverrides": {"about.title": "About us"}}'
    ),
    '23514 app_settings.customization has a member the app cannot read: translationOverrides',
    'a text without its language is refused'
  );

SELECT
  is (
    pg_temp.store (
      'customization',
      '{"theme": {"light": {"primary": "red"}}}'
    ),
    '23514 app_settings.customization has a member the app cannot read: theme',
    'a theme with an incomplete palette is refused'
  );

SELECT
  is (
    pg_temp.store (
      'customization',
      '{"publisherLogo": {"path": "a.png", "nope": 1}}'
    ),
    '23514 app_settings.customization has a member the app cannot read: publisherLogo',
    'an image with an unknown key is refused'
  );

SELECT
  is (
    pg_temp.store ('customization', NULL),
    'stored',
    'no customization at all is stored'
  );

-- The rules the zod schemas hold as code and state for the database as well.
SELECT
  is (
    pg_temp.store ('settings', v.settings::jsonb),
    '23514 app_settings.settings has a member the app cannot read: ' || v.member,
    v.label || ' is refused'
  )
FROM
  (
    VALUES
      (
        'contestantApp',
        '{"contestantApp": {"servedEntityTypes": {}}}',
        'a Contestant App that serves no type'
      ),
      (
        'headerStyle',
        '{"headerStyle": {"dark": {}}}',
        'the retired header style'
      ),
      (
        'testConditions',
        '{"testConditions": {"a": {"headerStyle": 1}}}',
        'the retired header style in a test condition'
      ),
      (
        'mail',
        '{"mail": {"senderName": ""}}',
        'an empty mail sender name'
      ),
      (
        'mail',
        '{"mail": {"senderName": "   "}}',
        'a blank mail sender name'
      ),
      (
        'mail',
        '{"mail": {"senderName": "a\nBcc: x@y"}}',
        'a mail sender name with a line break'
      ),
      (
        'mail',
        '{"mail": {"senderName": "a <b>"}}',
        'a mail sender name with angle brackets'
      ),
      (
        'mail',
        jsonb_build_object(
          'mail',
          jsonb_build_object('senderName', repeat('ä', 65))
        )::text,
        'a mail sender name of 65 characters'
      )
  ) v (member, settings, label);

SELECT
  is (
    pg_temp.store (
      'settings',
      jsonb_build_object(
        'mail',
        jsonb_build_object('senderName', repeat('ä', 64))
      )
    ),
    'stored',
    'a mail sender name of 64 characters is stored'
  );

-- One partner logo with this link, a font from this stylesheet, and an about page with this hero video.
CREATE FUNCTION pg_temp.logo (p_href text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('partnerLogos', jsonb_build_array(jsonb_build_object('id', '99990000-0000-4000-8000-000000000001', 'path', 'a.png', 'href', p_href)));
$$;

CREATE FUNCTION pg_temp.font (p_url text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('font', jsonb_build_object('source', 'stylesheet', 'family', 'Inter', 'style', 'sans', 'stylesheetUrl', p_url));
$$;

CREATE FUNCTION pg_temp.hero_video (p_video jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('pages', jsonb_build_object('about', jsonb_build_object('hero', jsonb_build_object('type', 'video', 'video', p_video))));
$$;

SELECT
  is (
    pg_temp.store ('customization', v.customization),
    '23514 app_settings.customization has a member the app cannot read: ' || v.member,
    v.label || ' is refused'
  )
FROM
  (
    VALUES
      (
        'partnerLogos',
        pg_temp.logo ('javascript:alert("https:")'),
        'a partner logo''s link that runs a script'
      ),
      (
        'font',
        pg_temp.font ('http://example.org/a.css'),
        'a font''s stylesheet without encryption'
      ),
      (
        'font',
        pg_temp.font ('https://example.org/a.css'')'),
        'a font''s stylesheet whose address ends a CSS string'
      ),
      (
        'pages',
        pg_temp.hero_video ('{}'),
        'an empty hero video'
      ),
      (
        'pages',
        pg_temp.hero_video ('5'),
        'a hero video that is a number'
      ),
      (
        'pages',
        pg_temp.hero_video (
          '{"title": "About", "sources": ["//example.org/a.mp4"], "poster": "/a.jpg", "captions": "/a.vtt"}'
        ),
        'a hero video with a protocol-relative address'
      )
  ) v (member, customization, label);

SELECT
  is (
    pg_temp.store ('customization', v.customization),
    'stored',
    v.label || ' is stored'
  )
FROM
  (
    VALUES
      (
        pg_temp.logo ('  HTTPS://example.org'),
        'a partner logo''s link the app reads'
      ),
      (
        pg_temp.font ('https://example.org/a.css?family=Inter'),
        'a font''s stylesheet'
      ),
      (
        pg_temp.hero_video (
          '{"title": "About", "sources": ["/a.mp4"], "poster": "https://example.org/a.jpg", "captions": {"en": "/a.vtt"}}'
        ),
        'a hero video'
      ),
      (
        pg_temp.hero_video (
          '{"en": {"title": "About", "sources": ["/a.mp4"], "poster": "/a.jpg", "captions": "/a.vtt"}}'
        ),
        'a hero video by language'
      )
  ) v (customization, label);

-- A row whose older member the app no longer reads: written past the trigger, as a migration of the schema leaves it.
ALTER TABLE app_settings DISABLE TRIGGER enforce_app_settings_shape;

UPDATE app_settings
SET
  settings = '{"retired": 1, "footer": {"showCredit": true}, "header": {"showHelp": 1, "showShare": true}}'
WHERE
  project_id = test_id ('project_a');

ALTER TABLE app_settings ENABLE TRIGGER enforce_app_settings_shape;

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"retired": 1, "footer": {"showCredit": false}, "header": {"showHelp": 1, "showShare": true}}'
    ),
    'stored',
    'another member of a row with an older shape can be changed'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"retired": 1, "footer": {"showCredit": false}, "header": {"showHelp": 1, "showShare": false}}'
    ),
    'stored',
    'and so can the setting beside an older wrong one in the same member'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"retired": 1, "footer": {"showCredit": false}, "header": {"showHelp": 2, "showShare": false}}'
    ),
    '23514 app_settings.settings has a member the app cannot read: header',
    'the older wrong value itself can not be changed to another one'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"retired": 1, "footer": {"showCredit": false}, "header": {"showHelp": 1, "showShare": 1}}'
    ),
    '23514 app_settings.settings has a member the app cannot read: header',
    'a second wrong value with the older one''s message is refused'
  );

SELECT
  is (
    pg_temp.store (
      'settings',
      '{"retired": 1, "footer": {"showCredit": false}, "header": {"showHelp": 1, "showShare": false}, "nope": 1}'
    ),
    '23514 app_settings.settings has a member the app cannot read: nope',
    'a refusal names no member whose errors are all older'
  );

SELECT
  is (
    pg_temp.store ('settings', '{"footer": {"showCredit": false}}'),
    'stored',
    'the older members can be removed'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  throws_ok (
    format(
      $q$SELECT admin_save_app_settings(%L, '[{"path": ["footer", "nope"]}]', '[{"path": ["footer", "nope"], "value": 1}]')$q$,
      test_id ('project_a')
    ),
    '23514',
    'app_settings.settings has a member the app cannot read: footer',
    'an administrator''s save through the settings function is held to the same shape'
  );

SELECT
  reset_role ();

SET
  LOCAL ROLE service_role;

SELECT
  is (
    pg_temp.store ('settings', '{"nope": true}'),
    '23514 app_settings.settings has a member the app cannot read: nope',
    'the service role is held to it as well'
  );

RESET ROLE;

-- What merging a value into the settings leaves stored under contestantApp.
CREATE FUNCTION pg_temp.merge (p_value jsonb) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.merge_jsonb_column('app_settings', 'settings', s.id, p_value, ARRAY['contestantApp.servedEntityTypes'])
  FROM public.app_settings s WHERE s.project_id = test_id('project_a');
  SELECT s.settings -> 'contestantApp' FROM public.app_settings s WHERE s.project_id = test_id('project_a');
$$;

SELECT
  pg_temp.store (
    'settings',
    '{"contestantApp": {"questions": {"hideHero": true}, "servedEntityTypes": {"candidate": {"registrationModes": []}}}}'
  );

SELECT
  is (
    pg_temp.merge (
      '{"contestantApp": {"servedEntityTypes": {"organization": {"registrationModes": []}}}}'
    ),
    '{"questions": {"hideHero": true}, "servedEntityTypes": {"organization": {"registrationModes": []}}}',
    'a merge replaces a path it is told to replace whole and keeps what is beside it'
  );

SELECT
  is (
    pg_temp.merge (
      '{"contestantApp": {"questions": {"hideVideo": true}}}'
    ),
    '{"questions": {"hideHero": true, "hideVideo": true}, "servedEntityTypes": {"organization": {"registrationModes": []}}}',
    'a merge that does not name the path leaves it as it is'
  );

SELECT
  *
FROM
  finish ();

ROLLBACK;
