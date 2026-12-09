-- Seed check: does this database hold anything of the local seed?
--
-- apps/supabase/supabase/seed.sql is for a local stack only. It creates users with a published password, and writes the local stack's address and the public demo key into public.storage_config. This check fails when it finds any of that, and names each finding:
--   - a seed user: a row of auth.users whose address is in the `openvaa.test` domain, or whose id is one of the two the seed uses
--   - a local address: the `supabase_url` row of public.storage_config is absent, does not begin with `https://`, or names `kong`, `localhost`, `127.0.0.1` or `host.docker.internal`. A name counts only as a whole word, so a host that merely contains one of them inside a longer word is not refused.
--   - the demo key: the `secret_key` row of public.storage_config holds a JWT whose issuer is `supabase-demo`, or one of the default publishable and secret keys (`sb_publishable_`, `sb_secret_`) of the local Supabase CLI, which gives every local stack the same pair. Those two are recognised by their SHA-256, so neither key is written here.
--   - a cleanup key that cannot delete: the `secret_key` row of public.storage_config is absent, or holds neither a secret key (`sb_secret_`) nor a JWT whose role is `service_role`, such as a publishable key or an anon JWT. The storage cleanup sends that row's key, and the Storage API refuses a delete sent with any other kind.
--
-- It reads and never writes, and it never prints a key. Of a seed user it prints the id, and the address only when the address is in the seed's domain.
--
-- Run, with the connection in the libpq variables PGHOST, PGPORT, PGUSER, PGDATABASE and PGPASSWORD, as a role that reads auth.users and public.storage_config:
--   psql -X -f infra/scripts/check-seed.sql
--
-- Run it by itself. Included from another script with `\i`, a finding ends this script only, and the status is the including script's.
--
-- Exit status, which is psql's own and is the verdict:
--   0:  nothing of the seed was found
--   2:  the connection was refused or lost
--   3:  a finding, reported in an error whose message begins `check-seed:`. Any other error with this status means the check could not run.
\set ON_ERROR_STOP on

DO $check$
DECLARE
  seed_domain constant text := '@openvaa.test';
  seed_user_ids constant uuid[] := ARRAY[
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000011'
  ]::uuid[];
  listed_users constant integer := 10;
  -- SHA-256 (hex, of the UTF-8 text) of the local Supabase CLI's default secret key and default publishable key.
  local_default_key_hashes constant text[] := ARRAY[
    'c85debb55f2f204d868cc1552c42faa143b4c675f61363ab040dd50b5b5304cd',
    '9705102db0d5f99ee08daa19a73e510d9877a2a9add9369da247cbbe6c2a0140'
  ];
  findings text[] := ARRAY[]::text[];
  seed_user_count bigint;
  seed_user_list text;
  storage_url text;
  secret_key text;
  payload text;
  claims jsonb;
BEGIN
  SELECT count(*)
  INTO seed_user_count
  FROM auth.users
  WHERE lower(email) LIKE '%' || seed_domain
    OR id = ANY (seed_user_ids);

  IF seed_user_count > 0 THEN
    SELECT string_agg(described, ', ')
    INTO seed_user_list
    FROM (
      SELECT
        CASE
          WHEN lower(email) LIKE '%' || seed_domain THEN email || ' (id ' || id || ')'
          ELSE 'id ' || id || ' (its address is outside the seed domain and is not shown)'
        END AS described
      FROM auth.users
      WHERE lower(email) LIKE '%' || seed_domain
        OR id = ANY (seed_user_ids)
      ORDER BY id
      LIMIT listed_users
    ) AS listed;

    findings := findings || format(
      'seed user: auth.users holds %s row(s) of the local seed, the first %s being: %s',
      seed_user_count,
      least(seed_user_count, listed_users),
      seed_user_list
    );
  END IF;

  SELECT value INTO storage_url FROM public.storage_config WHERE key = 'supabase_url';

  IF storage_url IS NULL THEN
    findings := findings || 'local address: public.storage_config has no supabase_url row, so no deployment address has been written'::text;
  ELSIF storage_url !~* '^https://' THEN
    findings := findings || format('local address: the supabase_url row of public.storage_config does not begin with https:// (%s)', storage_url);
  ELSIF lower(storage_url) ~ '(^|[^a-z0-9])(kong|localhost|127\.0\.0\.1|host\.docker\.internal)([^a-z0-9]|$)' THEN
    findings := findings || format('local address: the supabase_url row of public.storage_config names a local host (%s)', storage_url);
  END IF;

  SELECT value INTO secret_key FROM public.storage_config WHERE key = 'secret_key';

  -- A JWT is three base64url segments. The second is decoded to read its issuer and role; a value that does not decode is neither the demo key nor a service-role JWT.
  IF secret_key ~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' THEN
    BEGIN
      payload := translate(split_part(secret_key, '.', 2), '-_', '+/');
      payload := payload || repeat('=', (4 - length(payload) % 4) % 4);
      claims := convert_from(decode(payload, 'base64'), 'UTF8')::jsonb;
    EXCEPTION
      WHEN OTHERS THEN
        claims := NULL;
    END;

    IF claims ->> 'iss' = 'supabase-demo' THEN
      findings := findings || 'demo key: the secret_key row of public.storage_config holds the public demo key of a local stack (a JWT whose issuer is supabase-demo)'::text;
    END IF;
  END IF;

  IF encode(sha256(convert_to(secret_key, 'UTF8')), 'hex') = ANY (local_default_key_hashes) THEN
    findings := findings || 'demo key: the secret_key row of public.storage_config holds a default key of the local Supabase CLI, the same on every local install'::text;
  END IF;

  IF secret_key IS NULL THEN
    findings := findings || 'cleanup key: public.storage_config has no secret_key row, so the storage cleanup sends no key'::text;
  ELSIF secret_key NOT LIKE 'sb\_secret\_%' AND coalesce(claims ->> 'role', '') <> 'service_role' THEN
    findings := findings || 'cleanup key: the secret_key row of public.storage_config holds neither a secret key (sb_secret_) nor a JWT whose role is service_role, so the Storage API refuses every delete the storage cleanup sends'::text;
  END IF;

  IF cardinality(findings) > 0 THEN
    RAISE EXCEPTION E'check-seed: % finding(s)\n  - %', cardinality(findings), array_to_string(findings, E'\n  - ');
  END IF;
END
$check$;
