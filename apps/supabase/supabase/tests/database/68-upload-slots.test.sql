-- =====================================================================
-- Upload slots: the one way an entity's own editor stores a file
--
-- request_upload_slot issues a path with the field's limit; the entity-scope insert policy admits only a path with the caller's open slot; the trigger on storage.objects refuses an object over the slot's limit or of another type; and an entity's row may name a slot's path only in the field it was issued for.
--
-- Schema under test: 400-storage.sql.
-- =====================================================================
BEGIN;

SELECT
  plan (19);

SELECT
  create_test_data ();

-- An image question of project A with a limit of its own, and one without.
INSERT INTO
  public.questions (id, project_id, type, category_id, name, settings)
SELECT
  v.id,
  test_id ('project_a'),
  'image',
  test_id ('question_category_a'),
  '{"en": "Photo"}'::jsonb,
  v.settings
FROM
  (
    VALUES
      (
        'dddddddd-0000-0000-0000-000000000001'::uuid,
        '{"maxUploadBytes": 1000}'::jsonb
      ),
      (
        'dddddddd-0000-0000-0000-000000000002'::uuid,
        '{"maxUploadBytes": "many"}'::jsonb
      )
  ) AS v (id, settings);

CREATE TEMP TABLE slot (name text PRIMARY KEY, answer jsonb) ON
COMMIT
DROP;

GRANT ALL ON slot TO authenticated;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

INSERT INTO
  slot
VALUES
  (
    'image',
    public.request_upload_slot (
      'candidate',
      test_id ('candidate_a'),
      'image',
      'png'
    )
  ),
  (
    'limited',
    public.request_upload_slot (
      'candidate',
      test_id ('candidate_a'),
      'dddddddd-0000-0000-0000-000000000001',
      'jpg'
    )
  ),
  (
    'unlimited',
    public.request_upload_slot (
      'candidate',
      test_id ('candidate_a'),
      'dddddddd-0000-0000-0000-000000000002',
      'jpg'
    )
  );

SELECT
  is (
    (
      SELECT
        (answer ->> 'maxBytes')::bigint
      FROM
        slot
      WHERE
        name = 'image'
    ),
    20971520::bigint,
    'the image takes 20 MiB'
  );

SELECT
  matches (
    (
      SELECT
        answer ->> 'path'
      FROM
        slot
      WHERE
        name = 'image'
    ),
    format(
      '^%s/candidates/%s/[0-9a-f-]{36}\.png$',
      test_id ('project_a'),
      test_id ('candidate_a')
    ),
    'the path follows the upload convention, in the entity''s own folder'
  );

SELECT
  is (
    (
      SELECT
        (answer ->> 'maxBytes')::bigint
      FROM
        slot
      WHERE
        name = 'limited'
    ),
    1000::bigint,
    'an answer takes its question''s settings.maxUploadBytes'
  );

SELECT
  is (
    (
      SELECT
        (answer ->> 'maxBytes')::bigint
      FROM
        slot
      WHERE
        name = 'unlimited'
    ),
    20971520::bigint,
    'a question whose setting is not a number of bytes takes 20 MiB'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.request_upload_slot('candidate', %L, 'image', 'svg')$$,
      test_id ('candidate_a')
    ),
    '22023',
    NULL,
    'an extension outside the image set is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.request_upload_slot('candidate', %L, %L, 'png')$$,
      test_id ('candidate_a'),
      gen_random_uuid()
    ),
    '22023',
    NULL,
    'a field that is no image question of the project is refused'
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.request_upload_slot('candidate', %L, 'image', 'png')$$,
      test_id ('candidate_b')
    ),
    '42501',
    NULL,
    'another editor''s entity is refused'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', %L)$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'image'
      )
    ),
    'the editor stores an object at the slot''s path'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO storage.objects (id, bucket_id, name) VALUES (gen_random_uuid(), 'public-assets', '%s/candidates/%s/%s.png')$$,
      test_id ('project_a'),
      test_id ('candidate_a'),
      gen_random_uuid()
    ),
    '42501',
    NULL,
    'the editor stores nothing at a path of their own choosing in their folder'
  );

