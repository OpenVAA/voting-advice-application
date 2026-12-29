-- Seed data for OpenVAA local development Runs after all migrations on first `supabase start` and on every `supabase db reset`
--
-- This seed creates the default account and project for single-tenant deployment.
-- Seed data runs as service_role which bypasses RLS, so deny-all policies do not block these inserts.
--------------------------------------------------------------------------------
-- Storage cleanup configuration for pg_net triggers These settings allow triggers to call the Supabase Storage API for automatic file cleanup on entity delete and image column update.
--
-- Values below are the default Supabase local dev settings (not secrets -- they are identical for every local Supabase instance).
-- `secret_key` holds the local stack's legacy service-role JWT, which the cleanup triggers send as `Authorization: Bearer`. The local Supabase CLI gives every local stack the same default `sb_publishable_` and `sb_secret_` keys as well; `infra/scripts/check-seed.sql` reports any of the three in a deployed database.
-- A hosted project's two rows are written by `infra/scripts/bootstrap.sql`.
--------------------------------------------------------------------------------
INSERT INTO
  storage_config (key, value)
VALUES
  ('supabase_url', 'http://kong:8000'),
  (
    'secret_key',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'
  )
ON CONFLICT (key) DO UPDATE
SET
  value = EXCLUDED.value;

--------------------------------------------------------------------------------
-- Feedback rate-limit trust for the local stack
--
-- The local CLI stack has no Cloudflare in front. `behind_cloudflare` is set true here so that the E2E `isolateFeedbackRateLimit` fixture, which sends its own `cf-connecting-ip` on each feedback POST, gives every POST its own rate-limit bucket.
--
-- The migration default is false. Never apply this seed to a deployment that is not behind Cloudflare: with the value true there, a client picks its own bucket by sending `cf-connecting-ip`.
--------------------------------------------------------------------------------
INSERT INTO
  private.deployment_settings (singleton, behind_cloudflare, supported_locales)
VALUES
  (true, true, '{en,fi,sv}')
ON CONFLICT (singleton) DO UPDATE
SET
  behind_cloudflare = EXCLUDED.behind_cloudflare,
  supported_locales = EXCLUDED.supported_locales;

--------------------------------------------------------------------------------
-- Connected programs on the local stack
--
-- The hash of the CONNECTED_PROGRAMS_SECRET that .env.example gives, so that a local server with CONNECTED_PROGRAMS on is let through. A deployment's own hash is written by infra/scripts/bootstrap-deployment.sql.
--------------------------------------------------------------------------------
UPDATE private.deployment_settings
SET
  program_secret_hash = 'bf5f337b23589d19720733a69a2b54ab215c2acf9105a93b050f03efa28f5266';

-- Second factor for the local stack
--
-- The migration default asks every administrator for a second factor. The local stack asks the holders of a global grant alone, so that the seeded project admin signs in with a password. Never apply this seed to a deployment.
UPDATE private.deployment_settings
SET
  admin_second_factor = 'global';

-- Default account for single-tenant deployment
INSERT INTO
  accounts (id, name)
VALUES
  (
    '00000000-0000-0000-0000-000000000001',
    'Default Account'
  )
ON CONFLICT (id) DO NOTHING;

-- Default project for single-tenant deployment
--
-- Created OPEN FOR VOTERS. The column defaults to the closed direction, which is the safe answer for a project nobody has spoken for; this project is the one a `yarn db:reset` stack serves, and without the value here that stack renders an empty voter application.
--
-- Contestant editing is open: the setting is `access.contestantEditing`, and the settings row below does not hold the key.
INSERT INTO
  projects (
    id,
    account_id,
    name,
    default_locale,
    open_for_voters
  )
VALUES
  (
    '00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000001',
    'Default Project',
    'en',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- Default app_settings for the default project
--
-- Candidates may register by email or code on the local stack.
INSERT INTO
  app_settings (project_id, settings)
VALUES
  (
    '00000000-0000-0000-0000-000000000001',
    '{"contestantApp": {"servedEntityTypes": {"candidate": {"registrationModes": ["email", "code"]}}}}'::jsonb
  )
ON CONFLICT (project_id) DO NOTHING;

--------------------------------------------------------------------------------
-- Test auth users for local development Uses fixed UUIDs for idempotent seeding.
-- Passwords are all 'password123' (bcrypt-hashed).
--------------------------------------------------------------------------------
-- Test admin user (project_admin)
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    aud,
    role,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    email_change_token_current,
    phone_change,
    phone_change_token,
    reauthentication_token
  )
VALUES
  (
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000000',
    'admin@openvaa.test',
    crypt ('password123', gen_salt ('bf')),
    now(),
    'authenticated',
    'authenticated',
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  )
ON CONFLICT (id) DO NOTHING;

-- Test candidate user
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    email_confirmed_at,
    aud,
    role,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    recovery_token,
    email_change,
    email_change_token_new,
    email_change_token_current,
    phone_change,
    phone_change_token,
    reauthentication_token
  )
VALUES
  (
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000000',
    'candidate@openvaa.test',
    crypt ('password123', gen_salt ('bf')),
    now(),
    'authenticated',
    'authenticated',
    '{"provider": "email", "providers": ["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now(),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    ''
  )
ON CONFLICT (id) DO NOTHING;

-- Test candidate record, linked to the test candidate user by the editor grant written below
--
-- Created CONFIRMED. This is the identity every local contestant-app session uses, and the confirmation column defaults to the unconfirmed direction; an unconfirmed candidate is not shown in the voter app.
INSERT INTO
  candidates (id, project_id, first_name, last_name, confirmed)
VALUES
  (
    '00000000-0000-0000-0000-000000000020',
    '00000000-0000-0000-0000-000000000001',
    'Test',
    'Candidate',
    true
  )
ON CONFLICT (id) DO NOTHING;

-- The authority of a `yarn db:reset` stack. The JWT carries `grants` and nothing else, so an identity with no grant row can do nothing: without these two rows the seeded admin and the seeded candidate are both locked out.
--
-- Arbitrated on grants_user_scope_target_role_key, so re-running the seed inserts nothing a second time. The named constraint is load-bearing: target_type is NULL on the project row, so an unnamed conflict target would match nothing and a second run would add a duplicate.
INSERT INTO
  public.grants (user_id, scope, target_type, target_id, role)
VALUES
  -- The admin user, project-scoped on the default project
  (
    '00000000-0000-0000-0000-000000000010',
    'project',
    NULL,
    '00000000-0000-0000-0000-000000000001',
    'admin'
  ),
  -- The candidate user, as the editor of its own candidate record; this row is what the contestant app resolves the user's candidate from
  (
    '00000000-0000-0000-0000-000000000011',
    'entity',
    'candidate',
    '00000000-0000-0000-0000-000000000020',
    'editor'
  )
ON CONFLICT ON CONSTRAINT grants_user_scope_target_role_key DO NOTHING;

--------------------------------------------------------------------------------
-- GoTrue auth.users NULL column fix Supabase CLI local GoTrue has a bug where NULL varchar columns in auth.users cause scan errors on listUsers. Fix any existing NULLs to empty strings.
--------------------------------------------------------------------------------
UPDATE auth.users
SET
  email_change = COALESCE(email_change, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, '');

DO $$ BEGIN RAISE NOTICE 'OpenVAA seed data executed successfully'; END $$;