-- Storage's own writes, as the owner: the declared length first, the stored size after.
SELECT
  reset_role ();

SELECT
  throws_ok (
    format(
      $$UPDATE storage.objects SET metadata = '{"mimetype": "image/png", "size": 20971521}' WHERE name = %L$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'image'
      )
    ),
    '22023',
    NULL,
    'an object over the slot''s limit is refused'
  );

SELECT
  throws_ok (
    format(
      $$UPDATE storage.objects SET metadata = '{"mimetype": "text/html", "size": 10}' WHERE name = %L$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'image'
      )
    ),
    '22023',
    NULL,
    'an object that is not declared an image is refused'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE storage.objects SET metadata = '{"mimetype": "image/png", "size": 20971520}' WHERE name = %L$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'image'
      )
    ),
    'an image at the limit is stored'
  );

SELECT
  throws_ok (
    format(
      $$INSERT INTO storage.objects (id, bucket_id, name, metadata) VALUES (gen_random_uuid(), 'public-assets', %L, '{"mimetype": "image/jpeg", "contentLength": 1001}')$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'limited'
      )
    ),
    '22023',
    NULL,
    'a declared length over a question''s own limit is refused at the first write'
  );

SELECT
  lives_ok (
    format(
      $$INSERT INTO storage.objects (id, bucket_id, name, metadata) VALUES (gen_random_uuid(), 'public-assets', '%s/candidates/%s/%s.png', '{"mimetype": "video/mp4", "size": 400000000}')$$,
      test_id ('project_a'),
      test_id ('candidate_a'),
      gen_random_uuid()
    ),
    'a path with no slot, an administrator''s upload, is not judged'
  );

-- Where a row may name a slot's path.
SELECT
  throws_ok (
    format(
      $$UPDATE public.candidates SET image = jsonb_build_object('path', %L) WHERE id = %L$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'limited'
      ),
      test_id ('candidate_a')
    ),
    '22023',
    NULL,
    'a file uploaded for a question is not named as the image'
  );

SELECT
  lives_ok (
    format(
      $$UPDATE public.candidates SET image = jsonb_build_object('path', %L) WHERE id = %L$$,
      (
        SELECT
          answer ->> 'path'
        FROM
          slot
        WHERE
          name = 'image'
      ),
      test_id ('candidate_a')
    ),
    'a file uploaded for the image is named as the image'
  );

-- One slot per field: a second request removes the first.
SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  public.request_upload_slot (
    'candidate',
    test_id ('candidate_a'),
    'dddddddd-0000-0000-0000-000000000001',
    'jpg'
  );

SELECT
  reset_role ();

SELECT
  is (
    (
      SELECT
        count(*)::integer
      FROM
        private.upload_slots
      WHERE
        entity_id = test_id ('candidate_a')
        AND field = 'dddddddd-0000-0000-0000-000000000001'
    ),
    1,
    'a new slot for a field replaces the earlier one'
  );

-- A project locked to its editors: the editor is refused, an administrator acting through the editor is issued a slot.
SELECT
  reset_role ();

INSERT INTO
  public.app_settings (project_id, settings)
VALUES
  (
    test_id ('project_a'),
    '{"access": {"contestantEditing": "locked"}}'::jsonb
  )
ON CONFLICT (project_id) DO UPDATE
SET
  settings = public.app_settings.settings || '{"access": {"contestantEditing": "locked"}}'::jsonb;

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('candidate_a'),
    test_user_grants ('candidate_a')
  );

SELECT
  throws_ok (
    format(
      $$SELECT public.request_upload_slot('candidate', %L, 'image', 'png')$$,
      test_id ('candidate_a')
    ),
    '42501',
    NULL,
    'the editor is refused a slot while the project is locked'
  );

SELECT
  set_test_user (
    'authenticated',
    test_user_id ('admin_a'),
    test_user_grants ('admin_a')
  );

SELECT
  lives_ok (
    format(
      $$SELECT public.request_upload_slot('candidate', %L, 'image', 'png')$$,
      test_id ('candidate_a')
    ),
    'an administrator of the project is issued a slot while it is locked'
  );

SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
